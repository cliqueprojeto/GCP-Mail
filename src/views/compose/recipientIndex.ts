// Índice de destinatários: contatos + todos os endereços vistos em e-mails recebidos e enviados,
// com pontuação por frequência e recência, e co-ocorrência (quem costuma ir junto em cópia).
import { api } from '../../lib/api';
import { useApp } from '../../store/app';
import type { Contact, MessageSummary } from '../../lib/types';
import type { Recipient } from './RecipientField';

interface Entry { name?: string; email: string; count: number; last: number; sent: number; contact: boolean }

export interface RecipientIndex {
  all: Recipient[]; // ordenado por pontuação
  score: (email: string) => number;
  /** Pessoas a quem a conta mais escreveu recentemente. */
  recentFor: (accountId?: string, limit?: number) => Recipient[];
  /** Pessoas que costumam estar junto dos destinatários informados (para Cc/Cco). */
  coFor: (emails: string[], limit?: number) => Recipient[];
}

const NOREPLY = /no-?reply|naoresponda|nao-responda|mailer-daemon|postmaster|notifica(cao|tion)s?@|bounce/i;
let cache: { at: number; idx: RecipientIndex } | null = null;
let pending: Promise<RecipientIndex> | null = null;

export function invalidateRecipientIndex() { cache = null; }

export function loadRecipientIndex(): Promise<RecipientIndex> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return Promise.resolve(cache.idx);
  if (pending) return pending;
  pending = build().then((idx) => { cache = { at: Date.now(), idx }; pending = null; return idx; }, (e) => { pending = null; throw e; });
  return pending;
}

async function build(): Promise<RecipientIndex> {
  const own = new Set(useApp.getState().accounts.map((a) => a.email.toLowerCase()));
  const map = new Map<string, Entry>();
  const co = new Map<string, Map<string, number>>();
  const byAccount = new Map<string, Map<string, { n: number; last: number; name?: string }>>();
  const touch = (a: { name?: string; email: string }, when: number, sent: boolean) => {
    const k = a.email.trim().toLowerCase();
    if (!k.includes('@') || own.has(k) || NOREPLY.test(k)) return;
    const e = map.get(k) ?? { email: a.email.trim(), name: a.name, count: 0, last: 0, sent: 0, contact: false };
    e.count += 1;
    if (sent) e.sent += 1;
    e.last = Math.max(e.last, when);
    if (!e.name && a.name) e.name = a.name;
    map.set(k, e);
  };
  try {
    for (const c of await api.list<Contact>('contacts')) {
      if (c.unsubscribed) continue;
      const k = c.email.toLowerCase();
      if (own.has(k)) continue;
      map.set(k, { email: c.email, name: c.name, count: (c.count ?? 0) + 1, last: c.lastContact ? Date.parse(c.lastContact) : 0, sent: c.count ?? 0, contact: true });
    }
  } catch { /* contatos opcionais */ }
  let msgs: MessageSummary[] = [];
  try { msgs = await api.query({ folderRole: 'all', limit: 3000 }); } catch { /* sem mensagens */ }
  try { msgs = msgs.concat(await api.query({ folderRole: 'sent', limit: 1500 })); } catch { /* */ }
  const seen = new Set<string>();
  for (const m of msgs) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    const when = Date.parse(m.date) || 0;
    const fromOwn = own.has(m.from.email.toLowerCase());
    touch(m.from, when, false);
    const rcpts = [...m.to, ...(m.cc ?? [])];
    for (const r of rcpts) touch(r, when, fromOwn);
    if (fromOwn) {
      const accMap = byAccount.get(m.accountId) ?? new Map();
      for (const r of m.to) {
        const k = r.email.toLowerCase();
        if (own.has(k) || NOREPLY.test(k)) continue;
        const cur = accMap.get(k) ?? { n: 0, last: 0, name: r.name };
        cur.n += 1; cur.last = Math.max(cur.last, when); cur.name = cur.name || r.name;
        accMap.set(k, cur);
      }
      byAccount.set(m.accountId, accMap);
      const keys = rcpts.map((r) => r.email.toLowerCase()).filter((k) => !own.has(k));
      for (const a of keys) for (const b of keys) {
        if (a === b) continue;
        const row = co.get(a) ?? new Map<string, number>();
        row.set(b, (row.get(b) ?? 0) + 1);
        co.set(a, row);
      }
    }
  }
  const now = Date.now();
  const scoreOf = (e: Entry) => {
    const ageDays = e.last ? (now - e.last) / 86_400_000 : 365;
    return e.count + e.sent * 3 + (e.contact ? 2 : 0) + 12 / (1 + ageDays / 7);
  };
  const scores = new Map<string, number>();
  for (const [k, e] of map) scores.set(k, scoreOf(e));
  const all = [...map.values()].sort((a, b) => (scores.get(b.email.toLowerCase())! - scores.get(a.email.toLowerCase())!)).map((e) => ({ name: e.name, email: e.email }));
  const nameOf = (k: string) => map.get(k)?.name;
  return {
    all,
    score: (email) => scores.get(email.toLowerCase()) ?? 0,
    recentFor: (accountId, limit = 8) => {
      const pool = accountId ? byAccount.get(accountId) : undefined;
      if (pool?.size) {
        return [...pool.entries()].sort((a, b) => (b[1].n * 2 + 20 / (1 + (now - b[1].last) / 86_400_000)) - (a[1].n * 2 + 20 / (1 + (now - a[1].last) / 86_400_000)))
          .slice(0, limit).map(([k, v]) => ({ name: v.name || nameOf(k), email: map.get(k)?.email ?? k }));
      }
      return all.slice(0, limit);
    },
    coFor: (emails, limit = 6) => {
      const tally = new Map<string, number>();
      const chosen = new Set(emails.map((e) => e.toLowerCase()));
      for (const e of chosen) for (const [k, n] of co.get(e) ?? []) if (!chosen.has(k)) tally.set(k, (tally.get(k) ?? 0) + n);
      return [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k]) => ({ name: nameOf(k), email: map.get(k)?.email ?? k }));
    },
  };
}
