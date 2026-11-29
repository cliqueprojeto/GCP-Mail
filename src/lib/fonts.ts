// Banco de fontes compatíveis com e-mail. Cada item traz uma pilha com alternativas seguras,
// para que clientes que não carregam fontes da web (Outlook, alguns apps) caiam numa fonte parecida.
export interface EmailFont {
  id: string;
  name: string;
  stack: string;
  category: 'sans' | 'serif' | 'mono' | 'display' | 'handwriting';
  /** família no Google Fonts (carregada via <link> em clientes que suportam: Apple Mail, iOS, Android, Thunderbird) */
  google?: string;
}

const S = 'Arial, Helvetica, sans-serif';
const SE = "Georgia, 'Times New Roman', Times, serif";
const M = "'Courier New', Courier, monospace";

export const EMAIL_FONTS: EmailFont[] = [
  // Seguras (instaladas em praticamente todos os sistemas)
  { id: 'arial', name: 'Arial', stack: S, category: 'sans' },
  { id: 'helvetica', name: 'Helvetica', stack: "Helvetica, Arial, sans-serif", category: 'sans' },
  { id: 'verdana', name: 'Verdana', stack: 'Verdana, Geneva, sans-serif', category: 'sans' },
  { id: 'tahoma', name: 'Tahoma', stack: 'Tahoma, Verdana, Segoe, sans-serif', category: 'sans' },
  { id: 'trebuchet', name: 'Trebuchet MS', stack: "'Trebuchet MS', 'Lucida Grande', sans-serif", category: 'sans' },
  { id: 'segoe', name: 'Segoe UI', stack: "'Segoe UI', Tahoma, Arial, sans-serif", category: 'sans' },
  { id: 'calibri', name: 'Calibri', stack: "Calibri, Candara, Segoe, Arial, sans-serif", category: 'sans' },
  { id: 'gill', name: 'Gill Sans', stack: "'Gill Sans', 'Gill Sans MT', Calibri, sans-serif", category: 'sans' },
  { id: 'lucida', name: 'Lucida Sans', stack: "'Lucida Sans Unicode', 'Lucida Grande', sans-serif", category: 'sans' },
  { id: 'system', name: 'Sistema (moderna)', stack: "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", category: 'sans' },
  { id: 'georgia', name: 'Georgia', stack: SE, category: 'serif' },
  { id: 'times', name: 'Times New Roman', stack: "'Times New Roman', Times, serif", category: 'serif' },
  { id: 'garamond', name: 'Garamond', stack: "Garamond, Baskerville, 'Baskerville Old Face', Georgia, serif", category: 'serif' },
  { id: 'palatino', name: 'Palatino', stack: "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif", category: 'serif' },
  { id: 'cambria', name: 'Cambria', stack: "Cambria, Georgia, serif", category: 'serif' },
  { id: 'baskerville', name: 'Baskerville', stack: "Baskerville, 'Baskerville Old Face', Garamond, serif", category: 'serif' },
  { id: 'courier', name: 'Courier New', stack: M, category: 'mono' },
  { id: 'consolas', name: 'Consolas', stack: "Consolas, 'Lucida Console', 'Courier New', monospace", category: 'mono' },
  { id: 'impact', name: 'Impact', stack: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif", category: 'display' },
  { id: 'comic', name: 'Comic Sans MS', stack: "'Comic Sans MS', 'Comic Sans', cursive", category: 'handwriting' },
  // Google Fonts (com alternativa segura)
  ...([
    ['Inter', 'sans'], ['Roboto', 'sans'], ['Open Sans', 'sans'], ['Lato', 'sans'], ['Montserrat', 'sans'], ['Poppins', 'sans'],
    ['Nunito', 'sans'], ['Nunito Sans', 'sans'], ['Raleway', 'sans'], ['Source Sans 3', 'sans'], ['Work Sans', 'sans'], ['Rubik', 'sans'],
    ['Mulish', 'sans'], ['Manrope', 'sans'], ['DM Sans', 'sans'], ['Outfit', 'sans'], ['Plus Jakarta Sans', 'sans'], ['Figtree', 'sans'],
    ['Karla', 'sans'], ['Quicksand', 'sans'], ['Barlow', 'sans'], ['Fira Sans', 'sans'], ['IBM Plex Sans', 'sans'], ['PT Sans', 'sans'],
    ['Ubuntu', 'sans'], ['Noto Sans', 'sans'], ['Josefin Sans', 'sans'], ['Cabin', 'sans'], ['Exo 2', 'sans'], ['Titillium Web', 'sans'],
    ['Oswald', 'display'], ['Bebas Neue', 'display'], ['Anton', 'display'], ['Archivo Black', 'display'], ['Righteous', 'display'],
    ['Abril Fatface', 'display'], ['Alfa Slab One', 'display'], ['Bungee', 'display'], ['Fredoka', 'display'], ['Lobster', 'display'],
    ['Playfair Display', 'serif'], ['Merriweather', 'serif'], ['Lora', 'serif'], ['PT Serif', 'serif'], ['Libre Baskerville', 'serif'],
    ['Crimson Text', 'serif'], ['EB Garamond', 'serif'], ['Cormorant Garamond', 'serif'], ['DM Serif Display', 'serif'], ['Noto Serif', 'serif'],
    ['Roboto Slab', 'serif'], ['Zilla Slab', 'serif'], ['Bitter', 'serif'], ['Source Serif 4', 'serif'], ['Spectral', 'serif'],
    ['Dancing Script', 'handwriting'], ['Pacifico', 'handwriting'], ['Caveat', 'handwriting'], ['Great Vibes', 'handwriting'],
    ['Satisfy', 'handwriting'], ['Sacramento', 'handwriting'], ['Indie Flower', 'handwriting'], ['Shadows Into Light', 'handwriting'],
    ['Kalam', 'handwriting'], ['Patrick Hand', 'handwriting'],
    ['Roboto Mono', 'mono'], ['JetBrains Mono', 'mono'], ['Fira Code', 'mono'], ['Space Mono', 'mono'], ['IBM Plex Mono', 'mono'], ['Source Code Pro', 'mono'],
  ] as [string, EmailFont['category']][]).map(([name, category]) => ({
    id: name.toLowerCase().replace(/\s+/g, '-'),
    name,
    google: name,
    category,
    stack: `'${name}', ${category === 'serif' ? SE : category === 'mono' ? M : category === 'handwriting' ? "'Comic Sans MS', cursive" : S}`,
  })),
];

export const FONT_CATEGORIES: { id: EmailFont['category']; label: string }[] = [
  { id: 'sans', label: 'Sem serifa' }, { id: 'serif', label: 'Com serifa' }, { id: 'display', label: 'Destaque' },
  { id: 'handwriting', label: 'Manuscrita' }, { id: 'mono', label: 'Monoespaçada' },
];

/** <link> do Google Fonts para as fontes usadas em um HTML (ignorado com segurança por quem não suporta). */
export function googleFontsLink(fonts: EmailFont[]): string {
  const fams = [...new Set(fonts.filter((f) => f.google).map((f) => f.google!))];
  if (!fams.length) return '';
  return `<link href="https://fonts.googleapis.com/css2?${fams.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;700`).join('&')}&display=swap" rel="stylesheet">`;
}

/** Detecta fontes do banco usadas num HTML (pelo nome dentro de font-family). */
export function fontsUsedIn(html: string): EmailFont[] {
  return EMAIL_FONTS.filter((f) => f.google && html.includes(`'${f.name}'`));
}

/** Carrega as fontes do Google na própria interface para pré-visualizar (silencioso se offline). */
let loaded = false;
export function loadPreviewFonts() {
  if (loaded || typeof document === 'undefined') return;
  loaded = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${EMAIL_FONTS.filter((f) => f.google).map((f) => `family=${encodeURIComponent(f.google!).replace(/%20/g, '+')}`).join('&')}&display=swap`;
  document.head.appendChild(link);
}
