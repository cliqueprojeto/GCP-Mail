import { create } from 'zustand';
import { api } from '../../lib/api';
import { exportIcs, newUid, normalizeIcsUrl, parseIcs, type CalEvent, type Calendar } from '../../lib/ics';

export const LOCAL_CALENDAR: Calendar = { id: 'local', name: 'Pessoal', color: '#5e3feb', kind: 'local', visible: true };

export type EditorPrefill = Partial<CalEvent> & { sourceMessageId?: string; occurrenceStart?: string };

interface CalState {
  loaded: boolean;
  calendars: Calendar[];
  events: CalEvent[];
  editor: EditorPrefill | null;
  hosts: number[];
  load: () => Promise<void>;
  saveEvent: (e: CalEvent) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  saveCalendar: (c: Calendar) => Promise<void>;
  deleteCalendar: (id: string) => Promise<void>;
  refreshIcs: (c: Calendar) => Promise<number>;
  importIcs: (text: string, calendarId: string) => Promise<number>;
  openEditor: (p: EditorPrefill) => void;
  closeEditor: () => void;
}

export const useCal = create<CalState>((set, get) => ({
  loaded: false,
  calendars: [],
  events: [],
  editor: null,
  hosts: [],
  load: async () => {
    let calendars = await api.list<Calendar>('calendars');
    if (!calendars.some((c) => c.id === 'local')) {
      await api.put('calendars', LOCAL_CALENDAR);
      calendars = [LOCAL_CALENDAR, ...calendars];
    }
    const events = await api.list<CalEvent>('events');
    set({ calendars, events: events.map((e) => ({ ...e, attendees: e.attendees ?? [], reminders: e.reminders ?? [], calendarId: e.calendarId ?? 'local' })), loaded: true });
  },
  saveEvent: async (e) => {
    const ev = { ...e, uid: e.uid || newUid() };
    await api.put('events', ev);
    const events = get().events.filter((x) => x.id !== ev.id);
    set({ events: [...events, ev] });
  },
  deleteEvent: async (id) => {
    await api.remove('events', id);
    set({ events: get().events.filter((x) => x.id !== id) });
  },
  saveCalendar: async (c) => {
    await api.put('calendars', c);
    const list = get().calendars.filter((x) => x.id !== c.id);
    const i = get().calendars.findIndex((x) => x.id === c.id);
    if (i >= 0) list.splice(i, 0, c); else list.push(c);
    set({ calendars: list });
  },
  deleteCalendar: async (id) => {
    if (id === 'local') return;
    for (const e of get().events.filter((x) => x.calendarId === id)) await api.remove('events', e.id);
    await api.remove('calendars', id);
    set({ calendars: get().calendars.filter((c) => c.id !== id), events: get().events.filter((e) => e.calendarId !== id) });
  },
  refreshIcs: async (c) => {
    if (c.kind !== 'ics' || !c.url) return 0;
    try {
      const text = await api.httpGet(normalizeIcsUrl(c.url));
      const parsed = parseIcs(text, c.id, true);
      const old = get().events.filter((e) => e.calendarId === c.id);
      const keep = new Set(parsed.map((e) => e.id));
      for (const e of old) if (!keep.has(e.id)) await api.remove('events', e.id);
      for (const e of parsed) await api.put('events', e);
      const cal = { ...c, lastSync: new Date().toISOString(), lastError: undefined };
      await api.put('calendars', cal);
      set({
        events: [...get().events.filter((e) => e.calendarId !== c.id), ...parsed],
        calendars: get().calendars.map((x) => (x.id === c.id ? cal : x)),
      });
      return parsed.length;
    } catch (err) {
      const cal = { ...c, lastError: String(err instanceof Error ? err.message : err) };
      await api.put('calendars', cal);
      set({ calendars: get().calendars.map((x) => (x.id === c.id ? cal : x)) });
      throw err;
    }
  },
  importIcs: async (text, calendarId) => {
    const parsed = parseIcs(text, calendarId, false).map((e) => ({ ...e, id: `${calendarId}:${newUid()}`, readOnly: false }));
    for (const e of parsed) await api.put('events', e);
    set({ events: [...get().events, ...parsed] });
    return parsed.length;
  },
  openEditor: (p) => set({ editor: p }),
  closeEditor: () => set({ editor: null }),
}));

/** Abre o editor de eventos de qualquer lugar do app. */
export function openEventEditor(prefill: EditorPrefill = {}) {
  const st = useCal.getState();
  if (!st.loaded) void st.load();
  st.openEditor(prefill);
}

export function calendarIcs(calendarId: string): string {
  const st = useCal.getState();
  const cal = st.calendars.find((c) => c.id === calendarId);
  return exportIcs(st.events.filter((e) => e.calendarId === calendarId), { name: cal?.name });
}
