// Estado e persistência do Neuro Mails (mapas, nós, sinapses e grupos dinâmicos).
import { create } from 'zustand';
import { api } from '../../lib/api';
import type { MessageSummary } from '../../lib/types';

export type NodeKind = 'mail' | 'group' | 'topic' | 'task' | 'template';
/** Nós que não são e-mails nem grupos (desenhados como cápsulas com ícone). */
export const isPill = (k: string) => k === 'topic' || k === 'task' || k === 'template';
export const PILL_ICON: Record<string, string> = { topic: 'lightbulb', task: 'list-checks', template: 'layout-template' };
export const PILL_COLOR: Record<string, string> = { topic: '#5e3feb', task: '#16a34a', template: '#c026d3' };
export type EdgeType = 'related' | 'reply' | 'depends' | 'project' | 'finance' | 'custom';
export type GroupBy = 'manual' | 'thread' | 'sender' | 'domain' | 'tag' | 'subject' | 'account';
export const EDGE_TYPES: EdgeType[] = ['related', 'reply', 'depends', 'project', 'finance', 'custom'];
export const EDGE_HUES: Record<EdgeType, string> = {
  related: '#7c83ff', reply: '#22c55e', depends: '#f59e0b', project: '#ec4899', finance: '#14b8a6', custom: '#94a3b8',
};
export const NODE_COLORS = ['#5e3feb', '#2563eb', '#0891b2', '#16a34a', '#d97706', '#dc2626', '#db2777', '#64748b'];

export interface NNode {
  id: string;
  mapId: string;
  kind: NodeKind;
  ref: string; // id da mensagem (mail) ou do grupo (group)
  x: number;
  y: number;
  pinned?: boolean;
  color?: string;
  label?: string; // tópicos; para e-mails guarda o assunto como cópia de segurança
  snap?: { subject: string; from: string; fromName?: string; date: string }; // cópia para quando o cache não tiver o e-mail
}

export interface NEdge {
  id: string;
  mapId: string;
  source: string;
  target: string;
  label?: string;
  type: EdgeType;
  weight: number; // 1–5
  directed: boolean;
  createdAt: string;
}

export interface NGroup {
  id: string;
  mapId: string;
  name: string;
  rule: { by: GroupBy; value: string; ids?: string[] };
  collapsed: boolean;
  color: string;
  icon: string;
}

export interface NMap { id: string; name: string }

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const GROUP_ICONS: Record<GroupBy, string> = {
  manual: 'layers', thread: 'messages-square', sender: 'user', domain: 'globe', tag: 'tag', subject: 'hash', account: 'at-sign',
};

/** Mensagens membros de um grupo segundo a regra (computado sobre o acervo local). */
export function groupMembers(g: NGroup, pool: MessageSummary[]): MessageSummary[] {
  const v = g.rule.value.trim().toLowerCase();
  switch (g.rule.by) {
    case 'manual': { const ids = new Set(g.rule.ids ?? []); return pool.filter((m) => ids.has(m.id)); }
    case 'thread': return pool.filter((m) => m.threadId === g.rule.value);
    case 'sender': return pool.filter((m) => m.from.email.toLowerCase() === v);
    case 'domain': return pool.filter((m) => (m.from.email.split('@')[1] ?? '').toLowerCase() === v.replace(/^@/, ''));
    case 'tag': return pool.filter((m) => m.tags.includes(g.rule.value));
    case 'subject': return v ? pool.filter((m) => m.subject.toLowerCase().includes(v)) : [];
    case 'account': return pool.filter((m) => m.accountId === g.rule.value);
  }
}

interface NeuroState {
  loaded: boolean;
  maps: NMap[];
  mapId: string;
  nodes: NNode[]; // somente do mapa atual
  edges: NEdge[];
  groups: NGroup[];
  pool: Map<string, MessageSummary>; // acervo de mensagens conhecido
  selected: string[]; // ids de nós (inclui virtuais "v:grupo:msg")
  selectedEdge: string | null;
  highlight: string; // texto de destaque no mapa
  hiddenTypes: EdgeType[];
  layoutTick: number; // incrementa para reiniciar a simulação
  linkFrom: string | null; // modo "ligar a…"
  load: () => Promise<void>;
  loadPool: () => Promise<void>;
  setMap: (id: string) => Promise<void>;
  createMap: (name: string) => Promise<void>;
  renameMap: (name: string) => Promise<void>;
  deleteMap: () => Promise<void>;
  addMails: (msgs: MessageSummary[], at?: { x: number; y: number }) => Promise<NNode[]>;
  addTopic: (label: string, at?: { x: number; y: number }) => Promise<NNode>;
  addRef: (kind: 'task' | 'template', items: { ref: string; label: string }[]) => Promise<NNode[]>;
  addGroup: (g: Omit<NGroup, 'id' | 'mapId' | 'collapsed' | 'icon' | 'color'> & { color?: string }, absorb?: string[]) => Promise<NNode>;
  updateGroup: (id: string, patch: Partial<NGroup>) => Promise<void>;
  ungroup: (nodeId: string) => Promise<void>;
  link: (pairs: [string, string][], opts?: Partial<Pick<NEdge, 'type' | 'label' | 'weight' | 'directed'>>) => Promise<NEdge[]>;
  updateEdge: (id: string, patch: Partial<NEdge>) => Promise<void>;
  removeEdge: (id: string) => Promise<void>;
  removeNodes: (ids: string[]) => Promise<void>;
  updateNode: (id: string, patch: Partial<NNode>) => Promise<void>;
  savePositions: (pos: { id: string; x: number; y: number; pinned?: boolean }[]) => void;
  select: (ids: string[], edge?: string | null) => void;
  set: (p: Partial<NeuroState>) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
const pendingPos = new Map<string, NNode>();

export const useNeuro = create<NeuroState>((set, get) => ({
  loaded: false,
  maps: [],
  mapId: 'default',
  nodes: [],
  edges: [],
  groups: [],
  pool: new Map(),
  selected: [],
  selectedEdge: null,
  highlight: '',
  hiddenTypes: [],
  layoutTick: 0,
  linkFrom: null,

  load: async () => {
    const meta = await api.get<{ id: string; maps: NMap[]; current: string }>('settings', 'neuroMaps').catch(() => null);
    const maps = meta?.maps?.length ? meta.maps : [{ id: 'default', name: '' }];
    const mapId = maps.some((m) => m.id === meta?.current) ? meta!.current : maps[0].id;
    const [nodes, edges, groups] = await Promise.all([
      api.list<NNode>('neuroNodes'), api.list<NEdge>('neuroEdges'), api.list<NGroup>('neuroGroups'),
    ]);
    const inMap = <T extends { mapId?: string }>(x: T) => (x.mapId ?? 'default') === mapId;
    set({ maps, mapId, nodes: nodes.filter(inMap), edges: edges.filter(inMap), groups: groups.filter(inMap), loaded: true, selected: [], selectedEdge: null, layoutTick: get().layoutTick + 1 });
    await get().loadPool();
  },

  loadPool: async () => {
    const list = await api.query({ folderRole: 'all', limit: 2000 }).catch(() => [] as MessageSummary[]);
    const snoozed = await api.query({ folderRole: 'all', snoozed: true, limit: 500 }).catch(() => [] as MessageSummary[]);
    const pool = new Map<string, MessageSummary>();
    for (const m of [...list, ...snoozed]) pool.set(m.id, m);
    // e-mails do mapa que não vieram na consulta geral
    for (const n of get().nodes) if (n.kind === 'mail' && !pool.has(n.ref)) {
      try { const m = await api.message(n.ref); const { html, text, attachments, headers, ...s } = m; pool.set(s.id, s); } catch { /* fora do cache */ }
    }
    set({ pool });
  },

  setMap: async (id) => {
    await api.put('settings', { id: 'neuroMaps', maps: get().maps, current: id });
    set({ mapId: id });
    await get().load();
  },
  createMap: async (name) => {
    const m = { id: uid('map'), name };
    const maps = [...get().maps, m];
    await api.put('settings', { id: 'neuroMaps', maps, current: m.id });
    set({ maps });
    await get().load();
  },
  renameMap: async (name) => {
    const maps = get().maps.map((m) => (m.id === get().mapId ? { ...m, name } : m));
    await api.put('settings', { id: 'neuroMaps', maps, current: get().mapId });
    set({ maps });
  },
  deleteMap: async () => {
    const { mapId, nodes, edges, groups } = get();
    await Promise.all([
      ...nodes.map((n) => api.remove('neuroNodes', n.id)), ...edges.map((e) => api.remove('neuroEdges', e.id)), ...groups.map((g) => api.remove('neuroGroups', g.id)),
    ]);
    let maps = get().maps.filter((m) => m.id !== mapId);
    if (!maps.length) maps = [{ id: 'default', name: '' }];
    await api.put('settings', { id: 'neuroMaps', maps, current: maps[0].id });
    set({ maps });
    await get().load();
  },

  addMails: async (msgs, at) => {
    const { nodes, mapId, pool } = get();
    const existing = new Set(nodes.filter((n) => n.kind === 'mail').map((n) => n.ref));
    const added: NNode[] = [];
    const cx = at?.x ?? 0, cy = at?.y ?? 0;
    msgs.forEach((m, i) => {
      pool.set(m.id, m);
      if (existing.has(m.id)) return;
      const a = (i / Math.max(1, msgs.length)) * Math.PI * 2;
      const r = 40 + msgs.length * 6;
      added.push({
        id: uid('n'), mapId, kind: 'mail', ref: m.id, x: cx + Math.cos(a) * r + Math.random() * 10, y: cy + Math.sin(a) * r + Math.random() * 10,
        label: m.subject, snap: { subject: m.subject, from: m.from.email, fromName: m.from.name, date: m.date },
      });
    });
    await Promise.all(added.map((n) => api.put('neuroNodes', n)));
    set({ nodes: [...get().nodes, ...added], pool: new Map(pool) });
    return [...added, ...get().nodes.filter((n) => n.kind === 'mail' && msgs.some((m) => m.id === n.ref) && !added.includes(n))];
  },

  addRef: async (kind, items) => {
    const { mapId, nodes } = get();
    const out: NNode[] = [];
    const created: NNode[] = [];
    items.forEach((it, i) => {
      const ex = nodes.find((n) => n.kind === kind && n.ref === it.ref);
      if (ex) { out.push(ex); return; }
      const a = (i / Math.max(1, items.length)) * Math.PI * 2;
      const n: NNode = { id: uid('n'), mapId, kind, ref: it.ref, x: Math.cos(a) * 160 + Math.random() * 20, y: Math.sin(a) * 160 + Math.random() * 20, label: it.label, color: PILL_COLOR[kind] };
      created.push(n);
      out.push(n);
    });
    for (const n of created) await api.put('neuroNodes', n);
    set({ nodes: [...get().nodes, ...created] });
    return out;
  },

  addTopic: async (label, at) => {
    const n: NNode = { id: uid('n'), mapId: get().mapId, kind: 'topic', ref: '', x: at?.x ?? 0, y: at?.y ?? 0, label, color: '#5e3feb' };
    await api.put('neuroNodes', n);
    set({ nodes: [...get().nodes, n] });
    return n;
  },

  addGroup: async (spec, absorb = []) => {
    const { mapId } = get();
    const g: NGroup = { id: uid('g'), mapId, name: spec.name, rule: spec.rule, collapsed: true, color: spec.color ?? '#5e3feb', icon: GROUP_ICONS[spec.rule.by] };
    // posição: centro dos nós absorvidos
    const absorbed = get().nodes.filter((n) => absorb.includes(n.id));
    const x = absorbed.length ? absorbed.reduce((s, n) => s + n.x, 0) / absorbed.length : (Math.random() - 0.5) * 200;
    const y = absorbed.length ? absorbed.reduce((s, n) => s + n.y, 0) / absorbed.length : (Math.random() - 0.5) * 200;
    const node: NNode = { id: uid('n'), mapId, kind: 'group', ref: g.id, x, y, label: g.name, color: g.color };
    await api.put('neuroGroups', g);
    await api.put('neuroNodes', node);
    // sinapses dos nós absorvidos passam para o grupo
    const absorbSet = new Set(absorb);
    const kept: NEdge[] = [];
    const seen = new Set<string>();
    for (const e of get().edges) {
      let { source, target } = e;
      if (absorbSet.has(source)) source = node.id;
      if (absorbSet.has(target)) target = node.id;
      if (source === target) { await api.remove('neuroEdges', e.id); continue; }
      const key = [source, target].sort().join('|') + e.type;
      if (seen.has(key)) { await api.remove('neuroEdges', e.id); continue; }
      seen.add(key);
      const ne = { ...e, source, target };
      if (ne.source !== e.source || ne.target !== e.target) await api.put('neuroEdges', ne);
      kept.push(ne);
    }
    await Promise.all(absorb.map((id) => api.remove('neuroNodes', id)));
    set({ groups: [...get().groups, g], nodes: [...get().nodes.filter((n) => !absorbSet.has(n.id)), node], edges: kept, selected: [node.id], selectedEdge: null, layoutTick: get().layoutTick + 1 });
    return node;
  },

  updateGroup: async (id, patch) => {
    const groups = get().groups.map((g) => (g.id === id ? { ...g, ...patch, icon: patch.rule ? GROUP_ICONS[patch.rule.by] : g.icon } : g));
    const g = groups.find((x) => x.id === id);
    if (g) await api.put('neuroGroups', g);
    const nodes = get().nodes.map((n) => (n.kind === 'group' && n.ref === id ? { ...n, label: g?.name, color: g?.color ?? n.color } : n));
    for (const n of nodes) if (n.kind === 'group' && n.ref === id) await api.put('neuroNodes', n);
    set({ groups, nodes, layoutTick: patch.collapsed !== undefined ? get().layoutTick + 1 : get().layoutTick });
  },

  ungroup: async (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId);
    const g = node && get().groups.find((x) => x.id === node.ref);
    if (!node || !g) return;
    const members = groupMembers(g, [...get().pool.values()]);
    await api.remove('neuroGroups', g.id);
    await get().removeNodes([nodeId]);
    set({ groups: get().groups.filter((x) => x.id !== g.id) });
    await get().addMails(members.slice(0, 60), { x: node.x, y: node.y });
    set({ layoutTick: get().layoutTick + 1 });
  },

  link: async (pairs, opts = {}) => {
    const { edges, mapId } = get();
    const out: NEdge[] = [];
    for (const [a, b] of pairs) {
      if (a === b) continue;
      if (edges.some((e) => (e.source === a && e.target === b) || (e.source === b && e.target === a && !e.directed))) continue;
      out.push({ id: uid('e'), mapId, source: a, target: b, type: opts.type ?? 'related', label: opts.label ?? '', weight: opts.weight ?? 2, directed: opts.directed ?? false, createdAt: new Date().toISOString() });
    }
    await Promise.all(out.map((e) => api.put('neuroEdges', e)));
    set({ edges: [...get().edges, ...out], layoutTick: get().layoutTick + 1 });
    return out;
  },

  updateEdge: async (id, patch) => {
    const edges = get().edges.map((e) => (e.id === id ? { ...e, ...patch } : e));
    const e = edges.find((x) => x.id === id);
    if (e) await api.put('neuroEdges', e);
    set({ edges });
  },
  removeEdge: async (id) => {
    await api.remove('neuroEdges', id);
    set({ edges: get().edges.filter((e) => e.id !== id), selectedEdge: get().selectedEdge === id ? null : get().selectedEdge });
  },

  removeNodes: async (ids) => {
    const set_ = new Set(ids);
    const nodes = get().nodes.filter((n) => set_.has(n.id));
    const edges = get().edges.filter((e) => set_.has(e.source) || set_.has(e.target));
    await Promise.all([...nodes.map((n) => api.remove('neuroNodes', n.id)), ...edges.map((e) => api.remove('neuroEdges', e.id))]);
    for (const n of nodes) if (n.kind === 'group') { await api.remove('neuroGroups', n.ref); }
    const goneGroups = new Set(nodes.filter((n) => n.kind === 'group').map((n) => n.ref));
    set({
      nodes: get().nodes.filter((n) => !set_.has(n.id)),
      edges: get().edges.filter((e) => !set_.has(e.source) && !set_.has(e.target)),
      groups: get().groups.filter((g) => !goneGroups.has(g.id)),
      selected: get().selected.filter((s) => !set_.has(s)),
      layoutTick: get().layoutTick + 1,
    });
  },

  updateNode: async (id, patch) => {
    const nodes = get().nodes.map((n) => (n.id === id ? { ...n, ...patch } : n));
    const n = nodes.find((x) => x.id === id);
    if (n) await api.put('neuroNodes', n);
    set({ nodes, layoutTick: patch.pinned === false ? get().layoutTick + 1 : get().layoutTick });
  },

  savePositions: (pos) => {
    const byId = new Map(get().nodes.map((n) => [n.id, n]));
    for (const p of pos) {
      const n = byId.get(p.id);
      if (!n) continue;
      n.x = p.x; n.y = p.y; // mutação intencional: evita re-render a cada quadro
      if (p.pinned !== undefined) n.pinned = p.pinned;
      pendingPos.set(n.id, n);
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const list = [...pendingPos.values()];
      pendingPos.clear();
      void Promise.all(list.map((n) => api.put('neuroNodes', { ...n })));
    }, 600);
  },

  select: (ids, edge = null) => set({ selected: ids, selectedEdge: edge }),
  set: (p) => set(p),
}));

export function newId(p: string) { return uid(p); }
