// Estilo padrão de envio/resposta (fonte, tamanho, entrelinha, cor), salvo em settings/composer.
import { api } from '../../lib/api';
import { useEffect, useState } from 'react';
import { EMAIL_FONTS, loadPreviewFonts } from '../../lib/fonts';

export interface ComposerStyle {
  fontId: string; // id em EMAIL_FONTS ('' = padrão do app)
  fontSize: number; // px
  lineHeight: number;
  color: string;
}

export const DEFAULT_STYLE: ComposerStyle = { fontId: '', fontSize: 15, lineHeight: 1.6, color: '#1f1f24' };

let cache: ComposerStyle | null = null;
const listeners = new Set<(s: ComposerStyle) => void>();

export function fontStack(s: ComposerStyle | null | undefined): string | undefined {
  return s?.fontId ? EMAIL_FONTS.find((f) => f.id === s.fontId)?.stack : undefined;
}

export async function loadComposerStyle(): Promise<ComposerStyle> {
  if (cache) return cache;
  try {
    const doc = await api.get<ComposerStyle & { id: string }>('settings', 'composer');
    cache = { ...DEFAULT_STYLE, ...(doc ?? {}) };
  } catch { cache = { ...DEFAULT_STYLE }; }
  return cache;
}

export function cachedComposerStyle(): ComposerStyle { return cache ?? DEFAULT_STYLE; }

export async function saveComposerStyle(s: ComposerStyle) {
  cache = { ...s };
  await api.put('settings', { id: 'composer', ...s });
  listeners.forEach((l) => l(cache!));
}

export function onComposerStyle(fn: (s: ComposerStyle) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Variáveis CSS aplicadas ao editor para que a escrita já pareça com o e-mail recebido. */
export function styleVars(s: ComposerStyle): React.CSSProperties {
  const stack = fontStack(s);
  return {
    ['--cmp-font' as string]: stack ?? 'inherit',
    ['--cmp-size' as string]: `${s.fontSize}px`,
    ['--cmp-lh' as string]: String(s.lineHeight),
    ['--cmp-color' as string]: readableColor(s.color) ?? 'var(--text)',
  };
}

// ---- cor do texto: a escolhida, desde que fique legível no fundo do tema atual (num tema escuro, um texto
// escuro sumiria; aí o editor usa a cor do tema, e o e-mail enviado continua com a cor escolhida)
const lum = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function parseColor(c: string): number[] | null {
  const hex = c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) { const h = hex[1].length === 3 ? hex[1].split('').map((x) => x + x).join('') : hex[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  const m = c.match(/rgba?\(([^)]+)\)/i);
  return m ? m[1].split(',').slice(0, 3).map((x) => parseFloat(x)) : null;
}
function readableColor(color: string): string | null {
  if (typeof document === 'undefined') return color;
  const fg = parseColor(color);
  const surface = getComputedStyle(document.body).getPropertyValue('--surface').trim() || getComputedStyle(document.body).backgroundColor;
  const bg = parseColor(surface);
  if (!fg || !bg) return color;
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05) >= 3 ? color : null;
}

/** Estilo padrão atual, atualizado quando muda nas Configurações. Carrega a fonte da web escolhida. */
export function useComposerStyle(): ComposerStyle {
  const [s, setS] = useState<ComposerStyle>(cachedComposerStyle());
  useEffect(() => { void loadComposerStyle().then(setS); return onComposerStyle(setS); }, []);
  useEffect(() => { if (s.fontId && EMAIL_FONTS.find((f) => f.id === s.fontId)?.google) loadPreviewFonts(); }, [s.fontId]);
  return s;
}
