import type { Bundle } from './index';
/** Define traduções no formato compacto { chave: [pt, en, es] }. */
export function defineBundle(entries: Record<string, [string, string, string]>): Bundle {
  const b: Bundle = { pt: {}, en: {}, es: {} };
  for (const [k, [pt, en, es]] of Object.entries(entries)) { b.pt[k] = pt; b.en[k] = en; b.es[k] = es; }
  return b;
}
