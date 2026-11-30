import { describe, expect, it } from 'vitest';
import type { Calendar, CalEvent } from '../../src/lib/ics';
import type { Contact } from '../../src/lib/types';
import {
  eventToGoogle, eventToMicrosoft, googlePersonIn, googlePersonOut, googleTaskIn, googleTaskOut, googleToEvent, mergeRemoteContacts,
  microsoftTaskIn, microsoftToEvent,
} from '../../src/lib/sync/mapping';

const cal: Calendar = { id: 'gc:a@x.com:primary', name: 'G', color: '#000', kind: 'google', visible: true, remote: { provider: 'google', account: 'a@x.com', id: 'primary' } };

describe('Google Agenda ↔ evento local', () => {
  it('converte evento com hora, recorrência e lembretes', () => {
    const e = googleToEvent({ id: 'abc', etag: '"1"', summary: 'Reunião', start: { dateTime: '2026-12-01T13:00:00Z', timeZone: 'UTC' }, end: { dateTime: '2026-12-01T14:00:00Z' }, recurrence: ['RRULE:FREQ=WEEKLY;INTERVAL=1'], attendees: [{ email: 'b@y.com' }], reminders: { useDefault: false, overrides: [{ method: 'email', minutes: 60 }, { method: 'popup', minutes: 10 }] } }, cal);
    expect(e.id).toBe('g:gc:a@x.com:primary:abc');
    expect(e.remoteId).toBe('abc');
    expect(e.start).toBe('2026-12-01T13:00:00.000Z');
    expect(e.rrule).toBe('FREQ=WEEKLY;INTERVAL=1');
    expect(e.reminders).toEqual([{ minutes: 60, channel: 'email' }, { minutes: 10, channel: 'app' }]);
    const back = eventToGoogle(e);
    expect(back.start).toEqual({ dateTime: '2026-12-01T13:00:00.000Z', timeZone: 'UTC' });
    expect(back.recurrence).toEqual(['RRULE:FREQ=WEEKLY;INTERVAL=1']);
    expect(back.reminders).toEqual({ useDefault: false, overrides: [{ method: 'email', minutes: 60 }, { method: 'popup', minutes: 10 }] });
    expect(back.attendees).toEqual([{ email: 'b@y.com' }]);
  });
  it('dia inteiro mantém a data (fim exclusivo)', () => {
    const e = googleToEvent({ id: 'd', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } }, cal);
    expect(e.allDay).toBe(true);
    const back = eventToGoogle(e);
    expect(back.start).toEqual({ date: '2026-12-24' });
    expect(back.end).toEqual({ date: '2026-12-25' });
  });
  it('lembretes do app viram lembretes do Google', () => {
    const local: CalEvent = { id: 'l1', calendarId: cal.id, title: 'X', start: '2026-12-01T10:00:00.000Z', end: '2026-12-01T11:00:00.000Z', allDay: false, attendees: [], reminders: [{ minutes: 30, channel: 'app' }], uid: 'u' };
    expect(eventToGoogle(local).reminders?.overrides).toEqual([{ method: 'popup', minutes: 30 }]);
  });
});

describe('Microsoft Graph', () => {
  it('interpreta horários UTC sem sufixo e lembrete', () => {
    const e = microsoftToEvent({ id: 'm1', subject: 'Call', start: { dateTime: '2026-12-01T13:00:00.0000000', timeZone: 'UTC' }, end: { dateTime: '2026-12-01T14:00:00.0000000', timeZone: 'UTC' }, isReminderOn: true, reminderMinutesBeforeStart: 15 }, { ...cal, id: 'mc' });
    expect(e.start).toBe('2026-12-01T13:00:00.000Z');
    expect(e.reminders).toEqual([{ minutes: 15, channel: 'app' }]);
    const out = eventToMicrosoft(e) as { start: { dateTime: string; timeZone: string }; isReminderOn: boolean };
    expect(out.start).toEqual({ dateTime: '2026-12-01T13:00:00.000', timeZone: 'UTC' });
    expect(out.isReminderOn).toBe(true);
  });
  it('tarefas do To Do', () => {
    expect(microsoftTaskIn({ id: 't', title: 'A', status: 'completed', importance: 'high' })).toMatchObject({ remoteId: 't', done: true, starred: true });
  });
});

describe('Tarefas e contatos do Google', () => {
  it('tarefas', () => {
    expect(googleTaskIn({ id: 't1', title: 'Enviar', status: 'needsAction', due: '2026-12-02T00:00:00.000Z' })).toMatchObject({ done: false, due: '2026-12-02T00:00:00.000Z' });
    expect(googleTaskOut({ title: 'X', done: true })).toMatchObject({ status: 'completed', due: null });
  });
  it('contatos: mescla por e-mail e cria novos com referência remota', () => {
    const local: Contact[] = [{ id: 'c1', name: '', email: 'ana@x.com', tags: [], source: 'mail', createdAt: '2026-01-01' }];
    const remote = [googlePersonIn({ resourceName: 'people/1', etag: 'e1', names: [{ displayName: 'Ana Lima' }], emailAddresses: [{ value: 'Ana@X.com' }], phoneNumbers: [{ value: '+55 31 9999' }] }),
      googlePersonIn({ resourceName: 'people/2', names: [{ displayName: 'Rui' }], emailAddresses: [{ value: 'rui@y.com' }] })];
    const { changed } = mergeRemoteContacts(local, remote, 'google', 'me@gmail.com');
    expect(changed).toHaveLength(2);
    expect(changed[0]).toMatchObject({ id: 'c1', name: 'Ana Lima', phone: '+55 31 9999', remoteRefs: [{ provider: 'google', accountEmail: 'me@gmail.com', resourceName: 'people/1', etag: 'e1' }] });
    expect(changed[1].email).toBe('rui@y.com');
    // segunda rodada não muda nada
    expect(mergeRemoteContacts([changed[0], changed[1]], remote, 'google', 'me@gmail.com').changed).toHaveLength(0);
    expect(googlePersonOut(changed[0], 'e1')).toMatchObject({ etag: 'e1', emailAddresses: [{ value: 'ana@x.com' }] });
  });
});

it('round-trips Google recurrence exceptions and explicitly clears a removed rule', () => {
  const calendar = { id: 'google-test', name: 'Google', kind: 'google', color: '#000', visible: true } as const;
  const recurrence = ['RRULE:FREQ=WEEKLY', 'EXDATE:20261215T130000Z'];
  const event = googleToEvent({
    id: 'series', start: { dateTime: '2026-12-01T13:00:00Z', timeZone: 'America/Sao_Paulo' },
    end: { dateTime: '2026-12-01T14:00:00Z' }, recurrence,
  }, calendar);
  expect(event.exdates).toEqual(['2026-12-15T13:00:00.000Z']);
  expect(eventToGoogle(event).recurrence).toEqual(recurrence);
  expect(eventToGoogle(event).start?.timeZone).toBe('America/Sao_Paulo');
  expect(eventToGoogle({ ...event, rrule: undefined }).recurrence).toEqual([]);
});
