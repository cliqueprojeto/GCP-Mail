// Gestos nas bordas (celular/tablet): deslizar da borda esquerda para a direita volta; da borda direita
// para a esquerda avança. Um indicador acompanha o dedo e o gesto só vale após um movimento claro e
// horizontal — soltar antes do ponto cancela, para não disparar sem querer.
import { navBack, navForward } from './navHistory';

const EDGE = 36;          // largura da faixa de início, em px
const TRIGGER = 96;       // distância para valer
const SHOW_AFTER = 18;    // a partir daqui o indicador aparece

let started = false;

/** Não intercepta gestos que começam em áreas com rolagem lateral (barras, Kanban, tabelas, canvas). */
function inHorizontalScroller(el: Element | null): boolean {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if ((n as HTMLElement).dataset?.noSwipe !== undefined) return true;
    const cs = getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 4) return true;
  }
  return false;
}

export function startEdgeSwipe() {
  if (started || typeof window === 'undefined' || !window.matchMedia('(pointer: coarse)').matches) return;
  started = true;
  const ind = document.createElement('div');
  ind.className = 'edge-swipe';
  ind.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ind);

  let side: 'left' | 'right' | null = null;
  let x0 = 0, y0 = 0, dx = 0, locked = false, cancelled = false;

  const reset = () => { side = null; dx = 0; locked = false; cancelled = false; ind.className = 'edge-swipe'; ind.style.transform = ''; };

  window.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { reset(); return; }
    const t = e.touches[0];
    const w = window.innerWidth;
    side = t.clientX <= EDGE ? 'left' : t.clientX >= w - EDGE ? 'right' : null;
    if (!side || inHorizontalScroller(e.target as Element)) { side = null; return; }
    x0 = t.clientX; y0 = t.clientY; dx = 0; locked = false; cancelled = false;
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!side || cancelled) return;
    const t = e.touches[0];
    const mx = t.clientX - x0, my = t.clientY - y0;
    if (!locked) {
      if (Math.abs(my) > 14 && Math.abs(my) > Math.abs(mx)) { cancelled = true; reset(); return; } // rolagem vertical
      if (Math.abs(mx) < 10) return;
      locked = true;
    }
    dx = side === 'left' ? Math.max(0, mx) : Math.max(0, -mx);
    if (Math.abs(my) > dx * 0.6 + 30) { cancelled = true; reset(); return; } // diagonal demais
    if (dx > SHOW_AFTER) {
      const p = Math.min(1, dx / TRIGGER);
      ind.className = `edge-swipe is-${side} ${p >= 1 ? 'is-ready' : ''}`;
      ind.style.top = `${Math.max(60, Math.min(window.innerHeight - 60, t.clientY))}px`;
      ind.style.transform = `translate(${side === 'left' ? -40 + p * 56 : 40 - p * 56}px, -50%) scale(${0.8 + p * 0.2})`;
    }
  }, { passive: true });

  const end = () => {
    if (side && !cancelled && locked && dx >= TRIGGER) {
      if (side === 'left') navBack(); else navForward();
      if (navigator.vibrate) navigator.vibrate(8);
    }
    reset();
  };
  window.addEventListener('touchend', end, { passive: true });
  window.addEventListener('touchcancel', reset, { passive: true });
}
