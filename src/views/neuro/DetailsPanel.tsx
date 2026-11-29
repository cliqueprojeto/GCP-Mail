import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ExternalLink, Layers, Link2, Maximize2, Minimize2, Paperclip, Pencil, Pin, PinOff, Plus, Reply, Trash2, Ungroup, X } from 'lucide-react';
import { useT, locales } from '../../i18n';
import { api } from '../../lib/api';
import { KIND_LABELS, mailKind } from '../../lib/mailIcons';
import type { EmailTemplate, MessageSummary } from '../../lib/types';
import { useApp } from '../../store/app';
import { Avatar, Button, Input, Select, Toggle } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { ensureContrast } from '../../theme/color';
import { canvasControls, edgeColor, usePalette } from './Canvas';
import { EDGE_TYPES, groupMembers, useNeuro, type NNode } from './store';

interface Props {
  onOpenMail: (msgId: string) => void;
  onLinkSelected: () => void;
  onGroupSelected: () => void;
  onEditGroup: (groupId: string) => void;
  onRename: (nodeId: string) => void;
}

export function DetailsPanel(p: Props) {
  const t = useT();
  const selected = useNeuro((s) => s.selected);
  const selectedEdge = useNeuro((s) => s.selectedEdge);
  const nodes = useNeuro((s) => s.nodes);

  if (selectedEdge) return <EdgeDetails id={selectedEdge} />;
  if (selected.length > 1) return <MultiDetails {...p} />;
  if (selected.length === 1) {
    const id = selected[0];
    if (id.startsWith('v:')) return <MailDetails msgId={id.split(':').slice(2).join(':')} virtualOf={id.split(':')[1]} {...p} />;
    const n = nodes.find((x) => x.id === id);
    if (!n) return null;
    if (n.kind === 'group') return <GroupDetails node={n} {...p} />;
    if (n.kind === 'topic') return <TopicDetails node={n} {...p} />;
    if (n.kind === 'task' || n.kind === 'template') return <RefDetails node={n} />;
    return <MailDetails msgId={n.ref} node={n} {...p} />;
  }
  return (
    <div className="nm-details-empty muted">
      <LIcon name="mouse-pointer-click" size={28} />
      <p>{t('neuro.nothingSelected')}</p>
    </div>
  );
}

function Fmt({ iso }: { iso: string }) {
  const lang = useApp((s) => s.lang);
  return <>{new Intl.DateTimeFormat(locales[lang], { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))}</>;
}

function SynapseList({ nodeId }: { nodeId: string }) {
  const t = useT();
  const pal = usePalette();
  const edges = useNeuro((s) => s.edges);
  const nodes = useNeuro((s) => s.nodes);
  const pool = useNeuro((s) => s.pool);
  const groups = useNeuro((s) => s.groups);
  const mine = edges.filter((e) => e.source === nodeId || e.target === nodeId);
  const name = (id: string) => {
    const n = nodes.find((x) => x.id === id);
    if (!n) return '—';
    if (n.kind === 'group') return groups.find((g) => g.id === n.ref)?.name ?? '';
    if (n.kind === 'topic' || n.kind === 'task' || n.kind === 'template') return n.label ?? '';
    return pool.get(n.ref)?.subject ?? n.snap?.subject ?? '';
  };
  return (
    <div className="nm-syn">
      <div className="section-label">{t('neuro.synapses', { n: mine.length })}</div>
      {!mine.length && <p className="muted nm-small">{t('neuro.noSynapses')}</p>}
      {mine.map((e) => {
        const other = e.source === nodeId ? e.target : e.source;
        const dir = e.directed ? (e.source === nodeId ? '→' : '←') : '↔';
        return (
          <div key={e.id} className="nm-syn-row">
            <span className="nm-syn-dot" style={{ background: edgeColor(e.type, pal) }} />
            <button className="nm-syn-main" onClick={() => { useNeuro.getState().select([other]); canvasControls.centerOn(other); }}>
              <span className="nm-syn-title ellipsis">{dir} {name(other)}</span>
              <span className="nm-syn-sub ellipsis">{t(`neuro.type.${e.type}`)}{e.label ? ` · ${e.label}` : ''}</span>
            </button>
            <button className="icon-btn icon-btn-sm" title={t('common.edit')} aria-label={t('common.edit')} onClick={() => useNeuro.getState().select([], e.id)}><Pencil size={14} /></button>
            <button className="icon-btn icon-btn-sm" title={t('neuro.deleteEdge')} aria-label={t('neuro.deleteEdge')} onClick={() => void useNeuro.getState().removeEdge(e.id)}><X size={14} /></button>
          </div>
        );
      })}
    </div>
  );
}

function MailDetails({ msgId, node, virtualOf, onOpenMail }: { msgId: string; node?: NNode; virtualOf?: string } & Props) {
  const t = useT();
  const pal = usePalette();
  const pool = useNeuro((s) => s.pool);
  const accounts = useApp((s) => s.accounts);
  const tags = useApp((s) => s.tags);
  const m = pool.get(msgId);
  const kind = m ? mailKind(m) : null;
  const acc = accounts.find((a) => a.id === m?.accountId);
  const subject = m?.subject ?? node?.snap?.subject ?? '—';
  const reply = async () => {
    try { useApp.getState().openComposer({ mode: 'reply', source: await api.message(msgId) }); }
    catch (e) { useApp.getState().toast(String(e), 'error'); }
  };
  return (
    <div className="nm-details">
      <div className="nm-d-head">
        {kind && <span className="nm-kind lg" style={{ ['--kind' as string]: kind.color }}><LIcon name={kind.icon} size={20} /></span>}
        <div className="grow">
          {kind && <div className="nm-d-kind" style={{ color: ensureContrast(kind.color, pal.surface, 4.5) }}>{t(KIND_LABELS[kind.kind])}</div>}
          <h3 className="nm-d-title">{subject}</h3>
        </div>
      </div>
      {!m && <p className="muted nm-small">{t('neuro.unavailable')}</p>}
      {m && (
        <dl className="nm-dl">
          <dt>{t('neuro.from')}</dt>
          <dd className="nm-person"><Avatar name={m.from.name} email={m.from.email} size={26} /><span><strong>{m.from.name || m.from.email}</strong><span className="nm-addr">{m.from.email}</span></span></dd>
          <dt>{t('neuro.to')}</dt>
          <dd>{m.to.map((a) => <span key={a.email} className="nm-addr-line">{a.name ? `${a.name} ` : ''}<span className="nm-addr">&lt;{a.email}&gt;</span></span>)}</dd>
          {!!m.cc?.length && <><dt>{t('neuro.cc')}</dt><dd>{m.cc.map((a) => <span key={a.email} className="nm-addr-line nm-addr">{a.email}</span>)}</dd></>}
          <dt>{t('neuro.date')}</dt>
          <dd><Fmt iso={m.date} /></dd>
          {acc && <><dt>{t('neuro.account')}</dt><dd className="row"><ProviderIcon id={acc.provider} size={18} /> {acc.email}</dd></>}
        </dl>
      )}
      {m && (m.tags.length > 0 || m.hasAttachments) && (
        <div className="row wrap">
          {m.hasAttachments && <span className="badge"><Paperclip size={12} /> {t('kind.attachment')}</span>}
          {m.tags.map((id) => { const tg = tags.find((x) => x.id === id); return tg ? <span key={id} className="chip" style={{ ['--chip' as string]: tg.color }}>{tg.name}</span> : null; })}
        </div>
      )}
      {m?.snippet && <p className="nm-snippet">{m.snippet}</p>}
      <div className="nm-d-actions">
        <Button size="sm" variant="primary" icon={<ExternalLink size={15} />} onClick={() => onOpenMail(msgId)}>{t('neuro.open')}</Button>
        <Button size="sm" icon={<Reply size={15} />} onClick={() => void reply()} disabled={!m}>{t('neuro.reply')}</Button>
        {virtualOf && m && <Button size="sm" icon={<Plus size={15} />} onClick={() => void useNeuro.getState().addMails([m]).then((n) => useNeuro.getState().select(n.map((x) => x.id)))}>{t('neuro.addMember')}</Button>}
        {node && <NodeQuick node={node} />}
      </div>
      {node && <SynapseList nodeId={node.id} />}
    </div>
  );
}

function NodeQuick({ node }: { node: NNode }) {
  const t = useT();
  const st = useNeuro.getState();
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Link2 size={15} />} onClick={() => st.set({ linkFrom: node.id })}>{t('neuro.linkFrom')}</Button>
      <Button size="sm" variant="ghost" icon={node.pinned ? <PinOff size={15} /> : <Pin size={15} />} onClick={() => void st.updateNode(node.id, { pinned: !node.pinned })}>{node.pinned ? t('neuro.unpin') : t('neuro.pin')}</Button>
      <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={() => void st.removeNodes([node.id])}>{t('neuro.removeFromMap')}</Button>
    </>
  );
}

function GroupDetails({ node, onOpenMail, onEditGroup }: { node: NNode } & Props) {
  const t = useT();
  const groups = useNeuro((s) => s.groups);
  const pool = useNeuro((s) => s.pool);
  const accounts = useApp((s) => s.accounts);
  const tags = useApp((s) => s.tags);
  const g = groups.find((x) => x.id === node.ref);
  const members = useMemo(() => (g ? groupMembers(g, [...pool.values()]).sort((a, b) => b.date.localeCompare(a.date)) : []), [g, pool]);
  if (!g) return null;
  const unread = members.filter((m) => !m.seen).length;
  const ruleValue = g.rule.by === 'account' ? accounts.find((a) => a.id === g.rule.value)?.email : g.rule.by === 'tag' ? tags.find((x) => x.id === g.rule.value)?.name : g.rule.by === 'thread' ? members[0]?.subject : g.rule.value;
  const st = useNeuro.getState();
  return (
    <div className="nm-details">
      <div className="nm-d-head">
        <span className="nm-kind lg" style={{ ['--kind' as string]: g.color }}><LIcon name={g.icon} size={20} /></span>
        <div className="grow">
          <div className="nm-d-kind accent-text">{t('neuro.group')} · {t(`neuro.by.${g.rule.by}`)}</div>
          <h3 className="nm-d-title">{g.name}</h3>
        </div>
      </div>
      <div className="nm-counter">
        <strong>{members.length}</strong>
        <span>{t('neuro.counter', { n: members.length, u: unread })}</span>
      </div>
      {g.rule.by !== 'manual' && ruleValue && <p className="muted nm-small">{t(`neuro.by.${g.rule.by}`)}: <strong className="nm-text">{ruleValue}</strong></p>}
      <div className="nm-d-actions">
        <Button size="sm" variant="primary" icon={g.collapsed ? <Maximize2 size={15} /> : <Minimize2 size={15} />} onClick={() => void st.updateGroup(g.id, { collapsed: !g.collapsed })}>{g.collapsed ? t('neuro.expand') : t('neuro.collapse')}</Button>
        <Button size="sm" icon={<Pencil size={15} />} onClick={() => onEditGroup(g.id)}>{t('common.edit')}</Button>
        <Button size="sm" variant="ghost" icon={<Link2 size={15} />} onClick={() => st.set({ linkFrom: node.id })}>{t('neuro.linkFrom')}</Button>
        <Button size="sm" variant="ghost" icon={<Ungroup size={15} />} onClick={() => void st.ungroup(node.id)}>{t('neuro.ungroup')}</Button>
        <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={() => void st.removeNodes([node.id])}>{t('neuro.removeFromMap')}</Button>
      </div>
      <div className="section-label">{t('neuro.members')}</div>
      <div className="nm-members">
        {members.map((m) => <MemberRow key={m.id} m={m} onOpen={() => onOpenMail(m.id)} />)}
      </div>
      <SynapseList nodeId={node.id} />
    </div>
  );
}

function MemberRow({ m, onOpen }: { m: MessageSummary; onOpen: () => void }) {
  const k = mailKind(m);
  const lang = useApp((s) => s.lang);
  return (
    <button className="nm-member" onClick={onOpen}>
      <span className="nm-kind sm" style={{ ['--kind' as string]: k.color }}><LIcon name={k.icon} size={13} /></span>
      <span className="grow nm-member-main">
        <span className={`ellipsis nm-member-subj ${m.seen ? '' : 'is-unread'}`}>{m.subject}</span>
        <span className="ellipsis nm-addr">{m.from.email} · {new Intl.DateTimeFormat(locales[lang], { day: '2-digit', month: 'short' }).format(new Date(m.date))}</span>
      </span>
    </button>
  );
}

function TopicDetails({ node, onRename }: { node: NNode } & Props) {
  const t = useT();
  return (
    <div className="nm-details">
      <div className="nm-d-head">
        <span className="nm-kind lg" style={{ ['--kind' as string]: node.color ?? '#5e3feb' }}><LIcon name="lightbulb" size={20} /></span>
        <div className="grow"><div className="nm-d-kind accent-text">{t('neuro.topic')}</div><h3 className="nm-d-title">{node.label}</h3></div>
      </div>
      <div className="nm-d-actions">
        <Button size="sm" icon={<Pencil size={15} />} onClick={() => onRename(node.id)}>{t('neuro.rename')}</Button>
        <NodeQuick node={node} />
      </div>
      <SynapseList nodeId={node.id} />
    </div>
  );
}

function MultiDetails({ onLinkSelected, onGroupSelected }: Props) {
  const t = useT();
  const selected = useNeuro((s) => s.selected);
  const nodes = useNeuro((s) => s.nodes);
  const pool = useNeuro((s) => s.pool);
  const senders = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of selected) {
      const n = nodes.find((x) => x.id === id);
      const ref = n?.kind === 'mail' ? n.ref : id.startsWith('v:') ? id.split(':').slice(2).join(':') : null;
      const msg = ref ? pool.get(ref) : null;
      if (msg) m.set(msg.from.email, (m.get(msg.from.email) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [selected, nodes, pool]);
  const real = selected.filter((id) => !id.startsWith('v:'));
  return (
    <div className="nm-details">
      <div className="nm-d-head">
        <span className="nm-kind lg" style={{ ['--kind' as string]: '#5e3feb' }}><Layers size={20} /></span>
        <div className="grow"><h3 className="nm-d-title">{t('neuro.multi', { n: selected.length })}</h3></div>
      </div>
      <div className="nm-d-actions">
        <Button size="sm" variant="primary" icon={<Link2 size={15} />} onClick={onLinkSelected}>{t('neuro.linkSelected')}</Button>
        <Button size="sm" icon={<Layers size={15} />} onClick={onGroupSelected}>{t('neuro.groupSelected')}</Button>
        <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={() => void useNeuro.getState().removeNodes(real)}>{t('neuro.removeFromMap')}</Button>
      </div>
      {!!senders.length && <>
        <div className="section-label">{t('neuro.senders')}</div>
        <div className="nm-members">
          {senders.map(([email, n]) => (
            <div key={email} className="nm-sender"><Avatar email={email} size={22} /><span className="grow ellipsis nm-addr">{email}</span><span className="badge">{n}</span></div>
          ))}
        </div>
      </>}
    </div>
  );
}

function EdgeDetails({ id }: { id: string }) {
  const t = useT();
  const pal = usePalette();
  const e = useNeuro((s) => s.edges.find((x) => x.id === id));
  const nodes = useNeuro((s) => s.nodes);
  const pool = useNeuro((s) => s.pool);
  const groups = useNeuro((s) => s.groups);
  if (!e) return null;
  const st = useNeuro.getState();
  const name = (nid: string) => {
    const n = nodes.find((x) => x.id === nid);
    if (!n) return '—';
    if (n.kind === 'group') return groups.find((g) => g.id === n.ref)?.name ?? '';
    if (n.kind === 'topic' || n.kind === 'task' || n.kind === 'template') return n.label ?? '';
    return pool.get(n.ref)?.subject ?? n.snap?.subject ?? '';
  };
  return (
    <div className="nm-details">
      <div className="nm-d-head">
        <span className="nm-kind lg" style={{ ['--kind' as string]: edgeColor(e.type, pal) }}><Link2 size={20} /></span>
        <div className="grow"><div className="nm-d-kind accent-text">{t('neuro.edge')}</div>
          <h3 className="nm-d-title nm-edge-title">
            <button className="nm-linkbtn" onClick={() => st.select([e.source])}>{name(e.source)}</button>
            <span className="muted">{e.directed ? ' → ' : ' ↔ '}</span>
            <button className="nm-linkbtn" onClick={() => st.select([e.target])}>{name(e.target)}</button>
          </h3>
        </div>
      </div>
      <div className="col nm-form">
        <Input label={t('neuro.synapseLabel')} defaultValue={e.label} key={e.id} onBlur={(ev) => void st.updateEdge(e.id, { label: ev.target.value.trim() })}
          onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); }} />
        <Select label={t('neuro.synapseType')} value={e.type} onChange={(v) => void st.updateEdge(e.id, { type: v })} options={EDGE_TYPES.map((x) => ({ value: x, label: t(`neuro.type.${x}`) }))} />
        <div className="field">
          <label className="field-label">{t('neuro.weight')} · {e.weight}</label>
          <input type="range" min={1} max={5} value={e.weight} onChange={(ev) => void st.updateEdge(e.id, { weight: Number(ev.target.value) })} />
        </div>
        <Toggle checked={e.directed} onChange={(v) => void st.updateEdge(e.id, { directed: v })} label={t('neuro.directed')} />
      </div>
      <div className="nm-d-actions">
        {e.directed && <Button size="sm" icon={<ArrowLeftRight size={15} />} onClick={() => void st.updateEdge(e.id, { source: e.target, target: e.source })}>{t('neuro.invert')}</Button>}
        <Button size="sm" variant="danger" icon={<Trash2 size={15} />} onClick={() => void st.removeEdge(e.id)}>{t('neuro.deleteEdge')}</Button>
      </div>
    </div>
  );
}

/** Detalhes de nós de Tarefa e Modelo, com ações rápidas. */
function RefDetails({ node }: { node: NNode }) {
  const t = useT();
  const [info, setInfo] = useState<{ title: string; sub?: string; done?: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (node.kind === 'task') {
        const m = await import('../tasks/store');
        await m.useTasks.getState().load();
        const task = m.useTasks.getState().tasks.find((x) => x.id === node.ref);
        if (alive) setInfo(task ? { title: task.title, sub: [task.notes?.slice(0, 160), task.due ? new Date(task.due).toLocaleString() : ''].filter(Boolean).join(' · '), done: task.status === 'done' } : null);
      } else {
        const items = await import('./RefSearch').then((m) => m.loadTemplateItems());
        const it = items.find((x) => x.ref === node.ref);
        if (alive) setInfo(it ? { title: it.label, sub: it.sub } : null);
      }
    })();
    return () => { alive = false; };
  }, [node.kind, node.ref]);
  const toggle = async () => {
    const m = await import('../tasks/store');
    const task = m.useTasks.getState().tasks.find((x) => x.id === node.ref);
    if (task) { await m.useTasks.getState().update(task.id, { status: task.status === 'done' ? 'todo' : 'done' }); setInfo(info && { ...info, done: !info.done }); }
  };
  const useTpl = () => void openTemplateRef(node.ref);
  return (
    <div className="nm-details">
      <div className="nm-d-head">
        <span className="nm-kind lg" style={{ ['--kind' as string]: node.color ?? '#16a34a' }}><LIcon name={node.kind === 'task' ? 'list-checks' : 'layout-template'} size={20} /></span>
        <div className="grow">
          <div className="nm-d-kind accent-text">{node.kind === 'task' ? t('neuro.task') : t('neuro.template')}</div>
          <h3 className="nm-d-title" style={info?.done ? { textDecoration: 'line-through' } : undefined}>{info?.title ?? node.label}</h3>
          {info?.sub && <p className="muted" style={{ margin: '4px 0 0', fontSize: 12.5 }}>{info.sub}</p>}
          {!info && <p className="muted" style={{ margin: '4px 0 0', fontSize: 12.5 }}>{t('neuro.refMissing')}</p>}
        </div>
      </div>
      <div className="nm-d-actions">
        {node.kind === 'task' ? (
          <>
            <Button size="sm" variant="primary" onClick={() => useApp.getState().go('tasks')}>{t('neuro.openTasks')}</Button>
            <Button size="sm" onClick={() => void toggle()}>{t('neuro.toggleDone')}</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="primary" onClick={useTpl}>{t('neuro.useTemplate')}</Button>
            <Button size="sm" onClick={() => useApp.getState().go('templates')}>{t('neuro.openTemplates')}</Button>
          </>
        )}
        <NodeQuick node={node} />
      </div>
      <SynapseList nodeId={node.id} />
    </div>
  );
}

/** Abre o editor de e-mail com o modelo (salvo ou pronto). */
export async function openTemplateRef(ref: string) {
  let html = '';
  if (ref.startsWith('tpl:')) html = (await api.get<EmailTemplate>('templates', ref.slice(4)).catch(() => null))?.html ?? '';
  else if (ref.startsWith('preset:')) {
    const [{ PRESETS }, { renderEmail }] = await Promise.all([import('../../lib/blocks/presets'), import('../../lib/blocks/render')]);
    const p = PRESETS.find((x) => x.id === ref.slice(7));
    if (p) html = renderEmail(p.design());
  }
  if (html) useApp.getState().openComposer({ mode: 'new', html });
}
