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
  headingColor?: string;
  fontSize?: number; // tamanho base do texto
  buttonBg?: string; // estilo padrão de botões novos
  buttonColor?: string;
  buttonRadius?: number;
  radius?: number; // arredondamento do contêiner
}

export type SocialNetwork = 'instagram' | 'facebook' | 'linkedin' | 'youtube' | 'x' | 'tiktok' | 'whatsapp' | 'site';

export interface BlockBase {
  id: string;
  padding?: number;
  background?: string;
  font?: string; // pilha de fonte própria do bloco (sobrepõe a global)
}

export interface MenuItem { label: string; url: string }
export interface ProductItem { image: string; name: string; price: string; oldPrice?: string; buttonLabel: string; url: string }
export interface PlanItem { name: string; price: string; period: string; audience: string; pain: string; features: string[]; buttonLabel: string; url: string; highlight?: boolean }
export interface IconItem { kind: 'emoji' | 'icon'; value: string; dataUrl?: string; color?: string; title: string; text: string }
export type ShapeKind = 'circle' | 'rounded' | 'pill' | 'square';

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
  | { type: 'menu'; items: MenuItem[]; align: Align; color?: string; size?: number; separator: string; bold?: boolean }
  | { type: 'shape'; shape: ShapeKind; text: string; bg: string; color: string; size: number; align: Align; href?: string }
  | { type: 'table'; headers: string[]; rows: string[][]; colAlign: Align[]; headerBg: string; headerColor: string; stripe?: string; border: string; totals: { label: string; value: string }[]; totalBg?: string; size?: number }
  | { type: 'products'; items: ProductItem[]; perRow: 1 | 2 | 3; buttonBg: string; buttonColor: string; border: string; priceColor?: string }
  | { type: 'plans'; items: PlanItem[]; accent: string; border: string; audienceLabel: string; painLabel: string; featuresLabel: string }
  | { type: 'survey'; question: string; mode: 'stars' | 'options' | 'nps'; options: string[]; target: string; accent: string; align: Align; lowLabel?: string; highLabel?: string }
  | { type: 'icons'; items: IconItem[]; perRow: 1 | 2 | 3 | 4; size: number; align: Align; layout: 'grid' | 'list'; titleColor?: string }
);

export type BlockType = Block['type'];

export interface Row {
  id: string;
  columns: number; // 1 a 5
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

/** Mantido por compatibilidade; o construtor usa EMAIL_FONTS de src/lib/fonts.ts. */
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
    headingColor: '#1d1838',
    fontSize: 15,
    buttonBg: '#5e3feb',
    buttonColor: '#ffffff',
    buttonRadius: 8,
    radius: 12,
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
    case 'menu': return { id, type, align: 'center', separator: '·', size: 14, bold: true, items: [{ label: 'Início', url: 'https://' }, { label: 'Agenda', url: 'https://' }, { label: 'Projetos', url: 'https://' }, { label: 'Contato', url: 'https://' }] };
    case 'shape': return { id, type, shape: 'circle', text: '01', bg: '#5e3feb', color: '#ffffff', size: 72, align: 'center' };
    case 'table': return { id, type, headers: ['Item', 'Qtd', 'Vl. unitário', 'Subtotal'], colAlign: ['left', 'center', 'right', 'right'], rows: [['Serviço de produção', '1', 'R$ 2.500,00', 'R$ 2.500,00'], ['Locação de equipamentos', '2', 'R$ 600,00', 'R$ 1.200,00'], ['Divulgação', '1', 'R$ 800,00', 'R$ 800,00']], headerBg: '#1d1838', headerColor: '#ffffff', stripe: '#f6f4fe', border: '#e4e0f2', totals: [{ label: 'Total geral', value: 'R$ 4.500,00' }], totalBg: '#efeaff', size: 14 };
    case 'products': return { id, type, perRow: 2, buttonBg: '#5e3feb', buttonColor: '#ffffff', border: '#ece8fb', priceColor: '#5e3feb', items: [
      { image: placeholderImage(600, 420, 'Produto 1'), name: 'Produto em destaque', price: 'R$ 89,90', oldPrice: 'R$ 119,90', buttonLabel: 'Comprar', url: 'https://' },
      { image: placeholderImage(600, 420, 'Produto 2', '#ffe3f1', '#d6336c'), name: 'Outro produto', price: 'R$ 49,90', buttonLabel: 'Comprar', url: 'https://' }] };
    case 'plans': return { id, type, accent: '#5e3feb', border: '#e4e0f2', audienceLabel: 'Para quem é', painLabel: 'Resolve a dor de', featuresLabel: 'Recursos inclusos', items: [
      { name: 'Essencial', price: 'R$ 97', period: '/mês', audience: 'Quem está começando', pain: 'Falta de organização', features: ['Recurso 1', 'Recurso 2', 'Suporte por e-mail'], buttonLabel: 'Quero este', url: 'https://' },
      { name: 'Profissional', price: 'R$ 197', period: '/mês', audience: 'Equipes em crescimento', pain: 'Retrabalho e atrasos', features: ['Tudo do Essencial', 'Relatórios', 'Suporte prioritário'], buttonLabel: 'Quero este', url: 'https://', highlight: true }] };
    case 'survey': return { id, type, question: 'Como você avalia nossa última ação?', mode: 'stars', options: ['Ótimo', 'Bom', 'Regular', 'Ruim'], target: 'mailto:contato@seudominio.com.br', accent: '#f59f00', align: 'center', lowLabel: 'Nada provável', highLabel: 'Muito provável' };
    case 'icons': return { id, type, perRow: 3, size: 40, align: 'center', layout: 'grid', items: [
      { kind: 'emoji', value: '🎭', title: 'Espetáculos', text: 'Programação para todas as idades.' },
      { kind: 'emoji', value: '🎓', title: 'Formação', text: 'Oficinas gratuitas e certificadas.' },
      { kind: 'emoji', value: '🤝', title: 'Parcerias', text: 'Empresas que acreditam na cultura.' }] };
  }
}

/** Proporções iguais que somam 100. */
export function evenRatios(columns: number): number[] {
  const base = Math.floor((100 / columns) * 100) / 100;
  const r = Array.from({ length: columns }, () => base);
  r[columns - 1] = Math.round((100 - base * (columns - 1)) * 100) / 100;
  return r;
}

/** Converte "1:2:1" em porcentagens. */
export function ratiosFromSpec(spec: number[]): number[] {
  const total = spec.reduce((a, b) => a + b, 0);
  const r = spec.map((x) => Math.round((x / total) * 10000) / 100);
  r[r.length - 1] = Math.round((100 - r.slice(0, -1).reduce((a, b) => a + b, 0)) * 100) / 100;
  return r;
}

export function newRow(columns = 1, blocks?: Block[][], ratios?: number[]): Row {
  const cols = Math.max(1, Math.min(5, Math.round(columns)));
  return { id: uid(), columns: cols, ratios: ratios ?? evenRatios(cols), padding: 16, cells: blocks ?? Array.from({ length: cols }, () => []) };
}

/** Estruturas da aba Layouts (1 a 5 colunas). */
export const LAYOUT_SPECS: { key: string; label: string; spec: number[] }[] = [
  [1], [1, 1], [1, 1, 1], [1, 1, 1, 1], [1, 2], [2, 1], [1, 1, 2], [2, 1, 1], [1, 2, 1], [1, 3], [3, 1], [3, 2], [2, 3], [1, 4], [4, 1],
  [1, 1, 3], [3, 1, 1], [2, 1, 1, 1], [1, 1, 1, 2], [1, 1, 1, 1, 1],
].map((spec) => ({ key: spec.join('-'), label: spec.length === 1 ? '1' : spec.every((x) => x === 1) ? String(spec.length) : spec.join(':'), spec }));

/** Normaliza designs antigos (garante proporções coerentes com o número de colunas). */
export function normalizeDesign(d: EmailDesign): EmailDesign {
  d.settings = { ...defaultSettings(), headingColor: d.settings?.textColor, ...d.settings };
  for (const r of d.rows) {
    r.columns = r.cells.length || 1;
    if (!r.ratios || r.ratios.length !== r.columns) r.ratios = evenRatios(r.columns);
  }
  return d;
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
