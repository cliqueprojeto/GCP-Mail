// "Criar tarefa" a partir de e-mails: pergunta em qual lista salvar (ou cria uma nova) e leva até ela.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Check, ListChecks, ListPlus, Mail } from 'lucide-react';
import '../../i18n/tasks';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import type { MessageSummary } from '../../lib/types';
import { Button, Input, Modal } from '../../ui';
import { createTaskFromMessage, useTasks } from './store';
import './tasks-view.css';

const useTaskPick = create<{ msgs: MessageSummary[] | null }>(() => ({ msgs: null }));
const LAST = 'gcp-task-last-list';

/** Abre a escolha de lista para transformar os e-mails em tarefas. */
export function askTaskList(msgs: MessageSummary[]) {
  if (msgs.length) useTaskPick.setState({ msgs });
}

export function TaskListPicker() {
  const t = useT();
  const msgs = useTaskPick((s) => s.msgs);
  const { lists, tasks, load, addList } = useTasks();
  const [sel, setSel] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!msgs) return;
    void load().then(() => {
      const ls = useTasks.getState().lists;
      let last = '';
      try { last = localStorage.getItem(LAST) ?? ''; } catch { /* sem armazenamento */ }
      setSel(ls.some((l) => l.id === last) ? last : (ls[0]?.id ?? ''));
    });
    setNewName('');
  }, [msgs, load]);
  if (!msgs) return null;
  const close = () => useTaskPick.setState({ msgs: null });
  const save = async () => {
    setBusy(true);
    try {
      let listId = sel;
      if (newName.trim()) listId = (await addList(newName.trim())).id;
      for (const m of msgs) await createTaskFromMessage(m, listId, true);
      try { localStorage.setItem(LAST, listId); } catch { /* ignora */ }
      const list = useTasks.getState().lists.find((l) => l.id === listId);
      const name = list?.name || t('tk.defaultList');
      close();
      useApp.getState().toast(t('tk.addedTo', { n: msgs.length, l: name }), 'success', {
        label: t('common.open'),
        run: () => { useTasks.getState().setList(listId); useApp.getState().go('tasks'); },
      });
    } finally { setBusy(false); }
  };
  const count = (id: string) => tasks.filter((x) => x.listId === id && !x.done && !x.parentId).length;
  return (
    <Modal open onClose={close} width={460} icon={<ListChecks size={20} />} title={t('tk.pickTitle', { n: msgs.length })} subtitle={t('tk.pickSub')}
      footer={<>
        <Button onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" icon={<Check size={16} />} loading={busy} disabled={!sel && !newName.trim()} onClick={() => void save()}>{t('tk.pickSave')}</Button>
      </>}>
      <div className="tkp">
        <div className="tkp-msgs">
          {msgs.slice(0, 3).map((m) => <div key={m.id} className="tkp-msg"><Mail size={14} /><span className="ellipsis">{m.subject || '(sem assunto)'}</span></div>)}
          {msgs.length > 3 && <small className="muted">+{msgs.length - 3}</small>}
        </div>
        <div className="tkp-lists" role="radiogroup">
          {lists.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={sel === l.id && !newName.trim()} className={`tkp-list ${sel === l.id && !newName.trim() ? 'is-on' : ''}`} onClick={() => { setSel(l.id); setNewName(''); }}>
              <span className="tkp-dot" style={{ background: l.color ?? 'var(--accent)' }} />
              <span className="grow ellipsis">{l.name || t('tk.defaultList')}</span>
              <small className="muted">{count(l.id)}</small>
              {sel === l.id && !newName.trim() && <Check size={16} className="accent-text" />}
            </button>
          ))}
        </div>
        <Input icon={<ListPlus size={16} />} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('tk.pickNew')}
          onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} />
      </div>
    </Modal>
  );
}
