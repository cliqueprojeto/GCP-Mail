// Convites de evento com layout desenhado (HTML seguro para e-mail) e detecção do serviço de videochamada.
import { locales, translate, type Lang } from '../../i18n';
import type { CalEvent } from '../../lib/ics';
import { newBlock, newRow, type Block, type EmailDesign } from '../../lib/blocks/model';

// ---------- Serviços de videochamada ----------

export type VideoProviderId = 'meet' | 'zoom' | 'teams' | 'jitsi' | 'whereby' | 'webex' | 'discord' | 'generic';

export interface VideoProvider {
  id: VideoProviderId;
  name: string;
  color: string;
}

export const VIDEO_PROVIDERS: Record<VideoProviderId, VideoProvider> = {
  meet: { id: 'meet', name: 'Google Meet', color: '#00897b' },
  zoom: { id: 'zoom', name: 'Zoom', color: '#0b5cff' },
  teams: { id: 'teams', name: 'Microsoft Teams', color: '#5b5fc7' },
  jitsi: { id: 'jitsi', name: 'Jitsi Meet', color: '#1d76ba' },
  whereby: { id: 'whereby', name: 'Whereby', color: '#5b3ff5' },
  webex: { id: 'webex', name: 'Webex', color: '#07a25d' },
  discord: { id: 'discord', name: 'Discord', color: '#5865f2' },
  generic: { id: 'generic', name: 'Videochamada', color: '#5e3feb' },
};

/** Identifica o serviço pelo endereço (hostname) do link. */
export function detectVideoProvider(url?: string): VideoProvider | null {
  if (!url?.trim()) return null;
  let host = '';
  try { host = new URL(/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`).hostname.toLowerCase(); } catch { return null; }
  if (!host.includes('.')) return null;
  const is = (...d: string[]) => d.some((x) => host === x || host.endsWith(`.${x}`));
  if (is('meet.google.com')) return VIDEO_PROVIDERS.meet;
  if (is('zoom.us', 'zoom.com', 'zoomgov.com')) return VIDEO_PROVIDERS.zoom;
  if (is('teams.microsoft.com', 'teams.live.com')) return VIDEO_PROVIDERS.teams;
  if (is('meet.jit.si', '8x8.vc') || host.startsWith('jitsi.') || host.includes('.jitsi.')) return VIDEO_PROVIDERS.jitsi;
  if (is('whereby.com')) return VIDEO_PROVIDERS.whereby;
  if (is('webex.com')) return VIDEO_PROVIDERS.webex;
  if (is('discord.gg', 'discord.com')) return VIDEO_PROVIDERS.discord;
  return VIDEO_PROVIDERS.generic;
}

/** Ícones desenhados localmente (versões simplificadas das marcas), em SVG 48×48. */
const ICON_SVG: Record<VideoProviderId, string> = {
  meet: `<rect width="48" height="48" rx="11" fill="#fff"/><path d="M8 17a3 3 0 0 1 3-3h17a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#00ac47"/><path d="M8 17a3 3 0 0 1 3-3h17v10H8z" fill="#00832d"/><path d="M8 24h10v10h-7a3 3 0 0 1-3-3z" fill="#0066da"/><path d="M8 17a3 3 0 0 1 3-3h7v10H8z" fill="#ea4335"/><path d="M18 14h10a3 3 0 0 1 3 3v7H18z" fill="#ffba00"/><path d="m31 21 9-6v18l-9-6z" fill="#00ac47"/>`,
  zoom: `<rect width="48" height="48" rx="11" fill="#0b5cff"/><rect x="9" y="16" width="20" height="16" rx="4" fill="#fff"/><path d="m31 21 8-5v16l-8-5z" fill="#fff"/>`,
  teams: `<rect width="48" height="48" rx="11" fill="#5b5fc7"/><circle cx="34" cy="16" r="4" fill="#9ea2ff"/><rect x="28" y="21" width="12" height="13" rx="4" fill="#9ea2ff"/><rect x="8" y="13" width="22" height="22" rx="3" fill="#fff"/><path d="M13 19h12v3h-4.5v10h-3V22H13z" fill="#5b5fc7"/>`,
  jitsi: `<rect width="48" height="48" rx="11" fill="#1d76ba"/><rect x="10" y="16" width="19" height="16" rx="4" fill="none" stroke="#fff" stroke-width="3"/><path d="m31 21 8-5v16l-8-5z" fill="#fff"/><circle cx="19.5" cy="24" r="3" fill="#fff"/>`,
  whereby: `<rect width="48" height="48" rx="11" fill="#5b3ff5"/><path d="M11 18c2 7 4 12 6 12s3-6 5-6 3 6 5 6 4-5 6-12" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  webex: `<rect width="48" height="48" rx="11" fill="#fff"/><circle cx="24" cy="24" r="16" fill="#07a25d"/><path d="M8 24a16 16 0 0 1 16-16v16z" fill="#00bceb"/><path d="M24 40a16 16 0 0 0 16-16H24z" fill="#ffbe00"/><circle cx="24" cy="24" r="7" fill="#fff"/>`,
  discord: `<rect width="48" height="48" rx="11" fill="#5865f2"/><path d="M15 16c3-1.5 6-2 6-2l1 2h4l1-2s3 .5 6 2c3 5 4 10 3.5 15-2.5 2-5 3-5 3l-1.5-2.5c1-.4 2-.9 2.8-1.5-6 2.8-12 2.8-18 0 .8.6 1.8 1.1 2.8 1.5L16 34s-2.5-1-5-3c-.5-5 .5-10 4-15z" fill="#fff"/><circle cx="19.5" cy="25" r="2.4" fill="#5865f2"/><circle cx="28.5" cy="25" r="2.4" fill="#5865f2"/>`,
  generic: `<rect width="48" height="48" rx="11" fill="#5e3feb"/><rect x="9" y="16" width="20" height="16" rx="4" fill="#fff"/><path d="m31 21 8-5v16l-8-5z" fill="#fff"/>`,
};

export function videoIconDataUrl(id: VideoProviderId): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48">${ICON_SVG[id]}</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/** Link de sala Jitsi aleatório (gratuito, sem cadastro). */
export function newJitsiLink(): string {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const rnd = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % abc.length]).join('');
  return `https://meet.jit.si/GCP-Mail-${rnd(5)}-${rnd(5)}`;
}

// ---------- Layouts do convite ----------

export type InvitePreset = 'classic' | 'modern' | 'dark' | 'cultural' | 'minimal';
export const INVITE_PRESETS: InvitePreset[] = ['classic', 'modern', 'dark', 'cultural', 'minimal'];
export const INVITE_ACCENTS = ['#5e3feb', '#2563eb', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#111827'];

export interface InviteOptions {
  preset: InvitePreset;
  accent: string;
  lang: Lang;
  organizer: { name?: string; email: string };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function hex(c: string): [number, number, number] {
  const h = c.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum(c: string) {
  const [r, g, b] = hex(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Texto legível sobre a cor de destaque. */
function onColor(bg: string) { return (1.05 / (lum(bg) + 0.05)) >= ((lum(bg) + 0.05) / 0.05) ? '#ffffff' : '#111111'; }
function mixHex(a: string, b: string, t: number) {
  const pa = hex(a), pb = hex(b);
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

function gcalDate(d: Date, allDay: boolean) {
  if (allDay) return d.toISOString().slice(0, 10).replace(/-/g, '');
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function googleCalendarUrl(ev: CalEvent): string {
  const s = new Date(ev.start), e = new Date(ev.end);
  const details = [ev.description, ev.url].filter(Boolean).join('\n\n');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: ev.title, dates: `${gcalDate(s, ev.allDay)}/${gcalDate(e, ev.allDay)}` });
  if (details) p.set('details', details);
  if (ev.location) p.set('location', ev.location);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function outlookCalendarUrl(ev: CalEvent): string {
  const p = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: ev.title, startdt: new Date(ev.start).toISOString(), enddt: new Date(ev.end).toISOString() });
  if (ev.allDay) p.set('allday', 'true');
  const body = [ev.description, ev.url].filter(Boolean).join('\n\n');
  if (body) p.set('body', body);
  if (ev.location) p.set('location', ev.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${p.toString()}`;
}

function mapsUrl(location: string) {
  return /^https?:\/\//i.test(location) ? location : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
}

function rsvpMailto(org: string, title: string, answer: string, lang: Lang) {
  const subject = `${answer}: ${title}`;
  const body = translate(lang, 'inv.rsvpBody', { a: answer, t: title });
  return `mailto:${org}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function formatWhen(ev: CalEvent, lang: Lang) {
  const loc = locales[lang];
  const s = new Date(ev.start), e = new Date(ev.end);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const tzShort = s.toLocaleTimeString(loc, { timeZoneName: 'short' }).split(' ').pop() ?? '';
  if (ev.allDay) {
    const last = new Date(e.getTime() - 86_400_000);
    const same = last.toDateString() === s.toDateString();
    const date = same ? s.toLocaleDateString(loc, { dateStyle: 'full' }) : `${s.toLocaleDateString(loc, { dateStyle: 'long' })} – ${last.toLocaleDateString(loc, { dateStyle: 'long' })}`;
    return { date, time: translate(lang, 'inv.allDay'), tz };
  }
  const sameDay = s.toDateString() === e.toDateString();
  const date = s.toLocaleDateString(loc, { dateStyle: 'full' });
  const time = sameDay
    ? `${s.toLocaleTimeString(loc, { timeStyle: 'short' })} – ${e.toLocaleTimeString(loc, { timeStyle: 'short' })} (${tzShort})`
    : `${s.toLocaleTimeString(loc, { timeStyle: 'short' })} – ${e.toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' })} (${tzShort})`;
  return { date, time, tz };
}

interface Palette { page: string; card: string; text: string; muted: string; line: string; headBg: string; headText: string; btn: string; btnText: string; soft: string; radius: number; font: string }

function palette(o: InviteOptions): Palette {
  const a = o.accent;
  const sans = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";
  switch (o.preset) {
    case 'modern': return { page: mixHex(a, '#ffffff', 0.9), card: '#ffffff', text: '#1d1838', muted: '#5f5a78', line: '#e7e4f2', headBg: a, headText: onColor(a), btn: a, btnText: onColor(a), soft: mixHex(a, '#ffffff', 0.88), radius: 18, font: sans };
    case 'dark': return { page: '#0c0a14', card: '#17142a', text: '#f1effa', muted: '#b9b4d6', line: '#2d2948', headBg: '#211d38', headText: '#ffffff', btn: mixHex(a, '#ffffff', lum(a) < 0.18 ? 0.35 : 0), btnText: onColor(mixHex(a, '#ffffff', lum(a) < 0.18 ? 0.35 : 0)), soft: '#221e3a', radius: 16, font: sans };
    case 'cultural': return { page: mixHex(a, '#fff7ed', 0.85), card: '#ffffff', text: '#24122e', muted: '#6b5571', line: mixHex(a, '#ffffff', 0.78), headBg: a, headText: onColor(a), btn: '#111111', btnText: '#ffffff', soft: mixHex(a, '#ffffff', 0.86), radius: 6, font: "'Trebuchet MS', 'Segoe UI', Arial, sans-serif" };
    case 'minimal': return { page: '#ffffff', card: '#ffffff', text: '#111111', muted: '#666666', line: '#e5e5e5', headBg: '#ffffff', headText: '#111111', btn: '#111111', btnText: '#ffffff', soft: '#f6f6f6', radius: 4, font: "Georgia, 'Times New Roman', serif" };
    default: return { page: '#f3f1fb', card: '#ffffff', text: '#1d1838', muted: '#5f5a78', line: '#e7e4f2', headBg: '#ffffff', headText: '#1d1838', btn: a, btnText: onColor(a), soft: mixHex(a, '#ffffff', 0.9), radius: 12, font: sans };
  }
}

function button(href: string, label: string, p: Palette, opts: { bg?: string; color?: string; outline?: boolean; icon?: string } = {}) {
  const bg = opts.outline ? 'transparent' : opts.bg ?? p.btn;
  const color = opts.outline ? (opts.color ?? p.text) : opts.color ?? p.btnText;
  const border = opts.outline ? `1px solid ${p.line}` : `1px solid ${bg}`;
  const icon = opts.icon ? `<img src="${opts.icon}" width="20" height="20" alt="" style="vertical-align:middle;border:0;margin-right:8px;border-radius:5px">` : '';
  return `<a href="${esc(href)}" target="_blank" style="display:inline-block;background:${bg};color:${color};border:${border};text-decoration:none;font-weight:700;font-size:14px;line-height:20px;padding:11px 18px;border-radius:${Math.min(p.radius, 10)}px;margin:4px 6px 4px 0;font-family:${p.font}">${icon}<span style="vertical-align:middle">${esc(label)}</span></a>`;
}

/** Monta o convite (documento HTML completo, com tabelas e estilos inline). */
export function renderInviteHtml(ev: CalEvent, o: InviteOptions): string {
  const t = (k: string, v?: Record<string, string | number>) => translate(o.lang, k, v);
  const p = palette(o);
  const s = new Date(ev.start);
  const when = formatWhen(ev, o.lang);
  const loc = locales[o.lang];
  const vp = detectVideoProvider(ev.url);
  const org = o.organizer;
  const month = s.toLocaleDateString(loc, { month: 'short' }).replace('.', '').toUpperCase();
  const day = s.getDate();
  const weekday = s.toLocaleDateString(loc, { weekday: 'long' });
  const accentBar = o.preset === 'classic' ? `<tr><td style="height:6px;background:${o.accent};font-size:0;line-height:0">&nbsp;</td></tr>` : '';

  const dateTile = `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td align="center" style="width:68px;background:${o.preset === 'dark' ? '#0c0a14' : '#ffffff'};border:1px solid ${o.preset === 'modern' || o.preset === 'cultural' ? 'rgba(255,255,255,.35)' : p.line};border-radius:${Math.min(p.radius, 12)}px;padding:8px 0 10px">
    <div style="font-size:12px;font-weight:800;letter-spacing:.12em;color:${o.preset === 'minimal' ? '#111111' : o.accent === '#111827' && o.preset === 'dark' ? '#ffffff' : o.accent};font-family:${p.font}">${esc(month)}</div>
    <div style="font-size:30px;font-weight:800;line-height:34px;color:${o.preset === 'dark' ? '#ffffff' : '#111111'};font-family:${p.font}">${day}</div></td></tr></table>`;

  const head = `<tr><td style="background:${p.headBg};padding:${o.preset === 'minimal' ? '36px 36px 8px' : '30px 32px'};${o.preset === 'cultural' ? `border-bottom:6px solid #111111;` : ''}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td width="84" valign="top">${dateTile}</td>
      <td valign="middle" style="padding-left:16px">
        <div style="font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${o.preset === 'modern' || o.preset === 'cultural' ? p.headText : p.muted};opacity:.9;font-family:${p.font}">${esc(t('inv.kicker'))}</div>
        <div style="font-size:${o.preset === 'cultural' ? 28 : 24}px;line-height:1.25;font-weight:800;color:${p.headText};margin-top:4px;font-family:${p.font}">${esc(ev.title)}</div>
        <div style="font-size:14px;color:${o.preset === 'modern' || o.preset === 'cultural' ? p.headText : p.muted};margin-top:4px;font-family:${p.font};text-transform:capitalize">${esc(weekday)}</div>
      </td></tr></table></td></tr>`;

  const row = (icon: string, label: string, value: string) => `<tr><td style="padding:10px 0;border-bottom:1px solid ${p.line}">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td width="34" valign="top" style="font-size:18px;line-height:22px">${icon}</td>
      <td style="font-family:${p.font}"><div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${p.muted}">${esc(label)}</div>
      <div style="font-size:15px;line-height:22px;color:${p.text};margin-top:2px">${value}</div></td></tr></table></td></tr>`;

  const details = [
    row('🗓️', t('inv.when'), `<strong>${esc(when.date)}</strong><br>${esc(when.time)}`),
    ev.location ? row('📍', t('inv.where'), `<a href="${esc(mapsUrl(ev.location))}" target="_blank" style="color:${p.text};text-decoration:underline">${esc(ev.location)}</a>`) : '',
    vp && ev.url ? row(`<img src="${videoIconDataUrl(vp.id)}" width="22" height="22" alt="" style="border:0;border-radius:6px">`, vp.name, `<a href="${esc(ev.url)}" target="_blank" style="color:${p.text};text-decoration:underline;word-break:break-all">${esc(ev.url)}</a>`) : '',
    row('👤', t('inv.organizer'), `${esc(org.name || org.email)}${org.name ? ` <span style="color:${p.muted}">&lt;${esc(org.email)}&gt;</span>` : ''}`),
    ev.attendees.length ? row('👥', t('inv.guests', { n: ev.attendees.length }), esc(ev.attendees.slice(0, 8).join(', ') + (ev.attendees.length > 8 ? '…' : ''))) : '',
  ].join('');

  const description = ev.description
    ? `<tr><td style="padding:18px 32px 0"><div style="background:${p.soft};border-radius:${Math.min(p.radius, 12)}px;padding:16px 18px;font-size:15px;line-height:1.6;color:${p.text};font-family:${p.font}">${esc(ev.description).replace(/\n/g, '<br>')}</div></td></tr>`
    : '';

  const join = vp && ev.url
    ? `<tr><td style="padding:22px 32px 0">${button(ev.url, t('inv.join'), p, { bg: vp.color, color: '#ffffff', icon: videoIconDataUrl(vp.id) })}</td></tr>`
    : '';

  const calButtons = `<tr><td style="padding:18px 32px 0;font-family:${p.font}">
    <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${p.muted};margin-bottom:6px">${esc(t('inv.addTo'))}</div>
    ${button(googleCalendarUrl(ev), 'Google Agenda', p, { outline: true })}${button(outlookCalendarUrl(ev), 'Outlook', p, { outline: true })}
    <div style="font-size:12px;color:${p.muted};margin-top:6px">📎 ${esc(t('inv.icsNote'))}</div></td></tr>`;

  const yes = t('inv.yes'), maybe = t('inv.maybe'), no = t('inv.no');
  const rsvp = `<tr><td style="padding:22px 32px 30px;font-family:${p.font}">
    <div style="border-top:1px solid ${p.line};padding-top:18px">
    <div style="font-size:15px;font-weight:700;color:${p.text};margin-bottom:8px">${esc(t('inv.rsvp'))}</div>
    ${button(rsvpMailto(org.email, ev.title, yes, o.lang), `✓ ${yes}`, p, { bg: '#16a34a', color: '#ffffff' })}${button(rsvpMailto(org.email, ev.title, maybe, o.lang), `? ${maybe}`, p, { bg: '#ca8a04', color: '#ffffff' })}${button(rsvpMailto(org.email, ev.title, no, o.lang), `✕ ${no}`, p, { bg: '#dc2626', color: '#ffffff' })}
    </div></td></tr>`;

  const footer = `<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td align="center" style="padding:18px 24px 6px;font-size:12px;color:${o.preset === 'dark' ? '#8f89b3' : '#8a85a3'};font-family:${p.font}">${esc(t('inv.footer'))}</td></tr></table>`;

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="${o.preset === 'dark' ? 'dark' : 'light'}"><title>${esc(ev.title)}</title>
<style>@media (max-width:620px){.inv-card{width:100%!important;border-radius:0!important}.inv-pad{padding-left:18px!important;padding-right:18px!important}}</style></head>
<body style="margin:0;padding:0;background:${p.page}">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden">${esc(`${when.date} · ${when.time}`)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${p.page}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" class="inv-card" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:${p.card};border-radius:${p.radius}px;overflow:hidden;${o.preset === 'minimal' ? 'border:1px solid #e5e5e5;' : o.preset === 'dark' ? 'border:1px solid #2d2948;' : 'box-shadow:0 6px 24px rgba(30,20,70,.08);'}">
${accentBar}${head}
<tr><td class="inv-pad" style="padding:8px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${details}</table></td></tr>
${description}${join}${calButtons}${rsvp}
</table>${footer}
</td></tr></table></body></html>`;
}

export function renderInviteText(ev: CalEvent, o: InviteOptions): string {
  const t = (k: string, v?: Record<string, string | number>) => translate(o.lang, k, v);
  const when = formatWhen(ev, o.lang);
  const vp = detectVideoProvider(ev.url);
  return [
    ev.title,
    '',
    `${t('inv.when')}: ${when.date} · ${when.time}`,
    ev.location ? `${t('inv.where')}: ${ev.location}` : '',
    vp && ev.url ? `${vp.name}: ${ev.url}` : '',
    `${t('inv.organizer')}: ${o.organizer.name ? `${o.organizer.name} <${o.organizer.email}>` : o.organizer.email}`,
    ev.description ? `\n${ev.description}` : '',
    '',
    `Google Agenda: ${googleCalendarUrl(ev)}`,
    `Outlook: ${outlookCalendarUrl(ev)}`,
    t('inv.icsNote'),
  ].filter((l) => l !== '').join('\n');
}

// ---------- Versão em blocos (para o Layout Designer) ----------

/** Mesmo convite, montado com blocos editáveis do construtor de e-mails. */
export function inviteDesign(ev: CalEvent, o: InviteOptions): EmailDesign {
  const t = (k: string, v?: Record<string, string | number>) => translate(o.lang, k, v);
  const p = palette(o);
  const when = formatWhen(ev, o.lang);
  const vp = detectVideoProvider(ev.url);
  const org = o.organizer;
  const b = <T extends Block['type']>(type: T, patch: Partial<Extract<Block, { type: T }>>) => ({ ...newBlock(type), ...patch }) as Block;
  const btn = (label: string, url: string, bg: string, color: string) => b('button', { label, url, bg, color, radius: Math.min(p.radius, 10), align: 'center', fullWidth: true, size: 14 });

  const head = newRow(1, [[
    b('text', { html: `<span style="font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase">${esc(t('inv.kicker'))}</span>`, align: 'left', color: p.headText }),
    b('heading', { text: ev.title, level: 1, align: 'left', color: p.headText, size: o.preset === 'cultural' ? 30 : 26 }),
  ]]);
  head.background = p.headBg;
  head.padding = 28;

  const event = newRow(1, [[b('event', {
    title: ev.title,
    date: new Date(ev.start).toLocaleDateString(locales[o.lang], { day: '2-digit', month: 'short' }).replace('.', ''),
    time: `${new Date(ev.start).toLocaleDateString(locales[o.lang], { weekday: 'long' })} · ${when.time}`,
    place: ev.location ?? (vp?.name ?? ''),
    buttonLabel: vp && ev.url ? t('inv.join') : 'Google Agenda', buttonUrl: vp && ev.url ? ev.url : googleCalendarUrl(ev), accent: o.accent,
  })]]);

  const infoLines = [
    `<b>${esc(t('inv.organizer'))}:</b> ${esc(org.name || org.email)}${org.name ? ` &lt;${esc(org.email)}&gt;` : ''}`,
    ev.location ? `<b>${esc(t('inv.where'))}:</b> <a href="${esc(mapsUrl(ev.location))}">${esc(ev.location)}</a>` : '',
    vp && ev.url ? `<b>${esc(vp.name)}:</b> <a href="${esc(ev.url)}">${esc(ev.url)}</a>` : '',
  ].filter(Boolean).join('<br>');
  const info = newRow(1, [[
    b('text', { html: infoLines, align: 'left', color: p.text, size: 15, lineHeight: 1.6 }),
    ...(ev.description ? [b('text', { html: esc(ev.description).replace(/\n/g, '<br>'), align: 'left', color: p.text, size: 15, lineHeight: 1.6, background: p.soft })] : []),
  ]]);

  const cal = newRow(2, [
    [btn('Google Agenda', googleCalendarUrl(ev), p.soft, p.text)],
    [btn('Outlook', outlookCalendarUrl(ev), p.soft, p.text)],
  ]);

  const rsvpTitle = newRow(1, [[b('heading', { text: t('inv.rsvp'), level: 3, align: 'center', color: p.text, size: 17 })]]);
  const rsvp = newRow(3, [
    [btn(`✓ ${t('inv.yes')}`, rsvpMailto(org.email, ev.title, t('inv.yes'), o.lang), '#16a34a', '#ffffff')],
    [btn(`? ${t('inv.maybe')}`, rsvpMailto(org.email, ev.title, t('inv.maybe'), o.lang), '#ca8a04', '#ffffff')],
    [btn(`✕ ${t('inv.no')}`, rsvpMailto(org.email, ev.title, t('inv.no'), o.lang), '#dc2626', '#ffffff')],
  ]);
  const note = newRow(1, [[b('text', { html: `📎 ${esc(t('inv.icsNote'))}<br>${esc(t('inv.footer'))}`, align: 'center', color: p.muted, size: 12 })]]);

  return {
    version: 1,
    settings: {
      width: 600, background: p.page, contentBackground: p.card, fontFamily: p.font, textColor: p.text, linkColor: o.preset === 'dark' ? '#c4b5fd' : o.accent,
      preheader: `${when.date} · ${when.time}`, headingColor: p.text, buttonBg: p.btn, buttonColor: p.btnText, buttonRadius: Math.min(p.radius, 10), radius: p.radius,
    },
    rows: [head, event, info, cal, rsvpTitle, rsvp, note],
  };
}
