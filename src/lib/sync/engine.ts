// Sincronização bidirecional com Google (Agenda, Tarefas, Contatos) e Microsoft Graph (Outlook).
// As chamadas passam pelo núcleo nativo (oauth_fetch): o token nunca fica na interface.
import { api, isTauri } from '../api';
import type { CalEvent, Calendar } from '../ics';
import type { Contact } from '../types';
import { useApp } from '../../store/app';
import {
  eventToGoogle, eventToMicrosoft, googlePersonIn, googlePersonOut, googleTaskIn, googleTaskOut, googleToEvent, mergeRemoteContacts,
  microsoftContactIn, microsoftContactOut, microsoftTaskIn, microsoftTaskOut, microsoftToEvent,
  type GEvent, type GPerson, type GTask, type MContact, type MEvent, type MTask, type Provider, type RemoteTask,
} from './mapping';

export interface SyncAccount {
  provider: Provider;
  email: string;
  name?: string;
  calendar: boolean;
  tasks: boolean;
  contacts: boolean;
  mail: boolean;
}

export interface SyncConfig {
  id: 'sync';
  accounts: SyncAccount[];
  lastSync?: string;
  lastError?: string;
  [k: string]: unknown;
}

export type OutboxKind = 'event' | 'eventDelete' | 'task' | 'taskDelete' | 'contact';
interface OutboxItem { id: string; kind: OutboxKind; doc: Record<string, unknown>; targets?: { provider: Provider; email: string }[]; tries: number; createdAt: string }

const G_CAL = 'https://www.googleapis.com/calendar/v3';
const G_TASKS = 'https://tasks.googleapis.com/tasks/v1';
const G_PEOPLE = 'https://people.googleapis.com/v1';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const PERSON_FIELDS = 'names,emailAddresses,phoneNumbers,organizations,biographies';

export async function getConfig(): Promise<SyncConfig> {
  const c = await api.get<SyncConfig>('settings', 'sync').catch(() => null);
  return { id: 'sync', accounts: [], ...(c ?? {}) } as SyncConfig;
}
export async function saveConfig(c: SyncConfig) { await api.put('settings', c); }

class HttpError extends Error { constructor(public status: number, body: string) { super(`HTTP ${status}: ${body.slice(0, 200)}`); } }

async function call<T>(provider: Provider, email: string, method: string, url: string, body?: unknown): Promise<T> {
  const r = await api.oauthFetch(provider, email, method, url, body);
  if (r.status === 204 || (r.status >= 200 && r.status < 300 && !r.body)) return undefined as T;
  if (r.status < 200 || r.status >= 300) throw new HttpError(r.status, r.body);
  return JSON.parse(r.body) as T;
}

async function pages<T>(provider: Provider, email: string, firstUrl: string, itemsKey: string): Promise<{ items: T[]; last: Record<string, unknown> }> {
  const items: T[] = [];
  let url: string | null = firstUrl;
  let last: Record<string, unknown> = {};
  for (let i = 0; url && i < 40; i++) {
    const res: Record<string, unknown> = await call<Record<string, unknown>>(provider, email, 'GET', url);
    last = res;
    items.push(...(((res[itemsKey] as T[]) ?? [])));
    if (provider === 'google') {
      const tok = res.nextPageToken as string | undefined;
      url = tok ? `${firstUrl}${firstUrl.includes('?') ? '&' : '?'}pageToken=${encodeURIComponent(tok)}` : null;
    } else url = (res['@odata.nextLink'] as string) ?? null;
  }
  return { items, last };
}

// ---------------- Agenda ----------------
const calId = (provider: Provider, email: string, remoteId: string) => `${provider === 'google' ? 'gc' : 'mc'}:${email}:${remoteId}`;

async function syncCalendars(acc: SyncAccount): Promise<number> {
  const existing = (await api.list<Calendar & { id: string }>('calendars')).filter((c) => c.remote?.provider === acc.provider && c.remote.account === acc.email);
  let remoteCals: { id: string; name: string; color: string; readOnly: boolean }[];
  if (acc.provider === 'google') {
    const { items } = await pages<{ id: string; summary: string; backgroundColor?: string; accessRole?: string; primary?: boolean }>('google', acc.email, `${G_CAL}/users/me/calendarList?maxResults=250`, 'items');
    remoteCals = items.map((c) => ({ id: c.id, name: c.primary ? `Google · ${acc.email}` : c.summary, color: c.backgroundColor ?? '#4285f4', readOnly: !['owner', 'writer'].includes(c.accessRole ?? '') }));
  } else {
    const { items } = await pages<{ id: string; name: string; hexColor?: string; canEdit?: boolean; isDefaultCalendar?: boolean }>('microsoft', acc.email, `${GRAPH}/me/calendars?$top=100`, 'value');
    remoteCals = items.map((c) => ({ id: c.id, name: c.isDefaultCalendar ? `Outlook · ${acc.email}` : c.name, color: c.hexColor && c.hexColor !== '' ? c.hexColor : '#0078d4', readOnly: c.canEdit === false }));
  }
  let count = 0;
  for (const rc of remoteCals) {
    const id = calId(acc.provider, acc.email, rc.id);
    const prev = existing.find((c) => c.id === id);
    const cal: Calendar = { ...(prev ?? { visible: true }), id, name: rc.name, color: prev?.color ?? rc.color, kind: acc.provider, remote: { provider: acc.provider, account: acc.email, id: rc.id, syncToken: prev?.remote?.syncToken } } as Calendar;
    count += await syncEvents(acc, cal, rc.readOnly);
  }
  // calendários removidos no servidor
  for (const c of existing) if (!remoteCals.some((r) => calId(acc.provider, acc.email, r.id) === c.id)) {
    for (const e of (await api.list<CalEvent & { id: string }>('events')).filter((x) => x.calendarId === c.id)) await api.remove('events', e.id);
    await api.remove('calendars', c.id);
  }
  return count;
}

async function syncEvents(acc: SyncAccount, cal: Calendar, readOnly: boolean): Promise<number> {
  const all = await api.list<CalEvent & { id: string }>('events');
  const local = all.filter((e) => e.calendarId === cal.id);
  const rid = encodeURIComponent(cal.remote!.id);
  let incoming: CalEvent[] = [];
  let removed: string[] = [];
  let full = true;
  if (acc.provider === 'google') {
    const since = new Date(Date.now() - 180 * 86400_000).toISOString();
    const base = `${G_CAL}/calendars/${rid}/events?maxResults=250&showDeleted=true`;
    let res;
    try {
      res = await pages<GEvent>('google', acc.email, cal.remote!.syncToken ? `${base}&syncToken=${encodeURIComponent(cal.remote!.syncToken)}` : `${base}&timeMin=${encodeURIComponent(since)}`, 'items');
      full = !cal.remote!.syncToken;
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 410)) throw e;
      res = await pages<GEvent>('google', acc.email, `${base}&timeMin=${encodeURIComponent(since)}`, 'items');
    }
    removed = res.items.filter((g) => g.status === 'cancelled').map((g) => `g:${cal.id}:${g.id}`);
    incoming = res.items.filter((g) => g.status !== 'cancelled').map((g) => ({ ...googleToEvent(g, cal), readOnly: readOnly || undefined }));
    cal.remote!.syncToken = (res.last.nextSyncToken as string) ?? cal.remote!.syncToken;
  } else {
    const since = new Date(Date.now() - 180 * 86400_000).toISOString();
    const res = await pages<MEvent>('microsoft', acc.email, `${GRAPH}/me/calendars/${rid}/events?$top=200&$filter=${encodeURIComponent(`end/dateTime ge '${since}'`)}`, 'value');
    incoming = res.items.filter((m) => !m.isCancelled).map((m) => ({ ...microsoftToEvent(m, cal), readOnly: readOnly || undefined }));
  }
  const keep = new Set(incoming.map((e) => e.id));
  for (const e of incoming) {
    const prev = local.find((x) => x.id === e.id);
    await api.put('events', prev ? { ...prev, ...e, color: prev.color } : e);
  }
  for (const id of removed) await api.remove('events', id);
  if (full) for (const e of local) if (e.remoteId && !keep.has(e.id)) await api.remove('events', e.id);
  await api.put('calendars', { ...cal, lastSync: new Date().toISOString(), lastError: undefined });
  return incoming.length;
}

async function pushEvent(e: CalEvent) {
  const cal = await api.get<Calendar & { id: string }>('calendars', e.calendarId);
  if (!cal?.remote) return;
  const { provider, account, id } = cal.remote;
  const rid = encodeURIComponent(id);
  if (provider === 'google') {
    const body = eventToGoogle(e);
    const res = e.remoteId
      ? await call<GEvent>('google', account, 'PATCH', `${G_CAL}/calendars/${rid}/events/${encodeURIComponent(e.remoteId)}`, body)
      : await call<GEvent>('google', account, 'POST', `${G_CAL}/calendars/${rid}/events`, body);
    await relinkEvent(e, googleToEvent(res, cal));
  } else {
    const body = eventToMicrosoft(e);
    const res = e.remoteId
      ? await call<MEvent>('microsoft', account, 'PATCH', `${GRAPH}/me/events/${encodeURIComponent(e.remoteId)}`, body)
      : await call<MEvent>('microsoft', account, 'POST', `${GRAPH}/me/calendars/${rid}/events`, body);
    await relinkEvent(e, microsoftToEvent(res, cal));
  }
}

/** Depois de criar no servidor, troca o id local pelo id remoto (mantendo dados locais como a cor). */
async function relinkEvent(local: CalEvent, remote: CalEvent) {
  if (local.id !== remote.id) await api.remove('events', local.id);
  await api.put('events', { ...local, id: remote.id, remoteId: remote.remoteId, etag: remote.etag, uid: remote.uid });
  void refreshCalendarStore();
}

async function deleteRemoteEvent(e: CalEvent) {
  const cal = await api.get<Calendar & { id: string }>('calendars', e.calendarId);
  if (!cal?.remote || !e.remoteId) return;
  const { provider, account, id } = cal.remote;
  const url = provider === 'google' ? `${G_CAL}/calendars/${encodeURIComponent(id)}/events/${encodeURIComponent(e.remoteId)}` : `${GRAPH}/me/events/${encodeURIComponent(e.remoteId)}`;
  try { await call(provider, account, 'DELETE', url); } catch (err) { if (!(err instanceof HttpError && (err.status === 404 || err.status === 410))) throw err; }
}

// ---------------- Tarefas ----------------
interface LocalTask { id: string; kind: 'task'; listId: string; title: string; notes?: string; due?: string | null; done?: boolean; starred?: boolean; order: number; createdAt: string; parentId?: string | null; remoteId?: string; [k: string]: unknown }
interface LocalList { id: string; kind: 'list'; name: string; order: number; remote?: { provider: Provider; account: string; id: string }; [k: string]: unknown }

const listId = (p: Provider, email: string, rid: string) => `${p === 'google' ? 'gl' : 'ml'}:${email}:${rid}`;

async function syncTasks(acc: SyncAccount): Promise<number> {
  const docs = await api.list<(LocalTask | LocalList) & { id: string }>('tasks');
  const lists: { id: string; title: string }[] = acc.provider === 'google'
    ? (await pages<{ id: string; title: string }>('google', acc.email, `${G_TASKS}/users/@me/lists?maxResults=100`, 'items')).items
    : (await pages<{ id: string; displayName: string }>('microsoft', acc.email, `${GRAPH}/me/todo/lists`, 'value')).items.map((l) => ({ id: l.id, title: l.displayName }));
  let n = 0;
  for (const [i, l] of lists.entries()) {
    const lid = listId(acc.provider, acc.email, l.id);
    await api.put('tasks', { id: lid, kind: 'list', name: `${l.title} · ${acc.provider === 'google' ? 'Google' : 'Microsoft'}`, order: 100 + i, remote: { provider: acc.provider, account: acc.email, id: l.id } } as LocalList);
    const remote: RemoteTask[] = acc.provider === 'google'
      ? (await pages<GTask>('google', acc.email, `${G_TASKS}/lists/${encodeURIComponent(l.id)}/tasks?showCompleted=true&showHidden=true&maxResults=100`, 'items')).items.filter((t) => !t.deleted).map(googleTaskIn)
      : (await pages<MTask>('microsoft', acc.email, `${GRAPH}/me/todo/lists/${encodeURIComponent(l.id)}/tasks?$top=100`, 'value')).items.map(microsoftTaskIn);
    const localTasks = docs.filter((d): d is LocalTask => d.kind === 'task' && d.listId === lid);
    const keep = new Set<string>();
    for (const [j, r] of remote.entries()) {
      const id = `${lid}:${r.remoteId}`;
      keep.add(id);
      const prev = localTasks.find((t) => t.id === id);
      const parentId = r.parentRemoteId ? `${lid}:${r.parentRemoteId}` : null;
      await api.put('tasks', { ...(prev ?? { createdAt: new Date().toISOString() }), id, kind: 'task', listId: lid, title: r.title, notes: r.notes, due: r.due, done: r.done, starred: r.starred ?? prev?.starred, parentId, order: prev?.order ?? j, remoteId: r.remoteId } as LocalTask);
      n++;
    }
    for (const t of localTasks) if (t.remoteId && !keep.has(t.id)) await api.remove('tasks', t.id);
  }
  return n;
}

async function pushTask(t: LocalTask) {
  const list = await api.get<LocalList>('tasks', t.listId);
  if (!list?.remote) return;
  const { provider, account, id } = list.remote;
  const base = provider === 'google' ? `${G_TASKS}/lists/${encodeURIComponent(id)}/tasks` : `${GRAPH}/me/todo/lists/${encodeURIComponent(id)}/tasks`;
  const body = provider === 'google' ? googleTaskOut(t) : microsoftTaskOut(t);
  const res = await call<{ id: string }>(provider, account, t.remoteId ? 'PATCH' : 'POST', t.remoteId ? `${base}/${encodeURIComponent(t.remoteId)}` : base, body);
  if (!t.remoteId && res?.id) {
    await api.remove('tasks', t.id);
    await api.put('tasks', { ...t, id: `${t.listId}:${res.id}`, remoteId: res.id });
    void refreshTaskStore();
  }
}

async function deleteRemoteTask(t: LocalTask) {
  const list = await api.get<LocalList>('tasks', t.listId);
  if (!list?.remote || !t.remoteId) return;
  const { provider, account, id } = list.remote;
  const url = provider === 'google' ? `${G_TASKS}/lists/${encodeURIComponent(id)}/tasks/${encodeURIComponent(t.remoteId)}` : `${GRAPH}/me/todo/lists/${encodeURIComponent(id)}/tasks/${encodeURIComponent(t.remoteId)}`;
  try { await call(provider, account, 'DELETE', url); } catch (err) { if (!(err instanceof HttpError && err.status === 404)) throw err; }
}

// ---------------- Contatos ----------------
async function syncContacts(acc: SyncAccount): Promise<number> {
  const remote = acc.provider === 'google'
    ? (await pages<GPerson>('google', acc.email, `${G_PEOPLE}/people/me/connections?personFields=${PERSON_FIELDS}&pageSize=1000`, 'connections')).items.map(googlePersonIn)
    : (await pages<MContact>('microsoft', acc.email, `${GRAPH}/me/contacts?$top=500`, 'value')).items.map(microsoftContactIn);
  const local = await api.list<Contact>('contacts');
  const { changed } = mergeRemoteContacts(local, remote, acc.provider, acc.email);
  for (const c of changed) await api.put('contacts', c);
  return remote.length;
}

async function pushContact(c: Contact, targets: { provider: Provider; email: string }[]) {
  let cur = (await api.get<Contact>('contacts', c.id)) ?? c;
  const wanted = new Map<string, { provider: Provider; email: string }>();
  for (const r of cur.remoteRefs ?? []) wanted.set(`${r.provider}:${r.accountEmail}`, { provider: r.provider, email: r.accountEmail });
  for (const t of targets) wanted.set(`${t.provider}:${t.email}`, t);
  for (const t of wanted.values()) {
    const ref = (cur.remoteRefs ?? []).find((r) => r.provider === t.provider && r.accountEmail === t.email);
    let res: { resourceName?: string; id?: string; etag?: string; ['@odata.etag']?: string };
    if (t.provider === 'google') {
      res = ref
        ? await call('google', t.email, 'PATCH', `${G_PEOPLE}/${ref.resourceName}:updateContact?updatePersonFields=${PERSON_FIELDS}`, googlePersonOut(cur, ref.etag))
        : await call('google', t.email, 'POST', `${G_PEOPLE}/people:createContact`, googlePersonOut(cur));
    } else {
      res = ref
        ? await call('microsoft', t.email, 'PATCH', `${GRAPH}/me/contacts/${encodeURIComponent(ref.resourceName)}`, microsoftContactOut(cur))
        : await call('microsoft', t.email, 'POST', `${GRAPH}/me/contacts`, microsoftContactOut(cur));
    }
    const resourceName = res?.resourceName ?? res?.id ?? ref?.resourceName;
    if (!resourceName) continue;
    const refs = (cur.remoteRefs ?? []).filter((r) => !(r.provider === t.provider && r.accountEmail === t.email));
    cur = { ...cur, remoteRefs: [...refs, { provider: t.provider, accountEmail: t.email, resourceName, etag: res?.etag ?? res?.['@odata.etag'] }] };
  }
  await api.put('contacts', cur);
}

// ---------------- Fila de envio (alterações locais) ----------------
let flushTimer: ReturnType<typeof setTimeout> | undefined;

/** Registra uma alteração local que deve ser enviada ao Google/Microsoft. */
export async function queueRemoteChange(kind: OutboxKind, doc: Record<string, unknown> & { id: string }, targets?: { provider: Provider; email: string }[]) {
  if (!isTauri) return;
  if (kind === 'event' || kind === 'eventDelete') {
    const cal = await api.get<Calendar & { id: string }>('calendars', String(doc.calendarId));
    if (!cal?.remote || doc.readOnly) return;
  }
  if (kind === 'task' || kind === 'taskDelete') {
    const list = await api.get<LocalList>('tasks', String(doc.listId));
    if (!list?.remote) return;
  }
  if (kind === 'contact' && !targets?.length && !((doc as unknown as Contact).remoteRefs?.length)) return;
  const item: OutboxItem = { id: `ob-${kind}-${doc.id}`, kind, doc, targets, tries: 0, createdAt: new Date().toISOString() };
  await api.put('syncOutbox', item);
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flushOutbox(), 1500);
}

export async function flushOutbox(): Promise<number> {
  const items = await api.list<OutboxItem>('syncOutbox').catch(() => []);
  let done = 0;
  for (const it of items.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    try {
      if (it.kind === 'event') await pushEvent(it.doc as unknown as CalEvent);
      else if (it.kind === 'eventDelete') await deleteRemoteEvent(it.doc as unknown as CalEvent);
      else if (it.kind === 'task') await pushTask(it.doc as unknown as LocalTask);
      else if (it.kind === 'taskDelete') await deleteRemoteTask(it.doc as unknown as LocalTask);
      else if (it.kind === 'contact') await pushContact(it.doc as unknown as Contact, it.targets ?? []);
      await api.remove('syncOutbox', it.id);
      done++;
    } catch (e) {
      const tries = it.tries + 1;
      if (tries >= 8) await api.remove('syncOutbox', it.id);
      else await api.put('syncOutbox', { ...it, tries, lastError: String(e) });
    }
  }
  return done;
}

// ---------------- Atualiza as telas abertas ----------------
async function refreshCalendarStore() {
  try { const m = await import('../../views/calendar/calStore'); suppress = true; await m.useCal.getState().load(); } catch { /* tela não carregada */ } finally { suppress = false; snapshotCal(); }
}
async function refreshTaskStore() {
  try {
    const m = await import('../../views/tasks/store');
    suppress = true;
    m.useTasks.setState({ loaded: false });
    await m.useTasks.getState().load();
  } catch { /* tela não carregada */ } finally { suppress = false; snapshotTasks(); }
}

// Observa as telas de Agenda e Tarefas para enviar alterações locais (sem precisar alterar cada tela).
let suppress = false;
let calSnap = new Map<string, string>();
let taskSnap = new Map<string, string>();
function snapshotCal() { void import('../../views/calendar/calStore').then((m) => { calSnap = new Map(m.useCal.getState().events.map((e) => [e.id, JSON.stringify(e)])); }).catch(() => {}); }
function snapshotTasks() { void import('../../views/tasks/store').then((m) => { taskSnap = new Map(m.useTasks.getState().tasks.map((t) => [t.id, JSON.stringify(t)])); }).catch(() => {}); }

async function watchStores() {
  try {
    const cal = await import('../../views/calendar/calStore');
    calSnap = new Map(cal.useCal.getState().events.map((e) => [e.id, JSON.stringify(e)]));
    cal.useCal.subscribe((s, prev) => {
      if (s.events === prev.events) return;
      const next = new Map(s.events.map((e) => [e.id, JSON.stringify(e)]));
      if (!suppress && prev.loaded && s.loaded) {
        for (const e of s.events) if (calSnap.get(e.id) !== next.get(e.id)) void queueRemoteChange('event', e as unknown as Record<string, unknown> & { id: string });
        for (const [id, json] of calSnap) if (!next.has(id)) void queueRemoteChange('eventDelete', JSON.parse(json));
      }
      calSnap = next;
    });
  } catch { /* sem agenda */ }
  try {
    const tasks = await import('../../views/tasks/store');
    taskSnap = new Map(tasks.useTasks.getState().tasks.map((t) => [t.id, JSON.stringify(t)]));
    tasks.useTasks.subscribe((s, prev) => {
      if (s.tasks === prev.tasks) return;
      const next = new Map(s.tasks.map((t) => [t.id, JSON.stringify(t)]));
      if (!suppress && prev.loaded && s.loaded) {
        for (const t of s.tasks) if (taskSnap.get(t.id) !== next.get(t.id)) void queueRemoteChange('task', t as unknown as Record<string, unknown> & { id: string });
        for (const [id, json] of taskSnap) if (!next.has(id)) void queueRemoteChange('taskDelete', JSON.parse(json));
      }
      taskSnap = next;
    });
  } catch { /* sem tarefas */ }
}

// ---------------- Orquestração ----------------
let running: Promise<SyncSummary> | null = null;
export interface SyncSummary { events: number; tasks: number; contacts: number; errors: string[] }

export function syncNow(): Promise<SyncSummary> {
  if (running) return running;
  running = (async () => {
    const summary: SyncSummary = { events: 0, tasks: 0, contacts: 0, errors: [] };
    const cfg = await getConfig();
    await flushOutbox().catch(() => 0);
    for (const acc of cfg.accounts) {
      const step = async (label: string, fn: () => Promise<number>, key: 'events' | 'tasks' | 'contacts') => {
        try { summary[key] += await fn(); } catch (e) { summary.errors.push(`${acc.email} · ${label}: ${e instanceof Error ? e.message : String(e)}`); }
      };
      if (acc.calendar) await step('Agenda', () => syncCalendars(acc), 'events');
      if (acc.tasks) await step('Tarefas', () => syncTasks(acc), 'tasks');
      if (acc.contacts) await step('Contatos', () => syncContacts(acc), 'contacts');
    }
    await saveConfig({ ...cfg, lastSync: new Date().toISOString(), lastError: summary.errors[0] });
    await refreshCalendarStore();
    await refreshTaskStore();
    return summary;
  })().finally(() => { running = null; });
  return running;
}

let started = false;
/** Inicia a sincronização automática: ao abrir o app e a cada 10 minutos. */
export function startRemoteSync() {
  if (started || !isTauri) return;
  started = true;
  void watchStores();
  const tick = async () => {
    const cfg = await getConfig().catch(() => null);
    if (!cfg?.accounts.length) return;
    const r = await syncNow().catch(() => null);
    if (r?.errors.some((e) => e.includes('oauth-required'))) useApp.getState().toast('Reconecte sua conta Google/Microsoft em Configurações → Conexões.', 'error');
  };
  setTimeout(() => void tick(), 8000);
  setInterval(() => void tick(), 10 * 60_000);
}
