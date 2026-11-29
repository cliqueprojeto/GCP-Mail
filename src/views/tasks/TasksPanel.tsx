import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp, Bell, CalendarClock, Check, ChevronDown, ChevronRight, CircleCheck, GripVertical, ListChecks, Mail, MoreVertical, Pencil, Plus,
  Star, Trash2, X,
} from 'lucide-react';
import '../../i18n/tasks';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { Button, IconButton, Input, Menu, Modal, Select, Textarea, Toggle } from '../../ui';
import { useContextMenu } from '../../ui/ContextMenu';
import { startTaskReminders, useTasks, type Task } from './store';
import './tasks.css';
import { DateTimeField } from '../../ui/DateTimeField';

export { createTaskFromMessage, startTaskReminders } from './store';

type Sort = 'manual' | 'due' | 'starred';

function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Painel compacto de tarefas rápidas (estilo Google Tarefas). */
export function TasksPanel({ onClose }: { onClose?: () => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const st = useTasks();
  const ctx = useContextMenu();
  const [title, setTitle] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [sort, setSort] = useState<Sort>(() => { try { return (localStorage.getItem('gcp-tasks-sort') as Sort) || 'manual'; } catch { return 'manual'; } });
  const [starredOnly, setStarredOnly] = useState(false);
  const [listPrompt, setListPrompt] = useState<null | { mode: 'new' | 'rename'; value: string }>(null);
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const dragId = useRef<string | null>(null);

  useEffect(() => { void st.load(); startTaskReminders(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { try { localStorage.setItem('gcp-tasks-sort', sort); } catch { /* ignora */ } }, [sort]);

  const listName = (id: string, name: string) => (id === 'list-default' && !name ? t('tk.defaultList') : name);
  const inList = st.tasks.filter((x) => x.listId === st.listId);
  const pending = useMemo(() => {
    let list = inList.filter((x) => !x.parentId && (!x.done || leaving.has(x.id)));
    if (starredOnly) list = list.filter((x) => x.starred);
    const byOrder = (a: Task, b: Task) => a.order - b.order;
    if (sort === 'due') return [...list].sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || byOrder(a, b));
    if (sort === 'starred') return [...list].sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || byOrder(a, b));
    return [...list].sort(byOrder);
  }, [inList, starredOnly, sort, leaving]);
  const done = inList.filter((x) => !x.parentId && x.done && !leaving.has(x.id)).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  const subsOf = (id: string) => st.tasks.filter((x) => x.parentId === id).sort((a, b) => a.order - b.order);

  const add = async () => {
    const v = title.trim();
    if (!v) return;
    setTitle('');
    await st.add({ title: v });
  };

  const complete = (task: Task, value = true) => {
    if (value) {
      setLeaving((s) => new Set(s).add(task.id));
      void st.update(task.id, { done: true, doneAt: new Date().toISOString() });
      setTimeout(() => setLeaving((s) => { const n = new Set(s); n.delete(task.id); return n; }), 650);
      useApp.getState().toast(`${t('tk.done')}: ${task.title}`, 'success', { label: t('tk.undo'), run: () => void st.update(task.id, { done: false, doneAt: null }) });
    } else void st.update(task.id, { done: false, doneAt: null });
  };

  const remove = async (task: Task) => {
    const gone = await st.remove([task.id]);
    if (open === task.id) setOpen(null);
    useApp.getState().toast(t('tk.delete'), 'info', { label: t('tk.undo'), run: () => void st.restore(gone) });
  };

  const fmtDue = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const sameDay = d.toDateString() === today.toDateString();
    const tm = new Date(today); tm.setDate(today.getDate() + 1);
    const time = d.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return `${t('tk.today')} ${time}`;
    if (d.toDateString() === tm.toDateString()) return `${t('tk.tomorrow')} ${time}`;
    return d.toLocaleString(locales[lang], { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const onDrop = (targetId: string) => {
    const from = dragId.current;
    dragId.current = null;
    if (!from || from === targetId || sort !== 'manual') return;
    const ids = pending.map((x) => x.id).filter((id) => id !== from);
    ids.splice(ids.indexOf(targetId), 0, from);
    void st.reorder(st.listId, ids);
  };

  const rowItems = (task: Task) => [
    { label: task.done ? t('tk.reopen') : t('tk.complete'), icon: <CircleCheck size={15} />, onClick: () => complete(task, !task.done) },
    { label: task.starred ? t('tk.unstar') : t('tk.star'), icon: <Star size={15} />, onClick: () => void st.update(task.id, { starred: !task.starred }) },
    { label: t('tk.addSub'), icon: <Plus size={15} />, onClick: () => setOpen(task.id) },
    ...(task.sourceMessageId ? [{ label: t('tk.openMail'), icon: <Mail size={15} />, onClick: () => openSource(task) }] : []),
    { divider: true },
    { label: t('tk.delete'), icon: <Trash2 size={15} />, danger: true, shortcut: 'Del', onClick: () => void remove(task) },
  ];

  const openSource = (task: Task) => {
    if (!task.sourceMessageId) return;
    const app = useApp.getState();
    app.setMailbox({ scope: 'all', role: 'all' }, true);
    app.select(task.sourceMessageId);
  };

  const row = (task: Task) => {
    const overdue = !task.done && task.due && new Date(task.due).getTime() < Date.now();
    const subs = subsOf(task.id);
    const isOpen = open === task.id;
    return (
      <li key={task.id} className={`tk-item ${task.done ? 'is-done' : ''} ${leaving.has(task.id) ? 'is-leaving' : ''} ${isOpen ? 'is-open' : ''}`}
        draggable={sort === 'manual' && !task.done && !isOpen}
        onDragStart={() => { dragId.current = task.id; }}
        onDragOver={(e) => { if (dragId.current) e.preventDefault(); }}
        onDrop={() => onDrop(task.id)}
        onContextMenu={(e) => ctx.open(e, rowItems(task))}>
        <div className="tk-row">
          {sort === 'manual' && !task.done && <span className="tk-grip" aria-hidden><GripVertical size={14} /></span>}
          <button className={`tk-check ${task.done || leaving.has(task.id) ? 'on' : ''}`} aria-label={task.done ? t('tk.reopen') : t('tk.complete')} onClick={() => complete(task, !task.done)}>
            <Check size={13} />
          </button>
          <button className="tk-main" onClick={() => setOpen(isOpen ? null : task.id)}>
            <span className="tk-title">{task.title}</span>
            {task.notes && !isOpen && <span className="tk-notes ellipsis">{task.notes}</span>}
            <span className="tk-meta">
              {task.due && <span className={`tk-due ${overdue ? 'is-late' : ''}`}><CalendarClock size={12} /> {overdue ? `${t('tk.overdue')} · ` : ''}{fmtDue(task.due)}{task.remind && <Bell size={11} />}</span>}
              {task.sourceMessageId && <span className="tk-src"><Mail size={12} /> {task.sourceSubject?.slice(0, 32)}</span>}
              {subs.length > 0 && <span className="tk-subcount"><ListChecks size={12} /> {subs.filter((s) => s.done).length}/{subs.length}</span>}
            </span>
          </button>
          <button className={`tk-star ${task.starred ? 'on' : ''}`} aria-label={task.starred ? t('tk.unstar') : t('tk.star')} onClick={() => void st.update(task.id, { starred: !task.starred })}>
            <Star size={15} fill={task.starred ? 'currentColor' : 'none'} />
          </button>
        </div>
        {isOpen && <TaskDetails task={task} subs={subs} onOpenMail={() => openSource(task)} onDelete={() => void remove(task)} />}
      </li>
    );
  };

  return (
    <aside className="tk" aria-label={t('tk.title')}>
      <header className="tk-head">
        <span className="tk-head-icon"><CircleCheck size={18} /></span>
        <strong className="grow">{t('tk.title')}</strong>
        <Menu align="right" width={230} trigger={(o) => <IconButton size="sm" label={t('tk.sort')} icon={<ArrowDownUp size={16} />} onClick={o} />} items={[
          ...(['manual', 'due', 'starred'] as Sort[]).map((s) => ({ label: t(`tk.sort.${s}`), checked: sort === s, onClick: () => setSort(s) })),
          { divider: true, label: '' },
          { label: t('tk.starredOnly'), icon: <Star size={15} />, checked: starredOnly, onClick: () => setStarredOnly(!starredOnly) },
        ]} />
        {onClose && <IconButton size="sm" label={t('common.close')} icon={<X size={16} />} onClick={onClose} />}
      </header>
      <div className="tk-lists">
        <Select value={st.listId} onChange={(v) => st.setList(v)} options={st.lists.map((l) => ({ value: l.id, label: listName(l.id, l.name) }))} />
        <Menu align="right" width={210} trigger={(o) => <IconButton size="sm" label={t('tk.newList')} icon={<MoreVertical size={16} />} onClick={o} />} items={[
          { label: t('tk.newList'), icon: <Plus size={15} />, onClick: () => setListPrompt({ mode: 'new', value: '' }) },
          { label: t('tk.renameList'), icon: <Pencil size={15} />, onClick: () => { const l = st.lists.find((x) => x.id === st.listId); setListPrompt({ mode: 'rename', value: l ? listName(l.id, l.name) : '' }); } },
          ...(st.listId !== 'list-default' ? [{ divider: true, label: '' }, { label: t('tk.deleteList'), icon: <Trash2 size={15} />, danger: true, onClick: () => void st.deleteList(st.listId) }] : []),
        ]} />
      </div>
      <form className="tk-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <span className="tk-add-icon"><Plus size={16} /></span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('tk.addPh')} aria-label={t('tk.add')} />
      </form>
      <div className="tk-scroll">
        {!pending.length && !done.length && <p className="tk-empty muted">{t('tk.empty')}</p>}
        <ul className="tk-list">{pending.map(row)}</ul>
        {done.length > 0 && (
          <div className="tk-done">
            <button className="tk-done-toggle" onClick={() => setShowDone(!showDone)}>
              {showDone ? <ChevronDown size={15} /> : <ChevronRight size={15} />} {t('tk.completed', { n: done.length })}
            </button>
            {showDone && (
              <>
                <ul className="tk-list">{done.map(row)}</ul>
                <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={async () => { const gone = await st.remove(done.map((d) => d.id)); useApp.getState().toast(t('tk.clearCompleted'), 'info', { label: t('tk.undo'), run: () => void st.restore(gone) }); }}>{t('tk.clearCompleted')}</Button>
              </>
            )}
          </div>
        )}
      </div>
      <p className="tk-note muted">{t('tk.note')}</p>
      {ctx.element}
      {listPrompt && (
        <Modal open onClose={() => setListPrompt(null)} width={400} icon={<ListChecks size={20} />} title={listPrompt.mode === 'new' ? t('tk.newList') : t('tk.renameList')}
          footer={<><Button onClick={() => setListPrompt(null)}>{t('common.cancel')}</Button><Button variant="primary" disabled={!listPrompt.value.trim()} onClick={() => { const v = listPrompt.value.trim(); if (listPrompt.mode === 'new') void st.addList(v); else void st.renameList(st.listId, v); setListPrompt(null); }}>{t('common.save')}</Button></>}>
          <Input label={t('tk.listName')} value={listPrompt.value} autoFocus onChange={(e) => setListPrompt({ ...listPrompt, value: e.target.value })} />
        </Modal>
      )}
    </aside>
  );
}

function TaskDetails({ task, subs, onOpenMail, onDelete }: { task: Task; subs: Task[]; onOpenMail: () => void; onDelete: () => void }) {
  const t = useT();
  const st = useTasks();
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? '');
  const [sub, setSub] = useState('');
  const setDue = (d: Date | null) => void st.update(task.id, { due: d ? d.toISOString() : null, notifiedAt: null, remind: d ? (task.remind ?? true) : false });
  const quick = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(days === 0 ? Math.max(d.getHours() + 1, 9) : 9, 0, 0, 0); setDue(d); };
  return (
    <div className="tk-details">
      <Input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() && title !== task.title && void st.update(task.id, { title: title.trim() })} aria-label={t('tk.title')} />
      <Textarea value={notes} placeholder={t('tk.notes')} rows={3} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (task.notes ?? '') && void st.update(task.id, { notes })} />
      <div className="tk-due-row">
        <span className="field-label"><CalendarClock size={14} /> {t('tk.due')}</span>
        <div className="row wrap">
          <button className="tk-chip" onClick={() => quick(0)}>{t('tk.today')}</button>
          <button className="tk-chip" onClick={() => quick(1)}>{t('tk.tomorrow')}</button>
          <button className="tk-chip" onClick={() => quick(7)}>{t('tk.nextWeek')}</button>
          {task.due && <button className="tk-chip" onClick={() => setDue(null)}>{t('tk.noDue')}</button>}
        </div>
        <DateTimeField value={toLocalInput(task.due)} ariaLabel={t('tk.due')} defaultTime="18:00" onChange={(v) => setDue(v ? new Date(v) : null)} />
        {task.due && <Toggle checked={!!task.remind} onChange={(v) => void st.update(task.id, { remind: v, notifiedAt: null })} label={<><Bell size={14} /> {t('tk.remind')}</>} />}
      </div>
      <div className="tk-subs">
        {subs.map((s) => (
          <div key={s.id} className={`tk-sub ${s.done ? 'is-done' : ''}`}>
            <button className={`tk-check sm ${s.done ? 'on' : ''}`} aria-label={s.done ? t('tk.reopen') : t('tk.complete')} onClick={() => void st.update(s.id, { done: !s.done, doneAt: s.done ? null : new Date().toISOString() })}><Check size={11} /></button>
            <span className="grow tk-title">{s.title}</span>
            <IconButton size="sm" label={t('tk.delete')} icon={<X size={14} />} onClick={() => void st.remove([s.id])} />
          </div>
        ))}
        <form className="tk-sub-add" onSubmit={(e) => { e.preventDefault(); const v = sub.trim(); if (v) { setSub(''); void st.add({ title: v, parentId: task.id, listId: task.listId }); } }}>
          <Plus size={14} />
          <input className="input" value={sub} onChange={(e) => setSub(e.target.value)} placeholder={t('tk.subPh')} aria-label={t('tk.addSub')} />
        </form>
      </div>
      <div className="row wrap">
        {task.sourceMessageId && <Button size="sm" icon={<Mail size={14} />} onClick={onOpenMail}>{t('tk.openMail')}</Button>}
        <span className="grow" />
        <Button size="sm" variant="ghost" className="danger-text" icon={<Trash2 size={14} />} onClick={onDelete}>{t('tk.delete')}</Button>
      </div>
    </div>
  );
}
