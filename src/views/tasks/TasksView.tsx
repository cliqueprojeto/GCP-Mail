import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  Archive, ArchiveRestore, ArrowDown, ArrowUp, Bell, CalendarDays, ChevronDown, ChevronRight, CircleCheck, Columns3, Kanban, ListChecks, ListPlus, Mail,
  MoreVertical, Pin, Plus, Repeat, Search, Star, Table2, Trash2, X, CheckCheck, FolderInput,
} from 'lucide-react';
import '../../i18n/tasks';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { Button, IconButton, Input, Menu, Modal, Segmented, Select, Textarea, Toggle } from '../../ui';
import { startTaskReminders, useTasks, type Task, type TaskList, type TaskStatus } from './store';
import './tasks-view.css';
import { DateTimeField } from '../../ui/DateTimeField';
import { api } from '../../lib/api';
import type { MessageFull } from '../../lib/types';
import { formatFullDate } from '../../lib/format';
import { MessageBody } from '../mail/MessageBody';

type Mode = 'lists' | 'kanban' | 'table';
type Filter = 'all' | 'starred' | 'archived';
/** Filtro de arquivadas: a visão "Arquivadas" mostra só elas; as demais as escondem. */
const archMatch = (x: Task, filter: Filter) => (filter === 'archived' ? !!x.archived : !x.archived);

const LS = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignora */ } };

function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Rótulo relativo da data no estilo Google Tarefas. */
function useDueLabel() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  return (iso: string) => {
    const d = new Date(iso);
    const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(d) - day(new Date())) / 86400_000);
    const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
    const time = hasTime ? ` ${d.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' })}` : '';
    if (diff === 0) return t('tk.today') + time;
    if (diff === 1) return t('tk.tomorrow') + time;
    if (diff === -1) return t('tk.yesterday');
    if (diff < -1 && diff >= -13) return t('tk.daysAgo', { n: -diff });
    if (diff < -13 && diff > -60) return t('tk.weeksAgo', { n: Math.round(-diff / 7) });
    return d.toLocaleDateString(locales[lang], { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) + time;
  };
}

function isOverdue(t: Task) {
  if (!t.due || t.done) return false;
  const d = new Date(t.due);
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  return hasTime ? d.getTime() < Date.now() : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() <= Date.now();
}

function DueChip({ task }: { task: Task }) {
  const label = useDueLabel();
  if (!task.due) return null;
  return (
    <span className={`tv-due ${isOverdue(task) ? 'is-late' : ''}`}>
      <CalendarDays size={12} /> {label(task.due)}
      {task.repeat && <Repeat size={12} />}
      {task.remind && <Bell size={11} />}
    </span>
  );
}

function sortTasks(list: Task[], sort: 'manual' | 'due') {
  return [...list].sort((a, b) => {
    if (sort === 'due') {
      if (a.due && b.due) return a.due.localeCompare(b.due);
      if (a.due) return -1;
      if (b.due) return 1;
    }
    return a.order - b.order;
  });
}

/* ---------------- Cartão de tarefa (Listas e Kanban) ---------------- */
function TaskCard({ task, onOpen, showList, draggable = true }: { task: Task; onOpen: () => void; showList?: string; draggable?: boolean }) {
  const t = useT();
  const st = useTasks();
  const subs = st.tasks.filter((x) => x.parentId === task.id);
  const subsDone = subs.filter((x) => x.done).length;
  const [leaving, setLeaving] = useState(false);
  return (
    <div
      className={`tv-task ${task.done ? 'is-done' : ''} ${leaving ? 'is-leaving' : ''}`}
      draggable={draggable && !task.done}
      onDragStart={(e) => { e.dataTransfer.setData('text/task', task.id); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('is-dragging'); }}
      onDragEnd={(e) => e.currentTarget.classList.remove('is-dragging')}
      data-task={task.id}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
    >
      <button
        className="tv-check"
        aria-label={task.done ? t('tk.reopen') : t('tk.complete')}
        title={task.done ? t('tk.reopen') : t('tk.complete')}
        onClick={(e) => {
          e.stopPropagation();
          if (!task.done) { setLeaving(true); setTimeout(() => void st.toggleDone(task.id, true), 260); } else void st.toggleDone(task.id, false);
        }}
      >
        {task.done ? <CircleCheck size={20} /> : <span className="tv-ring" />}
      </button>
      <div className="tv-task-body">
        <div className="tv-task-title">{task.title || t('tk.untitled')}</div>
        {task.notes && <div className="tv-task-notes">{task.notes}</div>}
        <div className="tv-task-meta">
          <DueChip task={task} />
          {subs.length > 0 && <span className="tv-sub-count"><ListChecks size={12} /> {subsDone}/{subs.length}</span>}
          {task.sourceMessageId && <span className="tv-sub-count"><Mail size={12} /></span>}
          {showList && <span className="tv-list-chip">{showList}</span>}
        </div>
      </div>
      {task.done && (
        <button className="tv-archive" aria-label={task.archived ? t('tk.unarchive') : t('tk.archive')} title={task.archived ? t('tk.unarchive') : t('tk.archive')}
          onClick={(e) => { e.stopPropagation(); void st.setArchived([task.id], !task.archived); }}>
          {task.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
        </button>
      )}
      <button
        className={`tv-star ${task.starred ? 'on' : ''}`}
        aria-label={task.starred ? t('tk.unstar') : t('tk.star')}
        title={task.starred ? t('tk.unstar') : t('tk.star')}
        onClick={(e) => { e.stopPropagation(); void st.update(task.id, { starred: !task.starred }); }}
      >
        <Star size={17} fill={task.starred ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}

/** Linha "Adicionar uma tarefa" que vira campo ao clicar. */
function QuickAdd({ onAdd, autoFocus }: { onAdd: (title: string) => void; autoFocus?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(!!autoFocus);
  const [v, setV] = useState('');
  if (!open) {
    return (
      <button className="tv-add" onClick={() => setOpen(true)}>
        <span className="tv-add-icon"><Plus size={16} /></span> {t('tk.addTask')}
      </button>
    );
  }
  return (
    <form className="tv-add-form" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); setV(''); } }}>
      <span className="tv-ring" />
      <input
        autoFocus
        className="tv-add-input"
        placeholder={t('tk.addPh')}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => { if (!v.trim()) setOpen(false); }}
        onKeyDown={(e) => { if (e.key === 'Escape') { setV(''); setOpen(false); } }}
      />
    </form>
  );
}

/* ---------------- Coluna de lista (modo Listas) ---------------- */
function ListColumn({ list, filter, query, onOpen, autoAdd }: { list: TaskList; filter: Filter; query: string; onOpen: (id: string) => void; autoAdd?: boolean }) {
  const t = useT();
  const st = useTasks();
  const [showDone, setShowDone] = useState(false);
  const [over, setOver] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  const name = list.name || t('tk.defaultList');
  const match = (x: Task) => (!query || `${x.title} ${x.notes ?? ''}`.toLowerCase().includes(query)) && (filter !== 'starred' || x.starred) && archMatch(x, filter);
  const all = st.tasks.filter((x) => x.listId === list.id && !x.parentId && match(x));
  const pending = sortTasks(all.filter((x) => !x.done), list.sort ?? 'manual');
  const done = all.filter((x) => x.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const id = e.dataTransfer.getData('text/task');
    if (!id) return;
    const target = (e.target as HTMLElement).closest('[data-task]') as HTMLElement | null;
    const beforeId = target?.dataset.task && target.dataset.task !== id ? target.dataset.task : null;
    void st.move(id, list.id, beforeId);
  };

  return (
    <section className={`tv-col ${over ? 'is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
      <header className="tv-col-head">
        {rename !== null ? (
          <input className="tv-rename" autoFocus value={rename} onChange={(e) => setRename(e.target.value)}
            onBlur={() => { if (rename.trim()) void st.renameList(list.id, rename.trim()); setRename(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRename(null); }} />
        ) : <h3 onDoubleClick={() => setRename(name)}>{name}</h3>}
        <Menu align="right" width={230} trigger={(o) => <IconButton size="sm" label={t('mail.more')} icon={<MoreVertical size={17} />} onClick={o} />}
          items={[
            { label: t('tk.sortMine'), checked: (list.sort ?? 'manual') === 'manual', onClick: () => void st.updateList(list.id, { sort: 'manual' }) },
            { label: t('tk.sortDate'), checked: list.sort === 'due', onClick: () => void st.updateList(list.id, { sort: 'due' }) },
            { divider: true, label: '' },
            { label: t('tk.renameList'), onClick: () => setRename(name) },
            { label: t('tk.archiveDone'), icon: <Archive size={15} />, onClick: () => void st.setArchived(st.tasks.filter((x) => x.listId === list.id && x.done && !x.archived && !x.parentId).map((x) => x.id), true) },
            { label: t('tk.clearCompleted'), icon: <CheckCheck size={15} />, onClick: () => void st.clearCompleted(list.id) },
            ...(list.id !== 'list-default' ? [{ label: t('tk.deleteList'), icon: <Trash2 size={15} />, danger: true, onClick: () => { if (confirm(t('tk.deleteListConfirm', { s: name }))) void st.deleteList(list.id); } }] : []),
          ]} />
      </header>
      <QuickAdd autoFocus={autoAdd} onAdd={(title) => void st.add({ title, listId: list.id, status: 'todo', starred: filter === 'starred' })} />
      <div className="tv-col-tasks">
        {pending.map((x) => <TaskCard key={x.id} task={x} onOpen={() => onOpen(x.id)} />)}
        {!pending.length && <p className="tv-empty">{done.length ? t('tk.allDone') : t('tk.noTasks')}</p>}
      </div>
      {done.length > 0 && (
        <div className="tv-done">
          <div className="tv-done-head">
            <button className="tv-done-toggle" onClick={() => setShowDone(!showDone)}>
              {showDone ? <ChevronDown size={16} /> : <ChevronRight size={16} />} {t('tk.completed', { n: done.length })}
            </button>
            {filter === 'archived'
              ? <button className="tv-archive-all" onClick={() => void st.setArchived(done.map((x) => x.id), false)}><ArchiveRestore size={14} /> {t('tk.unarchiveAll')}</button>
              : <button className="tv-archive-all" onClick={() => void st.setArchived(done.map((x) => x.id), true)}><Archive size={14} /> {t('tk.archiveDone')}</button>}
          </div>
          {showDone && done.map((x) => <TaskCard key={x.id} task={x} onOpen={() => onOpen(x.id)} draggable={false} />)}
        </div>
      )}
    </section>
  );
}

/* ---------------- Kanban ---------------- */
const STATUSES: TaskStatus[] = ['todo', 'doing', 'done'];

function KanbanBoard({ tasks, onOpen, listName, archivedView }: { tasks: Task[]; onOpen: (id: string) => void; listName: (id: string) => string; archivedView?: boolean }) {
  const t = useT();
  const st = useTasks();
  const [over, setOver] = useState<TaskStatus | null>(null);
  return (
    <div className="tv-board">
      {STATUSES.map((s) => {
        const items = tasks.filter((x) => (x.status ?? (x.done ? 'done' : 'todo')) === s).sort((a, b) => a.order - b.order);
        return (
          <section key={s} className={`tv-col tv-kan tv-kan-${s} ${over === s ? 'is-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault(); setOver(null);
              const id = e.dataTransfer.getData('text/task');
              const task = st.tasks.find((x) => x.id === id);
              if (!task) return;
              const target = (e.target as HTMLElement).closest('[data-task]') as HTMLElement | null;
              void (async () => {
                if ((task.status ?? 'todo') !== s) await st.setStatus(id, s);
                if (target?.dataset.task && target.dataset.task !== id) await st.move(id, task.listId, target.dataset.task);
              })();
            }}>
            <header className="tv-col-head">
              <h3><span className="tv-kan-dot" /> {t(`tk.st.${s}`)}</h3>
              {s === 'done' && items.length > 0 && (archivedView
                ? <button className="tv-archive-all" onClick={() => void st.setArchived(items.map((x) => x.id), false)} title={t('tk.unarchiveAll')}><ArchiveRestore size={14} /> {t('tk.unarchiveAll')}</button>
                : <button className="tv-archive-all" onClick={() => void st.setArchived(items.filter((x) => x.done).map((x) => x.id), true)} title={t('tk.archiveDone')}><Archive size={14} /> {t('tk.archive')}</button>)}
              <span className="tv-count">{items.length}</span>
            </header>
            {s === 'todo' && <QuickAdd onAdd={(title) => void st.add({ title, status: 'todo' })} />}
            <div className="tv-col-tasks">
              {items.map((x) => (
                <div key={x.id} className="tv-kan-card-wrap">
                  <TaskCard task={x} onOpen={() => onOpen(x.id)} showList={listName(x.listId)} draggable />
                </div>
              ))}
              {!items.length && <p className="tv-empty">{t('tk.dropHere')}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Tabela ---------------- */
type Col = 'title' | 'list' | 'status' | 'due' | 'starred' | 'createdAt' | 'notes';

function TaskTable({ tasks, onOpen, listName }: { tasks: Task[]; onOpen: (id: string) => void; listName: (id: string) => string }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const st = useTasks();
  const [sort, setSort] = useState<{ col: Col; dir: 1 | -1 }>({ col: 'due', dir: 1 });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const rows = useMemo(() => {
    const val = (x: Task): string => {
      switch (sort.col) {
        case 'title': return x.title.toLowerCase();
        case 'list': return listName(x.listId).toLowerCase();
        case 'status': return String(STATUSES.indexOf(x.status ?? 'todo'));
        case 'due': return x.due ?? '9999';
        case 'starred': return x.starred ? '0' : '1';
        case 'createdAt': return x.createdAt;
        case 'notes': return (x.notes ?? '').toLowerCase();
      }
    };
    return [...tasks].sort((a, b) => val(a).localeCompare(val(b)) * sort.dir);
  }, [tasks, sort, listName]);
  const head = (col: Col, label: string) => (
    <th onClick={() => setSort({ col, dir: sort.col === col ? (sort.dir === 1 ? -1 : 1) : 1 })} className={sort.col === col ? 'is-sorted' : ''}>
      <span>{label}</span>{sort.col === col && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
    </th>
  );
  const toggleAll = () => setSel(sel.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)));
  return (
    <div className="tv-table-wrap">
      {sel.size > 0 && (
        <div className="tv-bulk">
          <strong>{t('tk.selected', { n: sel.size })}</strong>
          <Button size="sm" icon={<CheckCheck size={15} />} onClick={async () => { for (const id of sel) await st.toggleDone(id, true); setSel(new Set()); }}>{t('tk.completeSel')}</Button>
          <Menu width={220} trigger={(o) => <Button size="sm" icon={<FolderInput size={15} />} onClick={o}>{t('tk.moveTo')}</Button>}
            items={st.lists.map((l) => ({ label: l.name || t('tk.defaultList'), onClick: async () => { for (const id of sel) await st.move(id, l.id); setSel(new Set()); } }))} />
          <Button size="sm" variant="danger" icon={<Trash2 size={15} />} onClick={async () => { const gone = await st.remove([...sel]); setSel(new Set()); useApp.getState().toast(t('tk.deleted', { n: gone.length }), 'info', { label: t('tk.undo'), run: () => void st.restore(gone) }); }}>{t('tk.deleteSel')}</Button>
          <IconButton size="sm" label={t('common.close')} icon={<X size={15} />} onClick={() => setSel(new Set())} />
        </div>
      )}
      <table className="tv-table">
        <thead>
          <tr>
            <th className="tv-th-check"><input type="checkbox" aria-label={t('ph.selectAll')} checked={!!rows.length && sel.size === rows.length} onChange={toggleAll} /></th>
            {head('title', t('tk.col.title'))}
            {head('list', t('tk.col.list'))}
            {head('status', t('tk.status'))}
            {head('due', t('tk.due'))}
            {head('starred', '★')}
            {head('createdAt', t('tk.col.created'))}
            {head('notes', t('tk.col.notes'))}
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} className={`${x.done ? 'is-done' : ''} ${sel.has(x.id) ? 'is-sel' : ''}`}>
              <td className="tv-th-check"><input type="checkbox" aria-label={x.title} checked={sel.has(x.id)} onChange={(e) => { const n = new Set(sel); e.target.checked ? n.add(x.id) : n.delete(x.id); setSel(n); }} /></td>
              <td className="tv-td-title">
                <input className="tv-cell" defaultValue={x.title} key={x.title} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== x.title) void st.update(x.id, { title: v }); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
                <button className="tv-open" onClick={() => onOpen(x.id)} aria-label={t('common.open')} title={t('common.open')}><ChevronRight size={15} /></button>
              </td>
              <td>
                <select className="tv-cell tv-sel" value={x.listId} onChange={(e) => void st.move(x.id, e.target.value)}>
                  {st.lists.map((l) => <option key={l.id} value={l.id}>{l.name || t('tk.defaultList')}</option>)}
                </select>
              </td>
              <td>
                <select className={`tv-cell tv-sel tv-status tv-status-${x.status ?? 'todo'}`} value={x.status ?? 'todo'} onChange={(e) => void st.setStatus(x.id, e.target.value as TaskStatus)}>
                  {STATUSES.map((s) => <option key={s} value={s}>{t(`tk.st.${s}`)}</option>)}
                </select>
              </td>
              <td><div className={`tv-cell tv-dt ${isOverdue(x) ? 'is-late' : ''}`}><DateTimeField compact value={toLocalInput(x.due)} ariaLabel={t('tk.due')} defaultTime="18:00" onChange={(v) => void st.update(x.id, { due: v ? new Date(v).toISOString() : null, notifiedAt: null })} /></div></td>
              <td><button className={`tv-star ${x.starred ? 'on' : ''}`} aria-label={t('tk.star')} onClick={() => void st.update(x.id, { starred: !x.starred })}><Star size={16} fill={x.starred ? 'currentColor' : 'none'} /></button></td>
              <td className="muted tv-nowrap">{new Date(x.createdAt).toLocaleDateString(locales[lang], { day: '2-digit', month: 'short' })}</td>
              <td className="tv-td-notes"><input className="tv-cell" defaultValue={x.notes ?? ''} key={x.notes ?? ''} onBlur={(e) => { if ((e.target.value || '') !== (x.notes ?? '')) void st.update(x.id, { notes: e.target.value }); }} /></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={8} className="tv-empty">{t('tk.noTasks')}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- Painel de detalhes ---------------- */
/** E-mail que originou a tarefa, renderizado como no leitor (ao vivo ou pela cópia guardada). */
function SourceMail({ task }: { task: Task }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [live, setLive] = useState<MessageFull | null>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let alive = true;
    setLive(null);
    void api.message(task.sourceMessageId!).then((m) => { if (alive) setLive(m); }).catch(() => {});
    return () => { alive = false; };
  }, [task.sourceMessageId]);
  const html = live?.html ?? (live?.text ? undefined : task.sourceHtml);
  const text = live?.text;
  const from = live ? (live.from.name ? `${live.from.name} <${live.from.email}>` : live.from.email) : task.sourceFrom;
  const date = live?.date ?? task.sourceDate;
  return (
    <section className="tv-source">
      <button type="button" className="tv-source-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Mail size={16} /><strong className="grow ellipsis">{live?.subject ?? task.sourceSubject ?? t('mail.noSubject')}</strong>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {open && (
        <>
          <div className="tv-source-meta">
            {from && <span>{t('exp.from')}: {from}</span>}
            {date && <span>{formatFullDate(date, lang)}</span>}
          </div>
          {html || text
            ? <div className="tv-source-body"><MessageBody html={html} text={text} fromEmail={live?.from.email ?? ''} accountId={live?.accountId} /></div>
            : <p className="muted tv-source-empty">{t('tk.sourceUnavailable')}</p>}
          <Button size="sm" icon={<Mail size={15} />} onClick={() => { const s = useApp.getState(); s.setMailbox({ scope: 'all', role: 'all' }, true); s.select(task.sourceMessageId!); }}>{t('tk.openMail')}</Button>
        </>
      )}
    </section>
  );
}

function TaskDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  const st = useTasks();
  const task = st.tasks.find((x) => x.id === id);
  const [sub, setSub] = useState('');
  const [scope, setScope] = useState<'one' | 'series'>('one');
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement)?.closest('input, textarea')) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  if (!task) return null;
  const series = st.seriesOf(task.id);
  const isSeries = !!task.repeat || series.length > 1;
  const pendingInSeries = series.filter((x) => !x.done).length;
  // "Toda a série": título, detalhes, repetição, lembrete, estrela e lista valem para as ocorrências pendentes
  const upd = (p: Partial<Task>) => (isSeries && scope === 'series' ? st.updateSeries(task.id, p) : st.update(task.id, p));
  const removeOne = async () => { const gone = await st.remove([task.id]); onClose(); useApp.getState().toast(t('tk.deleted', { n: gone.length }), 'info', { label: t('tk.undo'), run: () => void st.restore(gone) }); };
  const removeSeries = async () => { const gone = await st.removeSeries(task.id); onClose(); useApp.getState().toast(t('tk.deleted', { n: gone.length }), 'info', { label: t('tk.undo'), run: () => void st.restore(gone) }); };
  const subs = st.tasks.filter((x) => x.parentId === task.id).sort((a, b) => a.order - b.order);
  const quick = (days: number, hour = 9) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); void st.update(task.id, { due: d.toISOString(), notifiedAt: null }); };
  const repeatVal = task.repeat?.freq ?? 'none';
  return (
    <aside className="tv-drawer" role="dialog" aria-label={task.title}>
      <header className="tv-drawer-head">
        <button className="tv-check" onClick={() => void st.toggleDone(task.id)} aria-label={task.done ? t('tk.reopen') : t('tk.complete')}>
          {task.done ? <CircleCheck size={22} /> : <span className="tv-ring" />}
        </button>
        <input className="tv-drawer-title" value={task.title} placeholder={t('tk.untitled')} onChange={(e) => void upd({ title: e.target.value })} />
        <button className={`tv-star ${task.starred ? 'on' : ''}`} onClick={() => void upd({ starred: !task.starred })} aria-label={t('tk.star')}><Star size={19} fill={task.starred ? 'currentColor' : 'none'} /></button>
        <IconButton label={t('common.close')} icon={<X size={18} />} onClick={onClose} />
      </header>
      <div className="tv-drawer-body">
        {isSeries && (
          <div className="tv-series">
            <span className="tv-series-label"><Repeat size={14} /> {t('tk.seriesInfo', { n: series.length })}</span>
            <Segmented size="sm" value={scope} onChange={setScope} options={[{ value: 'one', label: t('tk.editOne') }, { value: 'series', label: t('tk.editSeries') }]} />
            {scope === 'series' && <span className="muted tv-series-hint">{t('tk.seriesHint', { n: pendingInSeries })}</span>}
          </div>
        )}
        <Textarea label={t('tk.notes')} value={task.notes ?? ''} rows={task.sourceMessageId ? 2 : 4} onChange={(e) => void upd({ notes: e.target.value })} />
        {task.sourceMessageId && <SourceMail task={task} />}
        <div className="grid-2">
          <Select label={t('tk.col.list')} value={task.listId} onChange={(v) => void (isSeries && scope === 'series' ? st.updateSeries(task.id, { listId: v }) : st.move(task.id, v))} options={st.lists.map((l) => ({ value: l.id, label: l.name || t('tk.defaultList') }))} />
          <Select label={t('tk.status')} value={task.status ?? 'todo'} onChange={(v) => void st.setStatus(task.id, v as TaskStatus)} options={STATUSES.map((s) => ({ value: s, label: t(`tk.st.${s}`) }))} />
        </div>
        <div className="field">
          <span className="field-label">{t('tk.date')}</span>
          <div className="row wrap">
            <Button size="sm" onClick={() => quick(0, 18)}>{t('tk.today')}</Button>
            <Button size="sm" onClick={() => quick(1)}>{t('tk.tomorrow')}</Button>
            <Button size="sm" onClick={() => quick(((8 - new Date().getDay()) % 7) || 7)}>{t('tk.nextWeek')}</Button>
            {task.due && <Button size="sm" variant="ghost" onClick={() => void st.update(task.id, { due: null, remind: false })}>{t('tk.clearDate')}</Button>}
          </div>
          <DateTimeField value={toLocalInput(task.due)} ariaLabel={t('tk.due')} defaultTime="18:00" onChange={(v) => void st.update(task.id, { due: v ? new Date(v).toISOString() : null, notifiedAt: null })} />
        </div>
        <div className="grid-2">
          <Select label={t('tk.repeat')} value={repeatVal} onChange={(v) => void upd({ repeat: v === 'none' ? null : { freq: v as 'daily', interval: task.repeat?.interval ?? 1 } })}
            options={(['none', 'daily', 'weekly', 'monthly', 'yearly'] as const).map((r) => ({ value: r, label: t(`tk.rep.${r}`) }))} />
          {task.repeat && <Input label={t('tk.rep.every')} type="number" min={1} max={365} value={task.repeat.interval} onChange={(e) => void upd({ repeat: { ...task.repeat!, interval: Math.max(1, Number(e.target.value) || 1) } })} />}
        </div>
        <Toggle checked={!!task.remind} onChange={(v) => void upd({ remind: v, notifiedAt: null })} label={t('tk.remind')} />
        <div className="field">
          <span className="field-label">{t('tk.subtasks')}</span>
          {subs.map((x) => (
            <div key={x.id} className={`tv-subrow ${x.done ? 'is-done' : ''}`}>
              <button className="tv-check" onClick={() => void st.toggleDone(x.id)} aria-label={t('tk.complete')}>{x.done ? <CircleCheck size={18} /> : <span className="tv-ring sm" />}</button>
              <input className="tv-cell" value={x.title} onChange={(e) => void st.update(x.id, { title: e.target.value })} />
              <IconButton size="sm" label={t('tk.delete')} icon={<X size={14} />} onClick={() => void st.remove([x.id])} />
            </div>
          ))}
          <form className="tv-subrow" onSubmit={(e) => { e.preventDefault(); if (sub.trim()) { void st.add({ title: sub.trim(), parentId: task.id, listId: task.listId, status: 'todo' }); setSub(''); } }}>
            <span className="tv-add-icon"><Plus size={15} /></span>
            <input className="tv-cell" placeholder={t('tk.subPh')} value={sub} onChange={(e) => setSub(e.target.value)} />
          </form>
        </div>
      </div>
      <footer className="tv-drawer-foot">
        <span className="muted tv-nowrap">{t('tk.col.created')}: {new Date(task.createdAt).toLocaleString()}</span>
        {isSeries ? (
          <Menu align="right" width={260} trigger={(o) => <Button variant="ghost" className="danger-text" icon={<Trash2 size={16} />} onClick={o}>{t('tk.delete')}</Button>}
            items={[
              { label: t('tk.deleteOne'), icon: <Trash2 size={15} />, onClick: () => void removeOne() },
              { label: t('tk.deleteSeries', { n: series.length }), icon: <Repeat size={15} />, danger: true, onClick: () => { if (confirm(t('tk.deleteSeriesConfirm', { n: series.length }))) void removeSeries(); } },
              ...(task.repeat ? [{ divider: true, label: '' }, { label: t('tk.stopRepeat'), icon: <X size={15} />, onClick: () => void st.updateSeries(task.id, { repeat: null }) }] : []),
            ]} />
        ) : (
          <Button variant="ghost" className="danger-text" icon={<Trash2 size={16} />} onClick={() => void removeOne()}>{t('tk.delete')}</Button>
        )}
      </footer>
    </aside>
  );
}

/* ---------------- Tela principal ---------------- */
export default function TasksView() {
  const t = useT();
  const st = useTasks();
  const [defMode, setDefMode] = useState<Mode | 'last'>(() => LS('gcp-tasks-default', 'last') as Mode | 'last');
  const [mode, setMode] = useState<Mode>(() => (defMode !== 'last' ? defMode : (LS('gcp-tasks-mode', 'lists') as Mode)));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [listsOpen, setListsOpen] = useState(true);
  const [newList, setNewList] = useState<string | null>(null);
  const [autoAddList, setAutoAddList] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => { void st.load(); startTaskReminders(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => save('gcp-tasks-mode', mode), [mode]);

  const listName = (id: string) => { const l = st.lists.find((x) => x.id === id); return l ? l.name || t('tk.defaultList') : ''; };
  const visibleLists = st.lists.filter((l) => !l.hidden);
  const q = query.trim().toLowerCase();
  const flat = st.tasks.filter((x) => !x.parentId && visibleLists.some((l) => l.id === x.listId) && (filter !== 'starred' || x.starred) && archMatch(x, filter) && (!q || `${x.title} ${x.notes ?? ''}`.toLowerCase().includes(q)));
  const archivedCount = st.tasks.filter((x) => x.archived && !x.parentId).length;
  const pendingCount = (id: string) => st.tasks.filter((x) => x.listId === id && !x.done && !x.parentId).length;
  const starredCount = st.tasks.filter((x) => x.starred && !x.done && !x.parentId).length;
  const allCount = st.tasks.filter((x) => !x.done && !x.parentId).length;

  const create = () => {
    const target = visibleLists[0] ?? st.lists[0];
    if (!target) return;
    if (mode !== 'lists') setMode('lists');
    setAutoAddList(target.id);
    setTimeout(() => setAutoAddList(null), 400);
    boardRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
  };

  return (
    <div className={`tv ${openId ? 'has-drawer' : ''}`}>
      <aside className="tv-side">
        <button className="tv-create" onClick={create}><Plus size={22} /> {t('tk.create')}</button>
        <nav className="tv-nav">
          <button className={`tv-nav-item ${filter === 'all' ? 'is-active' : ''}`} onClick={() => setFilter('all')}><CircleCheck size={18} /> <span>{t('tk.allTasks')}</span><em>{allCount}</em></button>
          <button className={`tv-nav-item ${filter === 'starred' ? 'is-active' : ''}`} onClick={() => setFilter('starred')}><Star size={18} /> <span>{t('tk.starred')}</span><em>{starredCount}</em></button>
          <button className={`tv-nav-item ${filter === 'archived' ? 'is-active' : ''}`} onClick={() => setFilter('archived')}><Archive size={18} /> <span>{t('tk.archived')}</span><em>{archivedCount}</em></button>
        </nav>
        <button className="tv-section" onClick={() => setListsOpen(!listsOpen)} aria-expanded={listsOpen}>
          <span>{t('tk.lists')}</span>{listsOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        {listsOpen && (
          <div className="tv-lists">
            {st.lists.map((l) => (
              <label key={l.id} className="tv-list-item">
                <input type="checkbox" checked={!l.hidden} onChange={(e) => void st.updateList(l.id, { hidden: !e.target.checked })} />
                <span className="tv-list-name">{l.name || t('tk.defaultList')}</span>
                <em>{pendingCount(l.id) || ''}</em>
              </label>
            ))}
          </div>
        )}
        <button className="tv-nav-item tv-newlist" onClick={() => setNewList('')}><ListPlus size={18} /> <span>{t('tk.createList')}</span></button>
        <p className="tv-note">{t('tk.syncNote')}</p>
      </aside>

      <main className="tv-main">
        <header className="tv-head">
          <h1><ListChecks size={22} /> {t('tk.title')}</h1>
          <div className="tv-search">
            <Search size={16} />
            <input placeholder={t('tk.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && <button aria-label="Limpar" onClick={() => setQuery('')}><X size={14} /></button>}
          </div>
          <Segmented value={mode} onChange={setMode} options={[
            { value: 'lists', label: t('tk.view.lists'), icon: <Columns3 size={15} /> },
            { value: 'kanban', label: t('tk.view.kanban'), icon: <Kanban size={15} /> },
            { value: 'table', label: t('tk.view.table'), icon: <Table2 size={15} /> },
          ]} />
          <Menu align="right" width={240} trigger={(o) => <IconButton size="sm" label={t('tk.defaultView')} icon={<Pin size={16} />} onClick={o} className={defMode !== 'last' ? 'is-active' : ''} />}
            items={[
              ...(['lists', 'kanban', 'table'] as Mode[]).map((m) => ({ label: `${t('tk.openIn')} ${t(`tk.view.${m}`)}`, checked: defMode === m, onClick: () => { setDefMode(m); save('gcp-tasks-default', m); setMode(m); } })),
              { divider: true, label: '' },
              { label: t('tk.view.last'), checked: defMode === 'last', onClick: () => { setDefMode('last'); save('gcp-tasks-default', 'last'); } },
            ]} />
        </header>

        {mode === 'lists' && (
          <div className="tv-board" ref={boardRef}>
            {visibleLists.map((l) => <ListColumn key={l.id} list={l} filter={filter} query={q} onOpen={setOpenId} autoAdd={autoAddList === l.id} />)}
            <button className="tv-col tv-col-new" onClick={() => setNewList('')}><ListPlus size={22} /> {t('tk.createList')}</button>
          </div>
        )}
        {mode === 'kanban' && <KanbanBoard tasks={flat} onOpen={setOpenId} listName={listName} archivedView={filter === 'archived'} />}
        {mode === 'table' && <TaskTable tasks={flat} onOpen={setOpenId} listName={listName} />}
      </main>

      {openId && <TaskDrawer id={openId} onClose={() => setOpenId(null)} />}

      <Modal open={newList !== null} onClose={() => setNewList(null)} title={t('tk.createList')} icon={<ListPlus size={20} />} width={420}
        footer={<><Button onClick={() => setNewList(null)}>{t('common.cancel')}</Button><Button variant="primary" disabled={!newList?.trim()} onClick={async () => { await st.addList(newList!.trim()); setNewList(null); }}>{t('common.create')}</Button></>}>
        <Input autoFocus label={t('tk.listName')} value={newList ?? ''} onChange={(e) => setNewList(e.target.value)} onKeyDown={async (e) => { if (e.key === 'Enter' && newList?.trim()) { await st.addList(newList.trim()); setNewList(null); } }} />
      </Modal>
    </div>
  );
}
