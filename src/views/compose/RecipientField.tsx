import { useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useT } from '../../i18n';
import { Avatar } from '../../ui';

export interface Recipient { name?: string; email: string; invalid?: boolean }

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;

/** Divide "Nome <a@b>, c@d; e@f" em destinatários (inválidos ficam marcados). */
export function tokenize(input: string): Recipient[] {
  const out: Recipient[] = [];
  // respeita vírgulas dentro de aspas
  const parts = input.match(/("[^"]*"|[^,;\n])+/g) ?? [];
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    const m = p.match(/^(.*)<([^>]+)>$/);
    const email = (m ? m[2] : p).trim().replace(/^mailto:/i, '');
    const name = m ? m[1].trim().replace(/^"|"$/g, '') || undefined : undefined;
    out.push({ name, email, invalid: !EMAIL_RE.test(email) });
  }
  return out;
}

export function RecipientField({ label, value, onChange, suggestions, extra, autoFocus }: {
  label: string;
  value: Recipient[];
  onChange: (v: Recipient[]) => void;
  suggestions: Recipient[];
  extra?: ReactNode;
  autoFocus?: boolean;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q) return [];
    const taken = new Set(value.map((v) => v.email.toLowerCase()));
    return suggestions.filter((s) => !taken.has(s.email.toLowerCase()) && `${s.name ?? ''} ${s.email}`.toLowerCase().includes(q)).slice(0, 7);
  }, [text, suggestions, value]);

  const add = (list: Recipient[]) => {
    if (!list.length) return;
    const seen = new Set(value.map((v) => v.email.toLowerCase()));
    const next = [...value];
    for (const r of list) if (!seen.has(r.email.toLowerCase())) { seen.add(r.email.toLowerCase()); next.push(r); }
    onChange(next);
    setText('');
    setSel(0);
  };
  const commit = () => add(tokenize(text));

  return (
    <div className={`rcpt-row ${focused ? 'is-focused' : ''}`} onClick={() => inputRef.current?.focus()}>
      <span className="cmp-label">{label}</span>
      <div className="rcpt-chips">
        {value.map((r, i) => (
          <span key={r.email + i} className={`rcpt-chip ${r.invalid ? 'is-invalid' : ''}`} title={r.invalid ? t('editor.invalidAddress') : r.email}>
            {!r.invalid && <Avatar name={r.name} email={r.email} size={18} />}
            <span className="rcpt-chip-text">{r.name || r.email}</span>
            <button type="button" aria-label={t('editor.removeRecipient', { x: r.email })} onClick={(e) => { e.stopPropagation(); onChange(value.filter((_, j) => j !== i)); }}><X size={12} /></button>
          </span>
        ))}
        <input
          ref={inputRef}
          className="rcpt-input"
          value={text}
          autoFocus={autoFocus}
          aria-label={label}
          placeholder={value.length ? '' : t('editor.recipientsPlaceholder')}
          onChange={(e) => { const v = e.target.value; if (/[,;]\s*$/.test(v)) { add(tokenize(v)); } else { setText(v); setSel(0); } }}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); setTimeout(commit, 120); }}
          onPaste={(e) => { const p = e.clipboardData.getData('text'); if (/[,;\n<]/.test(p)) { e.preventDefault(); add(tokenize(text + p)); } }}
          onKeyDown={(e) => {
            if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setSel((s) => (s + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') {
              if (matches.length && text.trim()) { e.preventDefault(); add([matches[sel]]); return; }
              if (text.trim()) { e.preventDefault(); commit(); }
            } else if (e.key === 'Backspace' && !text && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
        />
      </div>
      {extra}
      {focused && matches.length > 0 && (
        <div className="rcpt-suggest" onMouseDown={(e) => e.preventDefault()}>
          {matches.map((m, i) => (
            <button key={m.email} type="button" className={`rcpt-suggest-item ${i === sel ? 'is-selected' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => add([m])}>
              <Avatar name={m.name} email={m.email} size={28} />
              <span className="rcpt-suggest-text"><strong>{m.name || m.email}</strong>{m.name && <span>{m.email}</span>}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
