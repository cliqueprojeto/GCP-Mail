// Renderiza o HTML real do e-mail num iframe isolado, com altura automática (sem barra de rolagem cortando)
// e escala para caber na largura disponível. Opcionalmente simula o modo escuro dos clientes de e-mail.
import { useEffect, useMemo, useRef, useState } from 'react';

const DARK_SIM = `<style data-gcp-dark>
html{background:#ffffff!important;filter:invert(1) hue-rotate(180deg)}
img,picture,video,svg,[style*="background-image"],[background]{filter:invert(1) hue-rotate(180deg)}
</style>`;

const BASE = `<base target="_blank"><style data-gcp-base>html,body{margin:0;overflow:hidden}body{-webkit-text-size-adjust:100%}</style>`;

function withHead(html: string, extra: string) {
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head([^>]*)>/i, `<head$1>${extra}`);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html([^>]*)>/i, `<html$1><head>${extra}</head>`);
  return `<!doctype html><html><head><meta charset="utf-8">${extra}</head><body>${html}</body></html>`;
}

export function EmailFrame({ html, width = 640, dark = false, minHeight = 120, maxHeight, title = 'preview', fit = true }: {
  html: string;
  /** largura em que o e-mail é renderizado (simula a tela do dispositivo) */
  width?: number;
  dark?: boolean;
  minHeight?: number;
  /** limite de altura visível (com rolagem própria no contêiner externo) */
  maxHeight?: number;
  title?: string;
  /** reduz a escala para caber na largura do contêiner */
  fit?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [boxW, setBoxW] = useState(width);
  const [h, setH] = useState(minHeight);
  const doc = useMemo(() => withHead(html, `${BASE}${dark ? DARK_SIM : ''}`), [html, dark]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    setBoxW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const f = frame.current;
    if (!f) return;
    let ro: ResizeObserver | null = null;
    const measure = () => {
      const d = f.contentDocument;
      if (!d?.documentElement) return;
      const next = Math.max(minHeight, Math.ceil(Math.max(d.documentElement.scrollHeight, d.body?.scrollHeight ?? 0)));
      setH((cur) => (Math.abs(cur - next) > 1 ? next : cur));
    };
    const onLoad = () => {
      measure();
      ro?.disconnect();
      const d = f.contentDocument;
      if (d?.body) { ro = new ResizeObserver(measure); ro.observe(d.body); }
      // imagens carregando depois do load
      d?.querySelectorAll('img').forEach((img) => img.addEventListener('load', measure));
    };
    f.addEventListener('load', onLoad);
    return () => { f.removeEventListener('load', onLoad); ro?.disconnect(); };
  }, [doc, minHeight]);

  const scale = fit ? Math.min(1, boxW / width) : 1;
  const visibleH = h * scale;
  return (
    <div ref={box} className="ef-box" style={{ maxHeight, overflowY: maxHeight ? 'auto' : undefined }}>
      <div className="ef-stage" style={{ height: visibleH, width: width * scale }}>
        <iframe
          ref={frame}
          title={title}
          srcDoc={doc}
          sandbox="allow-same-origin"
          scrolling="no"
          style={{ width, height: h, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, display: 'block', background: '#ffffff' }}
        />
      </div>
    </div>
  );
}
