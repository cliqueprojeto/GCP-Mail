// Renderiza o design em HTML de e-mail: tabelas, estilos inline, compatível com Outlook,
// colunas empilhadas no celular, pré-cabeçalho oculto e variáveis de personalização.
import type { Align, Block, EmailDesign, Row, SocialNetwork } from './model';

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

function renderBlock(b: Block, colWidth: number, d: EmailDesign, preview: boolean): string {
  const s = d.settings;
  const pad = b.padding ?? 12;
  const bg = b.background ? `background:${attr(b.background)};` : '';
  const padStyle = b.type === 'hero' ? 'padding:0;' : `padding:${pad}px;`;
  const cell = (a: Align | undefined, extra: string, content: string) =>
    `<td${a ? ` align="${a}"` : ''} style="${padStyle}${a ? `text-align:${a};` : ''}${extra}">${content}</td>`;
  const inner = (() => {
    switch (b.type) {
      case 'heading': {
        const size = b.size ?? (b.level === 1 ? 30 : b.level === 2 ? 24 : 19);
        return cell(b.align, '', `<h${b.level} style="margin:0;font-family:${s.fontFamily};font-size:${size}px;line-height:1.25;font-weight:800;color:${attr(b.color ?? s.textColor)}">${esc(b.text)}</h${b.level}>`);
      }
      case 'text':
        return cell(b.align, '', `<div style="font-family:${s.fontFamily};font-size:${b.size ?? 15}px;line-height:${b.lineHeight ?? 1.6};color:${attr(b.color ?? s.textColor)}">${b.html.replace(/<a /g, `<a style="color:${attr(s.linkColor)};text-decoration:underline" `)}</div>`);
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
        const w = (colWidth - pad * 2) * (b.width / 100);
        return cell('center', '', `<a href="${attr(b.url)}" target="_blank" style="display:block;position:relative;text-decoration:none;max-width:${Math.round(w)}px">${img(b.thumbnail, b.alt, w, 10)}<span style="display:block;font-family:${s.fontFamily};font-size:14px;font-weight:700;color:${attr(s.linkColor)};padding-top:8px">▶ ${esc(b.alt)}</span></a>`);
      }
      case 'html':
        return cell(undefined, '', `${b.html}`);
      case 'footer': {
        const c = attr(b.color ?? '#8a84a3');
        return cell('center', `text-align:center;font-family:${s.fontFamily};font-size:${b.size ?? 12}px;line-height:1.6;color:${c}`, `<div style="font-weight:700">${esc(b.company)}</div><div>${esc(b.address)}</div><div style="margin-top:8px">${esc(b.reason)}</div><div style="margin-top:8px"><a href="{{unsubscribe}}" style="color:${c};text-decoration:underline">${esc(b.unsubscribeLabel)}</a></div>`);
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
  if (r.columns === 1) {
    const cells = r.cells[0].map((b) => renderBlock(b, inner, d, preview)).join('');
    return `<tr${mark}><td class="row-pad" style="padding:${r.padding}px;${bg}">${cells || (preview ? emptyCell(r.id, 0) : '')}</td></tr>`;
  }
  const cols = r.cells.map((cell, i) => {
    const pct = r.ratios[i] ?? 100 / r.columns;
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
}
${opts.mobile ? '.container{width:100%!important;max-width:100%!important}.col{display:block!important;max-width:100%!important;width:100%!important}' : ''}
${preview ? '[data-block]{cursor:pointer}' : ''}
</style>
</head>
<body style="margin:0;padding:0;background:${attr(s.background)}">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${attr(s.background)}">
<tr><td align="center" style="padding:24px 8px">
<!--[if mso]><table role="presentation" width="${s.width}" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" class="container" width="${s.width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${s.width}px;background:${attr(s.contentBackground)};border-radius:12px;overflow:hidden">
${rows || (preview ? `<tr><td style="padding:60px 20px;text-align:center;font:600 14px Arial,sans-serif;color:#7a70a8">Arraste blocos da paleta para começar</td></tr>` : '')}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
  return applyMerge(html, opts.mergeData);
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
