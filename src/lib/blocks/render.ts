// Renderiza o design em HTML de e-mail: tabelas, estilos inline, compatível com Outlook,
// colunas empilhadas no celular, pré-cabeçalho oculto e variáveis de personalização.
import type { Align, Block, EmailDesign, Row, SocialNetwork } from './model';
import { fontsUsedIn, googleFontsLink } from '../fonts';

export interface MergeData {
  nome?: string;
  primeiro_nome?: string;
  email?: string;
  empresa?: string;
  unsubscribe?: string; // URL ou mailto de descadastro
  [key: string]: string | undefined;
}

export interface RenderOptions {
  forPreview?: boolean; // marca blocos com data-block para o canvas
  mergeData?: MergeData;
  mobile?: boolean;
}

export const MERGE_TAGS = ['nome', 'primeiro_nome', 'email', 'empresa', 'unsubscribe'] as const;

const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attr = esc;

export const SOCIAL: Record<SocialNetwork, { label: string; short: string; color: string }> = {
  instagram: { label: 'Instagram', short: 'IG', color: '#e4405f' },
  facebook: { label: 'Facebook', short: 'f', color: '#1877f2' },
  linkedin: { label: 'LinkedIn', short: 'in', color: '#0a66c2' },
  youtube: { label: 'YouTube', short: '▶', color: '#ff0000' },
  x: { label: 'X', short: 'X', color: '#111111' },
  tiktok: { label: 'TikTok', short: '♪', color: '#010101' },
  whatsapp: { label: 'WhatsApp', short: 'W', color: '#25d366' },
  site: { label: 'Site', short: 'www', color: '#5e3feb' },
};

/** Substitui {{tags}}. Sem dados, mantém as tags visíveis (útil no editor). */
export function applyMerge(html: string, data?: MergeData): string {
  if (!data) return html;
  const first = data.primeiro_nome ?? (data.nome ? data.nome.split(/\s+/)[0] : undefined);
  const full: MergeData = { ...data, primeiro_nome: first };
  return html.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k: string) => {
    const v = full[k.toLowerCase()];
    if (v == null) return k.toLowerCase() === 'nome' || k.toLowerCase() === 'primeiro_nome' ? '' : m;
    return k.toLowerCase() === 'unsubscribe' ? attr(v) : esc(v);
  });
}

function button(label: string, url: string, bg: string, color: string, radius: number, size = 15, full = false) {
  const width = full ? 'width:100%;' : '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${full ? 'width:100%;' : 'display:inline-table;'}"><tr><td align="center" bgcolor="${attr(bg)}" style="border-radius:${radius}px;background:${attr(bg)};${width}"><a href="${attr(url)}" target="_blank" style="display:block;padding:13px 26px;font-size:${size}px;font-weight:700;line-height:1.2;color:${attr(color)};text-decoration:none;border-radius:${radius}px;${width}">${esc(label)}</a></td></tr></table>`;
}

function img(src: string, alt: string, widthPx: number, radius = 0, href?: string) {
  const i = `<img src="${attr(src)}" alt="${attr(alt)}" width="${Math.round(widthPx)}" style="display:block;width:100%;max-width:${Math.round(widthPx)}px;height:auto;border:0;outline:none;text-decoration:none;border-radius:${radius}px" />`;
  return href ? `<a href="${attr(href)}" target="_blank" style="text-decoration:none">${i}</a>` : i;
}

const STAR = '★';

/** Monta o link de resposta de uma pesquisa: mailto (resposta por e-mail) ou URL (parâmetro r). */
export function surveyLink(target: string, question: string, answer: string): string {
  const tgt = (target || '').trim();
  if (/^mailto:/i.test(tgt)) {
    const addr = tgt.slice(7).split('?')[0];
    return `mailto:${addr}?subject=${encodeURIComponent(`Resposta: ${question}`.slice(0, 120))}&body=${encodeURIComponent(`Minha resposta: ${answer}`)}`;
  }
  if (/^https?:/i.test(tgt)) return `${tgt}${tgt.includes('?') ? '&' : '?'}r=${encodeURIComponent(answer)}`;
  return '#';
}

/** Miniatura do YouTube a partir do link do vídeo. */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
}

function grid<T>(items: T[], perRow: number, width: number, gap: number, cellFn: (it: T, w: number) => string): string {
  const per = Math.max(1, perRow);
  const w = (width - gap * (per - 1)) / per;
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += per) {
    const slice = items.slice(i, i + per);
    const cols = slice.map((it) => `<!--[if mso]><td width="${Math.round(w)}" valign="top"><![endif]--><div class="col" style="display:inline-block;vertical-align:top;width:100%;max-width:${Math.floor(w)}px;padding:0 ${gap / 2}px ${gap}px;box-sizing:border-box">${cellFn(it, w)}</div><!--[if mso]></td><![endif]-->`).join('');
    rows.push(`<div style="font-size:0;text-align:center;margin:0 -${gap / 2}px"><!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><![endif]-->${cols}<!--[if mso]></tr></table><![endif]--></div>`);
  }
  return rows.join('');
}

function renderBlock(b: Block, colWidth: number, d: EmailDesign, preview: boolean): string {
  const s = { ...d.settings, fontFamily: b.font ?? d.settings.fontFamily };
  const baseSize = s.fontSize ?? 15;
  const pad = b.padding ?? 12;
  const bg = b.background ? `background:${attr(b.background)};` : '';
  const padStyle = b.type === 'hero' ? 'padding:0;' : `padding:${pad}px;`;
  const cell = (a: Align | undefined, extra: string, content: string) =>
    `<td${a ? ` align="${a}"` : ''} style="${padStyle}${a ? `text-align:${a};` : ''}${extra}">${content}</td>`;
  const inner = (() => {
    switch (b.type) {
      case 'heading': {
        const size = b.size ?? (b.level === 1 ? 30 : b.level === 2 ? 24 : 19);
        return cell(b.align, '', `<h${b.level} style="margin:0;font-family:${s.fontFamily};font-size:${size}px;line-height:1.25;font-weight:800;color:${attr(b.color ?? s.headingColor ?? s.textColor)}">${esc(b.text)}</h${b.level}>`);
      }
      case 'text':
        return cell(b.align, '', `<div style="font-family:${s.fontFamily};font-size:${b.size ?? baseSize}px;line-height:${b.lineHeight ?? 1.6};color:${attr(b.color ?? s.textColor)}">${b.html.replace(/<a /g, `<a style="color:${attr(s.linkColor)};text-decoration:underline" `)}</div>`);
      case 'image': {
        const w = (colWidth - pad * 2) * (b.width / 100);
        return cell(b.align, '', `<div style="display:inline-block;width:100%;max-width:${Math.round(w)}px">${img(b.src, b.alt, w, b.radius ?? 0, b.href)}</div>`);
      }
      case 'logo': {
        const tag = b.tagline ? `<div style="font-family:${s.fontFamily};font-size:12px;color:${attr(s.textColor)};opacity:.7;margin-top:6px">${esc(b.tagline)}</div>` : '';
        return cell(b.align, '', `<div style="display:inline-block;width:100%;max-width:${b.width}px">${img(b.src, b.alt, b.width, 0, b.href)}</div>${tag}`);
      }
      case 'button':
        return cell(b.align, '', `${button(b.label, b.url, b.bg, b.color, b.radius, b.size ?? 15, b.fullWidth)}`);
      case 'divider':
        return cell('center', '', `<table role="presentation" width="${b.width}%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:${b.thickness}px ${b.style} ${attr(b.color)};font-size:0;line-height:0;height:1px">&nbsp;</td></tr></table>`);
      case 'spacer':
        return cell(undefined, `height:${b.height}px;font-size:0;line-height:0`, `&nbsp;`);
      case 'social': {
        const items = b.networks.map((n) => {
          const meta = SOCIAL[n.network];
          const bgc = b.style === 'mono' ? s.textColor : meta.color;
          const fs = Math.round(b.size * (meta.short.length > 2 ? 0.3 : 0.42));
          return `<a href="${attr(n.url)}" target="_blank" title="${attr(meta.label)}" style="display:inline-block;width:${b.size}px;height:${b.size}px;line-height:${b.size}px;border-radius:50%;background:${attr(bgc)};color:#ffffff;text-align:center;font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:${fs}px;text-decoration:none;margin:0 4px">${esc(meta.short)}</a>`;
        }).join('');
        return cell(b.align, '', `${items}`);
      }
      case 'hero': {
        const w = colWidth;
        return cell(b.align, `text-align:${b.align};background:${attr(b.overlayColor ?? '#1d1240')}`, `${img(b.image, b.title, w)}<div style="padding:28px 28px 30px;font-family:${s.fontFamily}"><h1 style="margin:0 0 10px;font-size:30px;line-height:1.2;font-weight:800;color:${attr(b.textColor)}">${esc(b.title)}</h1><p style="margin:0 0 20px;font-size:16px;line-height:1.55;color:${attr(b.textColor)};opacity:.9">${esc(b.text)}</p>${b.buttonLabel ? button(b.buttonLabel, b.buttonUrl, b.buttonBg, b.buttonColor, 999) : ''}</div>`);
      }
      case 'card': {
        const w = colWidth - pad * 2;
        return cell(undefined, '', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${attr(b.border)};border-radius:12px;border-collapse:separate;overflow:hidden"><tr><td>${img(b.image, b.title, w, 0)}</td></tr><tr><td style="padding:16px 18px 18px;font-family:${s.fontFamily};color:${attr(s.textColor)}"><div style="font-size:18px;font-weight:800;margin:0 0 6px">${esc(b.title)}</div><div style="font-size:14px;line-height:1.5;opacity:.85;margin:0 0 12px">${esc(b.text)}</div>${b.price ? `<div style="font-size:17px;font-weight:800;margin:0 0 12px;color:${attr(b.buttonBg)}">${esc(b.price)}</div>` : ''}${button(b.buttonLabel, b.buttonUrl, b.buttonBg, b.buttonColor, 8, 14, true)}</td></tr></table>`);
      }
      case 'quote':
        return cell(b.align, '', `<div style="border-left:4px solid ${attr(b.accent)};padding:6px 0 6px 18px;font-family:Georgia,'Times New Roman',serif;color:${attr(s.textColor)}"><div style="font-size:20px;line-height:1.45;font-style:italic">${esc(b.text)}</div><div style="font-family:${s.fontFamily};font-size:13px;font-weight:700;margin-top:10px;color:${attr(b.accent)}">— ${esc(b.author)}</div></div>`);
      case 'video': {
        const w = Math.round((colWidth - pad * 2) * (b.width / 100));
        const h = Math.round(w * 9 / 16);
        const play = Math.max(44, Math.round(w / 8));
        return cell('center', '', `<a href="${attr(b.url)}" target="_blank" style="display:block;text-decoration:none;max-width:${w}px;margin:0 auto"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr><td background="${attr(b.thumbnail)}" bgcolor="#111111" height="${h}" valign="middle" align="center" style="height:${h}px;border-radius:10px;background:#111111 url('${attr(b.thumbnail)}') center / cover no-repeat;text-align:center"><!--[if mso]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${w}px;height:${h}px"><v:fill type="frame" src="${attr(b.thumbnail)}" color="#111111"/><v:textbox inset="0,0,0,0"><![endif]--><span style="display:inline-block;width:${play}px;height:${play}px;line-height:${play}px;border-radius:50%;background:rgba(0,0,0,.62);border:3px solid #ffffff;color:#ffffff;font-size:${Math.round(play * 0.42)}px;font-family:Arial,sans-serif;text-align:center">&#9654;</span><!--[if mso]></v:textbox></v:rect><![endif]--></td></tr></table><span style="display:block;font-family:${s.fontFamily};font-size:14px;font-weight:700;color:${attr(s.linkColor)};padding-top:8px">▶ ${esc(b.alt)}</span></a>`);
      }
      case 'html':
        return cell(undefined, '', `${b.html}`);
      case 'footer': {
        const c = attr(b.color ?? '#8a84a3');
        return cell('center', `text-align:center;font-family:${s.fontFamily};font-size:${b.size ?? 12}px;line-height:1.6;color:${c}`, `<div style="font-weight:700">${esc(b.company)}</div><div>${esc(b.address)}</div><div style="margin-top:8px">${esc(b.reason)}</div><div style="margin-top:8px"><a href="{{unsubscribe}}" style="color:${c};text-decoration:underline">${esc(b.unsubscribeLabel)}</a></div>`);
      }
      case 'menu': {
        const sep = b.separator ? `<span style="color:${attr(b.color ?? s.textColor)};opacity:.45;padding:0 8px">${esc(b.separator)}</span>` : '<span style="padding:0 10px"></span>';
        const links = b.items.map((it) => `<a href="${attr(it.url)}" target="_blank" style="color:${attr(b.color ?? s.textColor)};text-decoration:none;font-weight:${b.bold ? 700 : 400}">${esc(it.label)}</a>`).join(sep);
        return cell(b.align, '', `<div style="font-family:${s.fontFamily};font-size:${b.size ?? 14}px;line-height:1.8">${links}</div>`);
      }
      case 'shape': {
        const radius = b.shape === 'circle' || b.shape === 'pill' ? '999px' : b.shape === 'rounded' ? `${Math.round(b.size / 4)}px` : '0';
        const width = b.shape === 'pill' ? 'auto' : `${b.size}px`;
        const padX = b.shape === 'pill' ? `padding:0 ${Math.round(b.size / 2.4)}px;` : '';
        const inner = `<span style="display:inline-block;min-width:${width === 'auto' ? b.size : b.size}px;width:${width};height:${b.size}px;line-height:${b.size}px;${padX}border-radius:${radius};background:${attr(b.bg)};color:${attr(b.color)};font-family:${s.fontFamily};font-weight:800;font-size:${Math.round(b.size * 0.36)}px;text-align:center;white-space:nowrap">${esc(b.text)}</span>`;
        return cell(b.align, '', b.href ? `<a href="${attr(b.href)}" target="_blank" style="text-decoration:none">${inner}</a>` : inner);
      }
      case 'table': {
        const fs = b.size ?? 14;
        const th = b.headers.map((h, i) => `<th align="${b.colAlign[i] ?? 'left'}" class="gm-tcell" style="padding:10px 10px;background:${attr(b.headerBg)};color:${attr(b.headerColor)};font-family:${s.fontFamily};font-size:${fs - 2}px;line-height:1.3;font-weight:800;text-transform:uppercase;letter-spacing:.01em;overflow-wrap:break-word;hyphens:auto;text-align:${b.colAlign[i] ?? 'left'}">${esc(h)}</th>`).join('');
        const trs = b.rows.map((r, ri) => `<tr>${b.headers.map((_, i) => `<td align="${b.colAlign[i] ?? 'left'}" class="gm-tcell" style="padding:10px 10px;border-bottom:1px solid ${attr(b.border)};${b.stripe && ri % 2 === 1 ? `background:${attr(b.stripe)};` : ''}font-family:${s.fontFamily};font-size:${fs}px;line-height:1.35;color:${attr(s.textColor)};overflow-wrap:break-word;text-align:${b.colAlign[i] ?? 'left'}">${esc(r[i] ?? '')}</td>`).join('')}</tr>`).join('');
        const span = Math.max(1, b.headers.length - 1);
        const tot = b.totals.map((x, i) => `<tr><td colspan="${span}" align="right" style="padding:10px 12px;${b.totalBg ? `background:${attr(b.totalBg)};` : ''}font-family:${s.fontFamily};font-size:${fs}px;font-weight:${i === b.totals.length - 1 ? 800 : 600};color:${attr(s.textColor)};text-align:right;text-transform:uppercase;overflow-wrap:break-word" class="gm-tcell">${esc(x.label)}</td><td align="right" style="padding:10px 12px;${b.totalBg ? `background:${attr(b.totalBg)};` : ''}font-family:${s.fontFamily};font-size:${fs + (i === b.totals.length - 1 ? 2 : 0)}px;font-weight:800;color:${attr(s.headingColor ?? s.textColor)};text-align:right" class="gm-tcell">${esc(x.value)}</td></tr>`).join('');
        return cell(undefined, '', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid ${attr(b.border)};table-layout:auto"><tr>${th}</tr>${trs}${tot}</table>`);
      }
      case 'products': {
        const inner = colWidth - pad * 2;
        return cell(undefined, '', grid(b.items, b.perRow, inner, 12, (it, w) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${attr(b.border)};border-radius:12px;border-collapse:separate;overflow:hidden;background:#ffffff"><tr><td>${img(it.image, it.name, w - 2, 0, it.url)}</td></tr><tr><td style="padding:14px 14px 16px;text-align:center;font-family:${s.fontFamily};color:${attr(s.textColor)}"><div style="font-size:16px;font-weight:800;margin:0 0 6px;line-height:1.3">${esc(it.name)}</div><div style="margin:0 0 12px">${it.oldPrice ? `<span style="font-size:13px;text-decoration:line-through;opacity:.55;margin-right:6px">${esc(it.oldPrice)}</span>` : ''}<span style="font-size:18px;font-weight:800;color:${attr(b.priceColor ?? b.buttonBg)}">${esc(it.price)}</span></div>${button(it.buttonLabel, it.url, b.buttonBg, b.buttonColor, 8, 14, true)}</td></tr></table>`));
      }
      case 'plans': {
        const inner = colWidth - pad * 2;
        return cell(undefined, '', grid(b.items, Math.min(3, b.items.length) || 1, inner, 12, (it) => {
          const hl = !!it.highlight;
          const feats = it.features.map((f) => `<tr><td width="22" valign="top" style="padding:3px 0;color:${attr(b.accent)};font-family:Arial,sans-serif;font-size:14px;font-weight:800">&#10003;</td><td style="padding:3px 0;font-family:${s.fontFamily};font-size:13.5px;color:${attr(s.textColor)};text-align:left">${esc(f)}</td></tr>`).join('');
          const label = (l: string) => `<div style="font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:${attr(b.accent)};margin:12px 0 3px">${esc(l)}</div>`;
          return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:${hl ? 2 : 1}px solid ${attr(hl ? b.accent : b.border)};border-radius:14px;background:#ffffff"><tr><td style="padding:20px 18px 22px;text-align:left;font-family:${s.fontFamily};color:${attr(s.textColor)}">${hl ? `<div style="display:inline-block;background:${attr(b.accent)};color:#ffffff;font-size:11px;font-weight:800;border-radius:99px;padding:3px 10px;margin-bottom:8px">★ Recomendado</div>` : ''}<div style="font-size:18px;font-weight:800">${esc(it.name)}</div><div style="margin:6px 0 2px"><span style="font-size:28px;font-weight:800;color:${attr(s.headingColor ?? s.textColor)}">${esc(it.price)}</span><span style="font-size:13px;opacity:.7">${esc(it.period)}</span></div>${label(b.audienceLabel)}<div style="font-size:13.5px;line-height:1.5">${esc(it.audience)}</div>${label(b.painLabel)}<div style="font-size:13.5px;line-height:1.5">${esc(it.pain)}</div>${label(b.featuresLabel)}<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${feats}</table><div style="height:14px;line-height:14px;font-size:0">&nbsp;</div>${hl ? button(it.buttonLabel, it.url, b.accent, '#ffffff', 8, 14, true) : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr><td align="center" style="border:2px solid ${attr(b.accent)};border-radius:8px"><a href="${attr(it.url)}" target="_blank" style="display:block;padding:11px 20px;font-size:14px;font-weight:800;color:${attr(b.accent)};text-decoration:none">${esc(it.buttonLabel)}</a></td></tr></table>`}</td></tr></table>`;
        }));
      }
      case 'survey': {
        const q = `<div style="font-family:${s.fontFamily};font-size:17px;font-weight:800;color:${attr(s.headingColor ?? s.textColor)};margin:0 0 12px;line-height:1.35">${esc(b.question)}</div>`;
        const link = (answer: string, content: string, style: string) => `<a href="${attr(surveyLink(b.target, b.question, answer))}" target="_blank" style="${style}">${content}</a>`;
        let body = '';
        if (b.mode === 'stars') {
          body = [1, 2, 3, 4, 5].map((n) => link(`${n} de 5 estrelas`, STAR.repeat(n), `display:inline-block;margin:3px;padding:8px 10px;border:1px solid ${attr(b.accent)};border-radius:8px;color:${attr(b.accent)};font-size:16px;line-height:1;text-decoration:none;font-family:Arial,sans-serif;letter-spacing:1px`)).join('');
        } else if (b.mode === 'nps') {
          body = Array.from({ length: 11 }, (_, n) => link(`${n}`, String(n), `display:inline-block;margin:2px;width:34px;height:34px;line-height:34px;border-radius:8px;background:${n <= 6 ? '#ffe3e3' : n <= 8 ? '#fff3bf' : '#d3f9d8'};color:#1d1838;font-family:Arial,sans-serif;font-size:14px;font-weight:800;text-decoration:none;text-align:center`)).join('')
            + `<div style="font-family:${s.fontFamily};font-size:12px;color:${attr(s.textColor)};opacity:.7;margin-top:6px">0 = ${esc(b.lowLabel ?? '')} · 10 = ${esc(b.highLabel ?? '')}</div>`;
        } else {
          body = b.options.map((o) => link(o, esc(o), `display:inline-block;margin:4px;padding:10px 18px;border-radius:99px;background:${attr(b.accent)};color:#ffffff;font-family:${s.fontFamily};font-size:14px;font-weight:700;text-decoration:none`)).join('');
        }
        return cell(b.align, '', `${q}<div>${body}</div>`);
      }
      case 'icons': {
        const inner = colWidth - pad * 2;
        const glyph = (it: Extract<Block, { type: 'icons' }>['items'][number]) => it.kind === 'icon' && it.dataUrl
          ? `<img src="${attr(it.dataUrl)}" alt="${attr(it.title)}" width="${b.size}" height="${b.size}" style="display:inline-block;width:${b.size}px;height:${b.size}px;border:0" />`
          : `<span style="display:inline-block;font-size:${Math.round(b.size * 0.9)}px;line-height:${b.size}px;height:${b.size}px">${esc(it.value)}</span>`;
        const title = (it: { title: string }) => it.title ? `<div style="font-family:${s.fontFamily};font-size:15px;font-weight:800;color:${attr(b.titleColor ?? s.headingColor ?? s.textColor)};margin:6px 0 4px">${esc(it.title)}</div>` : '';
        const text = (it: { text: string }) => it.text ? `<div style="font-family:${s.fontFamily};font-size:13.5px;line-height:1.5;color:${attr(s.textColor)}">${esc(it.text)}</div>` : '';
        if (b.layout === 'list') {
          return cell(undefined, '', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${b.items.map((it) => `<tr><td width="${b.size + 14}" valign="top" style="padding:6px 14px 6px 0">${glyph(it)}</td><td valign="top" style="padding:6px 0;text-align:left">${title(it)}${text(it)}</td></tr>`).join('')}</table>`);
        }
        return cell(b.align, '', grid(b.items, b.perRow, inner, 12, (it) => `<div style="text-align:${b.align}">${glyph(it)}${title(it)}${text(it)}</div>`));
      }
      case 'event':
        return cell(undefined, '', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:1px solid ${attr(b.accent)}33;border-radius:14px"><tr><td width="92" valign="top" style="background:${attr(b.accent)};border-radius:13px 0 0 13px;padding:16px 10px;text-align:center;font-family:${s.fontFamily};color:#ffffff"><div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em">${esc(b.time)}</div><div style="font-size:15px;font-weight:800;margin-top:4px;line-height:1.25">${esc(b.date)}</div></td><td valign="top" style="padding:16px 18px;font-family:${s.fontFamily};color:${attr(s.textColor)}"><div style="font-size:18px;font-weight:800;margin-bottom:4px">${esc(b.title)}</div><div style="font-size:14px;opacity:.8;margin-bottom:12px">📍 ${esc(b.place)}</div>${button(b.buttonLabel, b.buttonUrl, b.accent, '#ffffff', 8, 14)}</td></tr></table>`);
    }
  })();
  const mark = preview ? ` data-block="${b.id}"` : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${mark} style="${bg}"><tr>${inner}</tr></table>`;
}

function renderRow(r: Row, d: EmailDesign, preview: boolean): string {
  const width = d.settings.width;
  const inner = width - r.padding * 2;
  const bg = r.background ? `background:${attr(r.background)};` : '';
  const mark = preview ? ` data-row="${r.id}"` : '';
  if (r.cells.length === 1) {
    const cells = r.cells[0].map((b) => renderBlock(b, inner, d, preview)).join('');
    return `<tr${mark}><td class="row-pad" style="padding:${r.padding}px;${bg}">${cells || (preview ? emptyCell(r.id, 0) : '')}</td></tr>`;
  }
  const cols = r.cells.map((cell, i) => {
    const pct = r.ratios[i] ?? 100 / r.cells.length;
    const w = inner * (pct / 100);
    const blocks = cell.map((b) => renderBlock(b, w, d, preview)).join('') || (preview ? emptyCell(r.id, i) : '&nbsp;');
    return `<!--[if mso]><td width="${Math.round(w)}" valign="top"><![endif]--><div class="col" style="display:inline-block;vertical-align:top;width:100%;max-width:${Math.floor(w)}px"${preview ? ` data-col="${r.id}:${i}"` : ''}>${blocks}</div><!--[if mso]></td><![endif]-->`;
  }).join('');
  return `<tr${mark}><td class="row-pad" style="padding:${r.padding}px;${bg}font-size:0;text-align:left"><!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><![endif]-->${cols}<!--[if mso]></tr></table><![endif]--></td></tr>`;
}

function emptyCell(rowId: string, i: number) {
  return `<div data-empty="${rowId}:${i}" style="border:2px dashed #c9c1ef;border-radius:8px;padding:22px 8px;text-align:center;font:600 13px Arial,sans-serif;color:#7a70a8">+ Arraste um bloco aqui</div>`;
}

/** HTML completo do e-mail. */
export function renderEmail(design: EmailDesign, opts: RenderOptions = {}): string {
  const s = design.settings;
  const preview = !!opts.forPreview;
  const rows = design.rows.map((r) => renderRow(r, design, preview)).join('');
  const pre = s.preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${attr(s.background)};opacity:0">${esc(s.preheader)}${'&nbsp;&zwnj;'.repeat(40)}</div>` : '';
  const html = `<!doctype html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title></title>
__FONTS__
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}
img{-ms-interpolation-mode:bicubic}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
@media only screen and (max-width:${s.width + 20}px){
  .container{width:100%!important;max-width:100%!important}
  .col{display:block!important;max-width:100%!important;width:100%!important}
  .row-pad{padding-left:12px!important;padding-right:12px!important}
  .gm-tcell{padding:8px 5px!important;font-size:12.5px!important;letter-spacing:0!important}
}
${opts.mobile ? '.container{width:100%!important;max-width:100%!important}.col{display:block!important;max-width:100%!important;width:100%!important}.gm-tcell{padding:8px 5px!important;font-size:12.5px!important;letter-spacing:0!important}' : ''}
${preview ? '[data-block]{cursor:pointer}' : ''}
</style>
</head>
<body style="margin:0;padding:0;background:${attr(s.background)}">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${attr(s.background)}">
<tr><td align="center" style="padding:24px 8px">
<!--[if mso]><table role="presentation" width="${s.width}" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" class="container" width="${s.width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${s.width}px;background:${attr(s.contentBackground)};border-radius:${s.radius ?? 12}px;overflow:hidden">
${rows || (preview ? `<tr><td style="padding:60px 20px;text-align:center;font:600 14px Arial,sans-serif;color:#7a70a8">Arraste blocos da paleta para começar</td></tr>` : '')}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
  return applyMerge(html.replace('__FONTS__', googleFontsLink(fontsUsedIn(rows))), opts.mergeData);
}

/** Texto simples equivalente (alternativa text/plain). */
export function designToText(design: EmailDesign): string {
  const strip = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, '$2 ($1)').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
  const out: string[] = [];
  for (const r of design.rows) for (const cell of r.cells) for (const b of cell) {
    switch (b.type) {
      case 'heading': out.push(b.text.toUpperCase()); break;
      case 'text': out.push(strip(b.html)); break;
      case 'button': out.push(`${b.label}: ${b.url}`); break;
      case 'hero': out.push(b.title.toUpperCase(), b.text, `${b.buttonLabel}: ${b.buttonUrl}`); break;
      case 'card': out.push(b.title, b.text, b.price ?? '', `${b.buttonLabel}: ${b.buttonUrl}`); break;
      case 'quote': out.push(`${b.text} — ${b.author}`); break;
      case 'event': out.push(`${b.title} · ${b.date} ${b.time} · ${b.place}`, `${b.buttonLabel}: ${b.buttonUrl}`); break;
      case 'video': out.push(`${b.alt}: ${b.url}`); break;
      case 'html': out.push(strip(b.html)); break;
      case 'footer': out.push('—', b.company, b.address, b.reason, `${b.unsubscribeLabel}: {{unsubscribe}}`); break;
      case 'divider': out.push('———'); break;
      case 'social': out.push(b.networks.map((n) => `${SOCIAL[n.network].label}: ${n.url}`).join(' · ')); break;
      case 'menu': out.push(b.items.map((i) => `${i.label}: ${i.url}`).join(' · ')); break;
      case 'shape': out.push(b.text); break;
      case 'table': out.push([b.headers.join(' | '), ...b.rows.map((r) => r.join(' | ')), ...b.totals.map((x) => `${x.label}: ${x.value}`)].join('\n')); break;
      case 'products': out.push(b.items.map((i) => `${i.name} — ${i.price}: ${i.url}`).join('\n')); break;
      case 'plans': out.push(b.items.map((i) => `${i.name} — ${i.price}${i.period}\n${b.audienceLabel}: ${i.audience}\n${b.painLabel}: ${i.pain}\n${i.features.map((f) => `✓ ${f}`).join('\n')}\n${i.buttonLabel}: ${i.url}`).join('\n\n')); break;
      case 'survey': out.push(b.question, (b.mode === 'stars' ? [1, 2, 3, 4, 5].map((n) => `${n}★`) : b.mode === 'nps' ? Array.from({ length: 11 }, (_, n) => String(n)) : b.options).map((o) => `${o}: ${surveyLink(b.target, b.question, o)}`).join('\n')); break;
      case 'icons': out.push(b.items.map((i) => `${i.kind === 'emoji' ? `${i.value} ` : ''}${i.title}${i.text ? ` — ${i.text}` : ''}`).join('\n')); break;
      default: break;
    }
  }
  return out.filter((x) => x !== '').join('\n\n');
}

/** Envolve HTML já pronto (ex.: gerado pela IA) num design de uma linha. */
export function designFromHtml(html: string): EmailDesign {
  return {
    version: 1,
    settings: { width: 600, background: '#f3f1fb', contentBackground: '#ffffff', fontFamily: "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif", textColor: '#2b2640', linkColor: '#5e3feb', preheader: '' },
    rows: [{ id: Math.random().toString(36).slice(2, 10), columns: 1, ratios: [100], padding: 24, cells: [[{ id: Math.random().toString(36).slice(2, 10), type: 'html', html }]] }],
  };
}

/** HTML de um único bloco (usado pelo canvas do construtor). */
export function renderBlockHtml(block: Block, colWidth: number, design: EmailDesign): string {
  return renderBlock(block, colWidth, design, false);
}
