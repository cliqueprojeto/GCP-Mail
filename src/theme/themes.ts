import { bestText, contrast, ensureContrast, isDark, mix } from './color';

export type ThemeGroup = 'brand' | 'premium-dark' | 'premium-light' | 'editor' | 'retro' | 'dark' | 'light';

/** Cores-base de um tema. Todo o resto (texto sobre botões, seleção, bordas) é derivado com contraste garantido. */
export interface ThemeBase {
  id: string;
  name: string;
  group: ThemeGroup;
  bg: string; // fundo da janela (lista/leitor)
  sidebar: string; // barra lateral
  surface: string; // cartões, campos
  text: string;
  muted: string;
  accent: string;
  border?: string;
  danger?: string;
  success?: string;
  warning?: string;
  swatch?: string[]; // 3 cores da miniatura
  font?: 'sans' | 'mono' | 'retro';
  radius?: number;
}

const T = (id: string, name: string, group: ThemeGroup, bg: string, sidebar: string, surface: string, text: string, muted: string, accent: string, swatch: string[], extra: Partial<ThemeBase> = {}): ThemeBase => ({
  id, name, group, bg, sidebar, surface, text, muted, accent, swatch, ...extra,
});

export const THEMES: ThemeBase[] = [
  // Marca Gestão Cultural Pro
  T('gcp', 'Gestão Cultural Pro', 'brand', '#ffffff', '#f6f4fe', '#ffffff', '#1d1838', '#625c7f', '#5e3feb', ['#5e3feb', '#ec4899', '#22c55e']),
  T('gcp-dark', 'Violeta Noturno', 'brand', '#0f0d17', '#0a0911', '#191626', '#f1effa', '#a9a4c4', '#7c5cff', ['#8b6cff', '#f472b6', '#34d399']),

  // Premium escuros
  T('nebula', 'Nebula', 'premium-dark', '#0c0d1a', '#080913', '#161834', '#eef0ff', '#a3a6cf', '#6d75ff', ['#7c83ff', '#f472b6', '#22d3ee']),
  T('carbon', 'Carbon', 'premium-dark', '#121212', '#0b0b0b', '#1c1c1c', '#f5f5f5', '#a8a8a8', '#f59e0b', ['#f59e0b', '#ef4444', '#3b82f6']),
  T('emerald', 'Emerald', 'premium-dark', '#0c1714', '#08110e', '#12211c', '#e3f5ee', '#8fb5a7', '#10b981', ['#10b981', '#f472b6', '#38bdf8']),
  T('noir', 'Noir Edition', 'premium-dark', '#0a0a0b', '#000000', '#141416', '#f5f5f5', '#9b9ba1', '#e5e5e5', ['#ffffff', '#f87171', '#60a5fa']),
  T('cyber', 'Cyber', 'premium-dark', '#0a0b1a', '#06071a', '#121433', '#e6f7ff', '#8ea3c7', '#00e5ff', ['#00e5ff', '#ff2bd6', '#fffb00']),

  // Premium claros
  T('cloud', 'Cloud', 'premium-light', '#f8fafc', '#eef2f7', '#ffffff', '#0f172a', '#5b6476', '#2563eb', ['#2563eb', '#dc2626', '#16a34a']),
  T('swiss', 'Swiss', 'premium-light', '#ffffff', '#f4f4f4', '#ffffff', '#111111', '#5c5c5c', '#e30613', ['#e30613', '#111111', '#2563eb']),
  T('porcelain', 'Porcelain', 'premium-light', '#fbfbf9', '#f1f0ec', '#ffffff', '#1f2421', '#5f665f', '#2f6f5e', ['#2f6f5e', '#b45309', '#7c3aed']),
  T('paper', 'Paper Edition', 'premium-light', '#faf6ee', '#f1ead9', '#fffdf7', '#2b2418', '#6d6352', '#9a3412', ['#9a3412', '#b45309', '#3f6212']),
  T('peach', 'Peach', 'premium-light', '#fff8f4', '#ffeee5', '#ffffff', '#3a1f17', '#7a5a50', '#e8590c', ['#e8590c', '#db2777', '#0891b2']),

  // Editores de código (estilo Omarchy)
  T('tokyo-night', 'Tokyo Night', 'editor', '#1a1b26', '#16161e', '#24283b', '#c0caf5', '#7f88b3', '#7aa2f7', ['#7aa2f7', '#bb9af7', '#9ece6a']),
  T('catppuccin', 'Catppuccin Mocha', 'editor', '#1e1e2e', '#181825', '#313244', '#cdd6f4', '#a6adc8', '#cba6f7', ['#cba6f7', '#f38ba8', '#a6e3a1']),
  T('catppuccin-latte', 'Catppuccin Latte', 'editor', '#eff1f5', '#e6e9ef', '#ffffff', '#4c4f69', '#6c6f85', '#8839ef', ['#8839ef', '#d20f39', '#40a02b']),
  T('gruvbox', 'Gruvbox', 'editor', '#282828', '#1d2021', '#32302f', '#ebdbb2', '#a89984', '#fabd2f', ['#fabd2f', '#fb4934', '#b8bb26']),
  T('nord', 'Nord', 'editor', '#2e3440', '#272c36', '#3b4252', '#eceff4', '#a3acbd', '#88c0d0', ['#88c0d0', '#bf616a', '#a3be8c']),
  T('everforest', 'Everforest', 'editor', '#2d353b', '#272e33', '#343f44', '#d3c6aa', '#9da9a0', '#a7c080', ['#a7c080', '#e67e80', '#7fbbb3']),
  T('kanagawa', 'Kanagawa', 'editor', '#1f1f28', '#16161d', '#2a2a37', '#dcd7ba', '#a39f87', '#7e9cd8', ['#7e9cd8', '#c34043', '#98bb6c']),
  T('rose-pine', 'Rosé Pine', 'editor', '#191724', '#12101b', '#1f1d2e', '#e0def4', '#908caa', '#ebbcba', ['#ebbcba', '#eb6f92', '#9ccfd8']),
  T('matte-black', 'Matte Black', 'editor', '#121212', '#0d0d0d', '#1b1b1b', '#eaeaea', '#9a9a9a', '#f59e0b', ['#f59e0b', '#ef4444', '#a3a3a3']),
  T('osaka-jade', 'Osaka Jade', 'editor', '#111c18', '#0c1512', '#17261f', '#c1e0d3', '#86a79a', '#2dd4a6', ['#2dd4a6', '#e5c07b', '#f472b6']),
  T('ristretto', 'Ristretto', 'editor', '#2c2525', '#221c1c', '#3a3030', '#e6d9db', '#b3a1a4', '#f38d70', ['#f38d70', '#fd6883', '#adda78']),
  T('dracula', 'Dracula', 'editor', '#282a36', '#21222c', '#343746', '#f8f8f2', '#a5a9c4', '#bd93f9', ['#bd93f9', '#ff79c6', '#50fa7b']),
  T('rose-pine-dawn', 'Rosé Pine Dawn', 'editor', '#faf4ed', '#f2e9e1', '#fffaf3', '#575279', '#797593', '#907aa9', ['#907aa9', '#b4637a', '#56949f']),
  T('flexoki-light', 'Flexoki Light', 'editor', '#fffcf0', '#f2f0e5', '#ffffff', '#100f0f', '#6f6e69', '#205ea6', ['#205ea6', '#af3029', '#66800b']),
  T('solarized-light', 'Solarized Light', 'editor', '#fdf6e3', '#eee8d5', '#fffbef', '#073642', '#586e75', '#268bd2', ['#268bd2', '#dc322f', '#859900']),

  // Retrô
  T('retro-phosphor', 'Fósforo CRT', 'retro', '#050d05', '#030903', '#0b170b', '#7dff7d', '#3fbf3f', '#7dff7d', ['#7dff7d', '#3fbf3f', '#b8ffb8'], { font: 'retro', radius: 2 }),
  T('retro-amber', 'Âmbar 1984', 'retro', '#120b02', '#0c0701', '#1d1305', '#ffb000', '#c98a00', '#ffb000', ['#ffb000', '#ff7a00', '#ffd77a'], { font: 'retro', radius: 2 }),
  T('retro-synthwave', 'Synthwave', 'retro', '#1a1032', '#140b28', '#241645', '#f9e8ff', '#c3a5e0', '#ff2bd6', ['#ff2bd6', '#00e5ff', '#fffb00'], { font: 'mono', radius: 4 }),
  T('retro-classic', 'Clássico 95', 'retro', '#c0c0c0', '#a8a8a8', '#d4d0c8', '#000000', '#303030', '#000080', ['#000080', '#008080', '#800000'], { font: 'mono', radius: 0 }),
  T('retro-terminal', 'Terminal', 'retro', '#0c0c0c', '#000000', '#161616', '#e5e5e5', '#9a9a9a', '#22c55e', ['#22c55e', '#facc15', '#38bdf8'], { font: 'mono', radius: 3 }),

  // Escuros e claros clássicos
  T('midnight', 'Midnight', 'dark', '#0d1117', '#080b10', '#161c25', '#e9eef5', '#93a0ae', '#4b9bff', ['#58a6ff', '#f778ba', '#3fb950']),
  T('graphite', 'Grafite', 'dark', '#1c1c1e', '#161618', '#2c2c2e', '#f2f2f7', '#a1a1a8', '#0a84ff', ['#0a84ff', '#ff375f', '#30d158']),
  T('deep-ocean', 'Deep Ocean', 'dark', '#0b1526', '#08101d', '#12213a', '#e3edf9', '#8ea6c4', '#38bdf8', ['#38bdf8', '#f472b6', '#4ade80']),
  T('snow', 'Snow', 'light', '#ffffff', '#f5f6f8', '#ffffff', '#16181d', '#5e6470', '#4f46e5', ['#4f46e5', '#e11d48', '#059669']),
  T('mint', 'Mint', 'light', '#f6fdf9', '#e9f7ef', '#ffffff', '#11261b', '#4f6b5d', '#0f9f6e', ['#0f9f6e', '#e11d48', '#2563eb']),
  T('lavender', 'Lavender', 'light', '#fbf9ff', '#f1ecfd', '#ffffff', '#221a3d', '#655c80', '#7c3aed', ['#7c3aed', '#db2777', '#0891b2']),
];

export interface ResolvedTheme {
  id: string;
  dark: boolean;
  vars: Record<string, string>;
}

/** Deriva todas as variáveis CSS a partir da base, garantindo contraste mínimo em cada par usado pela interface. */
export function resolveTheme(base: ThemeBase): ResolvedTheme {
  const dark = isDark(base.bg);
  const bg = base.bg;
  const sidebar = base.sidebar;
  const surface = base.surface;
  const surface2 = mix(surface, base.text, dark ? 0.06 : 0.035);
  const hover = mix(surface, base.text, dark ? 0.09 : 0.055);
  // Texto: 7:1 sobre o fundo e pelo menos 4.5:1 sobre todas as superfícies.
  let text = ensureContrast(base.text, bg, 7);
  for (const s of [sidebar, surface, surface2, hover]) text = ensureContrast(text, s, 4.5);
  const selectedBg = mix(bg, base.accent, dark ? 0.18 : 0.09);
  let muted = base.muted;
  for (const s of [bg, sidebar, surface, surface2, hover, selectedBg, selectedBg]) muted = ensureContrast(muted, s, 4.5);

  // Botões e itens ativos: fundo do acento escurecido até o texto BRANCO ficar legível (regra visual do app).
  const accent = ensureContrast(base.accent, '#ffffff', 4.6);
  const accentFg = '#ffffff';
  const accentHover = ensureContrast(mix(accent, '#000000', 0.12), '#ffffff', 4.6);
  // Acento usado como texto (links, abas ativas, ícones) precisa ser legível sobre fundos.
  let accentText = base.accent;
  for (const s of [bg, sidebar, surface, surface2]) accentText = ensureContrast(accentText, s, 4.5);
  const accentSoft = mix(surface, accent, dark ? 0.2 : 0.11);
  const accentSoftText = ensureContrast(ensureContrast(accentText, accentSoft, 4.5), mix(sidebar, accent, dark ? 0.2 : 0.11), 4.5);
  const selected = mix(bg, accent, dark ? 0.18 : 0.09);
  const border = base.border ?? mix(surface, base.text, dark ? 0.14 : 0.11);
  const borderStrong = mix(surface, base.text, dark ? 0.26 : 0.22);

  const danger = base.danger ?? (dark ? '#f87171' : '#dc2626');
  const success = base.success ?? (dark ? '#4ade80' : '#15803d');
  const warning = base.warning ?? (dark ? '#fbbf24' : '#b45309');

  const vars: Record<string, string> = {
    '--bg': bg,
    '--sidebar': sidebar,
    '--surface': surface,
    '--surface-2': surface2,
    '--hover': hover,
    '--selected': selected,
    '--selected-text': ensureContrast(text, selected, 7),
    '--border': border,
    '--border-strong': borderStrong,
    '--text': text,
    '--muted': muted,
    '--accent': accent,
    '--accent-hover': accentHover,
    '--accent-fg': accentFg,
    '--accent-text': accentText,
    '--accent-soft': accentSoft,
    '--accent-soft-text': accentSoftText,
    '--danger': [surface, sidebar, bg, surface2].reduce((c, b) => ensureContrast(c, b, 4.5), danger),
    '--danger-fg': bestText(danger),
    '--danger-soft': mix(surface, danger, dark ? 0.2 : 0.1),
    '--success': [surface, sidebar, bg, surface2].reduce((c, b) => ensureContrast(c, b, 4.5), success),
    '--success-soft': mix(surface, success, dark ? 0.2 : 0.1),
    '--warning': [surface, sidebar, bg, surface2].reduce((c, b) => ensureContrast(c, b, 4.5), warning),
    '--warning-soft': mix(surface, warning, dark ? 0.2 : 0.12),
    '--shadow': dark ? '0 8px 30px rgba(0,0,0,.45)' : '0 8px 30px rgba(28,22,60,.10)',
    '--shadow-sm': dark ? '0 1px 2px rgba(0,0,0,.5)' : '0 1px 2px rgba(28,22,60,.08)',
    '--overlay': dark ? 'rgba(0,0,0,.6)' : 'rgba(20,16,40,.35)',
    '--radius': `${base.radius ?? 10}px`,
    '--radius-sm': `${Math.max(0, (base.radius ?? 10) - 4)}px`,
    '--font': base.font === 'mono' || base.font === 'retro'
      ? "'JetBrains Mono Variable', 'JetBrains Mono', 'Fira Code', ui-monospace, monospace"
      : "'Inter Variable', 'Inter', 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif",
    '--color-scheme': dark ? 'dark' : 'light',
  };
  return { id: base.id, dark, vars };
}

/** Pares (texto, fundo, mínimo) verificados nos testes. */
export function contrastPairs(r: ResolvedTheme): [string, string, number, string][] {
  const v = r.vars;
  return [
    [v['--text'], v['--bg'], 7, 'text/bg'],
    [v['--text'], v['--surface'], 4.5, 'text/surface'],
    [v['--text'], v['--sidebar'], 4.5, 'text/sidebar'],
    [v['--text'], v['--surface-2'], 4.5, 'text/surface-2'],
    [v['--text'], v['--hover'], 4.5, 'text/hover'],
    [v['--selected-text'], v['--selected'], 4.5, 'selected'],
    [v['--muted'], v['--bg'], 4.5, 'muted/bg'],
    [v['--muted'], v['--surface'], 4.5, 'muted/surface'],
    [v['--muted'], v['--sidebar'], 4.5, 'muted/sidebar'],
    [v['--muted'], v['--selected'], 4.5, 'muted/selected'],
    [v['--muted'], v['--hover'], 4.5, 'muted/hover'],
    [v['--accent-fg'], v['--accent'], 4.5, 'button'],
    [v['--accent-text'], v['--bg'], 4.5, 'link/bg'],
    [v['--accent-text'], v['--surface'], 4.5, 'link/surface'],
    [v['--accent-soft-text'], v['--accent-soft'], 4.5, 'chip'],
    [v['--danger'], v['--surface'], 4.5, 'danger'],
    [v['--danger'], v['--sidebar'], 4.5, 'danger/sidebar'],
    [v['--danger'], v['--bg'], 4.5, 'danger/bg'],
    [v['--danger-fg'], v['--danger'], 3, 'danger button'],
    [v['--success'], v['--surface'], 4.5, 'success'],
    [v['--warning'], v['--surface'], 4.5, 'warning'],
  ];
}

export function customTheme(c: { bg: string; accent: string; text?: string; name?: string }): ThemeBase {
  const dark = isDark(c.bg);
  const text = c.text ?? (dark ? '#f1f1f5' : '#15141a');
  return {
    id: 'custom', name: c.name ?? 'Personalizado', group: dark ? 'dark' : 'light',
    bg: c.bg, sidebar: mix(c.bg, dark ? '#000000' : c.accent, dark ? 0.25 : 0.04), surface: mix(c.bg, dark ? '#ffffff' : '#ffffff', dark ? 0.05 : 0.6),
    text, muted: mix(text, c.bg, 0.4), accent: c.accent, swatch: [c.accent, c.bg, text],
  };
}

export { contrast };
