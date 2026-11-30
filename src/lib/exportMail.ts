// Imprimir e exportar e-mails (conversa inteira ou uma mensagem): impressão do sistema, PDF fiel à tela
// (com texto pesquisável), Word (.docx) editável e a mensagem original (.eml). Pensado para comprovação
// documental e prestação de contas: cada mensagem traz De, Para, Cc, Data, Assunto, anexos e Message-ID.
import DOMPurify from 'dompurify';
import { api, isTauri } from './api';
import type { MessageFull } from './types';
import { useApp } from '../store/app';
import { translate, locales } from '../i18n';

const tr = (k: string, v?: Record<string, string | number>) => translate(useApp.getState().lang, k, v);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PX_PER_MM = 794 / 210; // A4 a 96 dpi

export interface ExportOptions {
  /** Título do documento (assunto da conversa) */
  title: string;
  /** Rótulo da conta (aparece no cabeçalho do documento) */
  account?: string;
}

const fmtDate = (iso: string) => {
  try { return new Date(iso).toLocaleString(locales[useApp.getState().lang], { dateStyle: 'full', timeStyle: 'medium' }); } catch { return iso; }
};
const fmtSize = (n?: number) => (!n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const who = (a?: { name?: string; email: string }) => (a ? (a.name ? `${a.name} <${a.email}>` : a.email) : '');
const list = (l?: { name?: string; email: string }[]) => (l ?? []).map(who).join(', ');

/** Nome de arquivo seguro: "E-mail - Assunto - 2026-11-29". */
export function exportFileName(title: string, ext: string) {
  const clean = (title || tr('mail.noSubject')).replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
  return `${clean} - ${new Date().toISOString().slice(0, 10)}.${ext}`;
}

/** Limita o CSS próprio de cada e-mail ao seu bloco, para não desmontar o documento. */
function scopeCss(css: string, scope: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    if (head.startsWith('@media') || head.startsWith('@supports')) {
      let depth = 1, j = open + 1;
      while (j < css.length && depth) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
      out.push(`${head}{${scopeCss(css.slice(open + 1, j - 1), scope)}}`);
      i = j;
      continue;
    }
    const close = css.indexOf('}', open);
    if (close < 0) break;
    const body = css.slice(open + 1, close);
    if (head.startsWith('@')) { if (/^@font-face/i.test(head)) out.push(`${head}{${body}}`); i = close + 1; continue; }
    const sel = head.split(',').map((x) => x.trim()).filter(Boolean)
      .map((x) => (/^(html|body|:root)\b/i.test(x) ? x.replace(/^(html|body|:root)\b/i, scope) : `${scope} ${x}`)).join(',');
    if (sel) out.push(`${sel}{${body}}`);
    i = close + 1;
  }
  return out.join('\n');
}

/** Imagens remotas viram data: URLs (aparecem no PDF/Word mesmo sem internet). */
async function inlineRemoteImages(root: ParentNode) {
  if (!isTauri) return;
  const imgs = [...root.querySelectorAll<HTMLImageElement>('img')].filter((i) => /^https?:/i.test(i.getAttribute('src') ?? ''));
  const cache = new Map<string, Promise<string | null>>();
  await Promise.all(imgs.slice(0, 120).map(async (img) => {
    const src = img.getAttribute('src')!;
    if (!cache.has(src)) cache.set(src, api.imageDataUrl(src).catch(() => null));
    const data = await cache.get(src)!;
    if (data) img.setAttribute('src', data); else img.removeAttribute('src');
  }));
}

/** Corpo de uma mensagem, limpo e com o CSS restrito ao bloco `#scope`. */
async function bodyHtml(m: MessageFull, scope: string, forWord = false): Promise<string> {
  const raw = m.html && m.html.trim() ? m.html : `<div style="white-space:pre-wrap">${esc(m.text ?? m.snippet ?? '')}</div>`;
  const clean = DOMPurify.sanitize(raw, { WHOLE_DOCUMENT: true, ADD_TAGS: ['style'], FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta', 'base'] }) as unknown as string;
  const doc = new DOMParser().parseFromString(clean, 'text/html');
  const styles = forWord ? '' : [...doc.querySelectorAll('style')].map((s) => scopeCss(s.textContent ?? '', scope)).join('\n');
  doc.querySelectorAll('style').forEach((s) => s.remove());
  doc.querySelectorAll('a[href]').forEach((a) => a.setAttribute('target', '_blank'));
  await inlineRemoteImages(doc);
  return (styles ? `<style>${styles}</style>` : '') + doc.body.innerHTML;
}

const DOC_CSS = `
@page { size: A4; margin: 14mm 12mm 16mm; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #ffffff; color: #1d1b26; font: 13.5px/1.55 Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { padding: 28px 34px 30px; }
.doc-head { display: flex; align-items: center; gap: 14px; padding: 0 0 14px; margin: 0 0 18px; border-bottom: 2px solid #5e3feb; }
.doc-mark { width: 40px; height: 40px; border-radius: 11px; background: linear-gradient(135deg, #7c62f5, #4c2fd9); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 15px; flex: none; }
.doc-head h1 { margin: 0; font-size: 19px; line-height: 1.3; color: #14112a; }
.doc-head p { margin: 3px 0 0; color: #5b5675; font-size: 12px; }
.msg { margin: 0 0 22px; border: 1px solid #e3dff3; border-radius: 12px; overflow: hidden; break-inside: auto; }
.meta { width: 100%; border-collapse: collapse; background: #f7f5ff; font-size: 12.5px; break-inside: avoid; }
.meta th { width: 92px; text-align: left; vertical-align: top; padding: 5px 10px 5px 14px; color: #5b5675; font-weight: 700; white-space: nowrap; }
.meta td { padding: 5px 14px 5px 0; color: #1d1b26; word-break: break-word; }
.meta tr:first-child th, .meta tr:first-child td { padding-top: 11px; }
.meta tr:last-child th, .meta tr:last-child td { padding-bottom: 11px; }
.meta .subj td { font-weight: 700; }
.atts { padding: 8px 14px; border-top: 1px solid #e3dff3; background: #fbfaff; font-size: 12px; color: #3d3856; }
.atts b { color: #1d1b26; }
.atts span { display: inline-block; margin: 3px 8px 0 0; padding: 2px 8px; border: 1px solid #ddd7f3; border-radius: 99px; background: #fff; }
.body { padding: 16px 18px; border-top: 1px solid #e3dff3; overflow-wrap: anywhere; }
.body img { max-width: 100%; height: auto; }
.body table { max-width: 100%; }
.body blockquote { margin: 8px 0; padding: 2px 0 2px 12px; border-left: 3px solid #d8d3f5; color: #555; }
.body pre { white-space: pre-wrap; }
.msg-id { padding: 6px 14px 8px; border-top: 1px dashed #e3dff3; color: #8a85a3; font-size: 10.5px; word-break: break-all; }
.doc-foot { margin-top: 10px; padding-top: 10px; border-top: 1px solid #e3dff3; color: #8a85a3; font-size: 10.5px; text-align: center; }
`;

/** Documento HTML completo (impressão e PDF). */
export async function buildExportHtml(msgs: MessageFull[], o: ExportOptions): Promise<string> {
  const now = new Date().toLocaleString(locales[useApp.getState().lang], { dateStyle: 'long', timeStyle: 'short' });
  const parts: string[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const id = `m${i}`;
    const atts = m.attachments ?? [];
    const msgId = m.headers?.['Message-ID'] ?? m.headers?.['Message-Id'] ?? '';
    parts.push(`<section class="msg" id="${id}">
<table class="meta">
<tr><th>${esc(tr('exp.from'))}</th><td>${esc(who(m.from))}</td></tr>
${m.to?.length ? `<tr><th>${esc(tr('exp.to'))}</th><td>${esc(list(m.to))}</td></tr>` : ''}
${m.cc?.length ? `<tr><th>${esc(tr('exp.cc'))}</th><td>${esc(list(m.cc))}</td></tr>` : ''}
<tr><th>${esc(tr('exp.date'))}</th><td>${esc(fmtDate(m.date))}</td></tr>
<tr class="subj"><th>${esc(tr('exp.subject'))}</th><td>${esc(m.subject || tr('mail.noSubject'))}</td></tr>
</table>
${atts.length ? `<div class="atts"><b>${esc(tr('mail.attachments', { n: atts.length }))}:</b><br>${atts.map((a) => `<span>📎 ${esc(a.filename)}${a.size ? ` · ${fmtSize(a.size)}` : ''}</span>`).join('')}</div>` : ''}
<div class="body">${await bodyHtml(m, `#${id} .body`)}</div>
${msgId ? `<div class="msg-id">Message-ID: ${esc(msgId)}</div>` : ''}
</section>`);
  }
  const sub = [msgs.length > 1 ? tr('exp.nMessages', { n: msgs.length }) : tr('exp.oneMessage'), o.account, tr('exp.exportedAt', { d: now })].filter(Boolean).join(' · ');
  return `<!doctype html><html lang="${useApp.getState().lang === 'pt' ? 'pt-BR' : useApp.getState().lang}"><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>${DOC_CSS}</style></head>
<body><header class="doc-head"><div class="doc-mark">GCP</div><div><h1>${esc(o.title || tr('mail.noSubject'))}</h1><p>${esc(sub)}</p></div></header>
${parts.join('\n')}
<div class="doc-foot">${esc(tr('exp.footer', { d: now }))}</div></body></html>`;
}

/** Monta o documento num iframe invisível (largura de uma folha A4) e espera as imagens carregarem. */
async function mountFrame(html: string): Promise<HTMLIFrameElement> {
  const f = document.createElement('iframe');
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;opacity:0;pointer-events:none';
  document.body.appendChild(f);
  await new Promise<void>((res) => { f.onload = () => res(); f.srcdoc = html; });
  const d = f.contentDocument!;
  await Promise.all([...d.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 6000); }))));
  await (d.fonts?.ready ?? Promise.resolve());
  f.style.height = `${Math.ceil(d.documentElement.scrollHeight) + 2}px`;
  await new Promise((r) => setTimeout(r, 60));
  return f;
}

const isMobile = () => /android|iphone|ipad/i.test(navigator.userAgent);
const b64ToBytes = (b64: string) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

async function saveFile(name: string, base64: string, mime: string, filterName: string, ext: string) {
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: name, filters: [{ name: filterName, extensions: [ext] }] });
    if (!path) return false;
    // Android: o diálogo devolve um endereço content:// — só o plugin de arquivos sabe gravar nele
    if (isMobile() || !/^([a-z]:[\\/]|\/)/i.test(path)) {
      const { writeFile } = await import('@tauri-apps/plugin-fs');
      await writeFile(path, b64ToBytes(base64));
    } else await api.writeBase64File(path, base64);
    return true;
  }
  const url = URL.createObjectURL(new Blob([b64ToBytes(base64)], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

const blobToBase64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onerror = () => rej(r.error); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.readAsDataURL(b); });

/** Impressão do sistema (idêntica à tela; o diálogo também permite "Salvar como PDF"). */
export async function printMessages(msgs: MessageFull[], o: ExportOptions) {
  const f = await mountFrame(await buildExportHtml(msgs, o));
  const w = f.contentWindow!;
  const done = () => setTimeout(() => f.remove(), 1000);
  w.addEventListener('afterprint', done);
  w.focus();
  w.print();
  setTimeout(done, 60_000);
}

/** PDF A4 fiel à tela: páginas em alta resolução + camada de texto invisível (busca e cópia). */
export async function exportPdf(msgs: MessageFull[], o: ExportOptions) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);
  const f = await mountFrame(await buildExportHtml(msgs, o));
  try {
    const d = f.contentDocument!;
    const root = d.documentElement;
    const totalH = root.scrollHeight;
    // celular: resolução um pouco menor e uma imagem por página (o Android limita o tamanho de cada imagem)
    const scale = isMobile() ? 1.6 : 2;

    // quebras de página nas bordas de blocos (não corta linhas de texto ao meio)
    const marginTop = 10 * PX_PER_MM, marginBottom = 14 * PX_PER_MM;
    const pageH = 1123 - marginTop - marginBottom;
    const cand = new Set<number>([totalH]);
    d.querySelectorAll('p, li, tr, h1, h2, h3, h4, h5, h6, img, section, table, .meta, .atts, .msg-id, blockquote, br, hr, div').forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.height > 0) { cand.add(Math.round(r.bottom)); cand.add(Math.round(r.top)); }
    });
    const sorted = [...cand].sort((a, b) => a - b);
    const breaks: [number, number][] = [];
    for (let y = 0; y < totalH - 1;) {
      const limit = y + pageH;
      let end = totalH <= limit ? totalH : 0;
      if (!end) { for (const c of sorted) { if (c > y + pageH * 0.55 && c <= limit) end = c; } }
      if (!end) end = limit;
      breaks.push([y, end]);
      y = end;
    }

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    pdf.setProperties({ title: o.title, subject: o.title, author: o.account ?? '', creator: 'GCP-Mail · Gestão Cultural Pro', keywords: 'e-mail, comprovação' });
    const now = new Date().toLocaleString(locales[useApp.getState().lang], { dateStyle: 'short', timeStyle: 'short' });

    // texto para a camada invisível (por nó de texto, com a posição na página)
    const texts: { y: number; x: number; h: number; s: string }[] = [];
    const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const s = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!s) continue;
      const range = d.createRange(); range.selectNodeContents(n);
      const r = range.getClientRects()[0];
      if (!r) continue;
      const fs = parseFloat(d.defaultView!.getComputedStyle(n.parentElement!).fontSize) || 13;
      texts.push({ y: r.top, x: r.left, h: fs, s });
    }

    for (let i = 0; i < breaks.length; i++) {
      const [y0, y1] = breaks[i];
      if (i > 0) pdf.addPage();
      const slice = await html2canvas(root, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false, x: 0, y: y0, width: 794, height: Math.max(1, y1 - y0), windowWidth: 794, windowHeight: totalH, scrollX: 0, scrollY: 0 });
      const hMm = (y1 - y0) / PX_PER_MM;
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 10, 210, hMm, undefined, 'FAST');
      // camada de texto invisível
      pdf.setTextColor(0, 0, 0);
      for (const tx of texts) {
        if (tx.y < y0 || tx.y >= y1) continue;
        pdf.setFontSize(tx.h * 0.75);
        try { pdf.text(tx.s, tx.x / PX_PER_MM, 10 + (tx.y - y0 + tx.h * 0.85) / PX_PER_MM, { renderingMode: 'invisible', baseline: 'alphabetic' }); } catch { /* caractere fora da fonte */ }
      }
      // rodapé
      pdf.setFontSize(8); pdf.setTextColor(130, 125, 150);
      pdf.text(`GCP-Mail · ${(o.title || '').slice(0, 70)}`, 12, 290);
      pdf.text(`${tr('exp.page', { i: i + 1, n: breaks.length })} · ${now}`, 198, 290, { align: 'right' });
    }
    const b64 = pdf.output('datauristring').split(',')[1] ?? '';
    return await saveFile(exportFileName(o.title, 'pdf'), b64, 'application/pdf', 'PDF', 'pdf');
  } finally { f.remove(); }
}

/** Word (.docx) editável: cabeçalhos de cada mensagem em tabela e o corpo formatado. */
export async function exportDocx(msgs: MessageFull[], o: ExportOptions) {
  // a biblioteca espera o objeto `global` do Node
  (globalThis as unknown as { global?: unknown }).global ??= globalThis;
  const { default: HTMLtoDOCX } = await import('@turbodocx/html-to-docx');
  const now = new Date().toLocaleString(locales[useApp.getState().lang], { dateStyle: 'long', timeStyle: 'short' });
  const row = (k: string, v: string, bold = false) => `<tr><td width="130" style="width:130px;padding:3px 8px;background-color:#f3f0ff;color:#5b5675;font-weight:bold;vertical-align:top">${esc(k)}</td><td width="510" style="width:510px;padding:3px 8px;${bold ? 'font-weight:bold;' : ''}">${esc(v)}</td></tr>`;
  const parts: string[] = [];
  parts.push(`<h1 style="color:#14112a;font-size:20pt">${esc(o.title || tr('mail.noSubject'))}</h1>`);
  parts.push(`<p style="color:#5b5675;font-size:9pt">${esc([msgs.length > 1 ? tr('exp.nMessages', { n: msgs.length }) : tr('exp.oneMessage'), o.account, tr('exp.exportedAt', { d: now })].filter(Boolean).join(' · '))}</p>`);
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const atts = m.attachments ?? [];
    const msgId = m.headers?.['Message-ID'] ?? m.headers?.['Message-Id'] ?? '';
    if (i > 0) parts.push('<hr />');
    parts.push(`<table width="100%" style="width:100%;border-collapse:collapse;border:1px solid #ddd7f3;font-size:10pt"><colgroup><col width="130" /><col width="510" /></colgroup>
${row(tr('exp.from'), who(m.from))}
${m.to?.length ? row(tr('exp.to'), list(m.to)) : ''}
${m.cc?.length ? row(tr('exp.cc'), list(m.cc)) : ''}
${row(tr('exp.date'), fmtDate(m.date))}
${row(tr('exp.subject'), m.subject || tr('mail.noSubject'), true)}
${atts.length ? row(tr('mail.attachments', { n: atts.length }), atts.map((a) => `${a.filename}${a.size ? ` (${fmtSize(a.size)})` : ''}`).join('; ')) : ''}
${msgId ? row('Message-ID', msgId) : ''}
</table>`);
    parts.push(`<div>${await bodyHtml(m, '', true)}</div>`);
  }
  parts.push(`<p style="color:#8a85a3;font-size:8pt;text-align:center">${esc(tr('exp.footer', { d: now }))}</p>`);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title)}</title></head><body>${parts.join('\n')}</body></html>`;
  const out = await HTMLtoDOCX(html, null, {
    title: o.title, subject: o.title, creator: 'GCP-Mail · Gestão Cultural Pro', lastModifiedBy: 'GCP-Mail',
    orientation: 'portrait', font: 'Arial', fontSize: 21, table: { row: { cantSplit: true } },
    margins: { top: 1000, right: 1000, bottom: 1000, left: 1000 }, footer: true, pageNumber: true,
  }, `<p style="text-align:center;color:#8a85a3;font-size:8pt">GCP-Mail · ${esc((o.title || '').slice(0, 80))}</p>`);
  const raw = out instanceof Blob ? out : new Blob([out as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const blob = await addTableGrids(raw);
  return saveFile(exportFileName(o.title, 'docx'), await blobToBase64(blob), blob.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word', 'docx');
}

/**
 * O gerador grava a largura certa de cada célula, mas a grade da tabela (w:tblGrid), que o LibreOffice e o
 * Google Docs usam para desenhar as colunas, sai com colunas iguais. Refaz a grade com as larguras da primeira linha.
 */
async function addTableGrids(docx: Blob): Promise<Blob> {
  try {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(docx);
    const file = zip.file('word/document.xml');
    if (!file) return docx;
    const xml = await file.async('string');
    const fixed = xml.replace(/<w:tbl>([\s\S]*?)<\/w:tbl>/g, (tbl, inner: string) => {
      const firstRow = inner.match(/<w:tr[ >][\s\S]*?<\/w:tr>/)?.[0] ?? '';
      const widths = [...firstRow.matchAll(/<w:tcW w:w="(\d+)"/g)].map((m) => m[1]);
      if (!widths.length) return tbl;
      const grid = `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
      return inner.includes('<w:tblGrid') ? tbl.replace(/<w:tblGrid>[\s\S]*?<\/w:tblGrid>/, grid) : tbl.replace(/(<\/w:tblPr>)/, `$1${grid}`);
    });
    zip.file('word/document.xml', fixed);
    return await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  } catch { return docx; }
}

/** Mensagem original (.eml) com todos os cabeçalhos. */
export async function saveEml(m: MessageFull) {
  if (!isTauri) { useApp.getState().toast(tr('set.backup.desktopOnly')); return false; }
  const { save } = await import('@tauri-apps/plugin-dialog');
  const path = await save({ defaultPath: exportFileName(m.subject, 'eml'), filters: [{ name: 'E-mail (.eml)', extensions: ['eml'] }] });
  if (!path) return false;
  if (isMobile() || !/^([a-z]:[\\/]|\/)/i.test(path)) {
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    await writeFile(path, b64ToBytes(await api.rawMessageBase64(m.id)));
  } else await api.saveEml(m.id, path);
  return true;
}

/** Executa uma exportação com aviso de progresso e de conclusão. */
export async function runExport(kind: 'print' | 'pdf' | 'docx' | 'eml', msgs: MessageFull[], o: ExportOptions) {
  const toast = useApp.getState().toast;
  try {
    if (kind === 'print') {
      // celular: o WebView não imprime; gera o PDF no lugar
      if (/android|iphone|ipad/i.test(navigator.userAgent)) { toast(tr('exp.printMobile')); kind = 'pdf'; }
      else { await printMessages(msgs, o); return; }
    }
    if (kind !== 'eml') toast(tr(kind === 'pdf' ? 'exp.makingPdf' : 'exp.makingDocx'));
    const ok = kind === 'pdf' ? await exportPdf(msgs, o) : kind === 'docx' ? await exportDocx(msgs, o) : await saveEml(msgs[0]);
    if (ok) toast(tr(kind === 'pdf' ? 'exp.savedPdf' : kind === 'docx' ? 'exp.savedDocx' : 'exp.savedEml'), 'success');
  } catch (e) {
    toast(tr('common.error', { e: String(e instanceof Error ? e.message : e) }), 'error');
  }
}
