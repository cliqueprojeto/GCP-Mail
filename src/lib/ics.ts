// Calendários: modelo local, leitura/escrita de iCalendar (RFC 5545) e expansão de recorrências.
import ICAL from 'ical.js';

export type ReminderChannel = 'app' | 'email';
export interface EventReminder { minutes: number; channel: ReminderChannel }

export interface Calendar {
  id: string;
  name: string;
  color: string;
  kind: 'local' | 'ics' | 'google' | 'microsoft';
  url?: string;
  /** calendário remoto sincronizado nos dois sentidos (Google Agenda / Outlook) */
  remote?: { provider: 'google' | 'microsoft'; account: string; id: string; syncToken?: string };
  lastSync?: string;
  lastError?: string;
  visible: boolean;
}

export interface CalEvent {
  id: string;
  calendarId: string;
  title: string;
  start: string; // ISO
  end: string; // ISO
  allDay: boolean;
  location?: string;
  url?: string; // link de videochamada ou página
  description?: string;
  attendees: string[];
  reminders: EventReminder[];
  rrule?: string; // ex.: FREQ=WEEKLY;INTERVAL=1
  exdates?: string[]; // ISO das ocorrências removidas
  uid: string;
  readOnly?: boolean;
  color?: string;
  /** id do evento no Google/Microsoft (eventos de calendários remotos) */
  remoteId?: string;
  timeZone?: string;
  etag?: string;
}

/** Uma ocorrência concreta de um evento (eventos recorrentes geram várias). */
export interface Occurrence {
  event: CalEvent;
  start: Date;
  end: Date;
  key: string; // id + início
}

export function newUid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@gcp-mail`;
}

// ---------- recorrência ----------

/** Expande as ocorrências de um evento que cruzam o intervalo [from, to). */
export function occurrences(ev: CalEvent, from: Date, to: Date, max = 500): Occurrence[] {
  const start = new Date(ev.start);
  const end = new Date(ev.end);
  const dur = Math.max(0, end.getTime() - start.getTime());
  if (!ev.rrule) {
    if (end.getTime() > from.getTime() && start.getTime() < to.getTime() || (dur === 0 && start >= from && start < to)) {
      return [{ event: ev, start, end, key: `${ev.id}|${start.toISOString()}` }];
    }
    return [];
  }
  const out: Occurrence[] = [];
  const ex = new Set((ev.exdates ?? []).map((d) => new Date(d).getTime()));
  try {
    const recur = ICAL.Recur.fromString(ev.rrule.replace(/^RRULE:/i, ''));
    const dtstart = ICAL.Time.fromJSDate(start, false);
    if (ev.allDay) dtstart.isDate = true;
    const it = recur.iterator(dtstart);
    let n = 0;
    for (let next = it.next(); next && n < 5000; next = it.next(), n++) {
      const s = next.toJSDate();
      if (s.getTime() >= to.getTime()) break;
      const e = new Date(s.getTime() + dur);
      if (e.getTime() > from.getTime() || (dur === 0 && s >= from)) {
        if (!ex.has(s.getTime())) out.push({ event: ev, start: s, end: e, key: `${ev.id}|${s.toISOString()}` });
        if (out.length >= max) break;
      }
    }
  } catch {
    return occurrences({ ...ev, rrule: undefined }, from, to);
  }
  return out;
}

export function expandAll(events: CalEvent[], from: Date, to: Date): Occurrence[] {
  return events.flatMap((e) => occurrences(e, from, to)).sort((a, b) => a.start.getTime() - b.start.getTime());
}

// ---------- leitura ----------

function toDate(t: ICAL.Time): Date {
  return t.toJSDate();
}

/** Lê um arquivo .ics e devolve eventos (sem id/calendarId definitivos). */
export function parseIcs(text: string, calendarId: string, readOnly = false): CalEvent[] {
  const jcal = ICAL.parse(text);
  const root = new ICAL.Component(jcal);
  for (const tz of root.getAllSubcomponents('vtimezone')) {
    try { ICAL.TimezoneService.register(tz); } catch { /* fuso já registrado */ }
  }
  const vevents = root.name === 'vevent' ? [root] : root.getAllSubcomponents('vevent');
  const events: CalEvent[] = [];
  const overrides: { uid: string; recurrenceId: Date }[] = [];
  for (const v of vevents) {
    const e = new ICAL.Event(v);
    if (!e.startDate) continue;
    const allDay = e.startDate.isDate;
    const start = toDate(e.startDate);
    let end: Date;
    if (e.endDate) end = toDate(e.endDate);
    else if (allDay) end = new Date(start.getTime() + 86_400_000);
    else end = new Date(start.getTime() + (e.duration ? e.duration.toSeconds() * 1000 : 0));
    const uid = e.uid || newUid();
    const rruleProp = v.getFirstPropertyValue('rrule') as ICAL.Recur | null;
    const exdates: string[] = [];
    for (const p of v.getAllProperties('exdate')) {
      for (const val of p.getValues() as ICAL.Time[]) { try { exdates.push(toDate(val).toISOString()); } catch { /* ignora */ } }
    }
    const recurrenceId = v.getFirstPropertyValue('recurrence-id') as ICAL.Time | null;
    if (recurrenceId) overrides.push({ uid, recurrenceId: toDate(recurrenceId) });
    const attendees = v.getAllProperties('attendee').map((p) => String(p.getFirstValue() ?? '').replace(/^mailto:/i, '')).filter(Boolean);
    const alarms: EventReminder[] = v.getAllSubcomponents('valarm').map((a) => {
      const trig = a.getFirstPropertyValue('trigger') as unknown;
      const secs = trig && typeof (trig as ICAL.Duration).toSeconds === 'function' ? (trig as ICAL.Duration).toSeconds() : -900;
      return { minutes: Math.max(0, Math.round(-secs / 60)), channel: 'app' as const };
    });
    events.push({
      id: `${calendarId}:${uid}${recurrenceId ? `:${toDate(recurrenceId).toISOString()}` : ''}`,
      calendarId,
      title: e.summary || '(sem título)',
      start: start.toISOString(),
      end: end.toISOString(),
      allDay,
      location: e.location || undefined,
      description: e.description || undefined,
      url: (v.getFirstPropertyValue('url') as string | null) ?? undefined,
      attendees,
      reminders: alarms,
      rrule: rruleProp && !recurrenceId ? rruleProp.toString() : undefined,
      exdates: exdates.length ? exdates : undefined,
      uid,
      readOnly,
    });
  }
  // Instâncias modificadas substituem a ocorrência original
  for (const o of overrides) {
    const parent = events.find((e) => e.uid === o.uid && e.rrule);
    if (parent) parent.exdates = [...(parent.exdates ?? []), o.recurrenceId.toISOString()];
  }
  return events;
}

// ---------- escrita ----------

const pad = (n: number) => String(n).padStart(2, '0');
function icsDate(d: Date, allDay: boolean): string {
  if (allDay) return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}
/** Dobra linhas em 75 octetos (aproximação por caracteres). */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push((i ? ' ' : '') + line.slice(i, i + 73));
  return parts.join('\r\n');
}

function veventLines(e: CalEvent, organizer?: string): string[] {
  const s = new Date(e.start);
  const en = new Date(e.end);
  const L = [
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${icsDate(new Date(), false)}`,
    e.allDay ? `DTSTART;VALUE=DATE:${icsDate(s, true)}` : `DTSTART:${icsDate(s, false)}`,
    e.allDay ? `DTEND;VALUE=DATE:${icsDate(en, true)}` : `DTEND:${icsDate(en, false)}`,
    `SUMMARY:${esc(e.title)}`,
  ];
  if (e.location) L.push(`LOCATION:${esc(e.location)}`);
  if (e.description) L.push(`DESCRIPTION:${esc(e.description)}`);
  if (e.url) L.push(`URL:${e.url}`);
  if (e.rrule) L.push(`RRULE:${e.rrule.replace(/^RRULE:/i, '')}`);
  for (const x of e.exdates ?? []) L.push(e.allDay ? `EXDATE;VALUE=DATE:${icsDate(new Date(x), true)}` : `EXDATE:${icsDate(new Date(x), false)}`);
  if (organizer) L.push(`ORGANIZER:mailto:${organizer}`);
  for (const a of e.attendees) L.push(`ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${a}`);
  for (const r of e.reminders) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${r.minutes}M`, 'END:VALARM');
  L.push('END:VEVENT');
  return L;
}

export function exportIcs(events: CalEvent[], opts: { name?: string; method?: 'PUBLISH' | 'REQUEST'; organizer?: string } = {}): string {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gestao Cultural Pro//GCP-Mail//PT', 'CALSCALE:GREGORIAN', `METHOD:${opts.method ?? 'PUBLISH'}`];
  if (opts.name) L.push(`X-WR-CALNAME:${esc(opts.name)}`);
  for (const e of events) L.push(...veventLines(e, opts.organizer));
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

/** Normaliza endereços webcal:// e valida HTTPS. */
export function normalizeIcsUrl(url: string): string {
  const u = url.trim().replace(/^webcals?:\/\//i, 'https://');
  if (!/^https:\/\//i.test(u)) throw new Error('https');
  return u;
}

export function normalizeRecurrence(rule: string): string {
  return ICAL.Recur.fromString(rule.trim().replace(/^RRULE:/i, '')).toString();
}

export function truncateRecurrence(event: CalEvent, from: string): string {
  const rule = ICAL.Recur.fromString(event.rrule!.replace(/^RRULE:/i, ''));
  rule.count = null;
  const last = new Date(new Date(from).getTime() - (event.allDay ? 0 : 1000));
  if (event.allDay) last.setDate(last.getDate() - 1);
  rule.until = ICAL.Time.fromJSDate(last, !event.allDay);
  if (event.allDay) rule.until.isDate = true;
  return rule.toString();
}

export function recurrenceExceptionDates(lines: string[]): string[] {
  return lines.filter((line) => /^EXDATE[;:]/i.test(line)).flatMap((line) => {
    try {
      return (ICAL.Property.fromString(line).getValues() as ICAL.Time[]).map((date) => toDate(date).toISOString());
    } catch { return []; }
  });
}

export function recurrenceExceptionLine(iso: string, allDay: boolean): string {
  return allDay ? `EXDATE;VALUE=DATE:${icsDate(new Date(iso), true)}` : `EXDATE:${icsDate(new Date(iso), false)}`;
}

export function rruleFor(freq: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly', interval = 1): string | undefined {
  if (freq === 'none') return undefined;
  return `FREQ=${freq.toUpperCase()}${interval > 1 ? `;INTERVAL=${interval}` : ''}`;
}

export function freqOf(rrule?: string): 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom' {
  if (!rrule) return 'none';
  const m = rrule.match(/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/i);
  if (!m) return 'custom';
  const rest = rrule.replace(/^RRULE:/i, '').split(';').filter((p) => !/^FREQ=|^INTERVAL=/i.test(p));
  if (rest.length) return 'custom';
  return m[1].toLowerCase() as 'daily';
}
