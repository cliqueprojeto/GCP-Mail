import { useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useT } from '../../i18n';
import { Avatar } from '../../ui';

export interface Recipient { name?: string; email: string; invalid?: boolean }

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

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

export function RecipientField({ label, value, onChange, suggestions, extra, autoFocus, quick, quickAlways }: {
  label: string;
  value: Recipient[];
  onChange: (v: Recipient[]) => void;
  /** lista já ordenada por relevância (frequência/recência) */
  suggestions: Recipient[];
  extra?: ReactNode;
  autoFocus?: boolean;
  /** sugestões rápidas (círculos com nome e domínio) quando o campo está vazio */
  quick?: Recipient[];
  /** mostra as sugestões rápidas mesmo sem foco */
  quickAlways?: boolean;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = norm(text.trim());
    if (!q) return [];
    const taken = new Set(value.map((v) => v.email.toLowerCase()));
    const starts: Recipient[] = [];
    const contains: Recipient[] = [];
    for (const s of suggestions) {
      if (taken.has(s.email.toLowerCase())) continue;
      const name = norm(s.name ?? '');
      const email = s.email.toLowerCase();
      if (name.startsWith(q) || email.startsWith(q) || name.split(/\s+/).some((w) => w.startsWith(q))) starts.push(s);
      else if (`${name} ${email}`.includes(q)) contains.push(s);
      if (starts.length >= 8) break;
    }
    return [...starts, ...contains].slice(0, 8);
  }, [text, suggestions, value]);
  const quickList = useMemo(() => {
    const taken = new Set(value.map((v) => v.email.toLowerCase()));
    return (quick ?? []).filter((r) => !taken.has(r.email.toLowerCase())).slice(0, 8);
  }, [quick, value]);
  const showQuick = quickList.length > 0 && !text.trim() && (quickAlways ? value.length === 0 : focused);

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
      {showQuick && (
        <div className="rcpt-quick" onMouseDown={(e) => e.preventDefault()}>
          <span className="rcpt-quick-label">{t('editor.suggestions')}</span>
          <div className="rcpt-quick-row">
            {quickList.map((r) => (
              <button key={r.email} type="button" className="rcpt-quick-item" title={r.email} onClick={(e) => { e.stopPropagation(); add([r]); }}>
                <Avatar name={r.name} email={r.email} size={34} />
                <span className="rcpt-quick-name ellipsis">{(r.name || r.email.split('@')[0]).split(' ')[0]}</span>
                <span className="rcpt-quick-domain ellipsis">{r.email.split('@')[1]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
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
