// Gráficos a partir de tabelas do editor, desenhados em canvas e inseridos como imagem PNG
// (clientes de e-mail não executam scripts; imagem funciona em qualquer um).
import type { Editor } from '@tiptap/core';

export type ChartType = 'bar' | 'hbar' | 'line' | 'area' | 'pie' | 'donut';

export interface TableData {
  headers: string[];
  rows: string[][];
  /** índices das colunas numéricas */
  numeric: number[];
  /** posição do nó tabela (para inserir o gráfico logo depois) */
  end: number;
}

export const CHART_COLORS = ['#5e3feb', '#f59f00', '#12b886', '#e64980', '#228be6', '#fd7e14', '#7950f2', '#40c057', '#fa5252', '#15aabf'];

/** Converte "R$ 1.234,56", "1,234.56", "45%" em número. */
export function parseNumber(raw: string): number | null {
  let s = raw.replace(/[^\d,.\-]/g, '');
  if (!/\d/.test(s)) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const dec = s.length - lastComma - 1;
    s = dec > 0 && dec <= 2 && (s.match(/,/g) ?? []).length === 1 ? s.replace(',', '.') : s.replace(/,/g, '');
  } else if ((s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, '');
  else if (lastDot >= 0 && s.length - lastDot - 1 === 3 && s.indexOf('.') > 0) s = s.replace('.', '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Lê a tabela onde está o cursor. */
export function tableAtSelection(editor: Editor): TableData | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name !== 'table') continue;
    const grid: string[][] = [];
    node.forEach((row) => {
      const cells: string[] = [];
      row.forEach((cell) => cells.push(cell.textContent.trim()));
      grid.push(cells);
    });
    if (grid.length < 2) return null;
    const width = Math.max(...grid.map((r) => r.length));
    const headers = grid[0].concat(Array(width - grid[0].length).fill(''));
    const rows = grid.slice(1).map((r) => r.concat(Array(width - r.length).fill(''))).filter((r) => r.some(Boolean));
    const numeric = headers.map((_, i) => i).filter((i) => rows.filter((r) => r[i]).length > 0 && rows.filter((r) => r[i]).every((r) => parseNumber(r[i]) !== null));
    return { headers, rows, numeric, end: $from.before(d) + node.nodeSize };
  }
  return null;
}

export interface ChartSpec {
  type: ChartType;
  title: string;
  labelCol: number;
  valueCols: number[];
  data: TableData;
}

const fmt = (n: number) => (Math.abs(n) >= 1000 ? n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));

/** Desenha o gráfico e devolve um PNG (data URL) em 2x para ficar nítido. */
export function renderChart(spec: ChartSpec, width = 600, height = 360): string {
  const scale = 2;
  const c = document.createElement('canvas');
  c.width = width * scale;
  c.height = height * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, width, height);
  const font = (w: string, s: number) => `${w} ${s}px -apple-system, 'Segoe UI', Roboto, Inter, Arial, sans-serif`;
  const labels = spec.data.rows.map((r) => r[spec.labelCol] || '');
  const series = spec.valueCols.map((ci) => ({ name: spec.data.headers[ci] || `#${ci + 1}`, values: spec.data.rows.map((r) => parseNumber(r[ci]) ?? 0) }));
  let top = 18;
  if (spec.title) {
    g.fillStyle = '#1f1f24';
    g.font = font('700', 17);
    g.textAlign = 'left';
    g.fillText(spec.title, 20, top + 14, width - 40);
    top += 30;
  }
  // legenda
  const legendItems = spec.type === 'pie' || spec.type === 'donut' ? labels : series.map((s) => s.name);
  g.font = font('500', 12);
  let lx = 20;
  let ly = top + 6;
  legendItems.forEach((name, i) => {
    const w = g.measureText(name).width + 28;
    if (lx + w > width - 16) { lx = 20; ly += 18; }
    g.fillStyle = CHART_COLORS[i % CHART_COLORS.length];
    g.beginPath(); g.roundRect(lx, ly - 9, 12, 12, 3); g.fill();
    g.fillStyle = '#4a4a55';
    g.textAlign = 'left';
    g.fillText(name, lx + 17, ly + 1);
    lx += w;
  });
  top = ly + 20;
  const area = { x: 56, y: top, w: width - 76, h: height - top - 40 };

  if (spec.type === 'pie' || spec.type === 'donut') {
    const vals = series[0]?.values.map((v) => Math.max(0, v)) ?? [];
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const r = Math.min(area.w, area.h + 30) / 2 - 6;
    const cx = width / 2;
    const cy = area.y + (height - area.y - 10) / 2;
    let a0 = -Math.PI / 2;
    vals.forEach((v, i) => {
      const a1 = a0 + (v / total) * Math.PI * 2;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
      g.fillStyle = CHART_COLORS[i % CHART_COLORS.length]; g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();
      const mid = (a0 + a1) / 2;
      const pct = Math.round((v / total) * 100);
      if (pct >= 4) {
        g.fillStyle = '#ffffff'; g.font = font('700', 12); g.textAlign = 'center';
        const rr = spec.type === 'donut' ? r * 0.78 : r * 0.62;
        g.fillText(`${pct}%`, cx + Math.cos(mid) * rr, cy + Math.sin(mid) * rr + 4);
      }
      a0 = a1;
    });
    if (spec.type === 'donut') {
      g.beginPath(); g.arc(cx, cy, r * 0.55, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
      g.fillStyle = '#1f1f24'; g.font = font('800', 18); g.textAlign = 'center'; g.fillText(fmt(total), cx, cy + 2);
      g.fillStyle = '#6b6b78'; g.font = font('500', 11); g.fillText('total', cx, cy + 18);
    }
    return c.toDataURL('image/png');
  }

  const all = series.flatMap((s) => s.values);
  const horizontal = spec.type === 'hbar';
  const maxV = Math.max(0, ...all);
  const minV = Math.min(0, ...all);
  const range = maxV - minV || 1;
  const nice = (() => { const step = Math.pow(10, Math.floor(Math.log10(range))); const n = range / step; return (n <= 2 ? 0.25 : n <= 5 ? 0.5 : 1) * step; })();
  const top2 = Math.ceil(maxV / nice) * nice || nice;
  const bottom = Math.floor(minV / nice) * nice;
  const span = top2 - bottom || 1;
  g.font = font('500', 11);
  g.strokeStyle = '#ecebf2';
  g.lineWidth = 1;
  g.fillStyle = '#6b6b78';
  // grade e eixo de valores
  for (let v = bottom; v <= top2 + 1e-9; v += nice) {
    if (horizontal) {
      const x = area.x + ((v - bottom) / span) * area.w;
      g.beginPath(); g.moveTo(x, area.y); g.lineTo(x, area.y + area.h); g.stroke();
      g.textAlign = 'center'; g.fillText(fmt(v), x, area.y + area.h + 16);
    } else {
      const y = area.y + area.h - ((v - bottom) / span) * area.h;
      g.beginPath(); g.moveTo(area.x, y); g.lineTo(area.x + area.w, y); g.stroke();
      g.textAlign = 'right'; g.fillText(fmt(v), area.x - 8, y + 4);
    }
  }
  const n = labels.length || 1;
  if (spec.type === 'bar' || spec.type === 'hbar') {
    const band = (horizontal ? area.h : area.w) / n;
    const inner = band * 0.72;
    const bw = inner / Math.max(1, series.length);
    series.forEach((s, si) => {
      g.fillStyle = CHART_COLORS[si % CHART_COLORS.length];
      s.values.forEach((v, i) => {
        if (horizontal) {
          const y = area.y + i * band + (band - inner) / 2 + si * bw;
          const x0 = area.x + ((0 - bottom) / span) * area.w;
          const x1 = area.x + ((v - bottom) / span) * area.w;
          g.beginPath(); g.roundRect(Math.min(x0, x1), y, Math.abs(x1 - x0), bw - 3, 4); g.fill();
        } else {
          const x = area.x + i * band + (band - inner) / 2 + si * bw;
          const y0 = area.y + area.h - ((0 - bottom) / span) * area.h;
          const y1 = area.y + area.h - ((v - bottom) / span) * area.h;
          g.beginPath(); g.roundRect(x, Math.min(y0, y1), bw - 3, Math.abs(y1 - y0), 4); g.fill();
        }
      });
    });
    g.fillStyle = '#4a4a55';
    g.font = font('500', 11);
    labels.forEach((l, i) => {
      if (horizontal) { g.textAlign = 'right'; g.fillText(l.slice(0, 8), area.x - 8, area.y + i * band + band / 2 + 4); }
      else { g.textAlign = 'center'; g.fillText(l.slice(0, Math.max(4, Math.floor(band / 7))), area.x + i * band + band / 2, area.y + area.h + 16); }
    });
    return c.toDataURL('image/png');
  }
  // linha / área
  const step = n > 1 ? area.w / (n - 1) : 0;
  series.forEach((s, si) => {
    const color = CHART_COLORS[si % CHART_COLORS.length];
    const pts = s.values.map((v, i) => [area.x + (n > 1 ? i * step : area.w / 2), area.y + area.h - ((v - bottom) / span) * area.h] as const);
    if (spec.type === 'area') {
      const base = area.y + area.h - ((0 - bottom) / span) * area.h;
      g.beginPath(); g.moveTo(pts[0][0], base);
      pts.forEach(([x, y]) => g.lineTo(x, y));
      g.lineTo(pts[pts.length - 1][0], base); g.closePath();
      g.globalAlpha = 0.18; g.fillStyle = color; g.fill(); g.globalAlpha = 1;
    }
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = color; g.lineWidth = 2.5; g.lineJoin = 'round'; g.stroke();
    pts.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = color; g.lineWidth = 2; g.stroke(); });
  });
  g.fillStyle = '#4a4a55';
  g.font = font('500', 11);
  g.textAlign = 'center';
  labels.forEach((l, i) => g.fillText(l.slice(0, 10), area.x + (n > 1 ? i * step : area.w / 2), area.y + area.h + 16));
  return c.toDataURL('image/png');
}
