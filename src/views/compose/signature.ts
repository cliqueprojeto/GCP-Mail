import type { Editor } from '@tiptap/core';
import { api } from '../../lib/api';
import type { Signature } from '../../lib/types';
import { esc, sanitize } from '../../lib/emailHtml';

export async function loadSignatures(): Promise<Signature[]> {
  try { return await api.list<Signature>('signatures'); } catch { return []; }
}

export function signatureFor(list: Signature[], accountId?: string): Signature | undefined {
  return accountId ? list.find((s) => s.accountId === accountId && ((s.html ?? '').replace(/<[^>]+>/g, '').trim() || s.logoDataUrl)) : undefined;
}

/** HTML do bloco de assinatura editável (o mesmo usado no editor, na prévia e no e-mail enviado). */
export function signatureBlockHtml(sig: Signature): string {
  const w = sig.logoWidth ?? 144;
  const header = !!sig.logoDataUrl && sig.logoPlacement === 'header';
  const body = sanitize(sig.html ?? '').trim() || '<p></p>';
  const logo = sig.logoDataUrl && !header ? `<p></p><img src="${sig.logoDataUrl}" width="${w}" style="width:${w}px" alt="">` : '';
  const attrs = `data-sig-block="" data-account="${esc(sig.accountId)}"${header ? ` data-header-logo="${sig.logoDataUrl}" data-logo-width="${w}"` : ''}`;
  return `<div ${attrs}>${body}${logo}</div>`;
}

/** Insere ou substitui a assinatura: antes da citação (respostas) ou no fim. */
export function applySignature(editor: Editor, sig: Signature | undefined) {
  let sigPos: number | null = null;
  let sigSize = 0;
  let quotePos: number | null = null;
  editor.state.doc.forEach((node, offset) => {
    if ((node.type.name === 'signatureBlock' || node.type.name === 'signature') && sigPos === null) { sigPos = offset; sigSize = node.nodeSize; }
    if (node.type.name === 'quoted' && quotePos === null) quotePos = offset;
  });
  const chain = editor.chain();
  if (sigPos !== null) {
    if (sig) chain.insertContentAt({ from: sigPos, to: sigPos + sigSize }, signatureBlockHtml(sig), { updateSelection: false });
    else chain.deleteRange({ from: sigPos, to: sigPos + sigSize });
    chain.run();
    return;
  }
  if (!sig) return;
  const at = quotePos ?? editor.state.doc.content.size;
  chain.insertContentAt(at, signatureBlockHtml(sig), { updateSelection: false }).run();
}

/** Lê uma imagem e devolve PNG (preserva transparência e proporção) com largura máxima. */
export function imageToPng(file: File, maxWidth = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.naturalWidth);
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('canvas')); return; }
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** Imagem para o corpo do e-mail: mantém o formato, reduz fotos muito grandes. */
export function imageForEmail(file: File, maxWidth = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read'));
    reader.onload = () => {
      const src = String(reader.result);
      if (file.type === 'image/gif' || file.type === 'image/svg+xml') { resolve(src); return; }
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        if (img.naturalWidth <= maxWidth && file.size < 900_000) { resolve(src); return; }
        const scale = Math.min(1, maxWidth / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('read'));
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.readAsDataURL(file);
  });
}
