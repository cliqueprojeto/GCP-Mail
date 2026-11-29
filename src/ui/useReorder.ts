// Reordenar itens arrastando (mouse, toque ou caneta), com prévia ao vivo. Clique simples continua funcionando:
// o arraste só começa depois de alguns pixels de movimento.
import { useRef, useState } from 'react';

export function useReorder(ids: string[], onCommit: (next: string[]) => void, group: string) {
  const [preview, setPreview] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const suppressClick = useRef(false);
  const order = preview ?? ids;

  const itemProps = (id: string) => {
    if (!ids.includes(id)) return {};
    return {
      'data-reorder': `${group}:${id}`,
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        const sx = e.clientX;
        const sy = e.clientY;
        let started = false;
        let current = ids;
        const move = (ev: PointerEvent) => {
          if (!started) {
            if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
            started = true;
            setDragging(id);
            document.body.classList.add('is-reordering');
          }
          ev.preventDefault();
          const el = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-reorder]') as HTMLElement | null;
          const key = el?.dataset.reorder;
          if (!key?.startsWith(`${group}:`)) return;
          const over = key.slice(group.length + 1);
          if (over === id) return;
          const next = current.filter((x) => x !== id);
          const r = el!.getBoundingClientRect();
          const horizontal = r.width > r.height * 1.2 ? false : ev.clientX > r.left + r.width / 2;
          const after = el!.parentElement && getComputedStyle(el!.parentElement).flexDirection === 'column' ? ev.clientY > r.top + r.height / 2 : horizontal || ev.clientY > r.bottom - 4;
          const at = next.indexOf(over) + (after ? 1 : 0);
          next.splice(at, 0, id);
          if (next.join() !== current.join()) { current = next; setPreview(next); }
        };
        const up = () => {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
          document.body.classList.remove('is-reordering');
          if (started) {
            suppressClick.current = true;
            setTimeout(() => { suppressClick.current = false; }, 0);
            if (current.join() !== ids.join()) onCommit(current);
          }
          setPreview(null);
          setDragging(null);
        };
        window.addEventListener('pointermove', move, { passive: false });
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
      },
      onClickCapture: (e: React.MouseEvent) => { if (suppressClick.current) { e.stopPropagation(); e.preventDefault(); } },
    };
  };
  return { order, dragging, itemProps };
}
