// Exporta o mapa atual como SVG ou PNG (com as cores do tema já resolvidas).
import { canvasControls } from './Canvas';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function buildSvg(): { svg: string; w: number; h: number } | null {
  const src = canvasControls.svg();
  const pal = canvasControls.palette();
  const nodes = canvasControls.simNodes();
  if (!src || !pal) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of nodes) {
    const r = n.kind === 'topic' ? (n.w ?? 80) / 2 : n.r + 40;
    x0 = Math.min(x0, (n.x ?? 0) - r); y0 = Math.min(y0, (n.y ?? 0) - r);
    x1 = Math.max(x1, (n.x ?? 0) + r); y1 = Math.max(y1, (n.y ?? 0) + r + 40);
  }
  if (!nodes.length) { x0 = -200; y0 = -150; x1 = 200; y1 = 150; }
  const pad = 40;
  const w = Math.ceil(x1 - x0 + pad * 2), h = Math.ceil(y1 - y0 + pad * 2);
  const clone = src.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
  clone.querySelectorAll('.nm-box, .nm-preview, .nm-handle').forEach((el) => el.remove());
  const bg = clone.querySelector('.nm-bg');
  bg?.setAttribute('fill', pal.bg);
  const vp = clone.querySelector('.nm-edges')?.parentElement;
  vp?.setAttribute('transform', `translate(${-x0 + pad},${-y0 + pad})`);
  clone.querySelectorAll('.is-dim').forEach((el) => el.classList.remove('is-dim'));
  return { svg: new XMLSerializer().serializeToString(clone), w, h };
}

export async function exportMap(format: 'svg' | 'png', name: string) {
  const out = buildSvg();
  if (!out) return;
  const file = name.replace(/[^\p{L}\p{N}_-]+/gu, '-').toLowerCase() || 'neuro-mails';
  if (format === 'svg') { download(new Blob([out.svg], { type: 'image/svg+xml' }), `${file}.svg`); return; }
  const img = new Image();
  const url = URL.createObjectURL(new Blob([out.svg], { type: 'image/svg+xml' }));
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('svg')); img.src = url; });
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = out.w * scale; canvas.height = out.h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  canvas.toBlob((b) => { if (b) download(b, `${file}.png`); }, 'image/png');
}
