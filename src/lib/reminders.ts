// Lembretes de eventos (notificação no app e e-mail para a própria conta) e criação de eventos a partir de e-mails.
import { api, isTauri } from './api';
import { expandAll, type CalEvent, type Calendar } from './ics';
import type { MessageFull } from './types';
import { useApp } from '../store/app';
import { locales, translate } from '../i18n';
import '../i18n/calendar';
import { openEventEditor } from '../views/calendar/calStore';

const CHECK_MS = 30_000;
const GRACE_MS = 15 * 60_000; // lembretes perdidos há até 15 min ainda disparam (app reaberto)

let timer: ReturnType<typeof setInterval> | null = null;
let fired: Set<string> | null = null;

async function notify(title: string, body: string) {
  if (isTauri) {
    try {
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (ok) { n.sendNotification({ title, body }); return; }
    } catch { /* cai para o toast */ }
  } else if (typeof Notification !== 'undefined') {
    try {
      if (Notification.permission === 'default') await Notification.requestPermission();
      if (Notification.permission === 'granted') { new Notification(title, { body, icon: '/icon.svg' }); }
    } catch { /* ignora */ }
  }
  useApp.getState().toast(`${title} — ${body}`, 'info');
}

async function emailReminder(ev: CalEvent, start: Date, body: string) {
  const st = useApp.getState();
  const acc = st.accounts.find((a) => a.id === st.settings.defaultAccountId) ?? st.accounts[0];
  if (!acc) return;
  const lang = st.lang;
  const subject = translate(lang, 'rem.title', { t: ev.title });
  const when = ev.allDay ? start.toLocaleDateString(locales[lang], { dateStyle: 'full' }) : start.toLocaleString(locales[lang], { dateStyle: 'full', timeStyle: 'short' });
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px"><h2 style="margin:0 0 6px">${esc(ev.title)}</h2><p style="margin:0"><strong>${esc(when)}</strong> · ${esc(body)}</p>${ev.location ? `<p>${esc(ev.location)}</p>` : ''}${ev.url ? `<p><a href="${esc(ev.url)}">${esc(ev.url)}</a></p>` : ''}${ev.description ? `<p>${esc(ev.description).replace(/\n/g, '<br>')}</p>` : ''}<p style="color:#666;font-size:12px">GCP-Mail</p></div>`;
  await api.send({ accountId: acc.id, to: [{ name: acc.name, email: acc.email }], subject, html, text: `${ev.title}\n${when}\n${body}${ev.location ? `\n${ev.location}` : ''}`, saveToSent: false });
}

export async function checkReminders(now = new Date()) {
  if (!fired) {
    const done = await api.list<{ id: string; at: string }>('reminders').catch(() => []);
    fired = new Set(done.map((d) => d.id));
  }
  const [events, calendars] = await Promise.all([api.list<CalEvent>('events'), api.list<Calendar>('calendars')]);
  const hidden = new Set(calendars.filter((c) => c.visible === false).map((c) => c.id));
  const withRem = events.filter((e) => e.reminders?.length && !hidden.has(e.calendarId));
  if (!withRem.length) return;
  const maxLead = Math.max(...withRem.flatMap((e) => e.reminders.map((r) => r.minutes))) * 60_000;
  const occ = expandAll(withRem, new Date(now.getTime() - GRACE_MS), new Date(now.getTime() + maxLead + 24 * 3600_000));
  const lang = useApp.getState().lang;
  for (const o of occ) {
    for (const r of o.event.reminders) {
      const at = o.start.getTime() - r.minutes * 60_000;
      if (at > now.getTime() || at < now.getTime() - GRACE_MS) continue;
      const key = `${o.key}|${r.minutes}|${r.channel}`;
      if (fired.has(key)) continue;
      fired.add(key);
      await api.put('reminders', { id: key, at: new Date().toISOString() });
      const mins = Math.round((o.start.getTime() - now.getTime()) / 60_000);
      const body = mins > 0 ? translate(lang, 'rem.inMinutes', { n: mins }) : translate(lang, 'rem.now');
      try {
        if (r.channel === 'email') await emailReminder(o.event, o.start, body);
        else await notify(translate(lang, 'rem.title', { t: o.event.title }), body);
      } catch (e) {
        console.warn('Lembrete não entregue', e);
      }
    }
  }
}

/** Inicia a verificação periódica de lembretes (chamar uma vez no bootstrap). */
export function startReminders() {
  if (timer) return;
  void checkReminders().catch(() => undefined);
  timer = setInterval(() => { void checkReminders().catch(() => undefined); }, CHECK_MS);
}

export function stopReminders() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** Abre o editor de eventos preenchido com os dados de um e-mail. */
export function createEventFromMessage(m: MessageFull) {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const from = m.from.name ? `${m.from.name} <${m.from.email}>` : m.from.email;
  const description = `${m.snippet}\n\n— ${from}\n${m.subject}${m.messageId ? `\nMessage-ID: ${m.messageId}` : ''}`;
  const attendees = [m.from.email, ...m.to.map((a) => a.email), ...(m.cc ?? []).map((a) => a.email)]
    .filter((e, i, arr) => arr.indexOf(e) === i)
    .filter((e) => !useApp.getState().accounts.some((a) => a.email.toLowerCase() === e.toLowerCase()));
  openEventEditor({
    title: m.subject.replace(/^((re|fwd?|res|enc|rv|tr)\s*:\s*)+/i, ''),
    start: start.toISOString(),
    end: new Date(start.getTime() + 3600_000).toISOString(),
    description,
    attendees,
    sourceMessageId: m.id,
  });
}

export { openEventEditor };
