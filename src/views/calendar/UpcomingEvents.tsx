import { useEffect, useMemo } from 'react';
import { CalendarDays, MapPin, Plus, Video } from 'lucide-react';
import '../../i18n/calendar';
import './calendar.css';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { expandAll } from '../../lib/ics';
import { useCal, openEventEditor } from './calStore';
import { sameDay, addDays } from './dates';

/** Próximos eventos (widget compacto para a barra do e-mail ou o leitor). */
export function UpcomingEvents({ limit = 5 }: { limit?: number }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const go = useApp((s) => s.go);
  const { loaded, load, events, calendars } = useCal();
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);
  const list = useMemo(() => {
    const vis = new Set(calendars.filter((c) => c.visible).map((c) => c.id));
    const now = new Date();
    return expandAll(events.filter((e) => vis.has(e.calendarId)), now, addDays(now, 60)).slice(0, limit);
  }, [events, calendars, limit]);
  const today = new Date();
  return (
    <section className="upcoming">
      <header className="upcoming-head">
        <span className="section-label"><CalendarDays size={13} /> {t('cal.upcoming')}</span>
        <button className="icon-btn icon-btn-sm" aria-label={t('cal.newEvent')} title={t('cal.newEvent')} onClick={() => openEventEditor({})}><Plus size={15} /></button>
      </header>
      {!list.length && <p className="upcoming-empty">{t('cal.noEvents')}</p>}
      {list.map((o) => {
        const color = o.event.color || calendars.find((c) => c.id === o.event.calendarId)?.color || '#5e3feb';
        const day = sameDay(o.start, today) ? t('common.today') : o.start.toLocaleDateString(locales[lang], { weekday: 'short', day: 'numeric', month: 'short' });
        return (
          <button key={o.key} className="upcoming-item" style={{ ['--ev' as string]: color }} onClick={() => openEventEditor({ id: o.event.id, occurrenceStart: o.start.toISOString() })}>
            <span className="agenda-bar" />
            <span className="upcoming-text">
              <strong className="ellipsis">{o.event.title}</strong>
              <small>{day}{!o.event.allDay && ` · ${o.start.toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' })}`}</small>
              {(o.event.location || o.event.url) && <small className="ellipsis">{o.event.url ? <><Video size={11} /> {t('ev.join')}</> : <><MapPin size={11} /> {o.event.location}</>}</small>}
            </span>
          </button>
        );
      })}
      <button className="upcoming-all" onClick={() => go('calendar')}>{t('cal.openCalendar')}</button>
    </section>
  );
}
