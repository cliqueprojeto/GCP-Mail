// Menu de contexto genérico (botão direito): camada própria, posição no cursor, navegação por teclado.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ContextItem {
  label?: string;
  icon?: ReactNode;
  shortcut?: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
}

export function ContextMenu({ x, y, items, onClose, footer }: { x: number; y: number; items: ContextItem[]; onClose: () => void; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [active, setActive] = useState(-1);
  const actionable = items.map((it, i) => (!it.divider && !it.disabled ? i : -1)).filter((i) => i >= 0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    setPos({
      left: Math.max(6, Math.min(x, window.innerWidth - w - 6)),
      top: y + h > window.innerHeight - 6 ? Math.max(6, y - h) : y,
    });
    el.focus();
  }, [x, y]);

  useEffect(() => {
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = actionable.indexOf(active);
        const next = e.key === 'ArrowDown' ? actionable[(idx + 1) % actionable.length] : actionable[(idx - 1 + actionable.length) % actionable.length];
        setActive(next ?? -1);
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        const it = items[active];
        onClose();
        it.onClick?.();
      }
    };
    const blur = () => onClose();
    const t = setTimeout(() => { document.addEventListener('mousedown', down); document.addEventListener('contextmenu', down); }, 0);
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', blur);
    window.addEventListener('blur', blur);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', down);
      document.removeEventListener('contextmenu', down);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', blur);
      window.removeEventListener('blur', blur);
    };
  }, [onClose, active, actionable, items]);

  return createPortal(
    <div ref={ref} className="menu menu-floating ctx-menu" style={{ left: pos.left, top: pos.top, minWidth: 220 }} role="menu" tabIndex={-1}
      onContextMenu={(e) => e.preventDefault()}>
      {items.map((it, i) => it.divider ? <div key={i} className="menu-divider" /> : (
        <button key={i} type="button" role="menuitem" disabled={it.disabled}
          className={`menu-item ${it.danger ? 'is-danger' : ''} ${active === i ? 'is-kbd' : ''}`}
          onMouseEnter={() => setActive(i)}
          onClick={(e) => { e.stopPropagation(); onClose(); it.onClick?.(); }}>
          <span className="menu-item-icon">{it.icon}</span>
          <span className="menu-item-label">{it.label}</span>
          {it.shortcut && <kbd className="ctx-kbd">{it.shortcut}</kbd>}
        </button>
      ))}
      {footer}
    </div>,
    document.body,
  );
}

/** Hook: `const ctx = useContextMenu(); <div onContextMenu={(e) => ctx.open(e, items)} />` e renderize `{ctx.element}`. */
export function useContextMenu() {
  const [state, setState] = useState<{ x: number; y: number; items: ContextItem[]; footer?: ReactNode } | null>(null);
  const close = useCallback(() => setState(null), []);
  const open = useCallback((e: { preventDefault: () => void; stopPropagation?: () => void; clientX: number; clientY: number }, items: ContextItem[], footer?: ReactNode) => {
    e.preventDefault();
    e.stopPropagation?.();
    setState({ x: e.clientX, y: e.clientY, items, footer });
  }, []);
  const element = state ? <ContextMenu x={state.x} y={state.y} items={state.items} footer={state.footer} onClose={close} /> : null;
  return { open, close, element, isOpen: !!state };
}
