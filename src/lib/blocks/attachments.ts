// Converte imagens data: do HTML em anexos inline (cid:), formato aceito por Gmail, Outlook e Apple Mail.
// SVG é rasterizado para PNG, pois a maioria dos clientes não exibe SVG.
import type { OutgoingAttachment } from '../types';

export interface InlineResult {
  html: string;
  attachments: OutgoingAttachment[];
}

async function rasterizeSvg(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 600;
      const h = img.naturalHeight || 300;
      const scale = Math.min(2, 2000 / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('canvas'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('svg'));
    img.src = dataUrl;
  });
}

function splitDataUrl(url: string): { mime: string; data: string } | null {
  const m = url.match(/^data:([^;,]+)(;charset=[^;,]+)?(;base64)?,(.*)$/s);
  if (!m) return null;
  const mime = m[1];
  const data = m[3] ? m[4] : btoa(unescape(decodeURIComponent(m[4])));
  return { mime, data };
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

/** Substitui cada src="data:..." por src="cid:..." e devolve os anexos. Imagens repetidas viram um único anexo. */
export async function inlineDataImages(html: string): Promise<InlineResult> {
  const attachments: OutgoingAttachment[] = [];
  const seen = new Map<string, string>();
  const urls = [...new Set([...html.matchAll(/src="(data:image\/[^"]+)"/g)].map((m) => m[1]))];
  let out = html;
  let n = 0;
  for (const original of urls) {
    let url = original.replace(/&amp;/g, '&');
    if (url.startsWith('data:image/svg')) {
      try { url = await rasterizeSvg(url); } catch { continue; }
    }
    const parts = splitDataUrl(url);
    if (!parts) continue;
    let cid = seen.get(original);
    if (!cid) {
      n += 1;
      cid = `img${n}.${Date.now().toString(36)}@gcp-mail`;
      seen.set(original, cid);
      attachments.push({ filename: `imagem-${n}.${EXT[parts.mime] ?? 'png'}`, mime: parts.mime, data: parts.data, contentId: cid, inline: true });
    }
    out = out.split(`src="${original}"`).join(`src="cid:${cid}"`);
  }
  return { html: out, attachments };
}
