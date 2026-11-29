// Campo de e-mail com lista de sugestões enquanto digita (contatos + remetentes/destinatários já vistos).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../lib/api';
import { Avatar, Input } from './index';

interface Person { name?: string; email: string; n: number }
let cache: { at: number; list: Person[] } | null = null;
let pending: Promise<Person[]> | null = null;

/** Endereços conhecidos (inclui remetentes automáticos, úteis para buscar e filtrar). */
export function loadKnownAddresses(): Promise<Person[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return Promise.resolve(cache.list);
  if (pending) return pending;
  pending = (async () => {
    const map = new Map<string, Person>();
    const add = (a?: { name?: string; email: string }, w = 1) => {
      if (!a?.email?.includes('@')) return;
      const k = a.email.toLowerCase();
      const e = map.get(k) ?? { email: a.email, name: a.name, n: 0 };
      if (!e.name && a.name) e.name = a.name;
      e.n += w;
      map.set(k, e);
    };
    const [contacts, msgs] = await Promise.all([
      api.list<{ id: string; name?: string; email: string }>('contacts').catch(() => []),
      api.query({ folderRole: 'all', limit: 2000 }).catch(() => []),
    ]);
    contacts.forEach((c) => add(c, 3));
    msgs.forEach((m) => { add(m.from); m.to.forEach((a) => add(a)); m.cc?.forEach((a) => add(a)); });
    const list = [...map.values()].sort((a, b) => b.n - a.n);
    cache = { at: Date.now(), list };
    pending = null;
    return list;
  })();
  return pending;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function EmailInput({ value, onChange, placeholder, icon, autoFocus, label }: { value: string; onChange: (v: string) => void; placeholder?: string; icon?: React.ReactNode; autoFocus?: boolean; label?: string }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => { void loadKnownAddresses().then(setPeople); }, []);
  const matches = useMemo(() => {
    const q = norm(value.trim());
    if (!q) return people.slice(0, 8);
    return people.filter((p) => norm(`${p.name ?? ''} ${p.email}`).includes(q)).slice(0, 8);
  }, [people, value]);
  const rect = wrap.current?.getBoundingClientRect();
  const pick = (p: Person) => { onChange(p.email); setOpen(false); };
  return (
    <div ref={wrap} className="email-input" onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}>
      <Input label={label} icon={icon} value={value} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setSel(0); }}
        onKeyDown={(e) => {
          if (!open || !matches.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((sel + 1) % matches.length); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((sel - 1 + matches.length) % matches.length); }
          else if (e.key === 'Enter' && value.trim() && matches[sel] && matches[sel].email !== value) { e.preventDefault(); pick(matches[sel]); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {open && matches.length > 0 && rect && createPortal(
        <div className="email-sugg" style={{ top: rect.bottom + 4, left: rect.left, width: rect.width }} onMouseDown={(e) => e.preventDefault()}>
          {matches.map((p, i) => (
            <button key={p.email} type="button" className={`email-sugg-item ${i === sel ? 'is-sel' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => pick(p)}>
              <Avatar name={p.name} email={p.email} size={26} />
              <span className="email-sugg-text"><strong>{p.name || p.email.split('@')[0]}</strong><small>{p.email}</small></span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
