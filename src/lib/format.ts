import { locales, translate, type Lang } from '../i18n';

export function formatListDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  const now = new Date();
  const loc = locales[lang];
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return translate(lang, 'common.yesterday');
  if (now.getTime() - d.getTime() < 6 * 86400_000) return d.toLocaleDateString(loc, { weekday: 'short' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(loc, { day: '2-digit', month: 'short' });
  return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function formatFullDate(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(locales[lang], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function snoozePresets(lang: Lang): { key: string; label: string; date: Date }[] {
  const now = new Date();
  const at = (days: number, h: number) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; };
  const later = new Date(now); later.setHours(now.getHours() + 3, 0, 0, 0);
  const sat = at(((6 - now.getDay() + 7) % 7) || 7, 9);
  const mon = at(((8 - now.getDay()) % 7) || 7, 8);
  const month = at(30, 8);
  const list = [
    { key: 'laterToday', date: now.getHours() < 18 ? at(0, 18) : later },
    { key: 'tomorrow', date: at(1, 8) },
    { key: 'weekend', date: sat },
    { key: 'nextWeek', date: mon },
    { key: 'nextMonth', date: month },
  ];
  return list.map((x) => ({ ...x, label: translate(lang, `snooze.${x.key}`) }));
}

export function shortDateTime(d: Date, lang: Lang) {
  return d.toLocaleString(locales[lang], { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Data usada para ordenar: quando um adiamento termina, a mensagem conta como recém-chegada. */
export const sortDate = (m: { date: string; resurfacedAt?: string | null }) => {
  const d = m.resurfacedAt || m.date;
  const t = Date.parse(d);
  return Number.isNaN(t) ? d : new Date(t).toISOString();
};

/** Adiado pelo próprio Gmail (o IMAP não informa até quando). */
export const isGmailSnooze = (until?: string | null) => !!until && until.startsWith('9999-');
