// "Puxar para atualizar" (celular e telas de toque): arrastar a lista para baixo estando no topo.
import { useEffect, useRef, useState } from 'react';

const TRIGGER = 72;
const MAX = 110;

export function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const ref = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let startY = 0;
    let startX = 0;
    let active = false;
    let dist = 0;
    const down = (e: TouchEvent) => {
      if (busy || el.scrollTop > 0 || e.touches.length !== 1) { active = false; return; }
      startY = e.touches[0].clientY; startX = e.touches[0].clientX; active = true; dist = 0;
    };
    const move = (e: TouchEvent) => {
      if (!active) return;
      const dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);
      if (dy <= 0 || dx > dy || el.scrollTop > 0) { if (dist) { dist = 0; setPull(0); } return; }
      dist = Math.min(MAX, dy * 0.5);
      setPull(dist);
      if (e.cancelable && dy > 8) e.preventDefault();
    };
    const up = async () => {
      if (!active) return;
      active = false;
      if (dist >= TRIGGER * 0.75) {
        setBusy(true); setPull(TRIGGER * 0.75);
        try { await cb.current(); } finally { setBusy(false); setPull(0); }
      } else setPull(0);
      dist = 0;
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', up);
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
    };
  }, [busy]);

  return { ref, pull, busy, ready: pull >= TRIGGER * 0.75 };
}
