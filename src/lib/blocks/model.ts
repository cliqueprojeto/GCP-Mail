// Modelo de design do construtor de e-mails (estilo Mailchimp/Brevo).

export type Align = 'left' | 'center' | 'right';

export interface DesignSettings {
  width: number; // 480–800
  background: string;
  contentBackground: string;
  fontFamily: string;
  textColor: string;
  linkColor: string;
  preheader: string;
}

export type SocialNetwork = 'instagram' | 'facebook' | 'linkedin' | 'youtube' | 'x' | 'tiktok' | 'whatsapp' | 'site';

export interface BlockBase {
  id: string;
  padding?: number;
  background?: string;
}

export type Block = BlockBase & (
  | { type: 'heading'; text: string; level: 1 | 2 | 3; align: Align; color?: string; size?: number }
  | { type: 'text'; html: string; align: Align; color?: string; size?: number; lineHeight?: number }
  | { type: 'image'; src: string; alt: string; href?: string; width: number; align: Align; radius?: number }
  | { type: 'button'; label: string; url: string; bg: string; color: string; radius: number; align: Align; fullWidth: boolean; size?: number }
  | { type: 'divider'; color: string; thickness: number; style: 'solid' | 'dashed' | 'dotted'; width: number }
  | { type: 'spacer'; height: number }
  | { type: 'social'; networks: { network: SocialNetwork; url: string }[]; align: Align; size: number; style: 'color' | 'mono' }
  | { type: 'logo'; src: string; alt: string; width: number; align: Align; href?: string; tagline?: string }
  | { type: 'hero'; image: string; title: string; text: string; buttonLabel: string; buttonUrl: string; buttonBg: string; buttonColor: string; overlayColor?: string; textColor: string; align: Align }
  | { type: 'card'; image: string; title: string; text: string; price?: string; buttonLabel: string; buttonUrl: string; buttonBg: string; buttonColor: string; border: string }
  | { type: 'quote'; text: string; author: string; accent: string; align: Align }
  | { type: 'video'; thumbnail: string; url: string; alt: string; width: number }
  | { type: 'html'; html: string }
  | { type: 'footer'; company: string; address: string; reason: string; unsubscribeLabel: string; color?: string; size?: number }
  | { type: 'event'; title: string; date: string; time: string; place: string; buttonLabel: string; buttonUrl: string; accent: string }
);

export type BlockType = Block['type'];

export interface Row {
  id: string;
  columns: 1 | 2 | 3;
  ratios: number[]; // ex.: [50,50], [33,67]
  background?: string;
  padding: number;
  cells: Block[][];
}

export interface EmailDesign {
  version: 1;
  settings: DesignSettings;
  rows: Row[];
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export const FONTS = [
  { label: 'Inter / Helvetica', value: "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Trebuchet', value: "'Trebuchet MS', Tahoma, sans-serif" },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Courier', value: "'Courier New', Courier, monospace" },
];

export function defaultSettings(): DesignSettings {
  return {
    width: 600,
    background: '#f3f1fb',
    contentBackground: '#ffffff',
    fontFamily: FONTS[0].value,
    textColor: '#2b2640',
    linkColor: '#5e3feb',
    preheader: '',
  };
}

export function emptyDesign(): EmailDesign {
  return { version: 1, settings: defaultSettings(), rows: [] };
}

/** Imagem de exemplo (SVG em data URL) sem dependências externas. */
export function placeholderImage(w = 600, h = 300, label = 'Imagem', bg = '#e9e4ff', fg = '#5e3feb'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/><g fill="none" stroke="${fg}" stroke-width="${Math.max(2, w / 200)}" opacity=".55"><rect x="${w / 2 - 34}" y="${h / 2 - 34}" width="68" height="52" rx="8"/><circle cx="${w / 2 - 14}" cy="${h / 2 - 16}" r="6"/><path d="M${w / 2 - 34} ${h / 2 + 10} l20 -18 l16 14 l10 -8 l22 16"/></g><text x="50%" y="${h / 2 + 46}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${Math.max(12, w / 34)}" fill="${fg}" opacity=".8">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function newBlock(type: BlockType): Block {
  const id = uid();
  switch (type) {
    case 'heading': return { id, type, text: 'Seu título aqui', level: 2, align: 'left' };
    case 'text': return { id, type, html: 'Olá {{primeiro_nome}}, escreva aqui sua mensagem. Use <b>negrito</b>, <i>itálico</i> e <a href="https://gestaoculturalpro.com.br">links</a>.', align: 'left' };
    case 'image': return { id, type, src: placeholderImage(), alt: 'Imagem', width: 100, align: 'center' };
    case 'button': return { id, type, label: 'Saiba mais', url: 'https://', bg: '#5e3feb', color: '#ffffff', radius: 8, align: 'center', fullWidth: false };
    case 'divider': return { id, type, color: '#e4e0f2', thickness: 1, style: 'solid', width: 100 };
    case 'spacer': return { id, type, height: 24 };
    case 'social': return { id, type, align: 'center', size: 32, style: 'color', networks: [
      { network: 'instagram', url: 'https://instagram.com/' }, { network: 'facebook', url: 'https://facebook.com/' },
      { network: 'youtube', url: 'https://youtube.com/' }, { network: 'site', url: 'https://gestaoculturalpro.com.br' }] };
    case 'logo': return { id, type, src: placeholderImage(320, 96, 'Seu logo', '#ffffff', '#5e3feb'), alt: 'Logo', width: 160, align: 'center' };
    case 'hero': return { id, type, image: placeholderImage(1200, 560, 'Imagem de destaque', '#3a1fb8', '#ffffff'), title: 'Uma grande novidade', text: 'Conte em uma frase o que torna este momento especial.', buttonLabel: 'Quero participar', buttonUrl: 'https://', buttonBg: '#ff5fae', buttonColor: '#ffffff', textColor: '#ffffff', overlayColor: '#1d1240', align: 'center' };
    case 'card': return { id, type, image: placeholderImage(600, 360, 'Produto / atração'), title: 'Nome da atração', text: 'Descrição curta, com data e destaque.', price: 'R$ 40,00', buttonLabel: 'Comprar', buttonUrl: 'https://', buttonBg: '#5e3feb', buttonColor: '#ffffff', border: '#ece8fb' };
    case 'quote': return { id, type, text: '“A cultura é a alma de um povo.”', author: 'Nome do autor', accent: '#5e3feb', align: 'left' };
    case 'video': return { id, type, thumbnail: placeholderImage(1200, 675, 'Vídeo', '#1d1838', '#ffffff'), url: 'https://youtube.com/', alt: 'Assista ao vídeo', width: 100 };
    case 'html': return { id, type, html: '<p style="margin:0">HTML personalizado</p>' };
    case 'footer': return { id, type, company: 'Gestão Cultural Pro', address: 'Belo Horizonte · MG · Brasil', reason: 'Você recebe este e-mail porque se inscreveu em nossa lista.', unsubscribeLabel: 'Descadastrar', color: '#8a84a3', size: 12 };
    case 'event': return { id, type, title: 'Estreia: Nome do espetáculo', date: '12 de dezembro', time: '20h', place: 'Teatro Municipal · Centro', buttonLabel: 'Garantir ingresso', buttonUrl: 'https://', accent: '#5e3feb' };
  }
}

export function newRow(columns: 1 | 2 | 3 = 1, blocks?: Block[][]): Row {
  const ratios = columns === 1 ? [100] : columns === 2 ? [50, 50] : [33.33, 33.33, 33.34];
  return { id: uid(), columns, ratios, padding: 16, cells: blocks ?? Array.from({ length: columns }, () => []) };
}

export function cloneDesign(d: EmailDesign): EmailDesign {
  return JSON.parse(JSON.stringify(d));
}

/** Copia um bloco/linha com novos ids. */
export function reid<T extends Block | Row>(x: T): T {
  const c = JSON.parse(JSON.stringify(x));
  c.id = uid();
  if ('cells' in c) c.cells = c.cells.map((cell: Block[]) => cell.map((b) => ({ ...b, id: uid() })));
  return c;
}

export function allBlocks(d: EmailDesign): Block[] {
  return d.rows.flatMap((r) => r.cells.flat());
}
