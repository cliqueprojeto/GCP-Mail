// Utilidades de cor com foco em contraste (WCAG 2.x).

export type RGB = [number, number, number];

export function parseHex(hex: string): RGB {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function mix(a: string, b: string, amount: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  return toHex([0, 1, 2].map((i) => pa[i] + (pb[i] - pa[i]) * amount) as RGB);
}

export function isDark(hex: string): boolean {
  return luminance(hex) < 0.2;
}

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb([h, s, l]: [number, number, number]): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}

/**
 * Ajusta a luminosidade de `fg` (preservando matiz) até atingir `ratio` sobre `bg`.
 * Em fundo escuro clareia; em fundo claro escurece. Se não atingir, cai para branco/preto.
 */
export function ensureContrast(fg: string, bg: string, ratio = 4.5): string {
  if (contrast(fg, bg) >= ratio) return fg;
  const [h, s, l0] = rgbToHsl(parseHex(fg));
  const lighten = isDark(bg) || luminance(bg) < 0.35;
  for (let i = 1; i <= 40; i++) {
    const l = lighten ? Math.min(1, l0 + i * 0.025) : Math.max(0, l0 - i * 0.025);
    const c = toHex(hslToRgb([h, s, l]));
    if (contrast(c, bg) >= ratio) return c;
  }
  return bestText(bg);
}

/** Texto legível (quase branco ou quase preto) sobre uma cor de fundo. */
export function bestText(bg: string, light = '#ffffff', dark = '#111018'): string {
  return contrast(light, bg) >= contrast(dark, bg) ? light : dark;
}

export function alpha(hex: string, a: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Escurece uma cor até o texto branco atingir o contraste pedido (fundos de botões ativos). */
export function forWhiteText(color: string, ratio = 4.6): string {
  return ensureContrast(color, '#ffffff', ratio);
}
