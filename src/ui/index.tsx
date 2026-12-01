// Componentes de interface compartilhados. Estilos em src/styles/app.css.
import { X, Loader2, ChevronDown, Check } from 'lucide-react';
import { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { bestText, ensureContrast } from '../theme/color';
import { useApp } from '../store/app';
import { cachedAvatar, resolveAvatar } from '../lib/avatars';

/** Cor de avatar a partir de um matiz, escurecida até garantir texto branco legível (4.5:1). */
function avatarColor(h: number): string {
  const f = (n: number) => { const k = (n + h / 30) % 12; const a = 0.6 * Math.min(0.42, 1 - 0.42); return 0.42 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  const hex = '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  return ensureContrast(hex, '#ffffff', 4.5);
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'secondary', icon, iconRight, loading, size = 'md', block, className = '', children, disabled, ...rest }, ref) {
  return (
    <button ref={ref} className={`btn btn-${variant} btn-${size} ${block ? 'btn-block' : ''} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <Loader2 className="spin" size={16} /> : icon}
      {children && <span>{children}</span>}
      {iconRight}
    </button>
  );
});

export function IconButton({ label, icon, active, className = '', size = 'md', ...rest }: { label: string; icon: ReactNode; active?: boolean; size?: 'sm' | 'md' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`icon-btn icon-btn-${size} ${active ? 'is-active' : ''} ${className}`} aria-label={label} title={label} {...rest}>
      {icon}
    </button>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode; label?: string; hint?: ReactNode; error?: string; right?: ReactNode }>(
  function Input({ icon, label, hint, error, right, className = '', id, ...rest }, ref) {
    const autoId = useRef(`f-${Math.random().toString(36).slice(2, 8)}`).current;
    const fid = id ?? autoId;
    const field = (
      <div className={`input-wrap ${icon ? 'has-icon' : ''} ${error ? 'has-error' : ''} ${className}`}>
        {icon && <span className="input-icon">{icon}</span>}
        <input ref={ref} id={fid} className="input" aria-invalid={!!error} {...rest} />
        {right && <span className="input-right">{right}</span>}
      </div>
    );
    if (!label && !hint && !error) return field;
    return (
      <div className="field">
        {label && <label htmlFor={fid} className="field-label">{label}</label>}
        {field}
        {error ? <div className="field-error">{error}</div> : hint ? <div className="field-hint">{hint}</div> : null}
      </div>
    );
  },
);

export function Textarea({ label, hint, className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string }) {
  return (
    <div className="field">
      {label && <label className="field-label">{label}</label>}
      <textarea className={`input textarea ${className}`} {...rest} />
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function Select<T extends string>({ value, onChange, options, label, className = '' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: string; className?: string }) {
  const sel = (
    <div className={`select-wrap ${className}`}>
      <select className="input select" value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={16} className="select-caret" />
    </div>
  );
  if (!label) return sel;
  return <div className="field"><label className="field-label">{label}</label>{sel}</div>;
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode }) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        <span className="toggle-label">{label}</span>
        {description && <span className="toggle-desc">{description}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
        <span className="toggle-knob" />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; icon?: ReactNode; title?: string }[]; size?: 'sm' | 'md' }) {
  return (
    <div className={`segmented segmented-${size}`} role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} title={o.title} className={value === o.value ? 'is-active' : ''} onClick={() => onChange(o.value)}>
          {o.icon}{o.label && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, icon, children, footer, width = 560, className = '' }: { open: boolean; onClose: () => void; title?: ReactNode; subtitle?: ReactNode; icon?: ReactNode; children: ReactNode; footer?: ReactNode; width?: number; className?: string }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${className}`} style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined}>
        {(title || icon) && (
          <div className="modal-head">
            {icon && <span className="modal-icon">{icon}</span>}
            <div className="modal-titles">
              {title && <h2 id={titleId} className="modal-title">{title}</h2>}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            <IconButton label="Fechar" icon={<X size={18} />} onClick={onClose} />
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  checked?: boolean;
  divider?: boolean;
  hint?: string;
}

/** Menu suspenso ancorado ao botão de gatilho. */
/**
 * Painéis flutuantes (menus, seletores, popovers): enquanto abertos, o corpo dos e-mails (iframes) não captura
 * cliques — assim um clique em qualquer lugar fecha o painel — e ele também fecha se a janela perder o foco.
 */
let popupCount = 0;
export function usePopupDismiss(open: boolean, onClose: () => void) {
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    if (!open) return;
    popupCount += 1;
    document.body.classList.add('has-popup');
    const blur = () => cb.current();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') cb.current(); };
    window.addEventListener('blur', blur);
    window.addEventListener('keydown', key);
    return () => {
      popupCount = Math.max(0, popupCount - 1);
      if (!popupCount) document.body.classList.remove('has-popup');
      window.removeEventListener('blur', blur);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
}

export function Menu({ trigger, items, align = 'left', width = 220 }: { trigger: (open: () => void, isOpen: boolean) => ReactNode; items: MenuItem[]; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Posiciona o menu em camada própria (portal), fora de barras com rolagem que cortariam o conteúdo.
  const place = () => {
    const anchor = ref.current?.getBoundingClientRect();
    if (!anchor) return;
    const h = menuRef.current?.offsetHeight ?? Math.min(items.length * 38 + 12, 420);
    const w = Math.min(width, window.innerWidth - 16);
    let left = align === 'right' ? anchor.right - w : anchor.left;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    const below = window.innerHeight - anchor.bottom - 12;
    const above = anchor.top - 12;
    const up = h > below && above > below;
    const maxHeight = Math.max(160, up ? above : below);
    const top = up ? Math.max(8, anchor.top - 6 - Math.min(h, maxHeight)) : anchor.bottom + 6;
    setPos({ top, left, maxHeight });
  };

  useLayoutEffect(() => { if (open) place(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, items.length]);
  usePopupDismiss(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const tgt = e.target as Node;
      if (!ref.current?.contains(tgt) && !menuRef.current?.contains(tgt)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const reflow = () => place();
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    window.addEventListener('resize', reflow);
    window.addEventListener('scroll', reflow, true);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', key); window.removeEventListener('resize', reflow); window.removeEventListener('scroll', reflow, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { if (!open) setPos(null); }, [open]);

  return (
    <div className="menu-anchor" ref={ref}>
      {trigger(() => setOpen((o) => !o), open)}
      {open && createPortal(
        <div ref={menuRef} className="menu menu-floating" style={{ width: Math.min(width, window.innerWidth - 16), top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxHeight }} role="menu" onMouseDown={(e) => e.stopPropagation()}>
          {items.map((it, i) => it.divider ? <div key={i} className="menu-divider" /> : (
            <button key={i} type="button" role="menuitem" className={`menu-item ${it.danger ? 'is-danger' : ''}`} onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick?.(); }}>
              <span className="menu-item-icon">{it.icon}</span>
              <span className="menu-item-label">{it.label}</span>
              {it.hint && <span className="menu-item-hint">{it.hint}</span>}
              {it.checked && <Check size={15} className="menu-item-check" />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', color }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'danger' | 'success' | 'warning'; color?: string }) {
  return <span className={`badge badge-${tone}`} style={color ? { ['--chip' as string]: color } : undefined}>{children}</span>;
}

export function Card({ children, className = '', title, subtitle, icon, actions }: { children?: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {(title || icon) && (
        <header className="card-head">
          {icon && <span className="card-icon">{icon}</span>}
          <div className="card-titles">
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <Loader2 className="spin" size={size} />;
}

export function Avatar({ name, email, size = 36, color }: { name?: string; email: string; size?: number; color?: string }) {
  const label = (name || email).trim();
  const initials = label.split(/[\s.@_-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
  let h = 0;
  for (const ch of email) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const bg = color ?? avatarColor(h);
  const photos = useApp((s) => s.settings.avatarPhotos);
  const [photo, setPhoto] = useState<string | null | undefined>(() => (photos ? cachedAvatar(email) : null));
  useEffect(() => {
    if (!photos || !email.includes('@')) { setPhoto(null); return; }
    let alive = true;
    const c = cachedAvatar(email);
    if (c !== undefined) setPhoto(c);
    else void resolveAvatar(email).then((u) => { if (alive) setPhoto(u); });
    return () => { alive = false; };
  }, [email, photos]);
  if (photo) return <img className="avatar avatar-img" src={photo} alt="" width={size} height={size} style={{ width: size, height: size }} referrerPolicy="no-referrer" onError={() => setPhoto(null)} />;
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: bg, color: bestText(bg) }} aria-hidden>{initials}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
