// Tela do Neuro Mails: SVG + d3-force com atualização imperativa (60 fps com centenas de nós).
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { mailKind } from '../../lib/mailIcons';
import type { MessageSummary } from '../../lib/types';
import { ensureContrast, mix } from '../../theme/color';
import { LIcon } from '../../ui/LIcon';
import { EDGE_HUES, groupMembers, useNeuro, type EdgeType, type NEdge, type NGroup } from './store';
import { isPill, PILL_COLOR, PILL_ICON } from './store';

export interface SimNode extends SimulationNodeDatum {
  id: string;
  kind: 'mail' | 'group' | 'topic' | 'member';
  ref: string; // msgId (mail/member) ou groupId
  r: number;
  hub?: string; // nó do grupo (para membros virtuais)
  w?: number; // largura do tópico
}
interface SimLink extends SimulationLinkDatum<SimNode> { id: string; virtual?: boolean; type?: EdgeType; weight?: number }

export interface Palette {
  bg: string; surface: string; surface2: string; text: string; muted: string; accent: string; accentFg: string; accentText: string;
  border: string; warning: string; danger: string; success: string;
}

const VARS: [keyof Palette, string][] = [
  ['bg', '--bg'], ['surface', '--surface'], ['surface2', '--surface-2'], ['text', '--text'], ['muted', '--muted'], ['accent', '--accent'],
  ['accentFg', '--accent-fg'], ['accentText', '--accent-text'], ['border', '--border'], ['warning', '--warning'], ['danger', '--danger'], ['success', '--success'],
];

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const p = {} as Palette;
  for (const [k, v] of VARS) p[k] = cs.getPropertyValue(v).trim() || (k === 'bg' || k === 'surface' ? '#ffffff' : '#5e3feb');
  return p;
}

/** Lê as cores do tema e acompanha mudanças de tema em tempo real. */
export function usePalette(): Palette {
  const [p, setP] = useState(readPalette);
  useEffect(() => {
    const mo = new MutationObserver(() => setP(readPalette()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-mode'] });
    return () => mo.disconnect();
  }, []);
  return p;
}

const measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
const widthCache = new Map<string, number>();
function textWidth(s: string, size = 11, weight = 600): number {
  const key = `${weight}|${size}|${s}`;
  const c = widthCache.get(key);
  if (c != null) return c;
  let w = s.length * size * 0.58;
  if (measureCtx) {
    measureCtx.font = `${weight} ${size}px Inter, 'Segoe UI', system-ui, sans-serif`;
    w = measureCtx.measureText(s).width;
  }
  widthCache.set(key, w);
  return w;
}
const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export const edgeColor = (type: EdgeType, p: Palette) => ensureContrast(EDGE_HUES[type] ?? EDGE_HUES.related, p.bg, 3);

/** Controles imperativos expostos ao restante da tela (toolbar, atalhos). */
export const canvasControls = {
  fit: () => {},
  zoomBy: (_f: number) => {},
  centerOn: (_id: string) => {},
  ensureVisible: (_id: string) => {},
  worldCenter: () => ({ x: 0, y: 0 }),
  simNodes: () => [] as SimNode[],
  svg: () => null as SVGSVGElement | null,
  palette: () => null as Palette | null,
};

export interface CanvasProps {
  onOpen: (nodeId: string) => void;
  onContext: (nodeId: string, x: number, y: number) => void;
  onLinkTo: (from: string, to: string) => void;
}

type Mode =
  | { type: 'none' }
  | { type: 'pan'; sx: number; sy: number; vx: number; vy: number; moved: boolean }
  | { type: 'drag'; ids: string[]; offs: Map<string, { dx: number; dy: number }>; sx: number; sy: number; moved: boolean; hit: string; additive: boolean; timer?: ReturnType<typeof setTimeout>; touch: boolean }
  | { type: 'link'; from: string }
  | { type: 'box'; x0: number; y0: number; x1: number; y1: number; additive: boolean }
  | { type: 'pinch'; d0: number; k0: number; cx: number; cy: number; vx: number; vy: number };

export function NeuroCanvas({ onOpen, onContext, onLinkTo }: CanvasProps) {
  const t = useT();
  const pal = usePalette();
  const nodes = useNeuro((s) => s.nodes);
  const edges = useNeuro((s) => s.edges);
  const groups = useNeuro((s) => s.groups);
  const pool = useNeuro((s) => s.pool);
  const selected = useNeuro((s) => s.selected);
  const selectedEdge = useNeuro((s) => s.selectedEdge);
  const highlight = useNeuro((s) => s.highlight.trim().toLowerCase());
  const hiddenTypes = useNeuro((s) => s.hiddenTypes);
  const layoutTick = useNeuro((s) => s.layoutTick);
  const linkFrom = useNeuro((s) => s.linkFrom);

  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<SVGGElement>(null);
  const previewRef = useRef<SVGLineElement>(null);
  const boxRef = useRef<SVGRectElement>(null);
  const view = useRef({ x: 0, y: 0, k: 1 });
  const [k, setK] = useState(1);
  const simRef = useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodes = useRef(new Map<string, SimNode>());
  const nodeEls = useRef(new Map<string, SVGGElement>());
  const edgeEls = useRef(new Map<string, { path: SVGPathElement | null; hit: SVGPathElement | null; label: SVGGElement | null }>());
  const mode = useRef<Mode>({ type: 'none' });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [hover, setHover] = useState<string | null>(null);
  const [, force] = useState(0);
  const firstFit = useRef(true);

  const poolArr = useMemo(() => [...pool.values()], [pool]);
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const membersByGroup = useMemo(() => {
    const m = new Map<string, MessageSummary[]>();
    for (const g of groups) m.set(g.id, groupMembers(g, poolArr).sort((a, b) => b.date.localeCompare(a.date)));
    return m;
  }, [groups, poolArr]);

  // ---------- grafo de simulação ----------
  const graph = useMemo(() => {
    const onMap = new Set(nodes.filter((n) => n.kind === 'mail').map((n) => n.ref));
    const list: SimNode[] = [];
    const links: SimLink[] = [];
    const prev = simNodes.current;
    const next = new Map<string, SimNode>();
    const take = (id: string, init: Omit<SimNode, 'id'>, x: number, y: number, pinned?: boolean) => {
      let s = prev.get(id);
      if (!s) s = { id, ...init, x, y };
      else Object.assign(s, init);
      if (pinned) { s.fx = x; s.fy = y; s.x = x; s.y = y; } else { s.fx = undefined; s.fy = undefined; }
      next.set(id, s);
      list.push(s);
      return s;
    };
    for (const n of nodes) {
      if (n.kind === 'group') {
        const count = membersByGroup.get(n.ref)?.length ?? 0;
        const hub = take(n.id, { kind: 'group', ref: n.ref, r: 30 + Math.min(18, Math.sqrt(count) * 3) }, n.x, n.y, n.pinned);
        const g = groupById.get(n.ref);
        if (g && !g.collapsed) {
          const members = (membersByGroup.get(g.id) ?? []).filter((m) => !onMap.has(m.id)).slice(0, 24);
          members.forEach((m, i) => {
            const a = (i / members.length) * Math.PI * 2;
            const id = `v:${n.id}:${m.id}`;
            take(id, { kind: 'member', ref: m.id, r: 14, hub: n.id }, (hub.x ?? 0) + Math.cos(a) * 95, (hub.y ?? 0) + Math.sin(a) * 95, false);
            links.push({ id: `vl:${id}`, source: n.id, target: id, virtual: true });
          });
        }
      } else if (isPill(n.kind)) {
        const w = Math.max(80, textWidth(trunc(n.label ?? '', 32), 13, 700) + 40);
        take(n.id, { kind: 'topic', ref: '', r: w / 2, w }, n.x, n.y, n.pinned);
      } else {
        const subj = pool.get(n.ref)?.subject ?? n.snap?.subject ?? '';
        take(n.id, { kind: 'mail', ref: n.ref, r: 20, w: textWidth(trunc(subj, 24)) + 16 }, n.x, n.y, n.pinned);
      }
    }
    for (const e of edges) if (next.has(e.source) && next.has(e.target)) links.push({ id: e.id, source: e.source, target: e.target, type: e.type, weight: e.weight });
    simNodes.current = next;
    return { list, links };
    // layoutTick força reconstrução quando a estrutura muda
  }, [nodes, edges, groupById, membersByGroup, layoutTick, pool]);

  // ---------- simulação ----------
  useEffect(() => {
    const sim = simRef.current ?? forceSimulation<SimNode, SimLink>();
    simRef.current = sim;
    sim.nodes(graph.list)
      .force('charge', forceManyBody<SimNode>().strength((d) => (d.kind === 'group' ? -520 : d.kind === 'member' ? -90 : -240)).distanceMax(600))
      .force('link', forceLink<SimNode, SimLink>(graph.links).id((d) => d.id).distance((l) => (l.virtual ? 85 : 120 - (l.weight ?? 2) * 8)).strength((l) => (l.virtual ? 0.9 : 0.35)))
      .force('collide', forceCollide<SimNode>().radius((d) => (d.kind === 'topic' ? (d.w ?? 80) / 2 + 8 : d.kind === 'mail' ? Math.max(d.r + 24, Math.min(78, (d.w ?? 0) / 2 + 4)) : d.kind === 'group' ? d.r + 40 : d.r + 10)).strength(0.85))
      .force('x', forceX<SimNode>(0).strength(0.035))
      .force('y', forceY<SimNode>(0).strength(0.045))
      .on('tick', paint)
      .on('end', () => {
        const pos = graph.list.filter((n) => n.kind !== 'member' && n.fx == null).map((n) => ({ id: n.id, x: n.x ?? 0, y: n.y ?? 0 }));
        if (pos.length) useNeuro.getState().savePositions(pos);
      });
    sim.alpha(firstFit.current ? 0.9 : 0.5).restart();
    paint();
    if (firstFit.current && graph.list.length) {
      // pré-aquece para o primeiro enquadramento já sair organizado
      sim.tick(80);
      paint();
      fit();
      firstFit.current = false;
    }
    return () => { sim.on('tick', null).on('end', null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph]);

  useEffect(() => () => { simRef.current?.stop(); }, []);

  // ---------- pintura imperativa ----------
  function edgeGeometry(s: SimNode, tN: SimNode, idx: number) {
    const sx = s.x ?? 0, sy = s.y ?? 0, tx = tN.x ?? 0, ty = tN.y ?? 0;
    const dx = tx - sx, dy = ty - sy;
    const len = Math.hypot(dx, dy) || 1;
    const curv = 0.12 + idx * 0.12;
    const cx = (sx + tx) / 2 - (dy / len) * len * curv, cy = (sy + ty) / 2 + (dx / len) * len * curv;
    const rS = s.kind === 'topic' ? 18 : s.r + 2, rT = tN.kind === 'topic' ? 20 : tN.r + 5;
    const ux = sx - cx, uy = sy - cy, ul = Math.hypot(ux, uy) || 1;
    const vx = tx - cx, vy = ty - cy, vl = Math.hypot(vx, vy) || 1;
    const x1 = sx - (ux / ul) * rS, y1 = sy - (uy / ul) * rS;
    const x2 = tx - (vx / vl) * rT, y2 = ty - (vy / vl) * rT;
    const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2, my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;
    return { d: `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`, mx, my };
  }

  const pairIndex = useMemo(() => {
    const m = new Map<string, number>();
    const count = new Map<string, number>();
    for (const e of edges) {
      const key = [e.source, e.target].sort().join('|');
      const i = count.get(key) ?? 0;
      count.set(key, i + 1);
      m.set(e.id, i);
    }
    return m;
  }, [edges]);

  function paint() {
    for (const [id, el] of nodeEls.current) {
      const n = simNodes.current.get(id);
      if (n) el.setAttribute('transform', `translate(${(n.x ?? 0).toFixed(1)},${(n.y ?? 0).toFixed(1)})`);
    }
    for (const l of graph.links) {
      const s = l.source as SimNode, tN = l.target as SimNode;
      if (typeof s !== 'object' || typeof tN !== 'object') continue;
      const els = edgeEls.current.get(l.id);
      if (!els) continue;
      const g = edgeGeometry(s, tN, l.virtual ? 0 : pairIndex.get(l.id) ?? 0);
      els.path?.setAttribute('d', g.d);
      els.hit?.setAttribute('d', g.d);
      els.label?.setAttribute('transform', `translate(${g.mx.toFixed(1)},${g.my.toFixed(1)})`);
    }
  }

  function applyView() {
    const v = view.current;
    viewportRef.current?.setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`);
  }

  function fit() {
    const wrap = wrapRef.current;
    const list = [...simNodes.current.values()];
    if (!wrap || !list.length) { view.current = { x: (wrap?.clientWidth ?? 800) / 2, y: (wrap?.clientHeight ?? 600) / 2, k: 1 }; applyView(); setK(1); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of list) {
      const r = n.kind === 'topic' ? (n.w ?? 80) / 2 : n.r + 30;
      x0 = Math.min(x0, (n.x ?? 0) - r); y0 = Math.min(y0, (n.y ?? 0) - r);
      x1 = Math.max(x1, (n.x ?? 0) + r); y1 = Math.max(y1, (n.y ?? 0) + r + 30);
    }
    const panel = wrap.parentElement?.querySelector('.nm-right') as HTMLElement | null;
    const mobile = window.innerWidth < 900;
    const inset = panel && !mobile ? panel.offsetWidth + 12 : 0;
    const bottom = panel && mobile && panel.offsetHeight ? panel.offsetHeight : 0;
    const W = wrap.clientWidth - inset, H = wrap.clientHeight - bottom, pad = mobile ? 28 : 50;
    const kk = Math.max(0.2, Math.min(1.6, Math.min((W - pad * 2) / (x1 - x0 || 1), (H - pad * 2) / (y1 - y0 || 1))));
    view.current = { k: kk, x: W / 2 - ((x0 + x1) / 2) * kk, y: H / 2 - ((y0 + y1) / 2) * kk };
    applyView();
    setK(kk);
  }

  function zoomAt(f: number, sx: number, sy: number) {
    const v = view.current;
    const nk = Math.max(0.15, Math.min(3.2, v.k * f));
    const wx = (sx - v.x) / v.k, wy = (sy - v.y) / v.k;
    view.current = { k: nk, x: sx - wx * nk, y: sy - wy * nk };
    applyView();
    setK(nk);
  }

  canvasControls.fit = fit;
  canvasControls.zoomBy = (f) => { const w = wrapRef.current; if (w) zoomAt(f, w.clientWidth / 2, w.clientHeight / 2); };
  canvasControls.centerOn = (id) => {
    const n = simNodes.current.get(id);
    const w = wrapRef.current;
    if (!n || !w) return;
    const v = view.current;
    view.current = { ...v, x: w.clientWidth / 2 - (n.x ?? 0) * v.k, y: w.clientHeight / 2 - (n.y ?? 0) * v.k };
    applyView();
  };
  canvasControls.ensureVisible = (id) => {
    const n = simNodes.current.get(id);
    const w = wrapRef.current;
    if (!n || !w) return;
    const panel = w.parentElement?.querySelector('.nm-right') as HTMLElement | null;
    const inset = panel && window.innerWidth >= 900 ? panel.offsetWidth + 24 : 0;
    const v = view.current;
    const sx = (n.x ?? 0) * v.k + v.x, sy = (n.y ?? 0) * v.k + v.y;
    const maxX = w.clientWidth - inset - 60, maxY = w.clientHeight - (window.innerWidth < 900 ? w.clientHeight * 0.6 : 80);
    let dx = 0, dy = 0;
    if (sx > maxX) dx = maxX - sx; else if (sx < 60) dx = 60 - sx;
    if (sy > maxY) dy = maxY - sy; else if (sy < 60) dy = 60 - sy;
    if (!dx && !dy) return;
    const from = { ...v };
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 260);
      const e = 1 - Math.pow(1 - p, 3);
      view.current = { ...from, x: from.x + dx * e, y: from.y + dy * e };
      applyView();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  canvasControls.worldCenter = () => {
    const w = wrapRef.current, v = view.current;
    if (!w) return { x: 0, y: 0 };
    return { x: (w.clientWidth / 2 - v.x) / v.k, y: (w.clientHeight / 2 - v.y) / v.k };
  };
  canvasControls.simNodes = () => [...simNodes.current.values()];
  canvasControls.svg = () => svgRef.current;
  canvasControls.palette = () => pal;

  useEffect(() => { applyView(); });

  // ---------- interação ----------
  const local = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toWorld = (p: { x: number; y: number }) => ({ x: (p.x - view.current.x) / view.current.k, y: (p.y - view.current.y) / view.current.k });
  const nodeAt = (cx: number, cy: number): string | null => {
    const el = document.elementFromPoint(cx, cy)?.closest('[data-node]');
    return el?.getAttribute('data-node') ?? null;
  };

  function clickNode(id: string, additive: boolean) {
    const st = useNeuro.getState();
    if (st.linkFrom) {
      if (st.linkFrom !== id) onLinkTo(st.linkFrom, id);
      st.set({ linkFrom: null });
      return;
    }
    if (additive) st.select(st.selected.includes(id) ? st.selected.filter((x) => x !== id) : [...st.selected, id]);
    else st.select([id]);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button === 2) return;
    const svg = svgRef.current!;
    svg.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      if (mode.current.type === 'drag' && mode.current.timer) clearTimeout(mode.current.timer);
      const [a, b] = [...pointers.current.values()];
      mode.current = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), k0: view.current.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: view.current.x, vy: view.current.y };
      return;
    }
    const target = e.target as Element;
    const edgeEl = target.closest('[data-edge]');
    const nodeEl = target.closest('[data-node]');
    if (nodeEl) {
      const id = nodeEl.getAttribute('data-node')!;
      if (target.closest('[data-handle]') || e.altKey) {
        mode.current = { type: 'link', from: id };
        const n = simNodes.current.get(id);
        const pl = previewRef.current;
        if (pl && n) { pl.setAttribute('x1', String(n.x)); pl.setAttribute('y1', String(n.y)); pl.setAttribute('x2', String(n.x)); pl.setAttribute('y2', String(n.y)); pl.style.display = 'block'; }
        return;
      }
      const st = useNeuro.getState();
      const additive = e.ctrlKey || e.metaKey || e.shiftKey;
      const ids = st.selected.includes(id) && !additive ? st.selected.filter((x) => simNodes.current.has(x)) : [id];
      const w = toWorld(p);
      const offs = new Map<string, { dx: number; dy: number }>();
      for (const x of ids) { const n = simNodes.current.get(x); if (n) offs.set(x, { dx: (n.x ?? 0) - w.x, dy: (n.y ?? 0) - w.y }); }
      const touch = e.pointerType === 'touch';
      const m: Mode = { type: 'drag', ids, offs, sx: p.x, sy: p.y, moved: false, hit: id, additive, touch };
      if (touch) m.timer = setTimeout(() => {
        if (mode.current === m && !m.moved) {
          const s2 = useNeuro.getState();
          s2.select(s2.selected.includes(id) ? s2.selected.filter((x) => x !== id) : [...s2.selected, id]);
          navigator.vibrate?.(20);
          mode.current = { type: 'none' };
        }
      }, 480);
      mode.current = m;
      return;
    }
    if (edgeEl) {
      useNeuro.getState().select([], edgeEl.getAttribute('data-edge'));
      mode.current = { type: 'none' };
      return;
    }
    if (e.shiftKey) {
      mode.current = { type: 'box', x0: p.x, y0: p.y, x1: p.x, y1: p.y, additive: e.ctrlKey || e.metaKey };
      return;
    }
    mode.current = { type: 'pan', sx: p.x, sy: p.y, vx: view.current.x, vy: view.current.y, moved: false };
  }

  function onPointerMove(e: React.PointerEvent) {
    const p = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    const m = mode.current;
    if (m.type === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const nk = Math.max(0.15, Math.min(3.2, (m.k0 * d) / (m.d0 || 1)));
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const wx = (m.cx - m.vx) / m.k0, wy = (m.cy - m.vy) / m.k0;
      view.current = { k: nk, x: cx - wx * nk, y: cy - wy * nk };
      applyView();
      return;
    }
    if (m.type === 'pan') {
      if (Math.hypot(p.x - m.sx, p.y - m.sy) > 3) m.moved = true;
      view.current = { ...view.current, x: m.vx + p.x - m.sx, y: m.vy + p.y - m.sy };
      applyView();
    } else if (m.type === 'drag') {
      if (!m.moved && Math.hypot(p.x - m.sx, p.y - m.sy) < 4) return;
      if (!m.moved && m.timer) clearTimeout(m.timer);
      m.moved = true;
      const w = toWorld(p);
      for (const [id, o] of m.offs) {
        const n = simNodes.current.get(id);
        if (n) { n.fx = w.x + o.dx; n.fy = w.y + o.dy; }
      }
      simRef.current?.alphaTarget(0.25).restart();
    } else if (m.type === 'link') {
      const w = toWorld(p);
      previewRef.current?.setAttribute('x2', String(w.x));
      previewRef.current?.setAttribute('y2', String(w.y));
    } else if (m.type === 'box') {
      m.x1 = p.x; m.y1 = p.y;
      const r = boxRef.current;
      if (r) {
        r.style.display = 'block';
        r.setAttribute('x', String(Math.min(m.x0, m.x1))); r.setAttribute('y', String(Math.min(m.y0, m.y1)));
        r.setAttribute('width', String(Math.abs(m.x1 - m.x0))); r.setAttribute('height', String(Math.abs(m.y1 - m.y0)));
      }
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    const m = mode.current;
    mode.current = { type: 'none' };
    const st = useNeuro.getState();
    if (m.type === 'pinch') { setK(view.current.k); return; }
    if (m.type === 'pan') {
      if (!m.moved) {
        if (st.linkFrom) st.set({ linkFrom: null });
        else st.select([]);
      }
    } else if (m.type === 'drag') {
      if (m.timer) clearTimeout(m.timer);
      simRef.current?.alphaTarget(0);
      if (!m.moved) { clickNode(m.hit, m.additive); return; }
      const pos: { id: string; x: number; y: number; pinned: boolean }[] = [];
      for (const id of m.ids) {
        const n = simNodes.current.get(id);
        if (!n) continue;
        if (n.kind === 'member') { n.fx = undefined; n.fy = undefined; continue; }
        pos.push({ id, x: n.fx ?? n.x ?? 0, y: n.fy ?? n.y ?? 0, pinned: true });
      }
      st.savePositions(pos);
      force((x) => x + 1);
    } else if (m.type === 'link') {
      if (previewRef.current) previewRef.current.style.display = 'none';
      const to = nodeAt(e.clientX, e.clientY);
      if (to && to !== m.from) onLinkTo(m.from, to);
    } else if (m.type === 'box') {
      if (boxRef.current) boxRef.current.style.display = 'none';
      const a = toWorld({ x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1) });
      const b = toWorld({ x: Math.max(m.x0, m.x1), y: Math.max(m.y0, m.y1) });
      const hit = [...simNodes.current.values()].filter((n) => (n.x ?? 0) >= a.x && (n.x ?? 0) <= b.x && (n.y ?? 0) >= a.y && (n.y ?? 0) <= b.y).map((n) => n.id);
      st.select(m.additive ? [...new Set([...st.selected, ...hit])] : hit);
    }
  }

  function onWheel(e: React.WheelEvent) {
    const p = local(e);
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), p.x, p.y);
  }

  useEffect(() => {
    // impede a rolagem da página com a roda sobre a tela
    const el = svgRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    return () => el.removeEventListener('wheel', stop);
  }, []);

  // ---------- derivação visual ----------
  const selSet = useMemo(() => new Set(selected), [selected]);
  const neighbors = useMemo(() => {
    if (!hover) return null;
    const s = new Set([hover]);
    for (const l of graph.links) {
      const a = typeof l.source === 'object' ? (l.source as SimNode).id : String(l.source);
      const b = typeof l.target === 'object' ? (l.target as SimNode).id : String(l.target);
      if (a === hover) s.add(b);
      if (b === hover) s.add(a);
    }
    return s;
  }, [hover, graph]);

  const matchHighlight = (n: SimNode): boolean => {
    if (!highlight) return false;
    if (n.kind === 'group') { const g = groupById.get(n.ref); return !!g && g.name.toLowerCase().includes(highlight); }
    if (n.kind === 'topic') return (nodes.find((x) => x.id === n.id)?.label ?? '').toLowerCase().includes(highlight);
    const m = pool.get(n.ref);
    const snap = nodes.find((x) => x.id === n.id)?.snap;
    return `${m?.subject ?? snap?.subject ?? ''} ${m?.from.email ?? snap?.from ?? ''} ${m?.from.name ?? ''}`.toLowerCase().includes(highlight);
  };

  const showLabels = k >= 0.55;
  const font = "Inter, 'Segoe UI', system-ui, sans-serif";
  const labelPill = (lines: { text: string; weight?: number; size?: number; color?: string }[], y: number) => {
    const w = Math.max(...lines.map((l) => textWidth(l.text, l.size ?? 11, l.weight ?? 600))) + 14;
    const h = lines.length * 14 + 6;
    return (
      <g transform={`translate(0,${y})`} className="nm-label">
        <rect x={-w / 2} y={0} width={w} height={h} rx={7} fill={pal.surface} fillOpacity={0.94} stroke={pal.border} />
        {lines.map((l, i) => (
          <text key={i} x={0} y={14 + i * 14} textAnchor="middle" fontSize={l.size ?? 11} fontWeight={l.weight ?? 600} fill={l.color ?? pal.text} fontFamily={font}>{l.text}</text>
        ))}
      </g>
    );
  };

  const renderNode = (n: SimNode) => {
    const isSel = selSet.has(n.id);
    const dim = (neighbors && !neighbors.has(n.id)) || (!!highlight && !matchHighlight(n));
    const hl = !!highlight && matchHighlight(n);
    const isHover = hover === n.id;
    const common = {
      'data-node': n.id,
      className: `nm-node ${dim ? 'is-dim' : ''} ${isSel ? 'is-sel' : ''} ${linkFrom ? 'is-linkable' : ''}`,
      transform: `translate(${(n.x ?? 0).toFixed(1)},${(n.y ?? 0).toFixed(1)})`,
      ref: (el: SVGGElement | null) => { if (el) nodeEls.current.set(n.id, el); else nodeEls.current.delete(n.id); },
      onPointerEnter: () => setHover(n.id),
      onPointerLeave: () => setHover((h) => (h === n.id ? null : h)),
      onDoubleClick: () => onOpen(n.id),
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); onContext(n.id, e.clientX, e.clientY); },
    };
    const handle = (r: number) => (isSel || isHover) && n.kind !== 'member' ? (
      <g data-handle="1" className="nm-handle" transform={`translate(${r + 7},0)`}>
        <circle r={9} fill="transparent" />
        <circle r={5} fill={pal.accent} stroke={pal.bg} strokeWidth={2} />
      </g>
    ) : null;
    const ring = (r: number) => (
      <>
        {hl && <circle r={r + 9} fill="none" stroke={pal.warning} strokeWidth={3} strokeOpacity={0.9} />}
        {isSel && <circle r={r + 5} fill="none" stroke={pal.accentText} strokeWidth={2.5} />}
      </>
    );

    if (n.kind === 'group') {
      const g = groupById.get(n.ref) as NGroup | undefined;
      const members = membersByGroup.get(n.ref) ?? [];
      const unread = members.filter((m) => !m.seen).length;
      const base = g?.color ?? pal.accent;
      const stroke = ensureContrast(base, pal.bg, 3);
      const fill = mix(pal.surface, base, 0.2);
      const iconC = ensureContrast(base, fill, 3);
      const count = String(members.length);
      const bw = Math.max(22, textWidth(count, 11, 800) + 12);
      return (
        <g key={n.id} {...common}>
          {ring(n.r)}
          <circle r={n.r} fill={fill} stroke={stroke} strokeWidth={2.5} />
          <circle r={n.r - 6} fill="none" stroke={stroke} strokeOpacity={0.35} strokeDasharray="3 4" />
          <g transform="translate(-12,-12)"><LIcon name={g?.icon ?? 'layers'} size={24} color={iconC} strokeWidth={2} /></g>
          <g transform={`translate(${n.r * 0.72},${-n.r * 0.72})`}>
            <rect x={-bw / 2} y={-11} width={bw} height={22} rx={11} fill={pal.accent} stroke={pal.bg} strokeWidth={2} />
            <text x={0} y={4} textAnchor="middle" fontSize={11} fontWeight={800} fill={pal.accentFg} fontFamily={font}>{count}</text>
          </g>
          {(showLabels || isSel || isHover) && labelPill([
            { text: trunc(g?.name ?? t('neuro.group'), 30), weight: 700, size: 12 },
            { text: t('neuro.counter', { n: members.length, u: unread }), weight: 500, size: 10.5, color: pal.muted },
          ], n.r + 8)}
          {handle(n.r)}
        </g>
      );
    }

    if (n.kind === 'topic') {
      const node = nodes.find((x) => x.id === n.id);
      const pk = node?.kind ?? 'topic';
      const base = node?.color ?? PILL_COLOR[pk] ?? pal.accent;
      const w = n.w ?? 80;
      const fill = mix(pal.surface, base, 0.24);
      return (
        <g key={n.id} {...common}>
          {hl && <rect x={-w / 2 - 7} y={-24} width={w + 14} height={48} rx={22} fill="none" stroke={pal.warning} strokeWidth={3} />}
          {isSel && <rect x={-w / 2 - 4} y={-21} width={w + 8} height={42} rx={20} fill="none" stroke={pal.accentText} strokeWidth={2.5} />}
          <rect x={-w / 2} y={-17} width={w} height={34} rx={17} fill={fill} stroke={ensureContrast(base, pal.bg, 3)} strokeWidth={2} />
          <g transform={`translate(${-w / 2 + 12},-8)`}><LIcon name={PILL_ICON[pk] ?? 'lightbulb'} size={16} color={ensureContrast(base, fill, 3)} /></g>
          <text x={12} y={4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill={ensureContrast(pal.text, fill, 4.5)} fontFamily={font}>{trunc(node?.label ?? '', 32)}</text>
          {handle(w / 2)}
        </g>
      );
    }

    // e-mail (no mapa ou membro virtual de grupo expandido)
    const m = pool.get(n.ref);
    const snap = nodes.find((x) => x.id === n.id)?.snap;
    const kind = m ? mailKind(m) : { icon: 'mail', color: '#64748b' };
    const node = n.kind === 'mail' ? nodes.find((x) => x.id === n.id) : undefined;
    const base = node?.color ?? kind.color;
    const fill = mix(pal.surface, base, 0.2);
    const stroke = ensureContrast(base, pal.bg, 3);
    const iconC = ensureContrast(base, fill, 3.2);
    const virtual = n.kind === 'member';
    const subject = m?.subject ?? snap?.subject ?? '—';
    const from = m?.from.email ?? snap?.from ?? '';
    const isize = virtual ? 14 : 19;
    return (
      <g key={n.id} {...common}>
        {ring(n.r)}
        <circle r={n.r} fill={fill} stroke={stroke} strokeWidth={virtual ? 1.5 : 2.2} strokeDasharray={virtual ? '3 3' : undefined} />
        <g transform={`translate(${-isize / 2},${-isize / 2})`}><LIcon name={kind.icon} size={isize} color={iconC} strokeWidth={2} /></g>
        {m && !m.seen && <circle cx={n.r * 0.72} cy={-n.r * 0.72} r={virtual ? 3.5 : 5} fill={pal.accent} stroke={pal.bg} strokeWidth={2} />}
        {m?.flagged && !virtual && <g transform={`translate(${-n.r * 0.72 - 6},${-n.r * 0.72 - 6})`}><LIcon name="star" size={12} color={pal.warning} fill={pal.warning} /></g>}
        {((showLabels && !virtual) || isSel || isHover) && labelPill(
          isSel || isHover || k >= 1.45
            ? [{ text: trunc(subject, 34) }, { text: trunc(from, 36), weight: 500, size: 10.5, color: pal.muted }]
            : [{ text: trunc(subject, 24) }],
          n.r + 6,
        )}
        {handle(n.r)}
      </g>
    );
  };

  const edgeById = useMemo(() => new Map<string, NEdge>(edges.map((e) => [e.id, e])), [edges]);
  const types = Object.keys(EDGE_HUES) as EdgeType[];

  return (
    <div className={`nm-canvas ${linkFrom ? 'is-linking' : ''}`} ref={wrapRef}>
      <svg
        ref={svgRef}
        className="nm-svg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
        fontFamily={font}
      >
        <defs>
          <pattern id="nm-dots" width={24} height={24} patternUnits="userSpaceOnUse">
            <circle cx={2} cy={2} r={1} fill={pal.border} />
          </pattern>
          {types.map((ty) => (
            <marker key={ty} id={`nm-arrow-${ty}`} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={edgeColor(ty, pal)} />
            </marker>
          ))}
        </defs>
        <rect className="nm-bg" width="100%" height="100%" fill="url(#nm-dots)" />
        <g ref={viewportRef}>
          <g className="nm-edges">
            {graph.links.map((l) => {
              if (l.virtual) {
                return (
                  <g key={l.id}>
                    <path ref={(el) => { edgeEls.current.set(l.id, { path: el, hit: null, label: null }); }} fill="none" stroke={pal.muted} strokeOpacity={0.45} strokeWidth={1.2} strokeDasharray="4 4" />
                  </g>
                );
              }
              const e = edgeById.get(l.id)!;
              if (!e || hiddenTypes.includes(e.type)) return null;
              const a = e.source, b = e.target;
              const dim = (neighbors && !(neighbors.has(a) && neighbors.has(b) && (a === hover || b === hover))) || !!highlight;
              const col = edgeColor(e.type, pal);
              const isSel = selectedEdge === e.id;
              const slot = { path: null as SVGPathElement | null, hit: null as SVGPathElement | null, label: null as SVGGElement | null };
              edgeEls.current.set(e.id, slot);
              const lw = e.label ? textWidth(e.label, 10.5, 600) + 14 : 0;
              return (
                <g key={e.id} data-edge={e.id} className={`nm-edge ${dim ? 'is-dim' : ''} ${isSel ? 'is-sel' : ''}`}>
                  <path ref={(el) => { slot.hit = el; }} fill="none" stroke="transparent" strokeWidth={14} />
                  <path ref={(el) => { slot.path = el; }} fill="none" stroke={col} strokeWidth={0.8 + e.weight * 0.9} strokeLinecap="round"
                    markerEnd={e.directed ? `url(#nm-arrow-${e.type})` : undefined} strokeDasharray={e.type === 'depends' ? '7 5' : undefined} />
                  {e.label && (
                    <g ref={(el) => { slot.label = el; }}>
                      <rect x={-lw / 2} y={-10} width={lw} height={20} rx={10} fill={pal.surface} stroke={col} strokeWidth={1.2} />
                      <text x={0} y={4} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={pal.text}>{e.label}</text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
          <line ref={previewRef} className="nm-preview" stroke={pal.accentText} strokeWidth={2.5} strokeDasharray="6 5" style={{ display: 'none' }} />
          <g className="nm-nodes">{graph.list.map(renderNode)}</g>
        </g>
        <rect ref={boxRef} className="nm-box" fill={pal.accent} fillOpacity={0.1} stroke={pal.accentText} strokeDasharray="5 4" style={{ display: 'none' }} />
      </svg>
      {linkFrom && <div className="nm-banner">{t('neuro.linkPick')}</div>}
      <div className="nm-zoom-label">{Math.round(k * 100)}%</div>
    </div>
  );
}
