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
  };
}

/** Estilo padrão atual, atualizado quando muda nas Configurações. Carrega a fonte da web escolhida. */
export function useComposerStyle(): ComposerStyle {
  const [s, setS] = useState<ComposerStyle>(cachedComposerStyle());
  useEffect(() => { void loadComposerStyle().then(setS); return onComposerStyle(setS); }, []);
  useEffect(() => { if (s.fontId && EMAIL_FONTS.find((f) => f.id === s.fontId)?.google) loadPreviewFonts(); }, [s.fontId]);
  return s;
}
