import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Check, Eye, Pin, Plus, X } from 'lucide-react';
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

// ---------- sugestões personalizadas (fixadas, ocultadas e liga/desliga), lembradas entre aberturas
interface SuggPrefs { pinned: Recipient[]; hidden: string[]; off: boolean }
const PREFS_KEY = 'gcp-rcpt-sugg';
let prefs: SuggPrefs = (() => {
  try { const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null'); if (v) return { pinned: v.pinned ?? [], hidden: v.hidden ?? [], off: !!v.off }; } catch { /* sem armazenamento */ }
  return { pinned: [], hidden: [], off: false };
})();
const subs = new Set<() => void>();
function setPrefs(p: Partial<SuggPrefs>) {
  prefs = { ...prefs, ...p };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignora */ }
  subs.forEach((f) => f());
}
const useSuggPrefs = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => prefs);
export function pinSuggestion(r: Recipient) {
  const k = r.email.toLowerCase();
  setPrefs({ pinned: [{ name: r.name, email: r.email }, ...prefs.pinned.filter((x) => x.email.toLowerCase() !== k)], hidden: prefs.hidden.filter((h) => h !== k), off: false });
}

function AddSuggestion({ onDone }: { onDone: (r?: Recipient) => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const ok = EMAIL_RE.test(email.trim());
  const save = () => { if (ok) onDone({ name: name.trim() || undefined, email: email.trim() }); };
  return (
    <div className="rcpt-add-form" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.stopPropagation(); onDone(); } }}>
      <strong>{t('editor.sugg.addTitle')}</strong>
      <input className="input" autoFocus placeholder={t('editor.sugg.name')} value={name} onChange={(e) => setName(e.target.value)} />
      <input className="input" type="email" placeholder={t('editor.sugg.email')} value={email} onChange={(e) => setEmail(e.target.value)} />
      <div className="rcpt-add-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onDone()}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={!ok} onClick={save}><Check size={14} /> {t('editor.sugg.save')}</button>
      </div>
    </div>
  );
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
  const sp = useSuggPrefs();
  const [adding, setAdding] = useState(false);
  const pinnedSet = useMemo(() => new Set(sp.pinned.map((p) => p.email.toLowerCase())), [sp.pinned]);
  const quickList = useMemo(() => {
    const taken = new Set(value.map((v) => v.email.toLowerCase()));
    const hidden = new Set(sp.hidden);
    const seen = new Set<string>();
    const out: Recipient[] = [];
    for (const r of [...sp.pinned, ...(quick ?? [])]) {
      const k = r.email.toLowerCase();
      if (taken.has(k) || hidden.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push(r);
    }
    return out.slice(0, Math.max(8, sp.pinned.length));
  }, [quick, value, sp.pinned, sp.hidden]);
  const wantQuick = !text.trim() && (quickAlways ? value.length === 0 : focused || adding) && (quickList.length > 0 || !!quickAlways || adding);
  const showQuick = wantQuick && !sp.off;
  const removeSugg = (r: Recipient) => {
    const k = r.email.toLowerCase();
    if (pinnedSet.has(k)) setPrefs({ pinned: sp.pinned.filter((p) => p.email.toLowerCase() !== k) });
    else setPrefs({ hidden: [...sp.hidden, k] });
  };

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
      {wantQuick && sp.off && quickAlways && (
        <button type="button" className="rcpt-sugg-show" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); setPrefs({ off: false }); }}><Eye size={13} /> {t('editor.sugg.show')}</button>
      )}
      {showQuick && (
        <div className="rcpt-quick" onMouseDown={(e) => e.preventDefault()}>
          <div className="rcpt-quick-head">
            <span className="rcpt-quick-label">{t('editor.suggestions')}</span>
            <button type="button" className="rcpt-quick-close" title={t('editor.sugg.hide')} aria-label={t('editor.sugg.hide')} onClick={(e) => { e.stopPropagation(); setAdding(false); setPrefs({ off: true }); }}><X size={14} /></button>
          </div>
          <div className="rcpt-quick-row">
            {quickList.map((r) => {
              const pinned = pinnedSet.has(r.email.toLowerCase());
              return (
                <div key={r.email} className={`rcpt-quick-cell ${pinned ? 'is-pinned' : ''}`}>
                  <button type="button" className="rcpt-quick-item" title={pinned ? `${r.email} · ${t('editor.sugg.pinned')}` : r.email} onClick={(e) => { e.stopPropagation(); add([r]); }}>
                    <span className="rcpt-quick-av"><Avatar name={r.name} email={r.email} size={34} />{pinned && <span className="rcpt-quick-pin"><Pin size={9} /></span>}</span>
                    <span className="rcpt-quick-name ellipsis">{(r.name || r.email.split('@')[0]).split(' ')[0]}</span>
                    <span className="rcpt-quick-domain ellipsis">{r.email.split('@')[1]}</span>
                  </button>
                  {!pinned && <button type="button" className="rcpt-quick-act is-pin" title={t('editor.sugg.pin')} aria-label={t('editor.sugg.pin')} onClick={(e) => { e.stopPropagation(); pinSuggestion(r); }}><Pin size={11} /></button>}
                  <button type="button" className="rcpt-quick-act" title={t('editor.sugg.remove')} aria-label={t('editor.sugg.remove')} onClick={(e) => { e.stopPropagation(); removeSugg(r); }}><X size={11} /></button>
                </div>
              );
            })}
            <button type="button" className="rcpt-quick-item rcpt-quick-add" title={t('editor.sugg.addTitle')} onClick={(e) => { e.stopPropagation(); setAdding(!adding); }}>
              <span className="rcpt-quick-plus"><Plus size={18} /></span>
              <span className="rcpt-quick-name">{t('editor.sugg.add')}</span>
            </button>
          </div>
          {adding && <AddSuggestion onDone={(r) => { setAdding(false); if (r) { pinSuggestion(r); add([r]); } }} />}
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
