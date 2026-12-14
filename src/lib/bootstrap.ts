import { api, isTauri } from './api';
import type { Category, Space, Tag } from './types';
import { defaultSettings, useApp, type Settings } from '../store/app';
import { detectLang } from '../i18n';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'principal', name: 'Principal', icon: 'inbox', color: '#5e3feb', order: 0, builtin: true, match: [], enabled: true },
  { id: 'promocoes', name: 'Promoções', icon: 'tag', color: '#16a34a', order: 1, builtin: true, match: [], enabled: true },
  { id: 'atualizacoes', name: 'Atualizações', icon: 'info', color: '#f59e0b', order: 2, builtin: true, match: [], enabled: true },
  { id: 'social', name: 'Social', icon: 'users', color: '#2563eb', order: 3, builtin: true, match: [], enabled: true },
  { id: 'foruns', name: 'Fóruns', icon: 'messages-square', color: '#db2777', order: 4, builtin: true, match: [], enabled: true },
];

export async function reloadAccounts() {
  const accounts = await api.accounts();
  // evita redesenhar as telas quando nada mudou
  if (JSON.stringify(accounts) !== JSON.stringify(useApp.getState().accounts)) useApp.setState({ accounts });
  return accounts;
}

export async function reloadTags() {
  const tags = await api.list<Tag>('tags');
  // Marcadores antigos criados pela IA usavam o ícone de brilho: viram marcadores comuns.
  for (const tg of tags) if (tg.icon === 'sparkles') { tg.icon = 'tag'; void api.put('tags', tg); }
  useApp.setState({ tags });
}

export async function reloadCategories() {
  let categories = await api.list<Category>('categories');
  if (!categories.length) {
    for (const c of DEFAULT_CATEGORIES) await api.put('categories', c);
    categories = DEFAULT_CATEGORIES;
  }
  useApp.setState({ categories: [...categories].sort((a, b) => a.order - b.order) });
}

export async function reloadSpaces() {
  useApp.setState({ spaces: await api.list<Space>('spaces') });
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export async function bootstrap() {
  const stored = await api.get<Settings & { id: string }>('settings', 'app').catch(() => null);
  // Ao abrir o app, sempre inicia em "Todas as contas" selecionado (caixa unificada).
  const settings: Settings = { ...defaultSettings, ...(stored ?? {}), activeAccountId: null };
  const lang = settings.lang ?? detectLang();
  const locked = await api.lockEnabled().catch(() => false);
  useApp.setState({ settings, lang, locked, mailbox: { scope: 'all', role: 'inbox', category: 'principal' } });
  await Promise.all([reloadAccounts(), reloadTags(), reloadCategories(), reloadSpaces()]);
  useApp.setState({ ready: true });
  startBackgroundServices();
  const syncAfterRestore = () => {
    if (!isTauri || useApp.getState().locked || sessionStorage.getItem('gcp-sync-after-restore') !== '1') return;
    sessionStorage.removeItem('gcp-sync-after-restore');
    void syncAll().catch(() => {});
  };
  syncAfterRestore();

  // Persiste configurações ao mudar
  useApp.subscribe((s, prev) => {
    if (!s.locked && prev.locked) syncAfterRestore();
    if (s.settings === prev.settings) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { void api.put('settings', { id: 'app', ...useApp.getState().settings }); }, 300);
  });

  if (isTauri) {
    const { listen } = await import('@tauri-apps/api/event');
    await listen<{ accountId: string; count: number }>('mail-new', async (e) => {
      useApp.getState().refresh();
      if (e.payload.count > 0) await notifyNewMail(e.payload.accountId);
    });
    let syncRefreshTimer: ReturnType<typeof setTimeout> | undefined;
    await listen<{ accountId: string; stage: string }>('sync-progress', (e) => {
      const syncing = { ...useApp.getState().syncing, [e.payload.accountId]: e.payload.stage !== 'done' && e.payload.stage !== 'error' };
      useApp.setState({ syncing });
      if (e.payload.stage === 'done') {
        clearTimeout(syncRefreshTimer);
        syncRefreshTimer = setTimeout(() => { useApp.getState().refresh(); void reloadAccounts(); }, 180);
      }
    });
    // Linux: links mailto: clicados no corpo dos e-mails abrem o editor do próprio app
    await listen<string>('open-mailto', (e) => {
      const raw = String(e.payload || '').replace(/^mailto:/i, '');
      const [addr, query] = raw.split('?');
      const params = new URLSearchParams(query ?? '');
      const body = params.get('body') ?? '';
      useApp.getState().openComposer({ mode: 'new', to: decodeURIComponent(addr || ''), subject: params.get('subject') ?? '', html: body ? `<p>${body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>` : undefined });
    });
  }
}

/** Sincronização individual rápida (prioritária): verifica na hora apenas a Caixa de entrada desta conta. */
export async function syncAccountNow(accountId: string) {
  const acc = useApp.getState().accounts.find((a) => a.id === accountId);
  useApp.setState({ syncing: { ...useApp.getState().syncing, [accountId]: true } });
  try {
    const r = await api.syncPriority(accountId);
    await reloadAccounts();
    useApp.getState().refresh();
    if (!r.ok) {
      useApp.getState().toast(`${acc?.email ?? ''}: ${r.errorDetail ?? r.errorCode ?? 'erro'}`, 'error');
    } else {
      const label = acc?.email ?? '';
      const lang = useApp.getState().lang;
      const msg = r.newMessages > 0
        ? (lang === 'en' ? `${label}: ${r.newMessages} new` : lang === 'es' ? `${label}: ${r.newMessages} nuevo(s)` : `${label}: ${r.newMessages} novo(s)`)
        : (lang === 'en' ? `${label}: up to date` : lang === 'es' ? `${label}: al día` : `${label}: tudo em dia`);
      useApp.getState().toast(msg, 'success');
    }
    return r;
  } catch (e) {
    useApp.getState().toast(`${acc?.email ?? ''}: ${String(e)}`, 'error');
    return { accountId, ok: false, newMessages: 0, folders: 0, errorDetail: String(e) };
  } finally {
    useApp.setState({ syncing: { ...useApp.getState().syncing, [accountId]: false } });
  }
}

/** Sincroniza só as contas indicadas (puxar para atualizar na caixa de uma conta). */
export async function syncAccounts(ids: string[]) {
  if (ids.length === 1) return [await syncAccountNow(ids[0])];
  const accounts = useApp.getState().accounts.filter((a) => ids.includes(a.id));
  const results = await Promise.all(accounts.map(async (a) => {
    useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: true } });
    try { return await api.sync(a.id); }
    catch (e) { return { accountId: a.id, ok: false, newMessages: 0, folders: 0, errorDetail: String(e) }; }
    finally { useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: false } }); }
  }));
  await reloadAccounts();
  useApp.getState().refresh();
  const failed = results.find((r) => !r.ok);
  if (failed) {
    const acc = accounts.find((a) => a.id === failed.accountId);
    useApp.getState().toast(`${acc?.email ?? ''}: ${failed.errorDetail ?? 'erro'}`, 'error');
  }
  return results;
}

export async function syncAll(silent = false) {
  const { accounts, toast } = useApp.getState();
  const results = await Promise.all(accounts.map(async (a) => {
    useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: true } });
    try { return await api.sync(a.id); }
    catch (e) { return { accountId: a.id, ok: false, newMessages: 0, folders: 0, errorDetail: String(e) }; }
    finally { useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: false } }); }
  }));
  await reloadAccounts();
  useApp.getState().refresh();
  const failed = results.filter((r) => !r.ok);
  if (failed.length && !silent) {
    const acc = accounts.find((a) => a.id === failed[0].accountId);
    toast(`${acc?.email ?? ''}: ${failed[0].errorDetail ?? failed[0].errorCode ?? 'erro'}`, 'error');
  }
  return results;
}

let servicesStarted = false;
/** Serviços que rodam enquanto o app está aberto: envios agendados, lembretes, campanhas e adiamentos. */
function startBackgroundServices() {
  if (servicesStarted) return;
  servicesStarted = true;
  void import('./scheduler').then((m) => m.startScheduler()).catch(() => {});
  void import('./reminders').then((m) => m.startReminders()).catch(() => {});
  void import('../views/campaigns/sender').then((m) => m.startCampaignScheduler()).catch(() => {});
  void import('../views/mail/actions').then((m) => m.startSnoozeWatcher()).catch(() => {});
  void import('../views/tasks/TasksPanel').then((m) => m.startTaskReminders()).catch(() => {});
  void import('./sync/engine').then((m) => m.startRemoteSync()).catch(() => {});
  void import('./driveBackup').then((m) => m.startDriveBackup()).catch(() => {});
  void import('./cloudSync').then((m) => m.startCloudSync()).catch(() => {});
}

let lastNotified = Date.now() - 5 * 60_000;
/**
 * Notificação inteligente: o GCP-Mail classifica cada e-mail novo (mesmo em servidores que não têm categorias)
 * e só avisa conforme o foco escolhido — por padrão, apenas a caixa Principal.
 */
export async function notifyNewMail(accountId?: string) {
  const st = useApp.getState();
  const focus = st.settings.notifyFocus;
  if (!st.settings.notifications || focus === 'off') return;
  const since = lastNotified;
  lastNotified = Date.now();
  const recent = await api.query({ accountIds: accountId ? [accountId] : undefined, folderRole: 'inbox', unread: true, limit: 40 }).catch(() => []);
  const fresh = recent.filter((m) => new Date(m.date).getTime() > since - 60_000 && (focus === 'all' || m.category === 'principal'));
  if (!fresh.length) return;
  const { notifyNative } = await import('../views/mail/actions');
  const accEmail = (id: string) => st.accounts.find((a) => a.id === id)?.email ?? '';
  const name = (m: (typeof fresh)[number]) => m.from.name || m.from.email;
  const clip = (x: string, n: number) => (x.length > n ? `${x.slice(0, n - 1)}…` : x);
  if (fresh.length === 1) {
    const m = fresh[0];
    // Remetente em destaque, assunto e o começo da mensagem; a conta aparece no resumo
    await notifyNative(name(m), m.subject || '(sem assunto)', {
      largeBody: `${m.subject || '(sem assunto)'}${m.snippet ? `\n${clip(m.snippet.replace(/\s+/g, ' ').trim(), 280)}` : ''}`,
      summary: accEmail(m.accountId), group: `mail-${m.accountId}`,
    });
  } else {
    const accs = [...new Set(fresh.map((m) => accEmail(m.accountId)))].filter(Boolean);
    await notifyNative(`${fresh.length} novos e-mails`, fresh.slice(0, 3).map(name).join(', '), {
      inboxLines: fresh.slice(0, 5).map((m) => `${name(m)} — ${clip(m.subject || '(sem assunto)', 60)}`),
      largeBody: fresh.slice(0, 5).map((m) => `${name(m)}: ${m.subject || '(sem assunto)'}`).join('\n'),
      summary: accs.length === 1 ? accs[0] : `${accs.length} contas`,
      group: 'mail',
    });
  }
}
