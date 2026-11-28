// Importação/exportação de contatos (CSV Google/Outlook, vCard 3/4) e coleta a partir dos e-mails.
import { api } from '../../lib/api';
import type { Account, Address, Contact, MessageSummary } from '../../lib/types';

export interface ContactDraft { name: string; email: string; emails?: string[]; phone?: string; org?: string; notes?: string; tags: string[] }

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const isEmail = (s: string) => EMAIL_RE.test(s.trim());
export const NO_REPLY_RE = /(no-?reply|nao-?responda|naoresponder|do-?not-?reply|donotreply|mailer-daemon|postmaster|bounce|notifica(c|ç)(o|õ)es|notifications?@|newsletter@|news@|alerts?@|^info@noreply)/i;

export function newContactId(): string {
  return `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- CSV ----------

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  // Detecta separador pela primeira linha (Outlook em pt-BR costuma usar ;)
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const norm = (h: string) => h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const HEADERS = {
  name: ['name', 'nome', 'full name', 'nome completo', 'display name', 'nome de exibicao', 'nombre'],
  first: ['first name', 'given name', 'nome proprio', 'primeiro nome', 'nombre de pila'],
  middle: ['middle name', 'additional name', 'segundo nome'],
  last: ['last name', 'family name', 'sobrenome', 'apellidos', 'apellido'],
  email: ['e mail 1 value', 'email 1 value', 'e mail address', 'email address', 'e mail', 'email', 'primary email', 'endereco de email', 'endereco de e mail', 'correo electronico', 'e mail 1'],
  email2: ['e mail 2 value', 'email 2 value', 'e mail 2 address', 'email 2 address', 'e mail 2'],
  email3: ['e mail 3 value', 'email 3 value', 'e mail 3 address', 'email 3 address', 'e mail 3'],
  phone: ['phone 1 value', 'mobile phone', 'primary phone', 'business phone', 'home phone', 'phone', 'telefone', 'celular', 'telefone celular', 'telefono', 'telefono movil'],
  org: ['organization 1 name', 'organization name', 'organization', 'company', 'empresa', 'organizacao', 'organizacion', 'compania'],
  notes: ['notes', 'notas', 'observacoes', 'nota'],
  tags: ['labels', 'group membership', 'categories', 'categorias', 'tags', 'marcadores', 'grupos'],
} as const;

function splitTags(v: string): string[] {
  return v.split(/:::|;|,/).map((t) => t.replace(/^\*\s*/, '').trim().toLowerCase())
    .filter((t) => t && !/^(mycontacts|my contacts|meus contatos|starred)$/i.test(t));
}

/** Converte CSV (Google Contacts, Outlook ou genérico) em contatos. */
export function contactsFromCsv(text: string): ContactDraft[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map(norm);
  const find = (keys: readonly string[]) => {
    for (const k of keys) { const i = header.indexOf(k); if (i >= 0) return i; }
    return -1;
  };
  const idx = Object.fromEntries(Object.entries(HEADERS).map(([k, v]) => [k, find(v)])) as Record<keyof typeof HEADERS, number>;
  // Se nenhuma coluna de e-mail foi reconhecida, procura qualquer coluna que pareça conter e-mails.
  if (idx.email < 0) idx.email = rows[1].findIndex((c) => isEmail(c));
  const out: ContactDraft[] = [];
  for (const r of rows.slice(1)) {
    const get = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
    const emails = [get(idx.email), get(idx.email2), get(idx.email3)]
      .flatMap((e) => e.split(/\s*:::\s*|\s*;\s*/)).map((e) => e.trim().toLowerCase()).filter(isEmail);
    if (!emails.length) continue;
    const name = get(idx.name) || [get(idx.first), get(idx.middle), get(idx.last)].filter(Boolean).join(' ');
    out.push({
      name: name || emails[0].split('@')[0],
      email: emails[0],
      emails: emails.slice(1),
      phone: get(idx.phone).split(':::')[0].trim() || undefined,
      org: get(idx.org) || undefined,
      notes: get(idx.notes) || undefined,
      tags: idx.tags >= 0 ? splitTags(get(idx.tags)) : [],
    });
  }
  return out;
}

const csvCell = (v: string) => (/[",;\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function contactsToCsv(list: Contact[]): string {
  const head = ['Name', 'E-mail 1 - Value', 'E-mail 2 - Value', 'Phone 1 - Value', 'Organization 1 - Name', 'Notes', 'Labels', 'Unsubscribed'];
  const lines = [head.join(',')];
  for (const c of list) {
    const extra = (c.emails as string[] | undefined) ?? [];
    lines.push([c.name, c.email, extra.join(' ::: '), c.phone ?? '', c.org ?? '', c.notes ?? '', c.tags.join(' ::: '), c.unsubscribed ? 'yes' : ''].map((v) => csvCell(String(v))).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

// ---------- vCard ----------

function unescapeV(s: string) {
  return s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}
function escapeV(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

export function contactsFromVcf(text: string): ContactDraft[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: ContactDraft[] = [];
  let cur: { fn?: string; n?: string; emails: string[]; tel?: string; org?: string; note?: string; tags: string[] } | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^BEGIN:VCARD/i.test(line)) { cur = { emails: [], tags: [] }; continue; }
    if (/^END:VCARD/i.test(line)) {
      if (cur && cur.emails.length) {
        const name = cur.fn || (cur.n ? cur.n.split(';').filter(Boolean).reverse().join(' ').trim() : '') || cur.emails[0].split('@')[0];
        out.push({ name, email: cur.emails[0], emails: cur.emails.slice(1), phone: cur.tel, org: cur.org, notes: cur.note, tags: cur.tags });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).split(';')[0].replace(/^item\d+\./i, '').toUpperCase();
    const val = line.slice(colon + 1);
    if (key === 'FN') cur.fn = unescapeV(val).trim();
    else if (key === 'N') cur.n = unescapeV(val);
    else if (key === 'EMAIL') { const e = val.replace(/^mailto:/i, '').trim().toLowerCase(); if (isEmail(e) && !cur.emails.includes(e)) cur.emails.push(e); }
    else if (key === 'TEL' && !cur.tel) cur.tel = val.replace(/^tel:/i, '').trim();
    else if (key === 'ORG') cur.org = unescapeV(val).split(';').filter(Boolean).join(' · ');
    else if (key === 'NOTE') cur.note = unescapeV(val);
    else if (key === 'CATEGORIES') cur.tags.push(...val.split(',').map((t) => unescapeV(t).trim().toLowerCase()).filter(Boolean));
  }
  return out;
}

export function contactsToVcf(list: Contact[]): string {
  return list.map((c) => {
    const L = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeV(c.name)}`];
    const parts = c.name.trim().split(/\s+/);
    L.push(`N:${escapeV(parts.length > 1 ? parts.slice(-1)[0] : '')};${escapeV(parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] ?? '')};;;`);
    L.push(`EMAIL;TYPE=INTERNET,PREF:${c.email}`);
    for (const e of (c.emails as string[] | undefined) ?? []) L.push(`EMAIL;TYPE=INTERNET:${e}`);
    if (c.phone) L.push(`TEL;TYPE=CELL:${c.phone}`);
    if (c.org) L.push(`ORG:${escapeV(c.org)}`);
    if (c.notes) L.push(`NOTE:${escapeV(c.notes)}`);
    if (c.tags.length) L.push(`CATEGORIES:${c.tags.map(escapeV).join(',')}`);
    L.push('END:VCARD');
    return L.join('\r\n');
  }).join('\r\n') + '\r\n';
}

// ---------- mesclagem e gravação ----------

/** Insere ou atualiza contatos por e-mail. Retorna [novos, atualizados]. */
export async function upsertContacts(existing: Contact[], drafts: ContactDraft[], source: Contact['source']): Promise<[number, number, Contact[]]> {
  const byEmail = new Map(existing.map((c) => [c.email.toLowerCase(), c]));
  let added = 0;
  let updated = 0;
  const changed: Contact[] = [];
  for (const d of drafts) {
    const key = d.email.toLowerCase();
    const cur = byEmail.get(key);
    if (cur) {
      const extra = [...new Set([...(((cur.emails as string[]) ?? [])), ...(d.emails ?? [])])].filter((e) => e !== key);
      const next: Contact = {
        ...cur,
        name: cur.name && cur.name !== cur.email.split('@')[0] ? cur.name : d.name || cur.name,
        phone: cur.phone || d.phone,
        org: cur.org || d.org,
        notes: cur.notes || d.notes,
        tags: [...new Set([...cur.tags, ...d.tags])],
        emails: extra.length ? extra : undefined,
      };
      await api.put('contacts', next);
      byEmail.set(key, next);
      changed.push(next);
      updated++;
    } else {
      const c: Contact = { ...d, email: key, id: newContactId(), source, createdAt: new Date().toISOString(), emails: d.emails?.length ? d.emails : undefined };
      await api.put('contacts', c);
      byEmail.set(key, c);
      changed.push(c);
      added++;
    }
  }
  return [added, updated, [...byEmail.values()]];
}

/** Agrupa contatos com o mesmo e-mail, unindo tags e campos. */
export async function mergeDuplicates(list: Contact[]): Promise<[number, Contact[]]> {
  const groups = new Map<string, Contact[]>();
  for (const c of list) groups.set(c.email.toLowerCase(), [...(groups.get(c.email.toLowerCase()) ?? []), c]);
  let removed = 0;
  const result: Contact[] = [];
  for (const g of groups.values()) {
    if (g.length === 1) { result.push(g[0]); continue; }
    const [first, ...rest] = g;
    const merged: Contact = {
      ...first,
      name: g.map((c) => c.name).sort((a, b) => b.length - a.length)[0],
      phone: g.find((c) => c.phone)?.phone,
      org: g.find((c) => c.org)?.org,
      notes: g.map((c) => c.notes).filter(Boolean).join('\n') || undefined,
      tags: [...new Set(g.flatMap((c) => c.tags))],
      count: g.reduce((s, c) => s + (c.count ?? 0), 0) || undefined,
      lastContact: g.map((c) => c.lastContact).filter(Boolean).sort().pop(),
      unsubscribed: g.some((c) => c.unsubscribed) || undefined,
    };
    await api.put('contacts', merged);
    for (const r of rest) { await api.remove('contacts', r.id); removed++; }
    result.push(merged);
  }
  return [removed, result];
}

/** Coleta remetentes e destinatários das mensagens locais. */
export async function collectFromMail(existing: Contact[], accounts: Account[]): Promise<[number, number, Contact[]]> {
  const msgs: MessageSummary[] = await api.query({ folderRole: 'all', limit: 1000 });
  const own = new Set(accounts.map((a) => a.email.toLowerCase()));
  const seen = new Map<string, { name?: string; count: number; last: string }>();
  const add = (a: Address, date: string) => {
    const email = a.email.trim().toLowerCase();
    if (!isEmail(email) || own.has(email) || NO_REPLY_RE.test(email)) return;
    const cur = seen.get(email) ?? { count: 0, last: date };
    cur.count++;
    if (date > cur.last) cur.last = date;
    if (!cur.name && a.name && a.name !== email) cur.name = a.name.replace(/^"|"$/g, '');
    seen.set(email, cur);
  };
  for (const m of msgs) {
    add(m.from, m.date);
    for (const a of m.to) add(a, m.date);
    for (const a of m.cc ?? []) add(a, m.date);
  }
  const byEmail = new Map(existing.map((c) => [c.email.toLowerCase(), c]));
  let added = 0;
  let updated = 0;
  for (const [email, info] of seen) {
    const cur = byEmail.get(email);
    if (cur) {
      const next: Contact = { ...cur, count: Math.max(cur.count ?? 0, info.count), lastContact: !cur.lastContact || info.last > cur.lastContact ? info.last : cur.lastContact, name: cur.name || info.name || email.split('@')[0] };
      if (next.count !== cur.count || next.lastContact !== cur.lastContact || next.name !== cur.name) { await api.put('contacts', next); byEmail.set(email, next); updated++; }
    } else {
      const c: Contact = { id: newContactId(), name: info.name || email.split('@')[0], email, tags: [], source: 'mail', createdAt: new Date().toISOString(), lastContact: info.last, count: info.count };
      await api.put('contacts', c);
      byEmail.set(email, c);
      added++;
    }
  }
  return [added, updated, [...byEmail.values()]];
}
