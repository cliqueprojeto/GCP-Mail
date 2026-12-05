// Sincronização entre aparelhos do que só existe no GCP-Mail: adiados feitos no app, marcadores e categorias
// (definições e as marcadas em cada mensagem). Lidos, favoritos, pastas e enviados já vêm do servidor de e-mail.
// Usa a conta Google conectada (a mesma nos dois aparelhos). O servidor guarda só códigos (hash da conta e do
// Message-ID) e as definições de marcadores/categorias — nunca o conteúdo dos e-mails.
import { api, isTauri, type CloudItem } from './api';
import { useApp } from '../store/app';
import type { Category, Rule, Tag } from './types';

interface CloudSettings { id: 'cloudSync'; enabled?: boolean; since?: number; docsAt?: number; docsHash?: string; lastAt?: number; lastError?: string; email?: string }
interface CloudDocs { tags: Tag[]; categories: Category[]; rules?: PortableRule[]; at: number }
interface SyncResponse { now: number; more?: boolean; items: CloudItem[]; docs: CloudDocs | null }

const pending = new Set<string>();
let docsTouched = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

export async function loadCloudSettings(): Promise<CloudSettings> {
  const s = await api.get<CloudSettings>('settings', 'cloudSync').catch(() => null);
  return { id: 'cloudSync', enabled: true, ...(s ?? {}) };
}
const saveCloudSettings = (s: CloudSettings) => api.put('settings', s);

/** Conta Google usada para provar a identidade (a do backup no Drive, ou a primeira conectada). */
export async function cloudIdentity(): Promise<string | null> {
  const { loadDriveSettings } = await import('./driveBackup');
  const d = await loadDriveSettings().catch(() => null);
  if (d?.email) return d.email;
  const { getConfig } = await import('./sync/engine');
  const cfg = await getConfig().catch(() => null);
  return cfg?.accounts.find((a) => a.provider === 'google')?.email ?? null;
}

const stable = (v: unknown) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const byId = <T extends { id: string }>(l: T[]) => [...l].sort((a, b) => a.id.localeCompare(b.id));
// Regras viajam sem o id interno da conta (diferente em cada aparelho): a ação "mover para pasta" leva o
// e-mail da conta, e cada aparelho converte para a sua conta local.
type PortableAction = { type: string; value?: string; accountEmail?: string };
type PortableRule = Omit<Rule, 'actions'> & { id: string; actions: PortableAction[] };
const emailOf = (id?: string) => useApp.getState().accounts.find((a) => a.id === id)?.email.toLowerCase();
const idOf = (email?: string) => useApp.getState().accounts.find((a) => a.email.toLowerCase() === email?.toLowerCase())?.id;
const toPortable = (r: Rule): PortableRule => ({
  ...r,
  actions: r.actions.map((a) => (a.type === 'folder' ? { type: a.type, value: a.value, accountEmail: emailOf(a.accountId) } : { type: a.type, value: a.value })),
});
function fromPortable(r: PortableRule): Rule {
  const actions = r.actions
    .map((a) => (a.type === 'folder' ? { type: a.type, value: a.value, accountId: idOf(a.accountEmail) } : { type: a.type, value: a.value }))
    // pasta de uma conta que não existe neste aparelho: a ação fica de fora aqui
    .filter((a) => a.type !== 'folder' || !!(a as { accountId?: string }).accountId);
  return { ...r, actions } as unknown as Rule;
}

async function localDocs() {
  const [tags, categories, rules] = await Promise.all([api.list<Tag>('tags'), api.list<Category>('categories'), api.list<Rule>('rules')]);
  const docs = { tags: byId(tags), categories: byId(categories), rules: byId(rules.map(toPortable)) };
  return { docs, hash: stable(docs) };
}

/** Troca as definições locais pelas que vieram da nuvem (`merge`: na primeira vez, junta as duas). */
async function adoptDocs(remote: CloudDocs, merge: boolean) {
  const cur = await localDocs();
  const apply = async <T extends { id: string }>(col: 'tags' | 'categories', mine: T[], theirs: T[]) => {
    const ids = new Set(theirs.map((x) => x.id));
    for (const x of theirs) if (stable(x) !== stable(mine.find((m) => m.id === x.id))) await api.put(col, x);
    if (!merge) for (const m of mine) if (!ids.has(m.id)) await api.remove(col, m.id);
  };
  await apply('tags', cur.docs.tags, remote.tags as Tag[]);
  await apply('categories', cur.docs.categories, remote.categories as Category[]);
  // regras: versões antigas do app não enviam este campo; nesse caso as regras locais ficam como estão
  if (Array.isArray(remote.rules)) {
    const mine = await api.list<Rule>('rules');
    const theirs = remote.rules.map(fromPortable);
    const ids = new Set(theirs.map((x) => x.id));
    let changed = false;
    for (const x of theirs) if (stable(toPortable(x)) !== stable(toPortable(mine.find((m) => m.id === x.id) ?? ({ ...x, name: '' } as Rule)))) { await api.put('rules', x); changed = true; }
    if (!merge) for (const m of mine) if (!ids.has(m.id)) { await api.remove('rules', m.id); changed = true; }
    // aplica as regras recebidas aos e-mails deste aparelho (e no servidor de origem)
    if (changed) void api.rulesReapply().then(() => useApp.getState().refresh()).catch(() => {});
  }
  const { reloadTags, reloadCategories } = await import('./bootstrap');
  await Promise.all([reloadTags(), reloadCategories()]);
}

async function runOnce() {
  if (!isTauri) return;
  let st = await loadCloudSettings();
  if (st.enabled === false) return;
  const email = await cloudIdentity();
  if (!email) return;
  // outra conta Google: recomeça do zero
  if (st.email && st.email !== email) st = { id: 'cloudSync', enabled: st.enabled };
  const ids = [...pending];
  pending.clear();
  docsTouched = false;
  try {
    const items = ids.length ? await api.cloudItems(ids, Date.now()) : [];
    const local = await localDocs();
    const first = !st.docsAt;
    const docs = !first && local.hash !== st.docsHash ? { ...local.docs, at: Date.now() } : undefined;
    const res = JSON.parse(await api.cloudSync(email, JSON.stringify({ since: st.since ?? 0, items, docs }))) as SyncResponse;
    const applied = res.items.length ? await api.cloudApply(res.items) : 0;
    let docsAt = docs?.at ?? st.docsAt ?? 0;
    let docsHash = docs ? local.hash : st.docsHash;
    const remoteHash = res.docs ? stable({ tags: byId(res.docs.tags), categories: byId(res.docs.categories), rules: byId(res.docs.rules ?? local.docs.rules) }) : '';
    if (res.docs && res.docs.at > docsAt && remoteHash !== local.hash) {
      await adoptDocs(res.docs, first);
      docsAt = res.docs.at;
      const after = await localDocs();
      // na primeira vez as duas listas foram juntadas: a próxima rodada envia a lista completa
      docsHash = first ? '' : after.hash;
    } else if (first) {
      docsAt = res.docs?.at ?? 1;
      docsHash = '';
    }
    await saveCloudSettings({ ...st, email, since: res.now, docsAt, docsHash, lastAt: Date.now(), lastError: undefined });
    if (applied) useApp.getState().refresh();
    if (res.more || (first && docsHash === '')) schedule(1500);
  } catch (e) {
    ids.forEach((id) => pending.add(id));
    const msg = String(e instanceof Error ? e.message : e);
    await saveCloudSettings({ ...st, lastError: msg }).catch(() => {});
  }
}

/** Desliga a sincronização neste aparelho e apaga os dados guardados na nuvem. */
export async function disableCloudSync() {
  const email = await cloudIdentity();
  if (email && isTauri) await api.cloudSync(email, JSON.stringify({ wipe: true }));
  await saveCloudSettings({ id: 'cloudSync', enabled: false });
}

export function cloudSyncNow(): Promise<void> {
  if (running) return running.then(() => (pending.size || docsTouched ? cloudSyncNow() : undefined));
  running = runOnce().finally(() => { running = null; });
  return running;
}

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void cloudSyncNow(), ms);
}

let started = false;
/** Envia o que mudou logo depois de cada alteração e confere a nuvem a cada 40 s (e ao voltar ao app). */
export function startCloudSync() {
  if (started || !isTauri) return;
  started = true;
  window.addEventListener('gcp-local-change', (e) => {
    const { kind, ids } = (e as CustomEvent<{ kind: 'msgs' | 'docs'; ids: string[] }>).detail;
    if (kind === 'msgs') ids.forEach((id) => pending.add(id)); else docsTouched = true;
    schedule(1200);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  setTimeout(() => void cloudSyncNow(), 8000);
  setInterval(() => { if (document.visibilityState !== 'hidden') void cloudSyncNow(); }, 40_000);
}
