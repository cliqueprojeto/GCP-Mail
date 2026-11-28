// Gráficos simples em SVG com as cores do tema.

export function Donut({ parts, size = 150, label, sub }: { parts: { value: number; color: string; label: string }[]; size?: number; label: string; sub?: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="mk-donut">
      <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label={label}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="16" />
        {parts.map((p, i) => {
          const len = (p.value / total) * c;
          const el = <circle key={i} cx="70" cy="70" r={r} fill="none" stroke={p.color} strokeWidth="16" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" strokeLinecap="butt" />;
          offset += len;
          return el;
        })}
        <text x="70" y="68" textAnchor="middle" fontSize="24" fontWeight="800" fill="var(--text)">{label}</text>
        {sub && <text x="70" y="88" textAnchor="middle" fontSize="11" fill="var(--muted)">{sub}</text>}
      </svg>
      <ul className="mk-legend">
        {parts.map((p) => <li key={p.label}><span style={{ background: p.color }} />{p.label}<strong>{p.value}</strong></li>)}
      </ul>
    </div>
  );
}

export function Bars({ items, max }: { items: { label: string; value: number; color?: string; suffix?: string }[]; max?: number }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="mk-bars">
      {items.map((it) => (
        <div key={it.label} className="mk-bar-row">
          <span className="mk-bar-label">{it.label}</span>
          <div className="mk-bar-track"><div className="mk-bar-fill" style={{ width: `${Math.min(100, (it.value / m) * 100)}%`, background: it.color ?? 'var(--accent)' }} /></div>
          <strong className="mk-bar-val">{it.value}{it.suffix ?? ''}</strong>
        </div>
      ))}
    </div>
  );
}
