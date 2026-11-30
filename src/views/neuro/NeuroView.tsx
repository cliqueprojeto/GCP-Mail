import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NeuroIcon } from '../../ui/NeuroIcon';
import {
  ChevronDown, ChartGantt, Download, Eye, Filter, Layers, Lightbulb, Link2, Maximize, Minus, Orbit, PanelLeft, PanelRight, Pencil, Pin, PinOff,
  Plus, Search, BrainCircuit, Trash2, Waypoints, ExternalLink, Palette as PaletteIcon, X, Eraser, Unlink,
} from 'lucide-react';
import '../../i18n/neuro';
import './neuro.css';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { MessageSummary } from '../../lib/types';
import { KINDS, KIND_LABELS } from '../../lib/mailIcons';
import { Button, IconButton, Input, Menu, Modal, Spinner, usePopupDismiss } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { canvasControls, edgeColor, NeuroCanvas, usePalette } from './Canvas';
import { SearchPanel } from './SearchPanel';
import { RefSearch } from './RefSearch';
import { openTemplateRef } from './DetailsPanel';
import { LayoutTemplate, ListChecks, Mail } from 'lucide-react';
import { DetailsPanel } from './DetailsPanel';
import { GroupDialog, LinkDialog, PromptDialog, type GroupRequest, type LinkRequest } from './dialogs';
import { EDGE_TYPES, NODE_COLORS, groupMembers, useNeuro, type GroupBy } from './store';
import { exportMap } from './export';
import { QuickLook, useQuickLook } from './QuickLook';
import { api as neuroApi } from '../../lib/api';

export default function NeuroView() {
  const [srcTab, setSrcTab] = useState<'mails' | 'tasks' | 'templates'>('mails');
  const t = useT();
  const pal = usePalette();
  const st = useNeuro();
  const neuroFocus = useApp((s) => s.neuroFocus);
  const refreshTick = useApp((s) => s.refreshTick);
  const [linkReq, setLinkReq] = useState<LinkRequest | null>(null);
  const [groupReq, setGroupReq] = useState<GroupRequest | null>(null);
  const [prompt, setPrompt] = useState<null | { title: string; label: string; initial?: string; submit: (v: string) => void }>(null);
  const [ctx, setCtx] = useState<null | { id: string; x: number; y: number }>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [panel, setPanel] = useState<'search' | 'details' | null>(null); // folhas no celular
  const [showSearch, setShowSearch] = useState(true);
  const [showDetails, setShowDetails] = useState(true);
  const [confirmClean, setConfirmClean] = useState<null | 'edges' | 'selEdges' | 'map'>(null);
  const [leftW, setLeftW] = usePanelWidth('gcp-neuro-left', 330, 240, 560);
  const [rightW, setRightW] = usePanelWidth('gcp-neuro-right', 330, 260, 620);

  useEffect(() => { void st.load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { if (st.loaded) void st.loadPool(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [refreshTick]);

  // E-mails enviados pelo leitor ("Enviar ao Neuro Mails")
  useEffect(() => {
    if (!st.loaded || !neuroFocus.length) return;
    (async () => {
      const msgs: MessageSummary[] = [];
      for (const id of neuroFocus) {
        const m = st.pool.get(id) ?? await api.message(id).then(({ html, text, attachments, headers, ...s }) => s).catch(() => null);
        if (m) msgs.push(m);
      }
      useApp.setState({ neuroFocus: [] });
      const added = await useNeuro.getState().addMails(msgs, canvasControls.worldCenter());
      const ids = useNeuro.getState().nodes.filter((n) => n.kind === 'mail' && msgs.some((m) => m.id === n.ref)).map((n) => n.id);
      useNeuro.getState().select(ids);
      if (added.length) setTimeout(() => canvasControls.fit(), 400);
    })();
  }, [st.loaded, neuroFocus]);

  // auto-abrir detalhes no celular ao selecionar e manter o nó visível fora do painel
  useEffect(() => {
    if (window.innerWidth < 900) {
      if (st.selected.length || st.selectedEdge) setPanel('details');
      else setPanel((p) => (p === 'details' ? null : p));
    }
    if (st.selected.length === 1) requestAnimationFrame(() => canvasControls.ensureVisible(st.selected[0]));
  }, [st.selected, st.selectedEdge]);

  const openMail = (msgId: string) => {
    const app = useApp.getState();
    app.setMailbox({ scope: 'all', role: 'all' }, true);
    app.select(msgId);
  };

  const onOpenNode = (nodeId: string) => {
    if (nodeId.startsWith('v:')) return openMail(nodeId.split(':').slice(2).join(':'));
    const n = useNeuro.getState().nodes.find((x) => x.id === nodeId);
    if (!n) return;
    if (n.kind === 'mail') openMail(n.ref);
    else if (n.kind === 'group') { const g = useNeuro.getState().groups.find((x) => x.id === n.ref); if (g) void st.updateGroup(g.id, { collapsed: !g.collapsed }); }
    else if (n.kind === 'task') useApp.getState().go('tasks');
    else if (n.kind === 'template') void openTemplateRef(n.ref);
    else renameTopic(n.id);
  };

  const renameTopic = (nodeId: string) => {
    const n = useNeuro.getState().nodes.find((x) => x.id === nodeId);
    if (!n) return;
    setPrompt({ title: t('neuro.rename'), label: t('neuro.topicName'), initial: n.label, submit: (v) => void useNeuro.getState().updateNode(nodeId, { label: v }).then(() => useNeuro.getState().set({ layoutTick: useNeuro.getState().layoutTick + 1 })) });
  };

  /** Liga dois nós; membros virtuais entram no mapa antes. */
  const linkTo = async (from: string, to: string) => {
    const real = async (id: string) => {
      if (!id.startsWith('v:')) return id;
      const msgId = id.split(':').slice(2).join(':');
      const m = useNeuro.getState().pool.get(msgId);
      if (!m) return null;
      const n = await useNeuro.getState().addMails([m]);
      return n[0]?.id ?? null;
    };
    const a = await real(from), b = await real(to);
    if (!a || !b || a === b) { useApp.getState().toast(t('neuro.selfLink')); return; }
    const created = await useNeuro.getState().link([[a, b]]);
    if (created[0]) useNeuro.getState().select([], created[0].id);
  };

  const selectedMsgs = (): MessageSummary[] => {
    const s = useNeuro.getState();
    const out: MessageSummary[] = [];
    for (const id of s.selected) {
      const ref = id.startsWith('v:') ? id.split(':').slice(2).join(':') : s.nodes.find((n) => n.id === id && n.kind === 'mail')?.ref;
      const m = ref ? s.pool.get(ref) : undefined;
      if (m) out.push(m);
    }
    return out;
  };

  const linkSelected = () => {
    const ids = useNeuro.getState().selected.filter((x) => !x.startsWith('v:'));
    const virt = useNeuro.getState().selected.filter((x) => x.startsWith('v:')).map((x) => useNeuro.getState().pool.get(x.split(':').slice(2).join(':'))).filter((m): m is MessageSummary => !!m);
    if (ids.length + virt.length < 1) return;
    setLinkReq({ nodeIds: ids, msgs: virt });
  };
  const groupSelected = () => {
    const s = useNeuro.getState();
    const msgs = selectedMsgs();
    if (!msgs.length) { useApp.getState().toast(t('neuro.nothingToGroup')); return; }
    setGroupReq({ msgs, absorb: s.selected.filter((id) => s.nodes.find((n) => n.id === id)?.kind === 'mail') });
  };

  /** Ids de mensagens correspondentes a nós selecionados (e-mails reais ou membros virtuais de grupos). */
  const mailIdsOf = (sel: string[]) => {
    const s = useNeuro.getState();
    const out: string[] = [];
    for (const id of sel) {
      if (id.startsWith('v:')) out.push(id.split(':').slice(2).join(':'));
      else { const n = s.nodes.find((x) => x.id === id); if (n?.kind === 'mail') out.push(n.ref); }
    }
    return out;
  };

  /** Remoção em lote com desfazer. */
  const cleanUp = async (what: 'edges' | 'selEdges' | 'map') => {
    const s = useNeuro.getState();
    const sel = new Set(s.selected);
    const edges = what === 'selEdges' ? s.edges.filter((e) => sel.has(e.source) || sel.has(e.target)) : s.edges;
    const nodes = what === 'map' ? s.nodes : [];
    const groups = what === 'map' ? s.groups : [];
    const total = edges.length + nodes.length;
    if (!total) { useApp.getState().toast(t('neuro.nothingToClear')); return; }
    const gone = new Set(edges.map((e) => e.id));
    await Promise.all([
      ...edges.map((e) => neuroApi.remove('neuroEdges', e.id)),
      ...nodes.map((n) => neuroApi.remove('neuroNodes', n.id)),
      ...groups.map((g) => neuroApi.remove('neuroGroups', g.id)),
    ]);
    s.set({
      edges: s.edges.filter((e) => !gone.has(e.id)),
      nodes: what === 'map' ? [] : s.nodes,
      groups: what === 'map' ? [] : s.groups,
      selected: what === 'map' ? [] : s.selected,
      selectedEdge: null,
      layoutTick: s.layoutTick + 1,
    });
    useApp.getState().toast(t('neuro.cleared', { n: total }), 'success', {
      label: t('common.undo'),
      run: () => void (async () => {
        await Promise.all([
          ...edges.map((e) => neuroApi.put('neuroEdges', e)),
          ...nodes.map((n) => neuroApi.put('neuroNodes', n)),
          ...groups.map((g) => neuroApi.put('neuroGroups', g)),
        ]);
        const cur = useNeuro.getState();
        cur.set({
          edges: [...cur.edges, ...edges.filter((e) => !cur.edges.some((x) => x.id === e.id))],
          nodes: [...cur.nodes, ...nodes.filter((n) => !cur.nodes.some((x) => x.id === n.id))],
          groups: [...cur.groups, ...groups.filter((g) => !cur.groups.some((x) => x.id === g.id))],
          layoutTick: cur.layoutTick + 1,
        });
      })(),
    });
  };

  // Teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('.modal')) return;
      const s = useNeuro.getState();
      if (e.key === ' ' && !e.ctrlKey && !e.metaKey) {
        const ids = mailIdsOf(s.selected);
        if (ids.length) { e.preventDefault(); useQuickLook.getState().open(ids); }
      } else if (e.key === 'Escape') { s.set({ linkFrom: null }); s.select([]); setCtx(null); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && (s.selected.length || s.selectedEdge)) {
        e.preventDefault();
        if (s.selectedEdge) void s.removeEdge(s.selectedEdge);
        else void s.removeNodes(s.selected.filter((x) => !x.startsWith('v:')));
      } else if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey) {
        if (s.selected.length >= 2) linkSelected();
        else if (s.selected.length === 1) s.set({ linkFrom: s.selected[0] });
      } else if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey && s.selected.length) groupSelected();
      else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) canvasControls.fit();
      else if ((e.key === '+' || e.key === '=') && !e.ctrlKey) canvasControls.zoomBy(1.2);
      else if (e.key === '-' && !e.ctrlKey) canvasControls.zoomBy(1 / 1.2);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- layouts ----------
  const applyLayout = (kind: 'force' | 'radial' | 'timeline') => {
    const s = useNeuro.getState();
    if (kind === 'force') {
      s.savePositions(s.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, pinned: false })));
      s.set({ nodes: s.nodes.map((n) => ({ ...n, pinned: false })), layoutTick: s.layoutTick + 1 });
      setTimeout(() => canvasControls.fit(), 900);
      return;
    }
    const pos: { id: string; x: number; y: number; pinned: boolean }[] = [];
    if (kind === 'timeline') {
      const dated = s.nodes.map((n) => {
        const m = n.kind === 'mail' ? s.pool.get(n.ref) : null;
        const g = n.kind === 'group' ? s.groups.find((x) => x.id === n.ref) : null;
        const gm = g ? groupMembers(g, [...s.pool.values()]) : [];
        const date = m?.date ?? n.snap?.date ?? (gm.length ? gm.map((x) => x.date).sort().pop() : undefined);
        return { n, time: date ? new Date(date).getTime() : null, acc: m?.accountId ?? gm[0]?.accountId ?? '' };
      });
      const times = dated.map((d) => d.time).filter((x): x is number => x != null);
      const t0 = Math.min(...times), t1 = Math.max(...times);
      const lanes = [...new Set(dated.map((d) => d.acc))];
      const width = Math.max(600, dated.length * 60);
      const used = new Map<string, number>();
      for (const d of dated) {
        const x = d.time == null ? -width / 2 - 140 : -width / 2 + ((d.time - t0) / Math.max(1, t1 - t0)) * width;
        const lane = lanes.indexOf(d.acc);
        const key = `${lane}:${Math.round(x / 60)}`;
        const k = used.get(key) ?? 0;
        used.set(key, k + 1);
        pos.push({ id: d.n.id, x, y: (lane - (lanes.length - 1) / 2) * 190 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 70, pinned: true });
      }
    } else {
      // radial: grupos/tópicos no anel interno, e-mails ligados ao redor do primeiro vizinho hub
      const hubs = s.nodes.filter((n) => n.kind !== 'mail');
      const mails = s.nodes.filter((n) => n.kind === 'mail');
      const R = Math.max(220, hubs.length * 70);
      hubs.forEach((h, i) => { const a = (i / Math.max(1, hubs.length)) * Math.PI * 2; pos.push({ id: h.id, x: Math.cos(a) * (hubs.length > 1 ? R : 0), y: Math.sin(a) * (hubs.length > 1 ? R : 0), pinned: true }); });
      const hubPos = new Map(pos.map((p) => [p.id, p]));
      const around = new Map<string, string[]>();
      const loose: string[] = [];
      for (const m of mails) {
        const e = s.edges.find((x) => (x.source === m.id && hubPos.has(x.target)) || (x.target === m.id && hubPos.has(x.source)));
        const hub = e ? (e.source === m.id ? e.target : e.source) : null;
        if (hub) around.set(hub, [...(around.get(hub) ?? []), m.id]); else loose.push(m.id);
      }
      for (const [hub, ids] of around) {
        const hp = hubPos.get(hub)!;
        ids.forEach((id, i) => { const a = (i / ids.length) * Math.PI * 2; const r = 110 + Math.floor(i / 12) * 60; pos.push({ id, x: hp.x + Math.cos(a) * r, y: hp.y + Math.sin(a) * r, pinned: true }); });
      }
      const R2 = R + 320;
      loose.forEach((id, i) => { const a = (i / Math.max(1, loose.length)) * Math.PI * 2; pos.push({ id, x: Math.cos(a) * (hubs.length ? R2 : 160 + loose.length * 8), y: Math.sin(a) * (hubs.length ? R2 : 160 + loose.length * 8), pinned: true }); });
    }
    s.savePositions(pos);
    const byId = new Map(pos.map((p) => [p.id, p]));
    s.set({ nodes: s.nodes.map((n) => (byId.has(n.id) ? { ...n, ...byId.get(n.id)! } : n)), layoutTick: s.layoutTick + 1 });
    setTimeout(() => canvasControls.fit(), 80);
  };

  const autoGroup = async (by: GroupBy) => {
    const s = useNeuro.getState();
    const mails = s.nodes.filter((n) => n.kind === 'mail').map((n) => ({ n, m: s.pool.get(n.ref) })).filter((x) => x.m);
    const key = (m: MessageSummary) => (by === 'thread' ? m.threadId : by === 'sender' ? m.from.email.toLowerCase() : (m.from.email.split('@')[1] ?? '').toLowerCase());
    const buckets = new Map<string, typeof mails>();
    for (const x of mails) buckets.set(key(x.m!), [...(buckets.get(key(x.m!)) ?? []), x]);
    let created = 0;
    let ci = 0;
    for (const [k, list] of buckets) {
      if (list.length < 2) continue;
      const m0 = list[0].m!;
      const name = by === 'thread' ? m0.subject.replace(/^(re|res|fwd?|enc|rv|tr):\s*/i, '') : by === 'sender' ? (m0.from.name || m0.from.email) : k;
      await useNeuro.getState().addGroup({ name, rule: { by, value: k }, color: NODE_COLORS[ci++ % NODE_COLORS.length] }, list.map((x) => x.n.id));
      created++;
    }
    useNeuro.getState().select([]);
    useApp.getState().toast(created ? t('neuro.autoGrouped', { n: created }) : t('neuro.nothingToGroup'), created ? 'success' : 'info');
    if (created) setTimeout(() => canvasControls.fit(), 700);
  };

  const startWithRecent = async () => {
    const recent = await api.query({ folderRole: 'inbox', limit: 24 }).catch(() => []);
    await useNeuro.getState().addMails(recent);
    setTimeout(() => canvasControls.fit(), 600);
  };

  const hasSel = st.selected.length > 0 || !!st.selectedEdge;
  const ctxNode = ctx ? st.nodes.find((n) => n.id === ctx.id) : null;
  const counts = useMemo(() => ({ n: st.nodes.length, e: st.edges.length, g: st.groups.length }), [st.nodes, st.edges, st.groups]);
  const mapName = (m: { id: string; name: string }) => m.name || t('neuro.defaultMap');
  const currentMap = st.maps.find((m) => m.id === st.mapId);

  if (!st.loaded) return <div className="boot"><Spinner /></div>;

  return (
    <div className={`nm ${showSearch ? '' : 'no-search'} ${showDetails ? '' : 'no-details'} ${panel ? `sheet-${panel}` : ''}`}
      style={{ ['--nm-left' as string]: `${leftW}px`, ['--nm-right' as string]: `${rightW}px` }}>
      <aside className="nm-left">
        <Resizer side="left" width={leftW} onChange={setLeftW} title={t('neuro.resizeHint')} />
        <div className="nm-srctabs" role="tablist">
          {(['mails', 'tasks', 'templates'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={srcTab === k} className={srcTab === k ? 'is-on' : ''} onClick={() => setSrcTab(k)}>
              {k === 'mails' ? <Mail size={14} /> : k === 'tasks' ? <ListChecks size={14} /> : <LayoutTemplate size={14} />}{t(`neuro.tab.${k}`)}
            </button>
          ))}
        </div>
        {srcTab === 'mails' ? (
          <SearchPanel
            onLink={(msgs) => setLinkReq({ nodeIds: [], msgs })}
            onGroup={(msgs) => setGroupReq({ msgs })}
            onAdded={(ids) => { useNeuro.getState().select(ids); setTimeout(() => canvasControls.fit(), 1000); setPanel(null); }}
          />
        ) : (
          <RefSearch kind={srcTab === 'tasks' ? 'task' : 'template'} onAdded={(ids) => { useNeuro.getState().select(ids); setTimeout(() => canvasControls.fit(), 1000); setPanel(null); }} />
        )}
      </aside>

      <section className="nm-center">
        <div className="nm-toolbar">
          <IconButton className="nm-desk" label={t('neuro.searchTitle')} icon={<PanelLeft size={18} />} active={showSearch} onClick={() => setShowSearch(!showSearch)} />
          <div className="nm-mapsel">
            <Menu align="left" width={300} trigger={(open, shown) => (
              <button type="button" className="nm-map-button" onClick={open} aria-haspopup="menu" aria-expanded={shown}
                aria-label={`${t('neuro.map')}: ${currentMap ? mapName(currentMap) : ''}`}>
                <NeuroIcon size={18} />
                <span>{currentMap ? mapName(currentMap) : t('neuro.map')}</span>
                <ChevronDown size={15} />
              </button>
            )} items={[
              ...st.maps.map((m) => ({ label: mapName(m), checked: m.id === st.mapId, icon: <NeuroIcon size={16} />, onClick: () => { if (m.id !== st.mapId) void st.setMap(m.id); } })),
              { divider: true, label: '' },
              { label: t('neuro.newMap'), icon: <Plus size={15} />, onClick: () => setPrompt({ title: t('neuro.newMap'), label: t('neuro.mapName'), submit: (v) => void st.createMap(v) }) },
              { label: t('neuro.renameMap'), icon: <Pencil size={15} />, onClick: () => setPrompt({ title: t('neuro.renameMap'), label: t('neuro.mapName'), initial: currentMap ? mapName(currentMap) : '', submit: (v) => void st.renameMap(v) }) },
              { divider: true, label: '' },
              { label: t('neuro.deleteMap'), icon: <Trash2 size={15} />, danger: true, onClick: () => setConfirmDelete(true) },
            ]} />
          </div>
          <div className="nm-find">
            <Input icon={<Eye size={15} />} value={st.highlight} onChange={(e) => st.set({ highlight: e.target.value })} placeholder={t('neuro.findOnMap')} aria-label={t('neuro.findOnMap')}
              right={st.highlight ? <button className="icon-btn icon-btn-sm" aria-label={t('common.close')} onClick={() => st.set({ highlight: '' })}><X size={14} /></button> : undefined} />
          </div>
          <span className="grow" />
          <Button size="sm" variant="soft" title={t('neuro.newTopic')} icon={<Lightbulb size={15} />} onClick={() => setPrompt({ title: t('neuro.newTopic'), label: t('neuro.topicName'), submit: (v) => void st.addTopic(v, canvasControls.worldCenter()).then((n) => st.select([n.id])) })}><span className="nm-hide-sm">{t('neuro.newTopic')}</span></Button>
          <Menu align="right" width={240} trigger={(open) => <Button size="sm" title={t('neuro.autoGroup')} icon={<BrainCircuit size={15} />} onClick={open}><span className="nm-hide-sm">{t('neuro.autoGroup')}</span></Button>} items={[
            { label: t('neuro.by.thread'), icon: <LIcon name="messages-square" size={15} />, onClick: () => void autoGroup('thread') },
            { label: t('neuro.by.sender'), icon: <LIcon name="user" size={15} />, onClick: () => void autoGroup('sender') },
            { label: t('neuro.by.domain'), icon: <LIcon name="globe" size={15} />, onClick: () => void autoGroup('domain') },
          ]} />
          <Menu align="right" width={220} trigger={(open) => <IconButton label="Layout" icon={<Orbit size={18} />} onClick={open} className="bordered" />} items={[
            { label: t('neuro.layout.force'), icon: <Waypoints size={15} />, onClick: () => applyLayout('force') },
            { label: t('neuro.layout.radial'), icon: <Orbit size={15} />, onClick: () => applyLayout('radial') },
            { label: t('neuro.layout.timeline'), icon: <ChartGantt size={15} />, onClick: () => applyLayout('timeline') },
          ]} />
          <Menu align="right" width={230} trigger={(open) => <IconButton label={t('neuro.edgeFilter')} icon={<Filter size={18} />} onClick={open} className={`bordered ${st.hiddenTypes.length ? 'is-active' : ''}`} />} items={
            EDGE_TYPES.map((ty) => ({
              label: t(`neuro.type.${ty}`), checked: !st.hiddenTypes.includes(ty),
              icon: <span className="nm-legend-line" style={{ background: edgeColor(ty, pal) }} />,
              onClick: () => st.set({ hiddenTypes: st.hiddenTypes.includes(ty) ? st.hiddenTypes.filter((x) => x !== ty) : [...st.hiddenTypes, ty] }),
            }))} />
          <Menu align="right" width={290} trigger={(open) => <IconButton label={t('neuro.clean')} icon={<Eraser size={18} />} onClick={open} className="bordered" />} items={[
            { label: t('neuro.clearSelEdges'), icon: <Unlink size={15} />, onClick: () => setConfirmClean('selEdges') },
            { label: t('neuro.clearEdges'), icon: <Unlink size={15} />, danger: true, onClick: () => setConfirmClean('edges') },
            { divider: true, label: '' },
            { label: t('neuro.clearMap'), icon: <Trash2 size={15} />, danger: true, onClick: () => setConfirmClean('map') },
          ]} />
          <Menu align="right" width={190} trigger={(open) => <IconButton label={t('neuro.exportPng')} icon={<Download size={18} />} onClick={open} className="bordered" />} items={[
            { label: t('neuro.exportPng'), icon: <Download size={15} />, onClick: () => void exportMap('png', currentMap ? mapName(currentMap) : 'neuro-mails') },
            { label: t('neuro.exportSvg'), icon: <Download size={15} />, onClick: () => void exportMap('svg', currentMap ? mapName(currentMap) : 'neuro-mails') },
          ]} />
          <IconButton className="nm-desk" label={t('neuro.details')} icon={<PanelRight size={18} />} active={showDetails} onClick={() => setShowDetails(!showDetails)} />
        </div>

        <div className="nm-stage">
          <NeuroCanvas onOpen={onOpenNode} onContext={(id, x, y) => { if (!st.selected.includes(id)) st.select([id]); setCtx({ id, x, y }); }} onLinkTo={(a, b) => void linkTo(a, b)} />

          {!st.nodes.length && (
            <div className="nm-empty">
              <span className="nm-empty-icon"><NeuroIcon size={30} /></span>
              <h3>{t('neuro.empty.title')}</h3>
              <ol>
                <li><span>1</span>{t('neuro.empty.step1')}</li>
                <li><span>2</span>{t('neuro.empty.step2')}</li>
                <li><span>3</span>{t('neuro.empty.step3')}</li>
              </ol>
              <div className="row wrap" style={{ justifyContent: 'center' }}>
                <Button variant="primary" icon={<BrainCircuit size={16} />} onClick={() => void startWithRecent()}>{t('neuro.empty.cta')}</Button>
                <Button className="nm-mobile-only" icon={<Search size={16} />} onClick={() => setPanel('search')}>{t('neuro.tabSearch')}</Button>
              </div>
            </div>
          )}

          {st.selected.length > 1 && (
            <div className="nm-selbar">
              <strong>{t('neuro.multi', { n: st.selected.length })}</strong>
              <Button size="sm" variant="primary" icon={<Link2 size={15} />} onClick={linkSelected}>{t('neuro.linkSelected')}</Button>
              <Button size="sm" icon={<Layers size={15} />} onClick={groupSelected}>{t('neuro.groupSelected')}</Button>
              <IconButton size="sm" label={t('neuro.clearSel')} icon={<X size={15} />} onClick={() => st.select([])} />
            </div>
          )}

          {(hasSel || panel === 'details') && showDetails && (
                <>
                <Resizer side="right" width={rightW} onChange={setRightW} title={t('neuro.resizeHint')} />
                <aside className="nm-right">
            <div className="nm-panel-head nm-mobile-only">
              <h3>{t('neuro.details')}</h3>
              <IconButton size="sm" label={t('common.close')} icon={<X size={15} />} onClick={() => setPanel(null)} />
            </div>
            <DetailsPanel onOpenMail={openMail} onLinkSelected={linkSelected} onGroupSelected={groupSelected}
              onEditGroup={(gid) => { const g = st.groups.find((x) => x.id === gid); if (g) setGroupReq({ msgs: groupMembers(g, [...st.pool.values()]), edit: g }); }}
              onRename={renameTopic} />
          </aside>
                </>
              )}

          <div className="nm-zoom">
            <IconButton size="sm" label={t('neuro.zoomIn')} icon={<Plus size={16} />} onClick={() => canvasControls.zoomBy(1.25)} />
            <IconButton size="sm" label={t('neuro.zoomOut')} icon={<Minus size={16} />} onClick={() => canvasControls.zoomBy(0.8)} />
            <IconButton size="sm" label={t('neuro.fit')} icon={<Maximize size={15} />} onClick={() => canvasControls.fit()} />
          </div>

          <div className="nm-legend">
            <div className="nm-stats">{t('neuro.stats', counts)}</div>
            <details>
              <summary>{t('neuro.legend')}</summary>
              <div className="nm-legend-grid">
                {Object.values(KINDS).map((k) => (
                  <span key={k.kind} className="nm-legend-item"><span className="nm-kind sm" style={{ ['--kind' as string]: k.color }}><LIcon name={k.icon} size={12} /></span>{t(KIND_LABELS[k.kind])}</span>
                ))}
                {EDGE_TYPES.map((ty) => <span key={ty} className="nm-legend-item"><span className="nm-legend-line" style={{ background: edgeColor(ty, pal) }} />{t(`neuro.type.${ty}`)}</span>)}
              </div>
            </details>
            <div className="nm-hint">{t('neuro.hint')}</div>
          </div>
        </div>

        <nav className="nm-tabs">
          <button className={panel === 'search' ? 'is-on' : ''} onClick={() => setPanel(panel === 'search' ? null : 'search')}><Search size={18} />{t('neuro.tabSearch')}</button>
          <button className={!panel ? 'is-on' : ''} onClick={() => setPanel(null)}><NeuroIcon size={18} />{t('neuro.map')}</button>
          <button className={panel === 'details' ? 'is-on' : ''} onClick={() => setPanel(panel === 'details' ? null : 'details')}><PanelRight size={18} />{t('neuro.tabDetails')}</button>
        </nav>
      </section>

      {panel === 'search' && <button className="nm-sheet-close nm-mobile-only" aria-label={t('common.close')} onClick={() => setPanel(null)}><X size={16} /></button>}

      {ctx && ctxNode && <ContextMenu x={ctx.x} y={ctx.y} onClose={() => setCtx(null)} items={[
        ...(ctxNode.kind === 'mail' ? [{ label: t('neuro.preview'), icon: <Eye size={15} />, run: () => useQuickLook.getState().open(mailIdsOf(st.selected.includes(ctxNode.id) ? st.selected : [ctxNode.id])) }] : []),
        ...(ctxNode.kind !== 'topic' ? [{ label: t('neuro.open'), icon: <ExternalLink size={15} />, run: () => onOpenNode(ctxNode.id) }] : [{ label: t('neuro.rename'), icon: <Pencil size={15} />, run: () => renameTopic(ctxNode.id) }]),
        { label: t('neuro.linkFrom'), icon: <Link2 size={15} />, run: () => st.set({ linkFrom: ctxNode.id }) },
        ...(st.selected.length > 1 ? [{ label: t('neuro.linkSelected'), icon: <Waypoints size={15} />, run: linkSelected }] : []),
        { label: t('neuro.groupSelected'), icon: <Layers size={15} />, run: groupSelected },
        { label: ctxNode.pinned ? t('neuro.unpin') : t('neuro.pin'), icon: ctxNode.pinned ? <PinOff size={15} /> : <Pin size={15} />, run: () => void st.updateNode(ctxNode.id, { pinned: !ctxNode.pinned }) },
        { label: t('neuro.removeFromMap'), icon: <Trash2 size={15} />, danger: true, run: () => void st.removeNodes(st.selected.includes(ctxNode.id) ? st.selected.filter((x) => !x.startsWith('v:')) : [ctxNode.id]) },
      ]} colors={(c) => {
        if (ctxNode.kind === 'group') void st.updateGroup(ctxNode.ref, { color: c });
        else void st.updateNode(ctxNode.id, { color: c }).then(() => st.set({ layoutTick: useNeuro.getState().layoutTick }));
        setCtx(null);
      }} />}
      {ctx && !ctxNode && ctx.id.startsWith('v:') && <ContextMenu x={ctx.x} y={ctx.y} onClose={() => setCtx(null)} items={[
        { label: t('neuro.preview'), icon: <Eye size={15} />, run: () => useQuickLook.getState().open(mailIdsOf([ctx.id])) },
        { label: t('neuro.open'), icon: <ExternalLink size={15} />, run: () => onOpenNode(ctx.id) },
        { label: t('neuro.addMember'), icon: <Plus size={15} />, run: () => { const m = st.pool.get(ctx.id.split(':').slice(2).join(':')); if (m) void st.addMails([m]); } },
        { label: t('neuro.linkFrom'), icon: <Link2 size={15} />, run: () => st.set({ linkFrom: ctx.id }) },
      ]} />}

      {linkReq && <LinkDialog req={linkReq} onClose={() => setLinkReq(null)} onDone={(ids) => { setLinkReq(null); setPanel(null); if (ids.length === 1) st.select([], ids[0]); setTimeout(() => canvasControls.fit(), 600); }} />}
      {groupReq && <GroupDialog req={groupReq} onClose={() => { setGroupReq(null); setPanel(null); }} />}
      {prompt && <PromptDialog title={prompt.title} label={prompt.label} initial={prompt.initial} onClose={() => setPrompt(null)} onSubmit={prompt.submit} />}
      <QuickLook onOpenMail={openMail} />
      <Modal open={!!confirmClean} onClose={() => setConfirmClean(null)} title={confirmClean === 'map' ? t('neuro.clearMap') : confirmClean === 'selEdges' ? t('neuro.clearSelEdges') : t('neuro.clearEdges')} icon={<Eraser size={20} />} width={460}
        footer={<><Button variant="ghost" onClick={() => setConfirmClean(null)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => { const w = confirmClean!; setConfirmClean(null); void cleanUp(w); }}>{t('common.delete')}</Button></>}>
        <p>{confirmClean === 'map' ? t('neuro.confirmClearMap', { n: st.nodes.length })
          : confirmClean === 'selEdges' ? t('neuro.confirmClearSel', { n: st.edges.filter((e) => st.selected.includes(e.source) || st.selected.includes(e.target)).length })
          : t('neuro.confirmClearEdges', { n: st.edges.length })}</p>
      </Modal>
      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('neuro.deleteMap')} icon={<Trash2 size={20} />} width={440}
        footer={<><Button variant="ghost" onClick={() => setConfirmDelete(false)}>{t('common.cancel')}</Button><Button variant="danger" onClick={() => { setConfirmDelete(false); void st.deleteMap(); }}>{t('common.delete')}</Button></>}>
        <p>{t('neuro.deleteMapConfirm', { name: currentMap ? mapName(currentMap) : '' })}</p>
      </Modal>
    </div>
  );
}

function ContextMenu({ x, y, items, onClose, colors }: { x: number; y: number; onClose: () => void; items: { label: string; icon: React.ReactNode; run: () => void; danger?: boolean }[]; colors?: (c: string) => void }) {
  const t = useT();
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.nm-ctx')) onClose(); };
    const t2 = setTimeout(() => document.addEventListener('mousedown', close), 0);
    return () => { clearTimeout(t2); document.removeEventListener('mousedown', close); };
  }, [onClose]);
  usePopupDismiss(true, onClose);
  const left = Math.min(x, window.innerWidth - 230), top = Math.min(y, window.innerHeight - (items.length * 38 + 90));
  return (
    <div className="menu nm-ctx" style={{ left, top, width: 220 }} role="menu">
      {items.map((it) => (
        <button key={it.label} className={`menu-item ${it.danger ? 'is-danger' : ''}`} role="menuitem" onClick={() => { onClose(); it.run(); }}>
          <span className="menu-item-icon">{it.icon}</span><span className="menu-item-label">{it.label}</span>
        </button>
      ))}
      {colors && <>
        <div className="menu-divider" />
        <div className="nm-ctx-colors" aria-label={t('neuro.color')}>
          <PaletteIcon size={14} className="muted" />
          {NODE_COLORS.map((c) => <button key={c} className="nm-swatch-btn" style={{ background: c }} aria-label={c} onClick={() => colors(c)} />)}
        </div>
      </>}
    </div>
  );
}

/** Largura de painel persistida (localStorage, com tolerância a falhas). */
function usePanelWidth(key: string, def: number, min: number, max: number): [number, (w: number) => void] {
  const [w, setW] = useState(() => {
    try { const v = Number(localStorage.getItem(key)); return v >= min && v <= max ? v : def; } catch { return def; }
  });
  const set = useCallback((v: number) => {
    const c = v <= 0 ? def : Math.round(Math.max(min, Math.min(max, v)));
    setW(c);
    try { localStorage.setItem(key, String(c)); } catch { /* sem armazenamento */ }
  }, [key, def, min, max]);
  return [w, set];
}

/** Alça para arrastar a borda interna de um painel. Duplo clique restaura a largura padrão. */
function Resizer({ side, width, onChange, title }: { side: 'left' | 'right'; width: number; onChange: (w: number) => void; title: string }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div className={`nm-resizer nm-resizer-${side} ${drag ? 'is-drag' : ''}`} role="separator" aria-orientation="vertical" title={title}
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); start.current = { x: e.clientX, w: width }; setDrag(true); }}
      onPointerMove={(e) => { if (!start.current) return; const dx = e.clientX - start.current.x; onChange(start.current.w + (side === 'left' ? dx : -dx)); }}
      onPointerUp={() => { start.current = null; setDrag(false); }}
      onDoubleClick={() => onChange(0)}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') onChange(width + (side === 'left' ? -20 : 20)); if (e.key === 'ArrowRight') onChange(width + (side === 'left' ? 20 : -20)); }}
      tabIndex={0} />
  );
}
