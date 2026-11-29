// Utilidades para montar modelos prontos de forma concisa.
import { defaultSettings, evenRatios, newBlock, placeholderImage, ratiosFromSpec, uid, type Block, type EmailDesign, type Row } from './model';

export type PresetCategory = 'newsletter' | 'evento' | 'convite' | 'edital' | 'relacionamento' | 'vendas' | 'negocios' | 'pesquisa' | 'academico' | 'simples';

export interface PresetTemplate {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  icon: string; // nome lucide
  color: string;
  design: () => EmailDesign;
}

export type P = Partial<Block> & { type: Block['type'] } & Record<string, unknown>;
export const b = (p: P): Block => ({ ...newBlock(p.type), ...p, id: uid() } as Block);
export const row = (cells: P[][], extra: Partial<Row> & { spec?: number[] } = {}): Row => {
  const { spec, ...rest } = extra;
  const columns = cells.length;
  return { id: uid(), columns, ratios: spec ? ratiosFromSpec(spec) : evenRatios(columns), padding: 16, cells: cells.map((c) => c.map(b)), ...rest };
};
export const design = (rows: Row[], s: Partial<EmailDesign['settings']> = {}): EmailDesign => {
  const base = defaultSettings();
  return { version: 1, settings: { ...base, headingColor: s.textColor ?? base.textColor, ...s }, rows };
};

export const img = placeholderImage;
export const logo = (bg = '#ffffff', fg = '#5e3feb'): P => ({ type: 'logo', src: placeholderImage(320, 96, 'Seu logo', bg, fg), width: 150, align: 'center' });
export const footer = (color = '#8a84a3'): P => ({ type: 'footer', color });
export const social = (style: 'color' | 'mono' = 'color'): P => ({ type: 'social', style, align: 'center' });
export const h = (text: string, level: 1 | 2 | 3 = 2, extra: Record<string, unknown> = {}): P => ({ type: 'heading', text, level, align: 'left', ...extra });
export const p = (html: string, extra: Record<string, unknown> = {}): P => ({ type: 'text', html, align: 'left', ...extra });
export const btn = (label: string, bg = '#5e3feb', extra: Record<string, unknown> = {}): P => ({ type: 'button', label, bg, align: 'left', ...extra });
export const spacer = (height = 16): P => ({ type: 'spacer', height });
export const divider = (color = '#e4e0f2'): P => ({ type: 'divider', color });

/** Fonte por nome do banco (src/lib/fonts.ts). */
export const SERIF_ELEGANT = "'Cormorant Garamond', Garamond, Baskerville, Georgia, serif";
export const SCRIPT = "'Great Vibes', 'Comic Sans MS', cursive";
export const PLAYFAIR = "'Playfair Display', Georgia, 'Times New Roman', serif";
export const MONTSERRAT = "'Montserrat', Arial, Helvetica, sans-serif";
export const POPPINS = "'Poppins', Arial, Helvetica, sans-serif";
export const MERRIWEATHER = "'Merriweather', Georgia, serif";
export const ARIAL = 'Arial, Helvetica, sans-serif';
