// Converte o HTML do editor em HTML seguro para clientes de e-mail (estilos inline,
// layout em tabelas, imagens inline via Content-ID) e gera a alternativa em texto simples.
import DOMPurify from 'dompurify';
import { htmlToText } from './ai';
import type { OutgoingAttachment, Signature } from './types';
import { EMAIL_FONTS, googleFontsLink } from './fonts';

export const FONT = "-apple-system, 'Segoe UI', Roboto, Inter, Helvetica, Arial, sans-serif";
const TEXT = '#1f1f24';
const MUTED = '#5b5b66';

export const CALLOUTS: Record<string, { bg: string; border: string; icon: string }> = {
  info: { bg: '#eef4ff', border: '#3b82f6', icon: 'ℹ️' },
  warning: { bg: '#fff7e6', border: '#f59e0b', icon: '⚠️' },
  success: { bg: '#ecfdf3', border: '#16a34a', icon: '✅' },
  idea: { bg: '#f3efff', border: '#7c3aed', icon: '💡' },
};

export const enc = (s: string) => encodeURIComponent(s);
export const dec = (s: string | null | undefined) => { try { return decodeURIComponent(s ?? ''); } catch { return s ?? ''; } };
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Sanitiza HTML de terceiros (mensagens citadas, modelos). */
export function sanitize(html: string): string {
  return DOMPurify.sanitize(html, { FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'meta', 'link', 'base'], WHOLE_DOCUMENT: false });
}

/** Apenas o texto/HTML da assinatura (sem logo). */
export function signatureTextHtml(sig: Signature | null | undefined): string {
  if (!sig) return '';
  const html = (sig.html || '').trim();
  return html;
}

export function logoImg(sig: Signature, forEmail = true): string {
  if (!sig.logoDataUrl) return '';
  const w = sig.logoWidth ?? 144;
  return `<img src="${sig.logoDataUrl}" width="${w}" alt="" style="display:block;width:${w}px;max-width:100%;height:auto;border:0;${forEmail ? '' : ''}">`;
}

export function buttonHtml(label: string, url: string, color: string): string {
  const fg = textOn(color);
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0"><tr><td style="border-radius:8px;background:${color}" bgcolor="${color}"><a href="${esc(url)}" target="_blank" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:${fg};text-decoration:none;border-radius:8px">${esc(label)}</a></td></tr></table>`;
}

export function textOn(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#ffffff' : '#111111';
}

export interface PollData { question: string; options: string[]; email: string; label: string }
export function pollHtml(p: PollData): string {
  const btns = p.options.filter(Boolean).map((o) => {
    const href = `mailto:${p.email}?subject=${enc(`${p.label}: ${p.question}`)}&body=${enc(o)}`;
    return `<tr><td style="padding:4px 0"><a href="${esc(href)}" style="display:block;padding:11px 16px;border:1px solid #d6d3e8;border-radius:8px;background:#ffffff;color:#2c2350;font-family:${FONT};font-size:14px;font-weight:600;text-decoration:none">${esc(o)}</a></td></tr>`;
  }).join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;background:#f6f4fe;border-radius:12px"><tr><td style="padding:16px 18px"><p style="margin:0 0 10px;font-family:${FONT};font-size:15px;font-weight:700;color:${TEXT}">📊 ${esc(p.question)}</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${btns}</table></td></tr></table>`;
}

export interface MeetingData { title: string; start: string; end: string; location?: string; link?: string; notes?: string; joinLabel: string; locale: string }
export function meetingHtml(m: MeetingData): string {
  const s = new Date(m.start);
  const e = new Date(m.end);
  const day = s.toLocaleDateString(m.locale, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  const hours = `${s.toLocaleTimeString(m.locale, { hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString(m.locale, { hour: '2-digit', minute: '2-digit' })}`;
  const row = (icon: string, txt: string) => `<p style="margin:4px 0;font-family:${FONT};font-size:14px;color:${MUTED}">${icon}&nbsp; ${txt}</p>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;border:1px solid #e2def5;border-left:4px solid #5e3feb;border-radius:10px;background:#ffffff"><tr><td style="padding:16px 18px">`
    + `<p style="margin:0 0 6px;font-family:${FONT};font-size:16px;font-weight:700;color:${TEXT}">📅 ${esc(m.title)}</p>`
    + row('🗓️', esc(day)) + row('🕒', esc(hours))
    + (m.location ? row('📍', esc(m.location)) : '')
    + (m.notes ? `<p style="margin:8px 0 0;font-family:${FONT};font-size:14px;color:${TEXT}">${esc(m.notes).replace(/\n/g, '<br>')}</p>` : '')
    + (m.link ? buttonHtml(m.joinLabel, m.link, '#5e3feb') : '')
    + '</td></tr></table>';
}

export interface MediaData { kind: 'audio' | 'video'; filename: string; duration: string; poster?: string; wave?: string; label: string; hint: string }
/** Cartão de áudio/vídeo gravado: clientes de e-mail não tocam mídia, então o arquivo vai como anexo. */
export function mediaHtml(m: MediaData): string {
  const icon = m.kind === 'video' ? '🎬' : '🎙️';
  const visual = m.kind === 'video' && m.poster
    ? `<img src="${m.poster}" width="240" alt="" style="display:block;width:240px;max-width:100%;height:auto;border:0;border-radius:10px">`
    : m.wave ? `<img src="${m.wave}" width="240" alt="" style="display:block;width:240px;max-width:100%;height:auto;border:0;border-radius:10px">` : '';
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;border:1px solid #e2def5;border-radius:12px;background:#faf9ff"><tr>`
    + (visual ? `<td class="gcp-col" width="250" style="padding:14px 0 14px 14px;vertical-align:middle">${visual}</td>` : '')
    + `<td style="padding:14px 16px;vertical-align:middle;font-family:${FONT}"><p style="margin:0 0 4px;font-size:15px;font-weight:700;color:${TEXT}">${icon} ${esc(m.label)} · ${esc(m.duration)}</p>`
    + `<p style="margin:0 0 10px;font-size:13px;color:${MUTED}">${esc(m.hint)}</p>`
    + `<span style="display:inline-block;padding:8px 14px;border-radius:999px;background:#5e3feb;color:#ffffff;font-size:13px;font-weight:700">▶ ${esc(m.filename)}</span></td></tr></table>`;
}

export interface YouTubeData { url: string; id: string; title: string; poster?: string; cta: string }
export function youtubeHtml(y: YouTubeData): string {
  const thumb = y.poster || `https://img.youtube.com/vi/${y.id}/hqdefault.jpg`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;max-width:560px"><tr><td>`
    + `<a href="${esc(y.url)}" target="_blank" style="text-decoration:none;border:0"><img src="${thumb}" width="560" alt="${esc(y.title || 'YouTube')}" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:12px"></a>`
    + (y.title ? `<p style="margin:10px 0 0;font-family:${FONT};font-size:15px;font-weight:700;color:${TEXT}"><a href="${esc(y.url)}" target="_blank" style="color:${TEXT};text-decoration:none">${esc(y.title)}</a></p>` : '')
    + buttonHtml(`▶ ${y.cta}`, y.url, '#e00000')
    + '</td></tr></table>';
}

export interface EmbedData { url: string; title: string; desc: string; cta: string }
export function embedHtml(e: EmbedData): string {
  let host = '';
  try { host = new URL(e.url).hostname.replace(/^www\./, ''); } catch { /* url inválida */ }
  const fav = host ? `https://www.google.com/s2/favicons?domain=${host}&sz=64` : '';
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;max-width:560px;border:1px solid #e3e1ea;border-radius:12px;background:#ffffff"><tr>`
    + (fav ? `<td width="56" style="padding:14px 0 14px 14px;vertical-align:top"><img src="${fav}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0;border-radius:8px"></td>` : '')
    + `<td style="padding:14px 16px;vertical-align:top;font-family:${FONT}"><p style="margin:0 0 2px;font-size:12px;color:${MUTED}">${esc(host)}</p>`
    + `<p style="margin:0 0 4px;font-size:15px;font-weight:700;color:${TEXT}">${esc(e.title || host || e.url)}</p>`
    + (e.desc ? `<p style="margin:0 0 4px;font-size:13px;line-height:1.5;color:${MUTED}">${esc(e.desc)}</p>` : '')
    + buttonHtml(e.cta, e.url, '#5e3feb').replace('margin:16px 0', 'margin:8px 0 0')
    + '</td></tr></table>';
}

const STYLE: Record<string, string> = {
  p: `margin:0 0 12px;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT}`,
  h1: `margin:20px 0 10px;font-family:${FONT};font-size:26px;line-height:1.25;font-weight:700;color:${TEXT}`,
  h2: `margin:18px 0 8px;font-family:${FONT};font-size:21px;line-height:1.3;font-weight:700;color:${TEXT}`,
  h3: `margin:16px 0 6px;font-family:${FONT};font-size:17px;line-height:1.35;font-weight:700;color:${TEXT}`,
  ul: `margin:0 0 12px;padding-left:24px;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT}`,
  ol: `margin:0 0 12px;padding-left:24px;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT}`,
  li: 'margin:2px 0',
  blockquote: `margin:0 0 12px;padding:4px 0 4px 14px;border-left:3px solid #c9c4e0;color:${MUTED}`,
  pre: 'margin:0 0 12px;padding:12px 14px;background:#f4f4f7;border-radius:8px;font-family:Consolas,Menlo,monospace;font-size:13px;line-height:1.5;color:#1f1f24;white-space:pre-wrap',
  code: 'font-family:Consolas,Menlo,monospace;font-size:13px;background:#f4f4f7;padding:1px 4px;border-radius:4px',
  hr: 'border:0;border-top:1px solid #e3e1ea;margin:20px 0',
  a: 'color:#4b2fd6;text-decoration:underline',
  table: `width:100%;border-collapse:collapse;margin:0 0 12px;font-family:${FONT};font-size:14px;color:${TEXT}`,
  td: 'border:1px solid #dddbe6;padding:8px 10px;vertical-align:top',
  th: 'border:1px solid #dddbe6;padding:8px 10px;background:#f6f5fb;font-weight:700;text-align:left;vertical-align:top',
  mark: 'background:#fff1a8;color:inherit',
};

function addStyleAfter(el: HTMLElement, style: string) {
  const prev = el.getAttribute('style');
  el.setAttribute('style', prev ? `${prev};${style}` : style);
}

function rgbToHex(rgb: string): string {
  const m = rgb.match(/\d+/g);
  if (!m || m.length < 3) return rgb;
  return '#' + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

function addStyle(el: HTMLElement, style: string) {
  const prev = el.getAttribute('style');
  el.setAttribute('style', prev ? `${style};${prev}` : style);
}

export interface BaseStyle {
  font?: string; // pilha de fontes
  fontSize?: number;
  lineHeight?: number;
  color?: string;
}

export interface BuildOptions {
  /** true = mantém imagens como data: (prévia). false = converte para cid: (envio). */
  preview?: boolean;
  /** Fonte/tamanho/cor padrão escolhidos em Configurações → Aparência. */
  base?: BaseStyle;
}

/** Estilos por tag com a fonte padrão do usuário aplicada ao texto corrido. */
function styleFor(base?: BaseStyle): Record<string, string> {
  if (!base) return STYLE;
  const f = base.font || FONT;
  const fs = base.fontSize ?? 15;
  const lh = base.lineHeight ?? 1.6;
  const c = base.color || TEXT;
  const out = { ...STYLE };
  out.p = `margin:0 0 12px;font-family:${f};font-size:${fs}px;line-height:${lh};color:${c}`;
  out.ul = `margin:0 0 12px;padding-left:24px;font-family:${f};font-size:${fs}px;line-height:${lh};color:${c}`;
  out.ol = out.ul;
  out.h1 = STYLE.h1.replace(FONT, f);
  out.h2 = STYLE.h2.replace(FONT, f);
  out.h3 = STYLE.h3.replace(FONT, f);
  out.table = `width:100%;border-collapse:collapse;margin:0 0 12px;font-family:${f};font-size:${Math.max(12, fs - 1)}px;color:${c}`;
  return out;
}

export interface BuiltEmail {
  html: string;
  text: string;
  attachments: OutgoingAttachment[];
}

/** Monta o documento final a partir do HTML do editor (getHTML()). */
export function buildEmail(editorHtml: string, opts: BuildOptions = {}): BuiltEmail {
  const doc = new DOMParser().parseFromString(`<div id="root">${editorHtml}</div>`, 'text/html');
  const root = doc.getElementById('root')!;
  let headerLogo = '';

  // Blocos atômicos guardados como atributos
  root.querySelectorAll<HTMLElement>('[data-signature]').forEach((el) => {
    const html = dec(el.getAttribute('data-html'));
    const logo = el.getAttribute('data-logo') || '';
    const w = Number(el.getAttribute('data-logo-width') || 144);
    const placement = el.getAttribute('data-placement') || 'signature';
    const logoTag = logo ? `<img src="${logo}" width="${w}" alt="" style="display:block;width:${w}px;max-width:100%;height:auto;border:0">` : '';
    if (logo && placement === 'header') headerLogo = `<div style="margin:0 0 20px">${logoTag}</div>`;
    const wrap = doc.createElement('div');
    wrap.setAttribute('class', 'gcp-signature');
    wrap.setAttribute('style', `margin:20px 0 16px;font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED}`);
    wrap.innerHTML = sanitize(html) + (logo && placement !== 'header' ? `<div style="margin-top:10px">${logoTag}</div>` : '');
    el.replaceWith(wrap);
  });
  // Assinatura editável: mantém exatamente o que está no editor (alinhamento, linhas em branco, cores)
  root.querySelectorAll<HTMLElement>('[data-sig-block]').forEach((el) => {
    const hl = el.getAttribute('data-header-logo') || '';
    const w = Number(el.getAttribute('data-logo-width') || 144);
    if (hl) headerLogo = `<div style="margin:0 0 20px"><img src="${hl}" width="${w}" alt="" style="display:block;width:${w}px;max-width:100%;height:auto;border:0"></div>`;
    for (const a of ['data-sig-block', 'data-account', 'data-header-logo', 'data-logo-width']) el.removeAttribute(a);
    el.setAttribute('class', 'gcp-signature');
    el.setAttribute('style', `margin:20px 0 16px;font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED}`);
  });
  root.querySelectorAll<HTMLElement>('[data-quoted]').forEach((el) => {
    const html = sanitize(dec(el.getAttribute('data-html')));
    const header = dec(el.getAttribute('data-header'));
    const kind = el.getAttribute('data-quoted');
    const wrap = doc.createElement('div');
    wrap.setAttribute('class', 'gcp-quote');
    if (kind === 'forward') {
      wrap.innerHTML = `<div style="margin:16px 0 8px;font-family:${FONT};font-size:13px;line-height:1.5;color:${MUTED};white-space:pre-line">${esc(header)}</div><div>${html}</div>`;
    } else {
      wrap.innerHTML = `<div style="margin:16px 0 6px;font-family:${FONT};font-size:13px;color:${MUTED}">${esc(header)}</div><blockquote style="margin:0 0 0 4px;padding:0 0 0 12px;border-left:2px solid #c9c4e0;color:${MUTED}">${html}</blockquote>`;
    }
    el.replaceWith(wrap);
  });
  let extraCss = '';
  root.querySelectorAll<HTMLElement>('[data-raw-html]').forEach((el) => {
    const raw = dec(el.getAttribute('data-raw-html'));
    for (const m of raw.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) ?? []) extraCss += m.replace(/<\/?style[^>]*>/gi, '').replace(/@import[^;]*;/gi, '').replace(/expression\s*\(/gi, '(').replace(/javascript:/gi, '').replace(/</g, '');
    const body = raw.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? raw;
    const wrap = doc.createElement('div');
    wrap.innerHTML = sanitize(body);
    el.replaceWith(wrap);
  });
  root.querySelectorAll<HTMLElement>('[data-email-button]').forEach((el) => {
    const t = doc.createElement('div');
    t.innerHTML = buttonHtml(dec(el.getAttribute('data-label')), dec(el.getAttribute('data-url')), el.getAttribute('data-color') || '#5e3feb');
    el.replaceWith(...Array.from(t.childNodes));
  });
  root.querySelectorAll<HTMLElement>('[data-poll]').forEach((el) => {
    const t = doc.createElement('div');
    let p: PollData;
    try { p = JSON.parse(dec(el.getAttribute('data-poll'))); } catch { el.remove(); return; }
    t.innerHTML = pollHtml(p);
    el.replaceWith(...Array.from(t.childNodes));
  });
  root.querySelectorAll<HTMLElement>('[data-meeting]').forEach((el) => {
    const t = doc.createElement('div');
    let m: MeetingData;
    try { m = JSON.parse(dec(el.getAttribute('data-meeting'))); } catch { el.remove(); return; }
    t.innerHTML = meetingHtml(m);
    el.replaceWith(...Array.from(t.childNodes));
  });

  const swapJson = <T,>(sel: string, attr: string, render: (d: T) => string) => {
    root.querySelectorAll<HTMLElement>(sel).forEach((el) => {
      let d: T;
      try { d = JSON.parse(dec(el.getAttribute(attr))); } catch { el.remove(); return; }
      const t = doc.createElement('div');
      t.innerHTML = render(d);
      el.replaceWith(...Array.from(t.childNodes));
    });
  };
  swapJson<MediaData>('[data-media]', 'data-media', mediaHtml);
  swapJson<YouTubeData>('[data-youtube]', 'data-youtube', youtubeHtml);
  swapJson<EmbedData>('[data-embed]', 'data-embed', embedHtml);

  // Destaques → tabela colorida
  root.querySelectorAll<HTMLElement>('div[data-callout]').forEach((el) => {
    const c = CALLOUTS[el.getAttribute('data-callout') || 'info'] ?? CALLOUTS.info;
    const table = doc.createElement('table');
    table.setAttribute('role', 'presentation');
    table.setAttribute('width', '100%');
    table.setAttribute('cellspacing', '0');
    table.setAttribute('cellpadding', '0');
    table.setAttribute('style', `margin:0 0 14px;background:${c.bg};border-left:4px solid ${c.border};border-radius:8px`);
    table.innerHTML = `<tr><td style="padding:12px 16px;width:22px;vertical-align:top;font-size:16px">${c.icon}</td><td style="padding:12px 16px 2px 0;vertical-align:top"></td></tr>`;
    const cell = table.querySelectorAll('td')[1];
    while (el.firstChild) cell.appendChild(el.firstChild);
    el.replaceWith(table);
  });

  // Colunas → tabela de 2 células, empilhadas no celular
  root.querySelectorAll<HTMLElement>('div[data-columns]').forEach((el) => {
    const cols = Array.from(el.querySelectorAll<HTMLElement>(':scope > div[data-column]'));
    const table = doc.createElement('table');
    table.setAttribute('role', 'presentation');
    table.setAttribute('width', '100%');
    table.setAttribute('cellspacing', '0');
    table.setAttribute('cellpadding', '0');
    table.setAttribute('style', 'margin:0 0 12px');
    const tr = doc.createElement('tr');
    cols.forEach((c, i) => {
      const td = doc.createElement('td');
      td.setAttribute('class', 'gcp-col');
      td.setAttribute('width', `${Math.floor(100 / cols.length)}%`);
      td.setAttribute('style', `vertical-align:top;padding:${i === 0 ? '0 10px 0 0' : '0 0 0 10px'}`);
      while (c.firstChild) td.appendChild(c.firstChild);
      tr.appendChild(td);
    });
    table.appendChild(tr);
    el.replaceWith(table);
  });

  // Checklist → caracteres (clientes de e-mail não têm checkbox)
  root.querySelectorAll<HTMLElement>('ul[data-type="taskList"]').forEach((ul) => {
    ul.setAttribute('style', `margin:0 0 12px;padding-left:4px;list-style:none;font-family:${FONT};font-size:15px;line-height:1.6;color:${TEXT}`);
    ul.querySelectorAll<HTMLElement>(':scope > li').forEach((li) => {
      const checked = li.getAttribute('data-checked') === 'true';
      li.querySelector('label')?.remove();
      const content = li.querySelector('div');
      const span = doc.createElement('span');
      span.textContent = checked ? '☑ ' : '☐ ';
      if (content) {
        const p = content.querySelector('p');
        (p ?? content).prepend(span);
        if (checked) addStyle((p ?? content) as HTMLElement, 'text-decoration:line-through;color:#8a8896');
        li.replaceChildren(...Array.from(content.childNodes));
      } else li.prepend(span);
      li.setAttribute('style', 'margin:2px 0');
      li.removeAttribute('data-checked');
      li.removeAttribute('data-type');
    });
    ul.removeAttribute('data-type');
  });

  // Imagens com link (data-href) → <a><img></a>; alinhamento vira margem automática
  root.querySelectorAll<HTMLImageElement>('img[data-href]').forEach((img) => {
    const href = img.getAttribute('data-href') || '';
    img.removeAttribute('data-href');
    if (!/^(https?:|mailto:)/i.test(href)) return;
    const a = doc.createElement('a');
    a.setAttribute('href', href);
    a.setAttribute('target', '_blank');
    a.setAttribute('style', 'text-decoration:none;border:0');
    img.replaceWith(a);
    a.appendChild(img);
  });
  // Células de tabela: largura de coluna (data-colwidth) e cores para clientes antigos (bgcolor)
  root.querySelectorAll<HTMLElement>('td, th').forEach((cell) => {
    const cw = cell.getAttribute('data-colwidth');
    if (cw) { const w = parseInt(cw, 10); if (w > 0) { cell.setAttribute('width', String(w)); addStyleAfter(cell, `width:${w}px`); } cell.removeAttribute('data-colwidth'); }
    const bg = cell.style?.backgroundColor;
    if (bg) cell.setAttribute('bgcolor', bg.startsWith('rgb') ? rgbToHex(bg) : bg);
  });
  root.querySelectorAll('colgroup').forEach((cg) => cg.remove());

  // Estilos inline por tag (sem sobrescrever os já definidos acima)
  for (const [tag, style] of Object.entries(styleFor(opts.base))) {
    root.querySelectorAll<HTMLElement>(tag).forEach((el) => {
      if (tag === 'code' && el.parentElement?.tagName === 'PRE') return;
      if (tag === 'table' && el.getAttribute('role') === 'presentation') return;
      if ((tag === 'td') && el.closest('table[role="presentation"]')) return;
      if (tag === 'p' && el.closest('li')) { addStyle(el, 'margin:0'); return; }
      // assinatura: linhas sem espaço extra entre parágrafos
      if (tag === 'p' && el.closest('.gcp-signature')) { addStyle(el, `margin:0;font-family:${FONT};font-size:14px;line-height:1.45;color:${MUTED}`); return; }
      if (tag === 'a' && el.getAttribute('style')?.includes('display:')) return;
      addStyle(el, style);
    });
  }
  root.querySelectorAll<HTMLElement>('[style*="text-align"]').forEach(() => { /* já inline */ });
  root.querySelectorAll('table:not([role])').forEach((t) => { t.setAttribute('cellpadding', '0'); t.setAttribute('cellspacing', '0'); });
  root.querySelectorAll('p:empty').forEach((p) => { p.innerHTML = '&nbsp;'; });
  // Espaços digitados para posicionar o texto (o editor os preserva; o HTML juntaria vários em um só)
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (n.parentElement?.closest('pre, code, style')) continue;
    let d = n.data.replace(/ {2,}/g, (m) => '\u00a0'.repeat(m.length - 1) + ' ');
    if (!n.previousSibling && d.startsWith(' ')) d = '\u00a0' + d.slice(1);
    if (!n.nextSibling && d.endsWith(' ')) d = d.slice(0, -1) + '\u00a0';
    if (d !== n.data) n.data = d;
  }

  // Imagens: data: → cid:
  const attachments: OutgoingAttachment[] = [];
  let n = 0;
  root.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!img.getAttribute('style')) img.setAttribute('style', 'max-width:100%;height:auto;border:0;display:block;margin:0 0 12px');
    else if (!/border\s*:/.test(img.getAttribute('style') || '')) addStyleAfter(img, 'border:0');
    if (!opts.preview && src.startsWith('data:')) {
      const m = src.match(/^data:([^;,]+);base64,(.*)$/);
      if (!m) return;
      n += 1;
      const ext = m[1].split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      const cid = `img${n}.${Date.now().toString(36)}@gcp-mail`;
      attachments.push({ filename: `imagem-${n}.${ext}`, mime: m[1], data: m[2], contentId: cid, inline: true });
      img.setAttribute('src', `cid:${cid}`);
    }
  });
  if (headerLogo && !opts.preview) {
    // logo do cabeçalho também vira cid
    const t = doc.createElement('div');
    t.innerHTML = headerLogo;
    const img = t.querySelector('img');
    const m = img?.getAttribute('src')?.match(/^data:([^;,]+);base64,(.*)$/);
    if (img && m) {
      const cid = `logo.${Date.now().toString(36)}@gcp-mail`;
      attachments.push({ filename: 'logo.png', mime: m[1], data: m[2], contentId: cid, inline: true });
      img.setAttribute('src', `cid:${cid}`);
    }
    headerLogo = t.innerHTML;
  }

  const body = headerLogo + root.innerHTML;
  const fontsLink = googleFontsLink(webFontsIn(body));
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light">${fontsLink}<style>@media (max-width:600px){.gcp-col{display:block!important;width:100%!important;padding:0 0 12px 0!important}}${extraCss}</style></head>`
    + `<body style="margin:0;padding:0;background:#ffffff"><div style="max-width:640px;padding:8px 4px;font-family:${opts.base?.font || FONT};font-size:${opts.base?.fontSize ?? 15}px;line-height:${opts.base?.lineHeight ?? 1.6};color:${opts.base?.color || TEXT}">${body}</div></body></html>`;
  const text = htmlToText(body.replace(/<img[^>]*>/g, ''));
  return { html, text, attachments };
}

/** Fontes web (Google Fonts) usadas no HTML, aceitando aspas simples, duplas ou &quot;. */
export function webFontsIn(html: string) {
  return EMAIL_FONTS.filter((f) => f.google && [`'${f.name}'`, `"${f.name}"`, `&quot;${f.name}&quot;`, `font-family: ${f.name},`, `font-family:${f.name},`].some((k) => html.includes(k)));
}
