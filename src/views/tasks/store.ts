import { create } from 'zustand';
import { api, isTauri } from '../../lib/api';
import type { MessageSummary } from '../../lib/types';
import { useApp } from '../../store/app';
import { translate } from '../../i18n';

export interface TaskList { id: string; kind: 'list'; name: string; order: number; hidden?: boolean; sort?: 'manual' | 'due'; color?: string; remote?: unknown }
export type TaskStatus = 'todo' | 'doing' | 'done';
export interface TaskRepeat { freq: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval: number }
export interface Task {
  id: string;
  kind: 'task';
  listId: string;
  title: string;
  notes?: string;
  due?: string | null; // ISO com data e hora
  remind?: boolean;
  notifiedAt?: string | null;
  starred?: boolean;
  done?: boolean;
  doneAt?: string | null;
  /** Concluída e guardada fora das listas (só limpa a visão; dá para desarquivar) */
  archived?: boolean;
  status?: TaskStatus;
  repeat?: TaskRepeat | null;
  /** Mesma série de tarefas repetidas (id da primeira ocorrência) */
  seriesId?: string;
  remoteId?: string;
  parentId?: string | null;
  order: number;
  createdAt: string;
  sourceMessageId?: string;
  /** Cópia do e-mail de origem (HTML), para mostrar formatado nos detalhes mesmo se a mensagem sair do aparelho */
  sourceHtml?: string;
  sourceFrom?: string;
  sourceDate?: string;
  sourceSubject?: string;
}

const DEFAULT_LIST: TaskList = { id: 'list-default', kind: 'list', name: '', order: 0 };
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

interface State {
  loaded: boolean;
  lists: TaskList[];
  tasks: Task[];
  listId: string;
  load: () => Promise<void>;
  setList: (id: string) => void;
  addList: (name: string) => Promise<TaskList>;
  renameList: (id: string, name: string) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  add: (p: Partial<Task> & { title: string }) => Promise<Task>;
  update: (id: string, p: Partial<Task>) => Promise<void>;
  remove: (ids: string[]) => Promise<Task[]>;
  restore: (tasks: Task[]) => Promise<void>;
  reorder: (listId: string, orderedIds: string[]) => Promise<void>;
  /** Conclui/reabre respeitando repetição (cria a próxima ocorrência) */
  toggleDone: (id: string, done?: boolean) => Promise<void>;
  setStatus: (id: string, status: TaskStatus) => Promise<void>;
  /** Move para outra lista e/ou posição */
  move: (id: string, listId: string, beforeId?: string | null) => Promise<void>;
  updateList: (id: string, p: Partial<TaskList>) => Promise<void>;
  clearCompleted: (listId: string) => Promise<Task[]>;
  setArchived: (ids: string[], archived: boolean) => Promise<void>;
  /** Ocorrências da mesma série (inclui a própria tarefa) */
  seriesOf: (id: string) => Task[];
  /** Aplica a alteração às ocorrências pendentes da série (título, detalhes, repetição, lembrete, estrela, lista) */
  updateSeries: (id: string, p: Partial<Task>) => Promise<void>;
  /** Exclui a série inteira (ocorrências pendentes e concluídas) */
  removeSeries: (id: string) => Promise<Task[]>;
}

export function nextDue(due: string, r: TaskRepeat): string {
  const d = new Date(due);
  const n = Math.max(1, r.interval || 1);
  if (r.freq === 'daily') d.setDate(d.getDate() + n);
  else if (r.freq === 'weekly') d.setDate(d.getDate() + 7 * n);
  else if (r.freq === 'monthly') d.setMonth(d.getMonth() + n);
  else d.setFullYear(d.getFullYear() + n);
  return d.toISOString();
}

export const useTasks = create<State>((set, get) => ({
  loaded: false,
  lists: [],
  tasks: [],
  listId: DEFAULT_LIST.id,
  load: async () => {
    if (get().loaded) return;
    const docs = (await api.list<{ id: string; kind?: string }>('tasks').catch(() => [])) as unknown as (Task | TaskList)[];
    let lists = (docs.filter((d) => d.kind === 'list') as TaskList[]).sort((a, b) => a.order - b.order);
    if (!lists.length) { lists = [DEFAULT_LIST]; await api.put('tasks', DEFAULT_LIST).catch(() => {}); }
    // Migração: status derivado de done para documentos antigos
    const known = new Set(lists.map((l) => l.id));
    const orphans: Task[] = [];
    const tasks = (docs.filter((d) => d.kind === 'task') as Task[]).map((t) => {
      const x = { ...t, status: t.done ? 'done' as const : (t.status && t.status !== 'done' ? t.status : 'todo' as const) };
      // Recupera tarefas salvas sem lista (criadas a partir de e-mails em versões anteriores)
      if (!x.listId || !known.has(x.listId)) { x.listId = lists[0].id; orphans.push(x); }
      return x;
    });
    if (orphans.length) void Promise.all(orphans.map((t) => api.put('tasks', t))).catch(() => {});
    set({ loaded: true, lists, tasks, listId: lists.some((l) => l.id === get().listId) ? get().listId : lists[0].id });
  },
  setList: (listId) => set({ listId }),
  addList: async (name) => {
    const l: TaskList = { id: newId('list'), kind: 'list', name, order: get().lists.length };
    await api.put('tasks', l);
    set({ lists: [...get().lists, l], listId: l.id });
    return l;
  },
  renameList: async (id, name) => {
    const lists = get().lists.map((l) => (l.id === id ? { ...l, name } : l));
    const l = lists.find((x) => x.id === id);
    if (l) await api.put('tasks', l);
    set({ lists });
  },
  deleteList: async (id) => {
    if (id === DEFAULT_LIST.id) return;
    const gone = get().tasks.filter((t) => t.listId === id);
    await Promise.all([api.remove('tasks', id), ...gone.map((t) => api.remove('tasks', t.id))]);
    set({ lists: get().lists.filter((l) => l.id !== id), tasks: get().tasks.filter((t) => t.listId !== id), listId: DEFAULT_LIST.id });
  },
  add: async (p) => {
    const wanted = p.listId ?? get().listId;
    const listId = get().lists.some((l) => l.id === wanted) ? wanted : (get().lists[0]?.id ?? DEFAULT_LIST.id);
    const siblings = get().tasks.filter((t) => t.listId === listId && (t.parentId ?? null) === (p.parentId ?? null));
    // listId vem por último: um `listId: undefined` em `p` não pode apagar a lista escolhida
    const task: Task = { kind: 'task', order: siblings.length ? Math.min(...siblings.map((s) => s.order)) - 1 : 0, createdAt: new Date().toISOString(), ...p, listId, id: newId('task') };
    await api.put('tasks', task);
    set({ tasks: [...get().tasks, task] });
    return task;
  },
  update: async (id, p) => {
    const patch = { ...p };
    if (patch.done !== undefined && patch.status === undefined) patch.status = patch.done ? 'done' : 'todo';
    if (patch.status !== undefined && patch.done === undefined) { patch.done = patch.status === 'done'; patch.doneAt = patch.done ? new Date().toISOString() : null; }
    const tasks = get().tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
    const t = tasks.find((x) => x.id === id);
    if (t) await api.put('tasks', t);
    set({ tasks });
  },
  remove: async (ids) => {
    const all = new Set(ids);
    // inclui subtarefas
    for (const t of get().tasks) if (t.parentId && all.has(t.parentId)) all.add(t.id);
    const gone = get().tasks.filter((t) => all.has(t.id));
    await Promise.all(gone.map((t) => api.remove('tasks', t.id)));
    set({ tasks: get().tasks.filter((t) => !all.has(t.id)) });
    return gone;
  },
  restore: async (tasks) => {
    await Promise.all(tasks.map((t) => api.put('tasks', t)));
    set({ tasks: [...get().tasks.filter((t) => !tasks.some((x) => x.id === t.id)), ...tasks] });
  },
  reorder: async (listId, orderedIds) => {
    const pos = new Map(orderedIds.map((id, i) => [id, i]));
    const tasks = get().tasks.map((t) => (t.listId === listId && pos.has(t.id) ? { ...t, order: pos.get(t.id)! } : t));
    set({ tasks });
    await Promise.all(tasks.filter((t) => pos.has(t.id)).map((t) => api.put('tasks', t)));
  },
  toggleDone: async (id, done) => {
    const st = get();
    const t = st.tasks.find((x) => x.id === id);
    if (!t) return;
    const value = done ?? !t.done;
    await st.update(id, { done: value, status: value ? 'done' : 'todo', doneAt: value ? new Date().toISOString() : null });
    if (value && t.repeat && t.due) {
      const seriesId = t.seriesId ?? t.id;
      if (!t.seriesId) await st.update(id, { seriesId });
      await st.add({ title: t.title, notes: t.notes, listId: t.listId, due: nextDue(t.due, t.repeat), repeat: t.repeat, remind: t.remind, starred: t.starred, status: 'todo', seriesId });
    }
  },
  setStatus: async (id, status) => {
    const st = get();
    const t = st.tasks.find((x) => x.id === id);
    if (!t) return;
    if (status === 'done' && !t.done) { await st.toggleDone(id, true); return; }
    await st.update(id, { status, done: status === 'done' });
  },
  move: async (id, listId, beforeId) => {
    const st = get();
    const t = st.tasks.find((x) => x.id === id);
    if (!t) return;
    const siblings = st.tasks.filter((x) => x.listId === listId && !x.parentId && x.id !== id).sort((a, b) => a.order - b.order);
    const idx = beforeId ? siblings.findIndex((x) => x.id === beforeId) : siblings.length;
    siblings.splice(idx < 0 ? siblings.length : idx, 0, { ...t, listId });
    const ids = siblings.map((x) => x.id);
    if (t.listId !== listId) {
      // subtarefas acompanham a tarefa
      for (const sub of st.tasks.filter((x) => x.parentId === id)) await st.update(sub.id, { listId });
      await st.update(id, { listId });
    }
    await get().reorder(listId, ids);
  },
  updateList: async (id, p) => {
    const lists = get().lists.map((l) => (l.id === id ? { ...l, ...p } : l));
    const l = lists.find((x) => x.id === id);
    if (l) await api.put('tasks', l);
    set({ lists });
  },
  seriesOf: (id) => {
    const all = get().tasks;
    const t = all.find((x) => x.id === id);
    if (!t) return [];
    const sid = t.seriesId ?? (all.some((x) => x.seriesId === t.id) ? t.id : undefined);
    if (sid) return all.filter((x) => x.id === sid || x.seriesId === sid);
    // séries antigas (antes do identificador): mesmo título, lista e frequência
    if (!t.repeat) return [t];
    return all.filter((x) => !x.parentId && x.title === t.title && x.listId === t.listId && (x.repeat?.freq ?? null) === t.repeat!.freq);
  },
  updateSeries: async (id, p) => {
    const st = get();
    const series = st.seriesOf(id);
    const sid = series.find((x) => x.seriesId)?.seriesId ?? series[0]?.id ?? id;
    const { due: _due, done: _done, status: _status, doneAt: _doneAt, ...shared } = p;
    for (const x of series) {
      if (x.id === id) await st.update(x.id, { ...p, seriesId: sid });
      else if (!x.done) await st.update(x.id, { ...shared, seriesId: sid });
      else if (shared.title !== undefined) await st.update(x.id, { title: shared.title, seriesId: sid });
    }
  },
  removeSeries: async (id) => get().remove(get().seriesOf(id).map((x) => x.id)),
  setArchived: async (ids, archived) => { for (const id of ids) await get().update(id, { archived }); },
  clearCompleted: async (listId) => get().remove(get().tasks.filter((t) => t.listId === listId && t.done && !t.parentId).map((t) => t.id)),
}));



const tr = (k: string, v?: Record<string, string | number>) => translate(useApp.getState().lang, k, v);

/** Cria uma tarefa a partir de um e-mail (assunto como título, remetente e trecho nos detalhes). */
export async function createTaskFromMessage(m: MessageSummary, listId?: string, quiet = false): Promise<Task> {
  await useTasks.getState().load();
  // cópia do e-mail formatado (até ~400 KB) para os detalhes da tarefa
  let sourceHtml: string | undefined;
  try {
    const full = await api.message(m.id);
    const h = full.html && full.html.trim() ? full.html : full.text ? `<pre style="white-space:pre-wrap;font:inherit">${full.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>` : '';
    if (h && h.length <= 400_000) sourceHtml = h;
  } catch { /* sem corpo disponível: mostra ao vivo quando abrir */ }
  const task = await useTasks.getState().add({
    listId,
    title: m.subject || '(sem assunto)',
    notes: `${m.from.name ? `${m.from.name} ` : ''}<${m.from.email}>\n${m.snippet ?? ''}`.trim(),
    sourceMessageId: m.id,
    sourceSubject: m.subject,
    sourceHtml,
    sourceFrom: m.from.name ? `${m.from.name} <${m.from.email}>` : m.from.email,
    sourceDate: m.date,
  });
  if (!quiet) useApp.getState().toast(tr('tk.created', { s: task.title }), 'success', { label: tr('common.open'), run: () => { useTasks.getState().setList(task.listId); useApp.getState().go('tasks'); } });
  return task;
}

async function notify(title: string, body: string) {
  try {
    if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (ok) n.sendNotification({ title, body });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch { /* sem notificações */ }
}

let remindersStarted = false;
/** Verifica a cada 30 s os prazos com lembrete e avisa uma única vez (toast + notificação do sistema). */
export function startTaskReminders() {
  if (remindersStarted) return;
  remindersStarted = true;
  const tick = async () => {
    await useTasks.getState().load();
    const now = Date.now();
    for (const t of useTasks.getState().tasks) {
      if (t.done || !t.remind || !t.due || t.notifiedAt) continue;
      const at = new Date(t.due).getTime();
      if (at <= now && now - at < 12 * 3600_000) {
        await useTasks.getState().update(t.id, { notifiedAt: new Date().toISOString() });
        const msg = tr('tk.reminder', { s: t.title });
        useApp.getState().toast(msg, 'info');
        void notify('GCP-Mail', msg);
      }
    }
  };
  void tick();
  setInterval(() => void tick(), 30_000);
}
