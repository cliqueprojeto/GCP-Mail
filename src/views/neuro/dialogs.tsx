import { useMemo, useState } from 'react';
import { Layers, Link2 } from 'lucide-react';
import { useT } from '../../i18n';
import type { MessageSummary } from '../../lib/types';
import { useApp } from '../../store/app';
import { Button, Input, Modal, Segmented, Select, Toggle } from '../../ui';
import { EDGE_TYPES, NODE_COLORS, useNeuro, type EdgeType, type GroupBy, type NGroup } from './store';

export interface LinkRequest {
  nodeIds: string[]; // nós já no mapa
  msgs?: MessageSummary[]; // mensagens da busca (entram no mapa antes de ligar)
}

export function LinkDialog({ req, onClose, onDone }: { req: LinkRequest; onClose: () => void; onDone: (edgeIds: string[]) => void }) {
  const t = useT();
  const nodes = useNeuro((s) => s.nodes);
  const groups = useNeuro((s) => s.groups);
  const pool = useNeuro((s) => s.pool);
  const total = req.nodeIds.length + (req.msgs?.length ?? 0);
  const [mode, setMode] = useState<'chain' | 'all' | 'hub'>(total >= 2 ? 'chain' : 'hub');
  const [hub, setHub] = useState<string>('__new');
  const [topic, setTopic] = useState('');
  const [type, setType] = useState<EdgeType>('related');
  const [label, setLabel] = useState('');
  const [weight, setWeight] = useState(2);
  const [directed, setDirected] = useState(false);
  const [busy, setBusy] = useState(false);

  const hubOptions = useMemo(() => [
    { value: '__new', label: t('neuro.newTopicHub') },
    ...nodes.filter((n) => !req.nodeIds.includes(n.id)).map((n) => ({
      value: n.id,
      label: n.kind === 'group' ? `▣ ${groups.find((g) => g.id === n.ref)?.name ?? ''}` : n.kind === 'topic' ? `● ${n.label}` : `✉ ${pool.get(n.ref)?.subject ?? n.snap?.subject ?? ''}`,
    })),
  ], [nodes, groups, pool, req.nodeIds, t]);

  const run = async () => {
    setBusy(true);
    const st = useNeuro.getState();
    let ids = [...req.nodeIds];
    if (req.msgs?.length) {
      const added = await st.addMails(req.msgs);
      const byRef = new Map(useNeuro.getState().nodes.filter((n) => n.kind === 'mail').map((n) => [n.ref, n.id]));
      ids = [...ids, ...req.msgs.map((m) => byRef.get(m.id)!).filter(Boolean)];
      void added;
    }
    ids = [...new Set(ids)];
    const pairs: [string, string][] = [];
    if (mode === 'chain') for (let i = 0; i < ids.length - 1; i++) pairs.push([ids[i], ids[i + 1]]);
    else if (mode === 'all') for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.push([ids[i], ids[j]]);
    else {
      let hubId = hub;
      if (hub === '__new') {
        const c = useNeuro.getState().nodes.filter((n) => ids.includes(n.id));
        const at = c.length ? { x: c.reduce((s, n) => s + n.x, 0) / c.length, y: c.reduce((s, n) => s + n.y, 0) / c.length } : undefined;
        hubId = (await st.addTopic(topic.trim() || t('neuro.topic'), at)).id;
      }
      for (const id of ids) pairs.push([id, hubId]);
    }
    const created = await useNeuro.getState().link(pairs, { type, label: label.trim(), weight, directed });
    useApp.getState().toast(t('neuro.created', { n: created.length }), 'success');
    setBusy(false);
    onDone(created.map((e) => e.id));
  };

  const valid = mode === 'hub' ? total >= 1 && (hub !== '__new' || topic.trim().length > 0) : total >= 2;

  return (
    <Modal open onClose={onClose} title={t('neuro.linkSelected')} subtitle={t('neuro.selected', { n: total })} icon={<Link2 size={20} />} width={520}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" loading={busy} disabled={!valid} onClick={() => void run()}>{t('neuro.linkSelected')}</Button></>}>
      <div className="col nm-form">
        <span className="field-label">{t('neuro.linkMode')}</span>
        <div className="nm-modes">
          {(['chain', 'all', 'hub'] as const).map((m) => (
            <button key={m} type="button" className={`nm-mode ${mode === m ? 'is-on' : ''}`} onClick={() => setMode(m)} disabled={m !== 'hub' && total < 2}>
              <ModeIcon mode={m} />
              <span>{t(`neuro.mode.${m}`)}</span>
            </button>
          ))}
        </div>
        {mode === 'hub' && (
          <div className="col">
            <Select label={t('neuro.hubNode')} value={hub} onChange={setHub} options={hubOptions} />
            {hub === '__new' && <Input label={t('neuro.topicName')} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Festival de Inverno" autoFocus />}
          </div>
        )}
        <Select label={t('neuro.synapseType')} value={type} onChange={setType} options={EDGE_TYPES.map((x) => ({ value: x, label: t(`neuro.type.${x}`) }))} />
        <Input label={t('neuro.synapseLabel')} value={label} onChange={(e) => setLabel(e.target.value)} />
        <div className="field">
          <label className="field-label">{t('neuro.weight')} · {weight}</label>
          <input type="range" min={1} max={5} value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
        </div>
        <Toggle checked={directed} onChange={setDirected} label={t('neuro.directed')} />
      </div>
    </Modal>
  );
}

function ModeIcon({ mode }: { mode: 'chain' | 'all' | 'hub' }) {
  const c = 'currentColor';
  return (
    <svg width="44" height="28" viewBox="0 0 44 28" aria-hidden>
      {mode === 'chain' && <><path d="M7 14H37" stroke={c} strokeWidth="2" /><circle cx="7" cy="14" r="4" fill={c} /><circle cx="22" cy="14" r="4" fill={c} /><circle cx="37" cy="14" r="4" fill={c} /></>}
      {mode === 'all' && <><path d="M8 22L22 6L36 22Z" stroke={c} strokeWidth="2" fill="none" /><circle cx="8" cy="22" r="4" fill={c} /><circle cx="22" cy="6" r="4" fill={c} /><circle cx="36" cy="22" r="4" fill={c} /></>}
      {mode === 'hub' && <><path d="M22 14L6 5M22 14L6 23M22 14L38 5M22 14L38 23" stroke={c} strokeWidth="2" /><circle cx="22" cy="14" r="6" fill={c} /><circle cx="6" cy="5" r="3" fill={c} /><circle cx="6" cy="23" r="3" fill={c} /><circle cx="38" cy="5" r="3" fill={c} /><circle cx="38" cy="23" r="3" fill={c} /></>}
    </svg>
  );
}

/** Sugere o critério de agrupamento mais específico comum às mensagens. */
function suggest(msgs: MessageSummary[]): { by: GroupBy; value: string; name: string } {
  if (msgs.length > 1 && msgs.every((m) => m.threadId === msgs[0].threadId)) return { by: 'thread', value: msgs[0].threadId, name: msgs[0].subject.replace(/^(re|res|fwd?|enc|rv|tr):\s*/i, '') };
  if (msgs.length > 1 && msgs.every((m) => m.from.email === msgs[0].from.email)) return { by: 'sender', value: msgs[0].from.email, name: msgs[0].from.name || msgs[0].from.email };
  const dom = (m: MessageSummary) => m.from.email.split('@')[1] ?? '';
  if (msgs.length > 1 && msgs.every((m) => dom(m) === dom(msgs[0]))) return { by: 'domain', value: dom(msgs[0]), name: dom(msgs[0]) };
  return { by: 'manual', value: '', name: msgs[0]?.subject.slice(0, 30) ?? '' };
}

export interface GroupRequest {
  msgs: MessageSummary[]; // mensagens de referência
  absorb?: string[]; // nós do mapa que serão substituídos pelo grupo
  edit?: NGroup;
}

export function GroupDialog({ req, onClose }: { req: GroupRequest; onClose: () => void }) {
  const t = useT();
  const accounts = useApp((s) => s.accounts);
  const tags = useApp((s) => s.tags);
  const init = req.edit ? { by: req.edit.rule.by, value: req.edit.rule.value, name: req.edit.name } : suggest(req.msgs);
  const [by, setBy] = useState<GroupBy>(init.by);
  const [value, setValue] = useState(init.value);
  const [name, setName] = useState(init.name);
  const [color, setColor] = useState(req.edit?.color ?? NODE_COLORS[0]);
  const [busy, setBusy] = useState(false);
  const first = req.msgs[0];

  const pick = (b: GroupBy) => {
    setBy(b);
    if (!first) return;
    const v = b === 'thread' ? first.threadId : b === 'sender' ? first.from.email : b === 'domain' ? first.from.email.split('@')[1] ?? '' : b === 'account' ? first.accountId : b === 'tag' ? first.tags[0] ?? tags[0]?.id ?? '' : b === 'subject' ? first.subject.replace(/^(re|res|fwd?|enc|rv|tr):\s*/i, '').slice(0, 40) : '';
    setValue(v);
    if (b === 'sender') setName(first.from.name || first.from.email);
    else if (b === 'domain') setName(v);
    else if (b === 'account') setName(accounts.find((a) => a.id === v)?.email ?? v);
    else if (b === 'tag') setName(tags.find((x) => x.id === v)?.name ?? v);
  };

  const run = async () => {
    setBusy(true);
    const rule = { by, value, ids: by === 'manual' ? (req.edit?.rule.ids ?? req.msgs.map((m) => m.id)) : undefined };
    if (req.edit) await useNeuro.getState().updateGroup(req.edit.id, { name: name.trim() || t('neuro.group'), rule, color });
    else await useNeuro.getState().addGroup({ name: name.trim() || t('neuro.group'), rule, color }, req.absorb ?? []);
    setBusy(false);
    onClose();
  };

  const byOptions: GroupBy[] = ['manual', 'thread', 'sender', 'domain', 'subject', 'tag', 'account'];
  return (
    <Modal open onClose={onClose} title={req.edit ? t('neuro.group.editTitle') : t('neuro.group.title')} subtitle={t('neuro.group.dynamic')} icon={<Layers size={20} />} width={520}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" loading={busy} disabled={by !== 'manual' && !value.trim()} onClick={() => void run()}>{req.edit ? t('common.save') : t('neuro.groupSelected')}</Button></>}>
      <div className="col nm-form">
        <Input label={t('neuro.group.name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <Select label={t('neuro.group.by')} value={by} onChange={pick} options={byOptions.map((b) => ({ value: b, label: t(`neuro.by.${b}`) }))} />
        {by === 'account' ? (
          <Select label={t('neuro.group.value')} value={value} onChange={setValue} options={accounts.map((a) => ({ value: a.id, label: a.email }))} />
        ) : by === 'tag' ? (
          <Select label={t('neuro.group.value')} value={value} onChange={setValue} options={tags.map((x) => ({ value: x.id, label: x.name }))} />
        ) : by !== 'manual' && by !== 'thread' ? (
          <Input label={t('neuro.group.value')} value={value} onChange={(e) => setValue(e.target.value)} />
        ) : null}
        <div className="field">
          <span className="field-label">{t('neuro.color')}</span>
          <Segmented value={color} onChange={setColor} size="sm" options={NODE_COLORS.map((c) => ({ value: c, label: '', icon: <span className="nm-swatch" style={{ background: c }} />, title: c }))} />
        </div>
      </div>
    </Modal>
  );
}

export function PromptDialog({ title, label, initial = '', onClose, onSubmit }: { title: string; label: string; initial?: string; onClose: () => void; onSubmit: (v: string) => void }) {
  const t = useT();
  const [v, setV] = useState(initial);
  return (
    <Modal open onClose={onClose} title={title} width={420}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!v.trim()} onClick={() => { onSubmit(v.trim()); onClose(); }}>{t('common.save')}</Button></>}>
      <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSubmit(v.trim()); onClose(); } }}>
        <Input label={label} value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      </form>
    </Modal>
  );
}
