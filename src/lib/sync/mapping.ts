// Conversões entre os formatos do Google/Microsoft e os documentos locais do GCP-Mail.
// Funções puras (sem rede) para facilitar testes.
import { recurrenceExceptionDates, recurrenceExceptionLine, type CalEvent, type Calendar, type EventReminder } from '../ics';
import type { Contact } from '../types';

export type Provider = 'google' | 'microsoft';

// ---------------- Agenda: Google ----------------
export interface GEvent {
  id: string;
  status?: string;
  etag?: string;
  summary?: string;
  description?: string;
  location?: string;
  hangoutLink?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  recurrence?: string[];
  attendees?: { email: string }[];
  reminders?: { useDefault?: boolean; overrides?: { method: 'popup' | 'email'; minutes: number }[] };
  colorId?: string;
}

const dateOnly = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** "2026-12-01" → início do dia local em ISO */
const localDay = (d: string) => new Date(`${d}T00:00:00`).toISOString();

export function googleToEvent(g: GEvent, cal: Calendar): CalEvent {
  const allDay = !!g.start?.date;
  const start = allDay ? localDay(g.start!.date!) : new Date(g.start?.dateTime ?? Date.now()).toISOString();
  const end = allDay ? localDay(g.end?.date ?? g.start!.date!) : new Date(g.end?.dateTime ?? g.start?.dateTime ?? Date.now()).toISOString();
  const rrule = g.recurrence?.find((r) => r.startsWith('RRULE:'))?.slice(6);
  const reminders: EventReminder[] = (g.reminders?.overrides ?? []).map((o) => ({ minutes: o.minutes, channel: o.method === 'email' ? 'email' : 'app' }));
  return {
    id: `g:${cal.id}:${g.id}`,
    calendarId: cal.id,
    title: g.summary ?? '(sem título)',
    start,
    end,
    allDay,
    location: g.location,
    url: g.hangoutLink,
    description: g.description,
    attendees: (g.attendees ?? []).map((a) => a.email).filter(Boolean),
    reminders: g.reminders?.useDefault && !reminders.length ? [{ minutes: 10, channel: 'app' }] : reminders,
    rrule,
    exdates: recurrenceExceptionDates(g.recurrence ?? []),
    timeZone: g.start?.timeZone,
    uid: g.id,
    remoteId: g.id,
    etag: g.etag,
  };
}

/** Evento local → corpo da API do Google (lembretes do app viram lembretes do Google Agenda). */
export function eventToGoogle(e: CalEvent): Omit<GEvent, 'id'> {
  const body: Omit<GEvent, 'id'> = {
    summary: e.title,
    description: e.description,
    location: e.location || e.url,
    start: e.allDay ? { date: dateOnly(e.start) } : { dateTime: new Date(e.start).toISOString() },
    end: e.allDay ? { date: dateOnly(e.end) } : { dateTime: new Date(e.end).toISOString() },
    attendees: e.attendees.length ? e.attendees.map((email) => ({ email })) : undefined,
    reminders: { useDefault: false, overrides: e.reminders.slice(0, 5).map((r) => ({ method: r.channel === 'email' ? 'email' : 'popup', minutes: Math.max(0, Math.min(40320, r.minutes)) })) },
  };
  body.recurrence = e.rrule ? [`RRULE:${e.rrule}`, ...(e.exdates ?? []).map((date) => recurrenceExceptionLine(date, e.allDay))] : [];
  if (e.rrule && !e.allDay) {
    const timeZone = e.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    Object.assign(body.start!, { timeZone });
    Object.assign(body.end!, { timeZone });
  }
  return body;
}

// ---------------- Agenda: Microsoft Graph ----------------
export interface MEvent {
  id: string;
  ['@odata.etag']?: string;
  subject?: string;
  body?: { contentType?: string; content?: string };
  bodyPreview?: string;
  start?: { dateTime: string; timeZone?: string };
  end?: { dateTime: string; timeZone?: string };
  isAllDay?: boolean;
  location?: { displayName?: string };
  attendees?: { emailAddress: { address: string; name?: string } }[];
  isReminderOn?: boolean;
  reminderMinutesBeforeStart?: number;
  onlineMeeting?: { joinUrl?: string } | null;
  isCancelled?: boolean;
}

/** Graph devolve "2026-12-01T10:00:00.0000000" em UTC (timeZone "UTC"). */
const graphTime = (t?: { dateTime: string; timeZone?: string }) => {
  if (!t?.dateTime) return new Date().toISOString();
  const s = t.dateTime.replace(/\.\d+$/, '');
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) || (t.timeZone && t.timeZone !== 'UTC') ? s : `${s}Z`).toISOString();
};

export function microsoftToEvent(m: MEvent, cal: Calendar): CalEvent {
  const allDay = !!m.isAllDay;
  const startIso = graphTime(m.start);
  const endIso = graphTime(m.end);
  return {
    id: `m:${cal.id}:${m.id}`,
    calendarId: cal.id,
    title: m.subject || '(sem título)',
    start: allDay ? localDay(startIso.slice(0, 10)) : startIso,
    end: allDay ? localDay(endIso.slice(0, 10)) : endIso,
    allDay,
    location: m.location?.displayName || undefined,
    url: m.onlineMeeting?.joinUrl,
    description: m.body?.contentType === 'text' ? m.body.content : m.bodyPreview,
    attendees: (m.attendees ?? []).map((a) => a.emailAddress.address).filter(Boolean),
    reminders: m.isReminderOn ? [{ minutes: m.reminderMinutesBeforeStart ?? 15, channel: 'app' }] : [],
    uid: m.id,
    remoteId: m.id,
    etag: m['@odata.etag'],
  };
}

export function eventToMicrosoft(e: CalEvent): Record<string, unknown> {
  const t = (iso: string) => ({ dateTime: e.allDay ? `${dateOnly(iso)}T00:00:00` : new Date(iso).toISOString().replace('Z', ''), timeZone: e.allDay ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC' });
  const first = e.reminders[0];
  return {
    subject: e.title,
    body: { contentType: 'text', content: [e.description, e.url].filter(Boolean).join('\n\n') },
    start: t(e.start),
    end: t(e.end),
    isAllDay: e.allDay,
    location: e.location ? { displayName: e.location } : undefined,
    attendees: e.attendees.map((address) => ({ emailAddress: { address }, type: 'required' })),
    isReminderOn: !!first,
    reminderMinutesBeforeStart: first?.minutes ?? 15,
  };
}

// ---------------- Tarefas ----------------
export interface RemoteTask {
  remoteId: string;
  title: string;
  notes?: string;
  due?: string | null;
  done: boolean;
  starred?: boolean;
  parentRemoteId?: string | null;
  position?: string;
}

export interface GTask { id: string; title?: string; notes?: string; due?: string; status?: 'needsAction' | 'completed'; parent?: string; position?: string; deleted?: boolean }
export const googleTaskIn = (g: GTask): RemoteTask => ({ remoteId: g.id, title: g.title ?? '', notes: g.notes, due: g.due ?? null, done: g.status === 'completed', parentRemoteId: g.parent ?? null, position: g.position });
export const googleTaskOut = (t: { title: string; notes?: string; due?: string | null; done?: boolean }) => ({
  title: t.title,
  notes: t.notes ?? '',
  // a API de Tarefas do Google só guarda a data (a hora é descartada)
  due: t.due ? `${dateOnly(t.due)}T00:00:00.000Z` : null,
  status: t.done ? 'completed' : 'needsAction',
});

export interface MTask { id: string; title?: string; body?: { content?: string }; dueDateTime?: { dateTime: string; timeZone?: string } | null; status?: string; importance?: string }
export const microsoftTaskIn = (m: MTask): RemoteTask => ({ remoteId: m.id, title: m.title ?? '', notes: m.body?.content || undefined, due: m.dueDateTime ? graphTime(m.dueDateTime) : null, done: m.status === 'completed', starred: m.importance === 'high' });
export const microsoftTaskOut = (t: { title: string; notes?: string; due?: string | null; done?: boolean; starred?: boolean }) => ({
  title: t.title,
  body: { content: t.notes ?? '', contentType: 'text' },
  dueDateTime: t.due ? { dateTime: new Date(t.due).toISOString().replace('Z', ''), timeZone: 'UTC' } : null,
  status: t.done ? 'completed' : 'notStarted',
  importance: t.starred ? 'high' : 'normal',
});

// ---------------- Contatos ----------------
export interface RemoteContact {
  resourceName: string;
  etag?: string;
  name: string;
  emails: string[];
  phone?: string;
  org?: string;
  notes?: string;
}

export interface GPerson {
  resourceName: string;
  etag?: string;
  names?: { displayName?: string; givenName?: string }[];
  emailAddresses?: { value: string }[];
  phoneNumbers?: { value: string }[];
  organizations?: { name?: string }[];
  biographies?: { value: string }[];
}
export const googlePersonIn = (p: GPerson): RemoteContact => ({
  resourceName: p.resourceName,
  etag: p.etag,
  name: p.names?.[0]?.displayName ?? p.names?.[0]?.givenName ?? '',
  emails: (p.emailAddresses ?? []).map((e) => e.value.toLowerCase()).filter(Boolean),
  phone: p.phoneNumbers?.[0]?.value,
  org: p.organizations?.[0]?.name,
  notes: p.biographies?.[0]?.value,
});
export const googlePersonOut = (c: Contact, etag?: string) => ({
  ...(etag ? { etag } : {}),
  names: [{ givenName: c.name || c.email.split('@')[0] }],
  emailAddresses: [c.email, ...((c as Contact & { emails?: string[] }).emails ?? [])].map((value) => ({ value })),
  phoneNumbers: c.phone ? [{ value: c.phone }] : [],
  organizations: c.org ? [{ name: c.org }] : [],
  biographies: c.notes ? [{ value: c.notes, contentType: 'TEXT_PLAIN' }] : [],
});

export interface MContact { id: string; ['@odata.etag']?: string; displayName?: string; givenName?: string; emailAddresses?: { address: string; name?: string }[]; mobilePhone?: string; businessPhones?: string[]; companyName?: string; personalNotes?: string }
export const microsoftContactIn = (m: MContact): RemoteContact => ({
  resourceName: m.id,
  etag: m['@odata.etag'],
  name: m.displayName || m.givenName || '',
  emails: (m.emailAddresses ?? []).map((e) => e.address?.toLowerCase()).filter(Boolean) as string[],
  phone: m.mobilePhone || m.businessPhones?.[0],
  org: m.companyName,
  notes: m.personalNotes,
});
export const microsoftContactOut = (c: Contact) => ({
  givenName: c.name || c.email.split('@')[0],
  displayName: c.name || c.email,
  emailAddresses: [{ address: c.email, name: c.name || c.email }],
  mobilePhone: c.phone ?? null,
  companyName: c.org ?? null,
  personalNotes: c.notes ?? '',
});

/** Mescla contatos remotos nos locais (pelo e-mail), anotando a referência remota. */
export function mergeRemoteContacts(local: Contact[], remote: RemoteContact[], provider: Provider, accountEmail: string): { changed: Contact[] } {
  const byEmail = new Map(local.map((c) => [c.email.toLowerCase(), c]));
  const changed: Contact[] = [];
  for (const r of remote) {
    const email = r.emails[0];
    if (!email) continue;
    const ref = { provider, accountEmail, resourceName: r.resourceName, etag: r.etag };
    const cur = byEmail.get(email);
    if (cur) {
      const refs = (cur.remoteRefs ?? []).filter((x) => !(x.provider === provider && x.accountEmail === accountEmail));
      const next: Contact = { ...cur, name: cur.name || r.name, phone: cur.phone || r.phone, org: cur.org || r.org, notes: cur.notes || r.notes, remoteRefs: [...refs, ref] };
      if (JSON.stringify(next) !== JSON.stringify(cur)) { changed.push(next); byEmail.set(email, next); }
    } else {
      const c: Contact = { id: `ct-${provider[0]}-${r.resourceName.replace(/[^\w]/g, '').slice(-24)}`, name: r.name || email.split('@')[0], email, phone: r.phone, org: r.org, notes: r.notes, tags: [], source: 'import', createdAt: new Date().toISOString(), remoteRefs: [ref] };
      changed.push(c);
      byEmail.set(email, c);
    }
  }
  return { changed };
}
