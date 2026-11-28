import { useApp } from '../store/app';
import core from './core';

export type Lang = 'pt' | 'en' | 'es';
export type Dict = Record<string, string>;
export type Bundle = { pt: Dict; en: Dict; es: Dict };

const bundles: Bundle[] = [core];
const merged: Record<Lang, Dict> = { pt: {}, en: {}, es: {} };

/** Cada módulo registra seu próprio dicionário (ex.: src/i18n/neuro.ts). */
export function registerBundle(b: Bundle) {
  bundles.push(b);
  for (const l of ['pt', 'en', 'es'] as Lang[]) Object.assign(merged[l], b[l]);
}
for (const b of bundles) for (const l of ['pt', 'en', 'es'] as Lang[]) Object.assign(merged[l], b[l]);

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let s = merged[lang][key] ?? merged.pt[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function useT() {
  const lang = useApp((s) => s.lang);
  return (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
}

export function detectLang(): Lang {
  const n = (navigator.language || 'pt').toLowerCase();
  if (n.startsWith('es')) return 'es';
  if (n.startsWith('en')) return 'en';
  return 'pt';
}

export const locales: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };
