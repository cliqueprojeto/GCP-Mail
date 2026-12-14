// Prévia de anexos: imagens (zoom), PDF (pdf.js, funciona em qualquer webview), texto/código/CSV,
// HTML isolado, áudio e vídeo. Outros tipos mostram ícone e botão Salvar.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Download, File as FileIcon, FileText, Maximize, Minus, Plus, Scan } from 'lucide-react';
import '../i18n/editor';
import { useT } from '../i18n';
import { Button, IconButton, Modal, Spinner } from './index';
import './file-preview.css';

export interface PreviewItem {
  name: string;
  mime: string;
  size?: number;
}

export interface FilePreviewProps {
  name: string;
  mime: string;
  dataBase64?: string;
  url?: string;
  loading?: boolean;
  onClose: () => void;
  /** Ação de salvar personalizada (ex.: diálogo nativo). Sem ela, usa download do navegador. */
  onSave?: () => void;
  /** Lista de anexos para navegar sem fechar o modal (estilo Gmail). */
  items?: PreviewItem[];
  currentIndex?: number;
  onNavigate?: (index: number) => void;
  extraFooter?: ReactNode;
}

type Kind = 'image' | 'pdf' | 'text' | 'csv' | 'html' | 'audio' | 'video' | 'other';

const TEXT_EXT = /\.(txt|md|markdown|json|xml|ya?ml|log|ini|conf|cfg|toml|js|mjs|ts|tsx|jsx|css|scss|py|rs|go|java|c|cpp|h|sh|sql|ics|vcf|eml|srt)$/i;
const MAX_TEXT = 1024 * 1024;

export function previewKind(name: string, mime: string): Kind {
  const m = mime.toLowerCase();
  if (m.startsWith('image/') && !m.includes('tiff')) return 'image';
  if (m === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf';
  if (m === 'text/csv' || /\.csv$/i.test(name)) return 'csv';
  if (m === 'text/html' || /\.html?$/i.test(name)) return 'html';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('text/') || /json|xml|javascript|yaml|calendar|vcard/.test(m) || TEXT_EXT.test(name)) return 'text';
  return 'other';
}

/** Indica se há prévia útil para o tipo (para mostrar o botão "Visualizar"). */
export function canPreview(name: string, mime: string) {
  return previewKind(name, mime) !== 'other';
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function parseCsv(text: string, maxRows = 500): string[][] {
  const sep = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function PdfView({ bytes }: { bytes: Uint8Array }) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ pages: number; shown: number } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setState(null);
    setError(false);
    if (host.current) host.current.innerHTML = '';
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
        const shown = Math.min(doc.numPages, 30);
        if (cancelled) return;
        setState({ pages: doc.numPages, shown });
        const width = Math.min(900, (host.current?.clientWidth ?? 800) - 24);
        for (let i = 1; i <= shown && !cancelled; i++) {
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const scale = (width / base.width) * (window.devicePixelRatio || 1);
          const vp = page.getViewport({ scale });
          const cssScale = width / base.width;
          const cssVp = page.getViewport({ scale: cssScale });
          // página = imagem + camada de texto invisível por cima: dá para selecionar, copiar e colar sem baixar
          const box = document.createElement('div');
          box.className = 'fp-pdf-page';
          box.style.width = `${cssVp.width}px`;
          box.style.height = `${cssVp.height}px`;
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.width = `${cssVp.width}px`;
          canvas.style.height = `${cssVp.height}px`;
          const layer = document.createElement('div');
          layer.className = 'textLayer';
          layer.style.setProperty('--total-scale-factor', String(cssScale));
          layer.style.setProperty('--scale-factor', String(cssScale));
          box.append(canvas, layer);
          host.current?.appendChild(box);
          await page.render({ canvas, viewport: vp }).promise;
          if (cancelled) break;
          try { await new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: layer, viewport: cssVp }).render(); } catch { /* PDF só com imagens */ }
        }
      } catch { if (!cancelled) setError(true); }
    })();
    return () => { cancelled = true; if (host.current) host.current.innerHTML = ''; };
  }, [bytes]);
  if (error) return <div className="fp-empty"><FileText size={34} /><p>{t('fp.error')}</p></div>;
  return (
    <div className="fp-pdf">
      {!state && <div className="fp-loading"><Spinner /> {t('fp.loading')}</div>}
      {state && <div className="fp-meta">{t('fp.pages', { n: state.pages })}{state.pages > state.shown ? ` · ${t('fp.morePages', { n: state.shown })}` : ''}</div>}
      <div ref={host} className="fp-pdf-pages" />
    </div>
  );
}

function ImageView({ src, name }: { src: string; name: string }) {
  const t = useT();
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  useEffect(() => { setZoom('fit'); }, [src]);
  const z = zoom === 'fit' ? 1 : zoom;
  return (
    <div className="fp-image">
      <div className="fp-image-tools">
        <IconButton size="sm" label={t('fp.zoomOut')} icon={<Minus size={15} />} onClick={() => setZoom(Math.max(0.1, +(z - 0.25).toFixed(2)))} />
        <span className="fp-zoom">{zoom === 'fit' ? t('fp.fit') : `${Math.round(z * 100)}%`}</span>
        <IconButton size="sm" label={t('fp.zoomIn')} icon={<Plus size={15} />} onClick={() => setZoom(Math.min(8, +(z + 0.25).toFixed(2)))} />
        <IconButton size="sm" label={t('fp.fit')} icon={<Scan size={15} />} onClick={() => setZoom('fit')} />
        <IconButton size="sm" label={t('fp.actual')} icon={<Maximize size={15} />} onClick={() => setZoom(1)} />
      </div>
      <div className={`fp-image-stage ${zoom === 'fit' ? 'is-fit' : ''}`} onWheel={(e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(Math.max(0.1, Math.min(8, +(z * (e.deltaY < 0 ? 1.15 : 0.87)).toFixed(2)))); } }}>
        <img src={src} alt={name} style={zoom === 'fit' ? undefined : { width: 'auto', maxWidth: 'none', transform: `scale(${z})`, transformOrigin: 'top left' }} draggable={false} />
      </div>
    </div>
  );
}

export function FilePreview({ name, mime, dataBase64, url, loading, onClose, onSave, items, currentIndex, onNavigate, extraFooter }: FilePreviewProps) {
  const t = useT();
  const kind = previewKind(name, mime);
  const bytes = useMemo(() => (dataBase64 ? b64ToBytes(dataBase64) : null), [dataBase64]);
  const [remote, setRemote] = useState<Uint8Array | null>(null);
  const data = bytes ?? remote;
  const blobUrl = useMemo(() => (data ? URL.createObjectURL(new Blob([data.slice()], { type: mime || 'application/octet-stream' })) : url ?? ''), [data, url, mime]);
  useEffect(() => () => { if (data && blobUrl.startsWith('blob:')) URL.revokeObjectURL(blobUrl); }, [blobUrl, data]);
  // PDF/texto a partir de URL: baixa os bytes (somente quando necessário)
  useEffect(() => {
    setRemote(null);
    if (bytes || !url || !['pdf', 'text', 'csv', 'html'].includes(kind)) return;
    let alive = true;
    void fetch(url).then((r) => r.arrayBuffer()).then((b) => alive && setRemote(new Uint8Array(b))).catch(() => {});
    return () => { alive = false; };
  }, [bytes, url, kind]);

  const multi = Boolean(items && items.length > 1 && currentIndex !== undefined && onNavigate);
  const total = items?.length ?? 1;
  const pos = currentIndex ?? 0;
  const goPrev = () => { if (multi && onNavigate) onNavigate((pos - 1 + total) % total); };
  const goNext = () => { if (multi && onNavigate) onNavigate((pos + 1) % total); };

  // Setas do teclado para alternar entre anexos no modal (estilo Gmail)
  useEffect(() => {
    if (!multi || !onNavigate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); onNavigate((pos - 1 + total) % total); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); onNavigate((pos + 1) % total); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [multi, onNavigate, pos, total]);

  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const activePill = stripRef.current?.querySelector('.fp-pill.is-active');
    activePill?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [pos]);

  const text = useMemo(() => {
    if (!data || !['text', 'csv', 'html'].includes(kind)) return null;
    const slice = data.length > MAX_TEXT ? data.slice(0, MAX_TEXT) : data;
    return { value: new TextDecoder('utf-8', { fatal: false }).decode(slice), truncated: data.length > MAX_TEXT };
  }, [data, kind]);

  const save = () => {
    if (onSave) { onSave(); return; }
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  let body: React.ReactNode;
  if (loading) body = <div className="fp-loading"><Spinner /> {t('fp.loading')}</div>;
  else if (kind === 'image' && blobUrl) body = <ImageView src={blobUrl} name={name} />;
  else if (kind === 'pdf') body = data ? <PdfView bytes={data} /> : <div className="fp-loading"><Spinner /> {t('fp.loading')}</div>;
  else if (kind === 'audio' && blobUrl) body = <div className="fp-media"><audio src={blobUrl} controls /></div>;
  else if (kind === 'video' && blobUrl) body = <div className="fp-media"><video src={blobUrl} controls /></div>;
  else if (kind === 'csv' && text) {
    const rows = parseCsv(text.value);
    body = (
      <div className="fp-table-wrap">
        <div className="fp-meta">{t('fp.rows', { n: rows.length })}{text.truncated ? ` · ${t('fp.truncated')}` : ''}</div>
        <table className="fp-table"><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody></table>
      </div>
    );
  } else if (kind === 'html' && text) body = <iframe className="fp-html" title={name} sandbox="" srcDoc={text.value} />;
  else if (kind === 'text' && text) body = <div className="fp-text-wrap">{text.truncated && <div className="fp-meta">{t('fp.truncated')}</div>}<pre className="fp-text">{text.value}</pre></div>;
  else if (kind !== 'other') body = <div className="fp-loading"><Spinner /> {t('fp.loading')}</div>;
  else body = (
    <div className="fp-empty">
      <span className="fp-empty-icon"><FileIcon size={34} /></span>
      <strong>{t('fp.noPreview')}</strong>
      <p>{t('fp.noPreviewHint')}</p>
      <Button variant="primary" icon={<Download size={16} />} onClick={save}>{t('fp.save')}</Button>
    </div>
  );

  const subtitle = multi ? `${pos + 1} / ${total} · ${mime || t('fp.title')}` : (mime || t('fp.title'));

  return (
    <Modal open onClose={onClose} width={980} className="fp-modal" icon={<FileText size={20} />} title={name} subtitle={subtitle}
      footer={
        <>
          {multi && (
            <div className="fp-foot-nav">
              <IconButton size="sm" className="bordered" label={t('fp.prev')} icon={<ChevronLeft size={16} />} onClick={goPrev} />
              <span className="fp-counter">{pos + 1} / {total}</span>
              <IconButton size="sm" className="bordered" label={t('fp.next')} icon={<ChevronRight size={16} />} onClick={goNext} />
            </div>
          )}
          {extraFooter}
          <Button onClick={onClose}>{t('common.close')}</Button>
          <Button variant="primary" icon={<Download size={16} />} onClick={save}>{t('fp.save')}</Button>
        </>
      }>
      <div className="fp-stage">
        {multi && (
          <>
            <button type="button" className="fp-nav fp-nav-prev" aria-label={t('fp.prev')} title={t('fp.prev')} onClick={goPrev}><ChevronLeft size={22} /></button>
            <button type="button" className="fp-nav fp-nav-next" aria-label={t('fp.next')} title={t('fp.next')} onClick={goNext}><ChevronRight size={22} /></button>
          </>
        )}
        <div className={`fp-body fp-${kind}`}>{body}</div>
        {multi && items && (
          <div className="fp-strip" ref={stripRef} role="tablist">
            {items.map((it, i) => (
              <button key={`${i}-${it.name}`} type="button" role="tab" aria-selected={i === pos} className={`fp-pill ${i === pos ? 'is-active' : ''}`} onClick={() => onNavigate?.(i)} title={it.name}>
                <span className="fp-pill-idx">{i + 1}</span>
                <span className="fp-pill-name">{it.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
