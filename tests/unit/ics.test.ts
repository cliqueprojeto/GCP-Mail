import { describe, expect, it } from 'vitest';
import { exportIcs, expandAll, freqOf, normalizeIcsUrl, occurrences, parseIcs, rruleFor, truncateRecurrence, type CalEvent } from '../../src/lib/ics';

const SAMPLE = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
BEGIN:VTIMEZONE
TZID:America/Sao_Paulo
BEGIN:STANDARD
TZOFFSETFROM:-0300
TZOFFSETTO:-0300
TZNAME:-03
DTSTART:19700101T000000
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
DTSTART;TZID=America/Sao_Paulo:20261202T140000
DTEND;TZID=America/Sao_Paulo:20261202T150000
RRULE:FREQ=WEEKLY;COUNT=4
EXDATE;TZID=America/Sao_Paulo:20261209T140000
UID:weekly-1@google.com
SUMMARY:Reunião\\, equipe
LOCATION:Online
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT30M
END:VALARM
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20261225
DTEND;VALUE=DATE:20261226
UID:natal@google.com
SUMMARY:Natal
END:VEVENT
END:VCALENDAR`;

describe('ics', () => {
  it('lê eventos com fuso, recorrência, exceção e alarme', () => {
    const evs = parseIcs(SAMPLE, 'cal1', true);
    expect(evs).toHaveLength(2);
    const w = evs.find((e) => e.uid === 'weekly-1@google.com')!;
    expect(w.title).toBe('Reunião, equipe');
    expect(new Date(w.start).toISOString()).toBe('2026-12-02T17:00:00.000Z');
    expect(w.rrule).toContain('FREQ=WEEKLY');
    expect(w.reminders[0].minutes).toBe(30);
    expect(w.readOnly).toBe(true);
    const occ = occurrences(w, new Date('2026-11-01'), new Date('2027-02-01'));
    expect(occ).toHaveLength(3); // 4 ocorrências menos 1 exceção
    const natal = evs.find((e) => e.uid === 'natal@google.com')!;
    expect(natal.allDay).toBe(true);
  });

  it('exporta e relê', () => {
    const ev: CalEvent = { id: 'a', calendarId: 'local', title: 'Ensaio; geral', start: '2026-12-10T13:00:00.000Z', end: '2026-12-10T15:00:00.000Z', allDay: false, attendees: ['x@ex.com'], reminders: [{ minutes: 10, channel: 'app' }], rrule: rruleFor('daily', 2), uid: 'u1@gcp' };
    const text = exportIcs([ev], { method: 'REQUEST', organizer: 'eu@ex.com' });
    expect(text).toContain('METHOD:REQUEST');
    expect(text).toContain('ATTENDEE');
    const back = parseIcs(text, 'c');
    expect(back[0].title).toBe('Ensaio; geral');
    expect(back[0].start).toBe(ev.start);
    expect(back[0].attendees).toEqual(['x@ex.com']);
    expect(freqOf(back[0].rrule)).toBe('daily');
    expect(expandAll(back, new Date('2026-12-10'), new Date('2026-12-15'))).toHaveLength(3);
  });

  it('normaliza webcal e recusa http', () => {
    expect(normalizeIcsUrl('webcal://p01-calendars.icloud.com/x.ics')).toBe('https://p01-calendars.icloud.com/x.ics');
    expect(() => normalizeIcsUrl('http://x.com/a.ics')).toThrow();
  });
});

it('trunca a série antes da ocorrência escolhida e preserva ocorrências anteriores', () => {
  const event = parseIcs(SAMPLE, 'local', false)[0];
  const before = new Date('2026-12-01T00:00:00Z');
  const after = new Date('2027-01-10T00:00:00Z');
  const original = occurrences(event, before, after);
  const cutoff = original.at(-1)!.start.toISOString();
  const truncated = { ...event, rrule: truncateRecurrence(event, cutoff) };
  expect(occurrences(truncated, before, after).map((o) => o.key)).toEqual(original.slice(0, -1).map((o) => o.key));
});
