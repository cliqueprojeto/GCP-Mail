// Busca de Tarefas e Modelos para colocar no mapa do Neuro Mails e criar sinapses com e-mails.
import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, LayoutTemplate, ListChecks, Plus, Search, Square } from 'lucide-react';
import { api } from '../../lib/api';
import type { EmailTemplate } from '../../lib/types';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { Button, Input } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { useNeuro } from './store';

export interface RefItem { ref: string; label: string; sub?: string; icon: string; color: string }

export async function loadTaskItems(): Promise<RefItem[]> {
  const m = await import('../tasks/store');
  await m.useTasks.getState().load();
  const { tasks, lists } = m.useTasks.getState();
  return tasks.filter((x) => !x.parentId).map((x) => ({
    ref: x.id, label: x.title, icon: x.status === 'done' ? 'circle-check' : 'circle',
    sub: [lists.find((l) => l.id === x.listId)?.name, x.due ? new Date(x.due).toLocaleDateString() : ''].filter(Boolean).join(' · '),
    color: x.status === 'done' ? '#64748b' : '#16a34a',
  }));
}

export async function loadTemplateItems(): Promise<RefItem[]> {
  const mine = await api.list<EmailTemplate>('templates').catch(() => []);
  const { PRESETS } = await import('../../lib/blocks/presets');
  return [
    ...mine.map((x) => ({ ref: `tpl:${x.id}`, label: x.name, sub: String(x.category ?? ''), icon: String(x.icon ?? 'layout-template'), color: String(x.color ?? '#c026d3') })),
    ...PRESETS.map((p) => ({ ref: `preset:${p.id}`, label: p.name, sub: p.description, icon: p.icon ?? 'layout-template', color: p.color ?? '#7c3aed' })),
  ];
}

export function RefSearch({ kind, onAdded }: { kind: 'task' | 'template'; onAdded: (ids: string[]) => void }) {
  const t = useT();
  const refresh = useApp((s) => s.refreshTick);
  const nodes = useNeuro((s) => s.nodes);
  const [items, setItems] = useState<RefItem[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  useEffect(() => { setSel([]); void (kind === 'task' ? loadTaskItems() : loadTemplateItems()).then(setItems).catch(() => setItems([])); }, [kind, refresh]);
  const onMap = useMemo(() => new Set(nodes.filter((n) => n.kind === kind).map((n) => n.ref)), [nodes, kind]);
  const list = items.filter((x) => !q || `${x.label} ${x.sub ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const add = async () => {
    const chosen = items.filter((x) => sel.includes(x.ref));
    const added = await useNeuro.getState().addRef(kind, chosen.map((x) => ({ ref: x.ref, label: x.label })));
    setSel([]);
    onAdded(added.map((n) => n.id));
  };
  return (
    <div className="nm-search nm-refsearch">
      <Input icon={<Search size={16} />} value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === 'task' ? t('neuro.searchTasks') : t('neuro.searchTemplates')} />
      <div className="nm-ref-meta muted">{t('neuro.results', { n: list.length })}{sel.length > 0 && ` · ${t('neuro.selectedN', { n: sel.length })}`}</div>
      <div className="nm-ref-list">
        {list.map((x) => {
          const on = sel.includes(x.ref);
          return (
            <button key={x.ref} type="button" className={`nm-ref-row ${on ? 'is-sel' : ''}`} onClick={() => setSel(on ? sel.filter((r) => r !== x.ref) : [...sel, x.ref])}>
              {on ? <CheckSquare size={16} className="accent-text" /> : <Square size={16} className="muted" />}
              <span className="nm-ref-icon" style={{ ['--kind' as string]: x.color }}><LIcon name={x.icon} size={16} /></span>
              <span className="nm-ref-text"><strong>{x.label}</strong>{x.sub && <small>{x.sub}</small>}</span>
              {onMap.has(x.ref) && <span className="badge">{t('neuro.onMap')}</span>}
            </button>
          );
        })}
        {!list.length && <p className="muted nm-ref-empty">{kind === 'task' ? <ListChecks size={18} /> : <LayoutTemplate size={18} />} {t('neuro.nothingFound')}</p>}
      </div>
      <div className="nm-ref-foot">
        <Button variant="primary" icon={<Plus size={16} />} disabled={!sel.length} onClick={() => void add()}>{t('neuro.addToMap')}</Button>
      </div>
    </div>
  );
}
