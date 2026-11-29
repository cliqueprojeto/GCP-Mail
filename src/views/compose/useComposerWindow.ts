// Comportamento da janela do editor: "na mesma tela" (encaixado no leitor) ou "janela separada"
// (flutuante, abre centralizada, pode ser movida pelo cabeçalho e redimensionada pelas bordas).
import { useCallback, useEffect, useRef, useState } from 'react';

export type ComposerLayout = 'inline' | 'window';
export interface Rect { x: number; y: number; w: number; h: number }

const MODE_KEY = 'gcp-composer-mode';
const RECT_KEY = 'gcp-composer-rect';
export const MIN_W = 420;
export const MIN_H = 360;
const SLOT_ID = 'reader-compose-slot';

function readMode(): ComposerLayout {
  try { return localStorage.getItem(MODE_KEY) === 'inline' ? 'inline' : 'window'; } catch { return 'window'; }
}

function clampRect(r: Rect): Rect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.max(Math.min(MIN_W, vw - 16), Math.min(r.w, vw - 16));
  const h = Math.max(Math.min(MIN_H, vh - 16), Math.min(r.h, vh - 16));
  return { w, h, x: Math.max(8, Math.min(r.x, vw - w - 8)), y: Math.max(8, Math.min(r.y, vh - h - 8)) };
}

/** Tamanho salvo, sempre abrindo centralizado na tela. */
function initialRect(): Rect {
  let w = 760;
  let h = 640;
  try {
    const saved = JSON.parse(localStorage.getItem(RECT_KEY) || 'null');
    if (saved && saved.w && saved.h) { w = saved.w; h = saved.h; }
  } catch { /* sem armazenamento */ }
  w = Math.min(w, window.innerWidth - 32);
  h = Math.min(h, window.innerHeight - 32);
  return clampRect({ w, h, x: (window.innerWidth - w) / 2, y: (window.innerHeight - h) / 2 });
}

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

export function useComposerWindow(isReply: boolean) {
  const [layout, setLayoutState] = useState<ComposerLayout>(readMode);
  const [rect, setRect] = useState<Rect>(initialRect);
  const [mobile, setMobile] = useState(() => window.matchMedia?.('(max-width: 700px)').matches ?? false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [moving, setMoving] = useState(false);
  const rectRef = useRef(rect);
  rectRef.current = rect;

  const setLayout = (l: ComposerLayout) => {
    setLayoutState(l);
    try { localStorage.setItem(MODE_KEY, l); } catch { /* ignora */ }
    if (l === 'window') setRect((r) => clampRect({ ...r, x: (window.innerWidth - r.w) / 2, y: (window.innerHeight - r.h) / 2 }));
  };

  // Celular: tela cheia
  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 700px)');
    if (!mq) return;
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Mantém a janela dentro da tela ao redimensionar o app
  useEffect(() => {
    const on = () => setRect((r) => clampRect(r));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  // Procura o encaixe do leitor (pode surgir/sumir quando a mensagem aberta muda)
  useEffect(() => {
    if (!isReply || layout !== 'inline') { setSlot(null); return; }
    const find = () => {
      const el = document.getElementById(SLOT_ID);
      setSlot((cur) => (cur === el ? cur : el));
    };
    find();
    const mo = new MutationObserver(find);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [isReply, layout]);

  const persist = () => {
    try { localStorage.setItem(RECT_KEY, JSON.stringify({ w: Math.round(rectRef.current.w), h: Math.round(rectRef.current.h) })); } catch { /* ignora */ }
  };

  /** Arrastar pelo cabeçalho (ignora cliques em botões). */
  const onHeaderPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button, input, a, [role="menu"]')) return;
    e.preventDefault();
    const start = { px: e.clientX, py: e.clientY, ...rectRef.current };
    setMoving(true);
    const move = (ev: PointerEvent) => setRect(clampRect({ ...start, x: start.x + ev.clientX - start.px, y: start.y + ev.clientY - start.py }));
    const up = () => { setMoving(false); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); persist(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, []);

  /** Redimensionar por bordas e cantos. */
  const onResizePointerDown = useCallback((edge: Edge) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const s = { px: e.clientX, py: e.clientY, ...rectRef.current };
    setMoving(true);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - s.px;
      const dy = ev.clientY - s.py;
      let { x, y, w, h } = s;
      if (edge.includes('e')) w = s.w + dx;
      if (edge.includes('s')) h = s.h + dy;
      if (edge.includes('w')) { w = s.w - dx; x = s.x + dx; }
      if (edge.includes('n')) { h = s.h - dy; y = s.y + dy; }
      if (w < MIN_W) { if (edge.includes('w')) x -= MIN_W - w; w = MIN_W; }
      if (h < MIN_H) { if (edge.includes('n')) y -= MIN_H - h; h = MIN_H; }
      setRect(clampRect({ x, y, w, h }));
    };
    const up = () => { setMoving(false); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); persist(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, []);

  const recenter = () => setRect((r) => clampRect({ ...r, x: (window.innerWidth - r.w) / 2, y: (window.innerHeight - r.h) / 2 }));
  const inline = isReply && layout === 'inline' && !!slot && !mobile;
  return { layout, setLayout, rect, mobile, slot, inline, moving, onHeaderPointerDown, onResizePointerDown, recenter };
}
