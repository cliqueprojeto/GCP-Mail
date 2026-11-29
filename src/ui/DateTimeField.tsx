// Data + hora que funciona igual em todos os motores. O `datetime-local` nativo do WebKitGTK (Linux)
// abre só o calendário e não deixa ajustar a hora — aqui a hora tem lista própria (a cada 15 min) e aceita digitação.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from 'lucide-react';

const pad = (n: number) => String(n).padStart(2, '0');
const TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);

/** "930", "9:30", "9h30", "21" → "09:30" / "21:00"; null se inválido. */
export function parseTime(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return null;
  let m = s.match(/^(\d{1,2})[:h.]?(\d{2})?$/);
  if (!m && /^\d{3,4}$/.test(s)) m = [s, s.slice(0, s.length - 2), s.slice(-2)] as unknown as RegExpMatchArray;
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** Converte ISO em "aaaa-mm-ddThh:mm" local. */
export function isoToLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TimeInput({ value, onChange, ariaLabel, className = '' }: { value: string; onChange: (v: string) => void; ariaLabel?: string; className?: string }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => setText(value), [value]);
  useLayoutEffect(() => {
    if (!open || !list.current) return;
    const target = value || '09:00';
    const idx = TIMES.findIndex((x) => x >= target);
    const el = list.current.children[Math.max(0, idx)] as HTMLElement | undefined;
    if (el) list.current.scrollTop = el.offsetTop - 60;
  }, [open, value]);
  const commit = () => {
    const t = parseTime(text);
    if (t) { if (t !== value) onChange(t); setText(t); } else setText(value);
  };
  const rect = wrap.current?.getBoundingClientRect();
  return (
    <div ref={wrap} className={`dtf-time ${className}`}>
      <Clock size={14} className="dtf-time-icon" />
      <input className="dtf-time-input" value={text} placeholder="--:--" inputMode="numeric" aria-label={ariaLabel}
        onFocus={(e) => { setOpen(true); e.target.select(); }}
        onBlur={() => { commit(); setTimeout(() => setOpen(false), 120); }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); setOpen(false); (e.target as HTMLInputElement).blur(); }
          else if (e.key === 'Escape') { e.stopPropagation(); setText(value); setOpen(false); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const cur = parseTime(text) ?? value ?? '09:00';
            const [h, m] = cur.split(':').map(Number);
            const mins = (h * 60 + m + (e.key === 'ArrowUp' ? 15 : -15) + 1440) % 1440;
            const nt = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
            setText(nt); onChange(nt);
          }
        }} />
      {open && rect && createPortal(
        <div ref={list} className="dtf-time-list" style={{ top: rect.bottom + 4, left: rect.left, width: Math.max(120, rect.width) }} onMouseDown={(e) => e.preventDefault()}>
          {TIMES.map((x) => (
            <button key={x} type="button" className={x === value ? 'is-sel' : ''} onClick={() => { onChange(x); setText(x); setOpen(false); }}>{x}</button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** value/onChange no formato do datetime-local ("aaaa-mm-ddThh:mm" ou ""). */
export function DateTimeField({ value, onChange, label, min, ariaLabel, compact, defaultTime = '09:00', error }: {
  value: string; onChange: (v: string) => void; label?: string; min?: string; ariaLabel?: string; compact?: boolean; defaultTime?: string; error?: string;
}) {
  const [date, time] = value ? value.split('T') : ['', ''];
  const t = (time ?? '').slice(0, 5);
  return (
    <div className={`field dtf ${compact ? 'is-compact' : ''}`}>
      {label && <span className="field-label">{label}</span>}
      <div className="dtf-row">
        <input className="input dtf-date" type="date" value={date} min={min?.slice(0, 10)} aria-label={ariaLabel ?? label}
          onChange={(e) => onChange(e.target.value ? `${e.target.value}T${t || defaultTime}` : '')} />
        <TimeInput value={t} ariaLabel={ariaLabel ?? label} className="input"
          onChange={(nt) => {
            const d = date || isoToLocal(new Date().toISOString()).slice(0, 10);
            onChange(`${d}T${nt}`);
          }} />
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
