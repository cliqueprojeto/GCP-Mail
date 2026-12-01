import type JSZip from 'jszip';
export interface ContextFile { name: string; text: string; truncated: boolean }

const limit = 12_000;
export const CONTEXT_FILE_ACCEPT = '.txt,.md,.csv,.tsv,.json,.xml,.html,.htm,.log,.pdf,.docx';

export async function readContextFile(file: File): Promise<ContextFile> {
  if (file.size > 20 * 1024 * 1024) throw new Error('size');
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  let text = '';
  let truncated = false;
  if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), stopAtErrors: true });
    try {
      const doc = await task.promise;
      const maxPages = Math.min(doc.numPages, 35);
      for (let i = 1; i <= maxPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('') + '\n';
        page.cleanup();
        if (text.length > limit) break;
      }
      truncated = doc.numPages > maxPages;
    } finally { await task.destroy(); }
  } else if (extension === 'docx') {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const entry = zip.file('word/document.xml');
    if (!entry) throw new Error('format');
    // Leitura em fluxo para limitar a extração mesmo quando o DOCX tem alta compressão.
    const xml = await new Promise<string>((resolve, reject) => {
      let source = '';
      const helper = (entry as typeof entry & { internalStream: (type: 'string') => ReturnType<JSZip['generateInternalStream']> }).internalStream('string');
      helper.on('data', (chunk) => {
        source += chunk;
        if (source.length > 4_000_000) { helper.pause(); reject(new Error('size')); }
      }).on('error', reject).on('end', () => resolve(source)).resume();
    });
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    text = Array.from(doc.getElementsByTagNameNS(ns, 'p'), (p) => Array.from(p.getElementsByTagNameNS(ns, 't'), (node) => node.textContent ?? '').join('')).join('\n');
  } else if (['txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'log'].includes(extension) || file.type.startsWith('text/')) {
    text = await file.slice(0, 150_000).text();
    truncated = file.size > 150_000;
    if (extension === 'html' || extension === 'htm' || file.type === 'text/html') {
      const doc = new DOMParser().parseFromString(text, 'text/html');
      doc.querySelectorAll('script,style,template').forEach((node) => node.remove());
      text = doc.body.textContent ?? '';
    }
  } else throw new Error('format');
  if (!text.trim()) throw new Error('empty');
  return { name: file.name, text: text.trim().slice(0, limit), truncated: truncated || text.length > limit };
}

export function contextFilesText(files: ContextFile[]): string {
  return files.length ? JSON.stringify(files) : '';
}
