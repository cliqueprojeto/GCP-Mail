import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Download, Eye, EyeOff, Link2, MapPin, MoreHorizontal, PanelLeft, Pencil, Plus,
  RefreshCw, Repeat, Rss, Trash2, Upload, Video,
} from 'lucide-react';
import '../../i18n/calendar';
import './calendar.css';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { expandAll, newUid, normalizeIcsUrl, type CalEvent, type Calendar, type Occurrence } from '../../lib/ics';
import { Button, Empty, IconButton, Input, Menu, Modal, Segmented, Spinner } from '../../ui';
import { useCal } from './calStore';
import { bestText } from '../../theme/color';
import { addDays, addMonths, DAY, isoWeek, monthGrid, sameDay, startOfDay, startOfWeek, ymd } from './dates';
import { pickTextFile, saveTextFile } from './fileio';
import { calendarIcs } from './calStore';
import { EventEditorHost } from './EventEditor';

type Mode = 'month' | 'week' | 'day' | 'agenda';
const HOUR_PX = 48;
const PALETTE = ['#5e3feb', '#2563eb', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777'];

const colorOf = (o: Occurrence, cals: Calendar[]) => o.event.color || cals.find((c) => c.id === o.event.calendarId)?.color || '#5e3feb';

export default function CalendarView() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const toast = useApp((s) => s.toast);
  const { loaded, calendars, events, load, openEditor, saveCalendar, deleteCalendar, refreshIcs, importIcs } = useCal();
  const [mode, setMode] = useState<Mode>(() => (typeof window !== 'undefined' && window.innerWidth < 700 ? 'agenda' : 'month'));
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [panel, setPanel] = useState(false);
  const [subscribe, setSubscribe] = useState(false);
  const [renaming, setRenaming] = useState<Calendar | null>(null);
  const [syncing, setSyncing] = useState<Record<string, boolean>>({});
  const loc = locales[lang];

  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);

  // Atualiza calendários assinados ao abrir e a cada 30 minutos.
  useEffect(() => {
    if (!loaded) return;
    const run = () => {
      for (const c of useCal.getState().calendars) {
        if (c.kind === 'ics' && (!c.lastSync || Date.now() - new Date(c.lastSync).getTime() > 30 * 60_000)) void doRefresh(c, true);
      }
    };
    run();
    const id = window.setInterval(run, 30 * 60_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const doRefresh = async (c: Calendar, silent = false) => {
    setSyncing((s) => ({ ...s, [c.id]: true }));
    try {
      const n = await refreshIcs(c);
      if (!silent) toast(t('cal.synced', { n }), 'success');
    } catch (e) {
      if (!silent) toast(t('cal.syncError', { e: e instanceof Error ? e.message : String(e) }), 'error');
    } finally { setSyncing((s) => ({ ...s, [c.id]: false })); }
  };

  const visibleIds = new Set(calendars.filter((c) => c.visible).map((c) => c.id));
  const visibleEvents = useMemo(() => events.filter((e) => visibleIds.has(e.calendarId)), [events, calendars]); // eslint-disable-line react-hooks/exhaustive-deps

  const range = useMemo((): [Date, Date] => {
    if (mode === 'month') { const g = monthGrid(cursor); return [g[0], addDays(g[41], 1)]; }
    if (mode === 'week') { const s = startOfWeek(cursor); return [s, addDays(s, 7)]; }
    if (mode === 'day') return [cursor, addDays(cursor, 1)];
    return [startOfDay(cursor), addDays(startOfDay(cursor), 60)];
  }, [mode, cursor]);
  const occ = useMemo(() => expandAll(visibleEvents, range[0], range[1]), [visibleEvents, range]);

  const step = (dir: number) => {
    if (mode === 'month') setCursor(addMonths(cursor, dir));
    else if (mode === 'week') setCursor(addDays(cursor, 7 * dir));
    else if (mode === 'day') setCursor(addDays(cursor, dir));
    else setCursor(addDays(cursor, 30 * dir));
  };

  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const title = cap((() => {
    if (mode === 'month') return cursor.toLocaleDateString(loc, { month: 'long', year: 'numeric' });
    if (mode === 'week') {
      const s = startOfWeek(cursor); const e = addDays(s, 6);
      const same = s.getMonth() === e.getMonth();
      return `${s.toLocaleDateString(loc, { day: 'numeric', month: same ? undefined : 'short' })} – ${e.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
    if (mode === 'day') return cursor.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return `${t('cal.agenda')} · ${cursor.toLocaleDateString(loc, { day: 'numeric', month: 'short' })}`;
  })());

  const newEventAt = (start: Date, end?: Date, allDay = false) => {
    openEditor({ start: start.toISOString(), end: (end ?? new Date(start.getTime() + (allDay ? DAY : 3600_000))).toISOString(), allDay });
  };
  const openOcc = (o: Occurrence) => openEditor({ id: o.event.id, occurrenceStart: o.start.toISOString() });

  const exportCal = async (c: Calendar) => {
    const r = await saveTextFile(`${c.name.replace(/[^\w-]+/g, '_')}.ics`, calendarIcs(c.id), 'text/calendar');
    if (r === 'clipboard') toast(t('cal.copiedClipboard')); else if (r !== 'cancelled') toast(t('cal.exported'), 'success');
  };
  const importFile = async () => {
    const f = await pickTextFile('.ics,text/calendar');
    if (!f) return;
    try { toast(t('cal.imported', { n: await importIcs(f.text, 'local') }), 'success'); }
    catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
  };

  if (!loaded) return <div className="boot"><Spinner /></div>;

  return (
    <div className={`cal ${panel ? 'cal-panel-open' : ''}`}>
      <aside className="cal-side">
        <Button variant="primary" block icon={<Plus size={17} />} onClick={() => { const s = new Date(); s.setMinutes(0, 0, 0); s.setHours(s.getHours() + 1); newEventAt(s); }}>{t('cal.newEvent')}</Button>
        <MiniMonth cursor={cursor} onPick={(d) => { setCursor(d); if (mode === 'agenda') setMode('day'); setPanel(false); }} events={visibleEvents} />
        <div className="cal-side-head">
          <span className="section-label">{t('cal.calendars')}</span>
          <Menu align="right" width={250} trigger={(open) => <IconButton size="sm" label={t('cal.newCalendar')} icon={<Plus size={15} />} onClick={open} />} items={[
            { label: t('cal.newCalendar'), icon: <CalendarPlus size={15} />, onClick: () => setRenaming({ id: `cal-${newUid()}`, name: '', color: PALETTE[calendars.length % PALETTE.length], kind: 'local', visible: true }) },
            { label: t('cal.subscribe'), icon: <Rss size={15} />, onClick: () => setSubscribe(true) },
            { label: t('cal.import'), icon: <Upload size={15} />, onClick: () => void importFile() },
          ]} />
        </div>
        <ul className="cal-list">
          {calendars.map((c) => (
            <li key={c.id} className="cal-list-item" style={{ ['--ev' as string]: c.color, ['--evfg' as string]: bestText(c.color) }}>
              <button className={`cal-check ${c.visible ? 'on' : ''}`} role="checkbox" aria-checked={c.visible} aria-label={t('cal.show')} onClick={() => void saveCalendar({ ...c, visible: !c.visible })}>
                {c.visible ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <div className="cal-list-text">
                <span className="ellipsis">{c.name}</span>
                {c.kind === 'ics' && <small className={c.lastError ? 'cal-err' : ''}>{c.lastError ? t('cal.syncError', { e: c.lastError }) : c.lastSync ? t('cal.lastSync', { t: new Date(c.lastSync).toLocaleTimeString(loc, { timeStyle: 'short' }) }) : t('cal.readOnly')}</small>}
              </div>
              {c.kind === 'ics' && <IconButton size="sm" label={t('cal.refresh')} icon={<RefreshCw size={14} className={syncing[c.id] ? 'spin' : ''} />} onClick={() => void doRefresh(c)} />}
              <Menu align="right" width={220} trigger={(open) => <IconButton size="sm" label="…" icon={<MoreHorizontal size={15} />} onClick={open} />} items={[
                { label: t('cal.rename'), icon: <Pencil size={15} />, onClick: () => setRenaming(c) },
                { label: t('cal.export'), icon: <Download size={15} />, onClick: () => void exportCal(c) },
                ...(c.kind === 'ics' ? [{ label: t('cal.refresh'), icon: <RefreshCw size={15} />, onClick: () => void doRefresh(c) }] : []),
                ...(c.id !== 'local' ? [{ divider: true, label: '' }, { label: t('cal.remove'), icon: <Trash2 size={15} />, danger: true, onClick: () => void deleteCalendar(c.id) }] : []),
              ]} />
            </li>
          ))}
        </ul>
        <button className="cal-sub-link" onClick={() => setSubscribe(true)}><Rss size={15} />{t('cal.subscribe')}</button>
      </aside>
      <div className="cal-scrim" onClick={() => setPanel(false)} />

      <section className="cal-main">
        <header className="cal-head">
          <IconButton className="cal-panel-btn" label={t('cal.panel')} icon={<PanelLeft size={18} />} onClick={() => setPanel(true)} />
          <Button size="sm" onClick={() => setCursor(startOfDay(new Date()))}>{t('cal.today')}</Button>
          <div className="row cal-nav">
            <IconButton size="sm" label={t('cal.prev')} icon={<ChevronLeft size={18} />} onClick={() => step(-1)} />
            <IconButton size="sm" label={t('cal.next')} icon={<ChevronRight size={18} />} onClick={() => step(1)} />
          </div>
          <h2 className="cal-title">{title}</h2>
          <Segmented size="sm" value={mode} onChange={setMode} options={[
            { value: 'month', label: t('cal.month') }, { value: 'week', label: t('cal.week') }, { value: 'day', label: t('cal.day') }, { value: 'agenda', label: t('cal.agenda') },
          ]} />
        </header>
        <div className="cal-body">
          {mode === 'month' && <MonthGrid cursor={cursor} occ={occ} calendars={calendars} onDay={(d) => newEventAt(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9))} onOpen={openOcc} onMore={(d) => { setCursor(d); setMode('day'); }} />}
          {(mode === 'week' || mode === 'day') && <TimeGrid days={mode === 'day' ? [cursor] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i))} occ={occ} calendars={calendars} onCreate={newEventAt} onOpen={openOcc} />}
          {mode === 'agenda' && <Agenda occ={occ} calendars={calendars} onOpen={openOcc} onNew={() => newEventAt(new Date(Date.now() + 3600_000))} onSubscribe={() => setSubscribe(true)} />}
        </div>
      </section>

      {subscribe && <SubscribeDialog onClose={() => setSubscribe(false)} onDone={(c) => void doRefresh(c)} />}
      {renaming && <CalendarDialog cal={renaming} onClose={() => setRenaming(null)} />}
      <EventEditorHost />
    </div>
  );
}

function MiniMonth({ cursor, onPick, events }: { cursor: Date; onPick: (d: Date) => void; events: CalEvent[] }) {
  const lang = useApp((s) => s.lang);
  const [month, setMonth] = useState(() => new Date(cursor.getFullYear(), cursor.getMonth(), 1));
  useEffect(() => { setMonth(new Date(cursor.getFullYear(), cursor.getMonth(), 1)); }, [cursor]);
  const days = monthGrid(month);
  const busy = useMemo(() => new Set(expandAll(events, days[0], addDays(days[41], 1)).map((o) => ymd(o.start))), [events, month]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = new Date();
  const wd = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(today), i).toLocaleDateString(locales[lang], { weekday: 'narrow' }));
  return (
    <div className="mini">
      <div className="mini-head">
        <strong>{(() => { const x = month.toLocaleDateString(locales[lang], { month: 'long', year: 'numeric' }); return x.charAt(0).toUpperCase() + x.slice(1); })()}</strong>
        <IconButton size="sm" label="‹" icon={<ChevronLeft size={15} />} onClick={() => setMonth(addMonths(month, -1))} />
        <IconButton size="sm" label="›" icon={<ChevronRight size={15} />} onClick={() => setMonth(addMonths(month, 1))} />
      </div>
      <div className="mini-grid">
        {wd.map((w, i) => <span key={i} className="mini-wd">{w}</span>)}
        {days.map((d) => (
          <button key={d.toISOString()} onClick={() => onPick(d)}
            className={`mini-day ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${sameDay(d, today) ? 'today' : ''} ${sameDay(d, cursor) ? 'sel' : ''}`}>
            {d.getDate()}{busy.has(ymd(d)) && <i />}
          </button>
        ))}
      </div>
    </div>
  );
}

function Chip({ o, calendars, onOpen, compact }: { o: Occurrence; calendars: Calendar[]; onOpen: (o: Occurrence) => void; compact?: boolean }) {
  const lang = useApp((s) => s.lang);
  const time = o.event.allDay ? '' : o.start.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' });
  return (
    <button className={`ev-chip ${o.event.allDay ? 'all-day' : ''} ${compact ? 'compact' : ''}`} style={{ ['--ev' as string]: colorOf(o, calendars) }}
      onClick={(e) => { e.stopPropagation(); onOpen(o); }} title={`${time} ${o.event.title}`}>
      {!o.event.allDay && <span className="ev-dot" />}
      {time && <span className="ev-chip-time">{time}</span>}
      <span className="ev-chip-title">{o.event.title}</span>
      {o.event.rrule && !compact && <Repeat size={11} className="ev-chip-icon" />}
    </button>
  );
}

function MonthGrid({ cursor, occ, calendars, onDay, onOpen, onMore }: { cursor: Date; occ: Occurrence[]; calendars: Calendar[]; onDay: (d: Date) => void; onOpen: (o: Occurrence) => void; onMore: (d: Date) => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const days = monthGrid(cursor);
  const today = new Date();
  const byDay = useMemo(() => {
    const m = new Map<string, Occurrence[]>();
    for (const o of occ) {
      // eventos de vários dias aparecem em cada dia que cobrem
      let d = startOfDay(o.start);
      const last = o.event.allDay ? addDays(startOfDay(o.end), -1) : startOfDay(new Date(o.end.getTime() - 1));
      for (let i = 0; i < 42 && d <= last; i++, d = addDays(d, 1)) {
        const k = ymd(d); m.set(k, [...(m.get(k) ?? []), o]);
      }
      if (startOfDay(o.start) > last) { const k = ymd(o.start); m.set(k, [...(m.get(k) ?? []), o]); }
    }
    for (const list of m.values()) list.sort((a, b) => Number(b.event.allDay) - Number(a.event.allDay) || a.start.getTime() - b.start.getTime());
    return m;
  }, [occ]);
  const wd = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(today), i).toLocaleDateString(locales[lang], { weekday: 'short' }));
  return (
    <div className="month">
      <div className="month-wd">{wd.map((w) => <span key={w}>{w}</span>)}</div>
      <div className="month-grid">
        {days.map((d, i) => {
          const list = byDay.get(ymd(d)) ?? [];
          const shown = list.slice(0, 3);
          return (
            <div key={d.toISOString()} className={`month-cell ${d.getMonth() !== cursor.getMonth() ? 'out' : ''} ${sameDay(d, today) ? 'today' : ''}`} onClick={() => onDay(d)} role="button" tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') onDay(d); }}>
              <div className="month-cell-head">
                {i % 7 === 0 && <span className="month-wk">{t('cal.week.short')} {isoWeek(d)}</span>}
                <span className="month-num">{d.getDate()}</span>
              </div>
              <div className="month-events">
                {shown.map((o) => <Chip key={o.key} o={o} calendars={calendars} onOpen={onOpen} compact />)}
                {list.length > 3 && <button className="month-more" onClick={(e) => { e.stopPropagation(); onMore(d); }}>{t('cal.more', { n: list.length - 3 })}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Distribui eventos sobrepostos em colunas. */
function lanes(list: Occurrence[]): Map<string, { lane: number; lanes: number }> {
  const res = new Map<string, { lane: number; lanes: number }>();
  const sorted = [...list].sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());
  let group: Occurrence[] = [];
  let groupEnd = 0;
  const flush = () => {
    const ends: number[] = [];
    const assigned: [Occurrence, number][] = [];
    for (const o of group) {
      let lane = ends.findIndex((e) => e <= o.start.getTime());
      if (lane < 0) { lane = ends.length; ends.push(0); }
      ends[lane] = Math.max(o.end.getTime(), o.start.getTime() + 15 * 60_000);
      assigned.push([o, lane]);
    }
    for (const [o, lane] of assigned) res.set(o.key, { lane, lanes: ends.length });
    group = [];
  };
  for (const o of sorted) {
    if (group.length && o.start.getTime() >= groupEnd) flush();
    group.push(o);
    groupEnd = Math.max(groupEnd, o.end.getTime(), o.start.getTime() + 15 * 60_000);
  }
  if (group.length) flush();
  return res;
}

function TimeGrid({ days, occ, calendars, onCreate, onOpen }: { days: Date[]; occ: Occurrence[]; calendars: Calendar[]; onCreate: (s: Date, e?: Date, allDay?: boolean) => void; onOpen: (o: Occurrence) => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ day: number; a: number; b: number } | null>(null);
  const [now, setNow] = useState(new Date());
  useEffect(() => { const id = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(id); }, []);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = HOUR_PX * 7.5; }, []);

  const allDay = occ.filter((o) => o.event.allDay || o.end.getTime() - o.start.getTime() >= DAY);
  const timed = occ.filter((o) => !allDay.includes(o));

  const slotFromY = (y: number) => Math.max(0, Math.min(96, Math.round(y / (HOUR_PX / 4))));
  const onDown = (e: React.PointerEvent<HTMLDivElement>, day: number) => {
    if ((e.target as HTMLElement).closest('.tg-event')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const s = Math.min(95, Math.floor((e.clientY - rect.top) / (HOUR_PX / 4)));
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ day, a: s, b: s + 4 });
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setDrag({ ...drag, b: Math.max(drag.a + 1, slotFromY(e.clientY - rect.top)) });
  };
  const onUp = () => {
    if (!drag) return;
    const d = days[drag.day];
    const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, drag.a * 15);
    const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, drag.b * 15);
    setDrag(null);
    onCreate(s, e);
  };
  const fmt = (d: Date) => d.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={`tg ${days.length === 1 ? 'tg-day' : ''}`} style={{ ['--cols' as string]: days.length }}>
      <div className="tg-head">
        <span className="tg-gutter" />
        {days.map((d) => (
          <div key={d.toISOString()} className={`tg-dayhead ${sameDay(d, now) ? 'today' : ''}`}>
            <span>{d.toLocaleDateString(locales[lang], { weekday: 'short' })}</span>
            <strong>{d.getDate()}</strong>
          </div>
        ))}
      </div>
      <div className="tg-allday">
        <span className="tg-gutter tg-allday-label">{t('cal.allDay')}</span>
        {days.map((d) => (
          <div key={d.toISOString()} className="tg-allday-cell" onDoubleClick={() => onCreate(d, addDays(d, 1), true)}>
            {allDay.filter((o) => o.start < addDays(d, 1) && o.end > d).map((o) => <Chip key={o.key} o={o} calendars={calendars} onOpen={onOpen} compact />)}
          </div>
        ))}
      </div>
      <div className="tg-scroll" ref={scroller}>
        <div className="tg-body" style={{ height: HOUR_PX * 24 }}>
          <div className="tg-gutter tg-hours">
            {Array.from({ length: 24 }, (_, h) => <span key={h} style={{ top: h * HOUR_PX }}>{h ? fmt(new Date(2000, 0, 1, h)) : ''}</span>)}
          </div>
          {days.map((d, di) => {
            const dayEnd = addDays(d, 1);
            const list = timed.filter((o) => o.start < dayEnd && o.end > d);
            const lay = lanes(list);
            return (
              <div key={d.toISOString()} className="tg-col" onPointerDown={(e) => onDown(e, di)} onPointerMove={onMove} onPointerUp={onUp}>
                {list.map((o) => {
                  const s = Math.max(o.start.getTime(), d.getTime());
                  const e = Math.min(o.end.getTime(), dayEnd.getTime());
                  const top = ((s - d.getTime()) / 3600_000) * HOUR_PX;
                  const h = Math.max(20, ((e - s) / 3600_000) * HOUR_PX - 2);
                  const l = lay.get(o.key) ?? { lane: 0, lanes: 1 };
                  return (
                    <button key={o.key} className={`tg-event ${h < 40 ? 'short' : ''}`} style={{ top, height: h, left: `calc(${(l.lane / l.lanes) * 100}% + 2px)`, width: `calc(${100 / l.lanes}% - 4px)`, ['--ev' as string]: colorOf(o, calendars) }}
                      onClick={() => onOpen(o)}>
                      <strong>{o.event.title}</strong>
                      <span>{fmt(o.start)} – {fmt(o.end)}</span>
                      {h >= 60 && o.event.location && <span className="row"><MapPin size={11} />{o.event.location}</span>}
                      {h >= 60 && o.event.url && <span className="row"><Video size={11} />{t('ev.join')}</span>}
                    </button>
                  );
                })}
                {drag && drag.day === di && (
                  <div className="tg-ghost" style={{ top: drag.a * (HOUR_PX / 4), height: (drag.b - drag.a) * (HOUR_PX / 4) }}>
                    {fmt(new Date(2000, 0, 1, 0, drag.a * 15))} – {fmt(new Date(2000, 0, 1, 0, drag.b * 15))}
                  </div>
                )}
                {sameDay(d, now) && <div className="tg-now" style={{ top: ((now.getTime() - d.getTime()) / 3600_000) * HOUR_PX }} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Agenda({ occ, calendars, onOpen, onNew, onSubscribe }: { occ: Occurrence[]; calendars: Calendar[]; onOpen: (o: Occurrence) => void; onNew: () => void; onSubscribe: () => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const groups = useMemo(() => {
    const m = new Map<string, Occurrence[]>();
    for (const o of occ) { const k = ymd(o.start); m.set(k, [...(m.get(k) ?? []), o]); }
    return [...m.entries()];
  }, [occ]);
  if (!groups.length) {
    return <Empty icon={<CalendarDays size={28} />} title={t('cal.noEvents')} text={t('cal.noEventsText')}
      action={<div className="row wrap" style={{ justifyContent: 'center' }}><Button variant="primary" icon={<Plus size={16} />} onClick={onNew}>{t('cal.newEvent')}</Button><Button icon={<Rss size={16} />} onClick={onSubscribe}>{t('cal.subscribe')}</Button></div>} />;
  }
  const today = new Date();
  return (
    <div className="agenda">
      {groups.map(([k, list]) => {
        const d = new Date(list[0].start);
        return (
          <section key={k} className="agenda-day">
            <div className={`agenda-date ${sameDay(d, today) ? 'today' : ''}`}>
              <strong>{d.getDate()}</strong>
              <span>{d.toLocaleDateString(locales[lang], { weekday: 'short', month: 'short' })}</span>
            </div>
            <div className="agenda-list">
              {list.map((o) => (
                <button key={o.key} className="agenda-item" style={{ ['--ev' as string]: colorOf(o, calendars) }} onClick={() => onOpen(o)}>
                  <span className="agenda-bar" />
                  <span className="agenda-time">{o.event.allDay ? t('cal.allDay') : `${o.start.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' })} – ${o.end.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' })}`}</span>
                  <span className="agenda-title">
                    <strong>{o.event.title}</strong>
                    {(o.event.location || o.event.url) && <small>{o.event.location ? <><MapPin size={12} />{o.event.location}</> : <><Video size={12} />{t('ev.join')}</>}</small>}
                  </span>
                  {o.event.rrule && <Repeat size={14} className="muted" />}
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function SubscribeDialog({ onClose, onDone }: { onClose: () => void; onDone: (c: Calendar) => void }) {
  const t = useT();
  const { saveCalendar, calendars } = useCal();
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const go = async () => {
    let u: string;
    try { u = normalizeIcsUrl(url); } catch { setError(t('sub.httpsOnly')); return; }
    const host = (() => { try { return new URL(u).hostname; } catch { return 'ICS'; } })();
    const guess = host.includes('google') ? 'Google Agenda' : host.includes('outlook') || host.includes('office') ? 'Outlook' : host.includes('icloud') ? 'iCloud' : host;
    const c: Calendar = { id: `ics-${newUid()}`, name: name.trim() || guess, color: PALETTE[(calendars.length + 2) % PALETTE.length], kind: 'ics', url: u, visible: true };
    await saveCalendar(c);
    onDone(c);
    onClose();
  };
  return (
    <Modal open onClose={onClose} width={600} title={t('sub.title')} subtitle={t('sub.subtitle')} icon={<Rss size={20} />}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Link2 size={16} />} disabled={!url.trim()} onClick={() => void go()}>{t('sub.go')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('sub.url')} icon={<Link2 size={16} />} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value={url} onChange={(e) => { setUrl(e.target.value); setError(''); }} error={error || undefined} autoFocus />
        <Input label={t('sub.name')} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ph.calendar')} />
        <ul className="sub-help">
          <li><span className="sub-badge g">G</span>{t('sub.howGoogle')}</li>
          <li><span className="sub-badge o">O</span>{t('sub.howOutlook')}</li>
          <li><span className="sub-badge i">i</span>{t('sub.howIcloud')}</li>
          <li><span className="sub-badge n">N</span>{t('sub.howNextcloud')}</li>
        </ul>
        <p className="sub-note">{t('sub.readOnlyNote')}</p>
      </div>
    </Modal>
  );
}

function CalendarDialog({ cal, onClose }: { cal: Calendar; onClose: () => void }) {
  const t = useT();
  const saveCalendar = useCal((s) => s.saveCalendar);
  const [name, setName] = useState(cal.name);
  const [color, setColor] = useState(cal.color);
  return (
    <Modal open onClose={onClose} width={440} title={cal.name ? t('cal.rename') : t('cal.newCalendar')} icon={<CalendarPlus size={20} />}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!name.trim()} onClick={() => { void saveCalendar({ ...cal, name: name.trim(), color }); onClose(); }}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <div className="field">
          <span className="field-label">{t('common.color')}</span>
          <div className="ev-colors">
            {PALETTE.map((c) => <button key={c} type="button" className={`ev-color ${color === c ? 'is-on' : ''}`} style={{ ['--sw' as string]: c }} aria-label={c} onClick={() => setColor(c)} />)}
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={t('common.color')} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

