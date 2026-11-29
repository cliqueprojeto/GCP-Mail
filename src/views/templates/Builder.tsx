// Construtor de e-mails por blocos (arrastar e soltar), no estilo Mailchimp/Brevo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify, ArrowDown, ArrowLeft, ArrowUp, BarChart3, CalendarDays, ChevronLeft, ChevronRight, CircleDot, ClipboardList, Code2, Copy,
  Download, GripVertical, Hand, Heading, Image as ImageIcon, LayoutGrid, LayoutTemplate, Maximize, Menu as MenuIcon, Minus, Monitor,
  MousePointerClick, MoveVertical, Paintbrush, PanelTop, Pilcrow, Plus, Quote, Redo2, Save, Send, Settings2, Share2, Shapes, ShoppingBag,
  Smartphone, Sparkles, Stamp, Table, Tablet, Trash2, Type, Undo2, Video, Wand2, Layers, Columns3,
} from 'lucide-react';
import { Button, IconButton, Input, Modal, Select, Spinner } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { aiRun } from '../../lib/ai';
import { loadPreviewFonts } from '../../lib/fonts';
import {
  cloneDesign, LAYOUT_SPECS, newBlock, newRow, normalizeDesign, ratiosFromSpec, reid, uid, type Block, type BlockType, type DesignSettings, type EmailDesign, type Row,
} from '../../lib/blocks/model';
import { designToText, renderBlockHtml, renderEmail } from '../../lib/blocks/render';
import { inlineDataImages } from '../../lib/blocks/attachments';
import { ColorField, FontField, Prop, RangeField, TextField } from './fields';
import { BlockProps } from './BlockProps';
import './builder.css';

type Sel = { kind: 'block'; id: string } | { kind: 'row'; id: string } | { kind: 'global' };

interface PaletteItem { key: string; type: BlockType; icon: React.ReactNode; label: string; patch?: Record<string, unknown> }

const DT = 'application/x-gcp-mk';
const PREVIEW_WIDTHS = [
  { w: 980, kind: 'pc' }, { w: 800, kind: 'pc' }, { w: 640, kind: 'pc' }, { w: 768, kind: 'tablet' }, { w: 375, kind: 'mobile' },
] as const;

/** Presets de estilo (aba Estilos). */
const STYLE_PRESETS: { id: string; settings: Partial<DesignSettings>; swatch: string[] }[] = [
  { id: 'classic', swatch: ['#f4f1ea', '#ffffff', '#2c2c2c', '#8b5e34'], settings: { background: '#f4f1ea', contentBackground: '#ffffff', textColor: '#2c2c2c', headingColor: '#1a1a1a', linkColor: '#8b5e34', fontFamily: "Georgia, 'Times New Roman', serif", buttonBg: '#8b5e34', buttonColor: '#ffffff', buttonRadius: 2, radius: 4 } },
  { id: 'modern', swatch: ['#eef2ff', '#ffffff', '#1e1b4b', '#4f46e5'], settings: { background: '#eef2ff', contentBackground: '#ffffff', textColor: '#312e81', headingColor: '#1e1b4b', linkColor: '#4f46e5', fontFamily: "'Inter', Arial, Helvetica, sans-serif", buttonBg: '#4f46e5', buttonColor: '#ffffff', buttonRadius: 10, radius: 16 } },
  { id: 'dark', swatch: ['#0b0b10', '#17171f', '#e6e6ef', '#a78bfa'], settings: { background: '#0b0b10', contentBackground: '#17171f', textColor: '#d4d4e0', headingColor: '#ffffff', linkColor: '#a78bfa', fontFamily: "'Montserrat', Arial, Helvetica, sans-serif", buttonBg: '#a78bfa', buttonColor: '#0b0b10', buttonRadius: 8, radius: 12 } },
  { id: 'cultural', swatch: ['#fff0f6', '#ffffff', '#2b1d3a', '#e64980'], settings: { background: '#fff0f6', contentBackground: '#ffffff', textColor: '#3b2a4d', headingColor: '#5e3feb', linkColor: '#e64980', fontFamily: "'Poppins', Arial, Helvetica, sans-serif", buttonBg: '#e64980', buttonColor: '#ffffff', buttonRadius: 99, radius: 18 } },
  { id: 'minimal', swatch: ['#ffffff', '#ffffff', '#222222', '#222222'], settings: { background: '#ffffff', contentBackground: '#ffffff', textColor: '#333333', headingColor: '#111111', linkColor: '#111111', fontFamily: 'Helvetica, Arial, sans-serif', buttonBg: '#111111', buttonColor: '#ffffff', buttonRadius: 0, radius: 0 } },
];

export interface BuilderProps {
  initial: EmailDesign;
  name: string;
  /** Retorne false para indicar que o salvamento continua em outro passo (ex.: diálogo de detalhes). */
  onSave: (design: EmailDesign, name: string, html: string) => Promise<void | boolean> | void | boolean;
  onClose: () => void;
  saveLabel?: string;
}

function findBlock(d: EmailDesign, id: string): { row: Row; col: number; index: number; block: Block } | null {
  for (const row of d.rows) for (let c = 0; c < row.cells.length; c++) {
    const i = row.cells[c].findIndex((b) => b.id === id);
    if (i >= 0) return { row, col: c, index: i, block: row.cells[c][i] };
  }
  return null;
}

export function downloadHtml(name: string, html: string) {
  const file = `${name.replace(/[^\w\-À-ú ]+/g, '').trim() || 'modelo'}.html`;
  // No app nativo usa o diálogo de salvar do sistema; no navegador, download.
  void import('../calendar/fileio').then((m) => m.saveTextFile(file, html, 'text/html'));
}

const stored = (k: string, def: number) => { try { const v = Number(localStorage.getItem(k)); return v > 0 ? v : def; } catch { return def; } };
const storedBool = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

function LayoutPreview({ spec }: { spec: number[] }) {
  return <span className="mk-lp">{spec.map((r, i) => <i key={i} style={{ flex: r }} />)}</span>;
}

export function Builder({ initial, name: initialName, onSave, onClose, saveLabel }: BuilderProps) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const accounts = useApp((s) => s.accounts);
  const [design, setDesign] = useState<EmailDesign>(() => normalizeDesign(cloneDesign(initial)));
  const [name, setName] = useState(initialName);
  const [past, setPast] = useState<EmailDesign[]>([]);
  const [future, setFuture] = useState<EmailDesign[]>([]);
  const [sel, setSel] = useState<Sel>({ kind: 'global' });
  const [previewW, setPreviewW] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 700 ? 375 : stored('gcp-builder-preview', 980)));
  const [zoom, setZoom] = useState(1);
  const [leftTab, setLeftTab] = useState<'blocks' | 'layouts' | 'styles'>('blocks');
  const [tab, setTab] = useState<'blocks' | 'canvas' | 'props'>('canvas');
  const [dropAt, setDropAt] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [leftW, setLeftW] = useState(() => stored('gcp-builder-left', 300));
  const [rightW, setRightW] = useState(() => stored('gcp-builder-right', 330));
  const [leftCollapsed, setLeftCollapsed] = useState(() => storedBool('gcp-builder-left-c'));
  const [rightCollapsed, setRightCollapsed] = useState(() => storedBool('gcp-builder-right-c'));
  const [hand, setHand] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { loadPreviewFonts(); }, []);
  // Ao abrir, ajusta o zoom se a largura de visualização não couber na tela.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && el.clientWidth > 0 && el.clientWidth < Math.min(previewW, design.settings.width + 72) + 48) fit();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (window.innerWidth >= 700) store('gcp-builder-preview', String(previewW)); }, [previewW]);
  useEffect(() => { store('gcp-builder-left', String(leftW)); store('gcp-builder-right', String(rightW)); }, [leftW, rightW]);
  useEffect(() => { store('gcp-builder-left-c', leftCollapsed ? '1' : '0'); store('gcp-builder-right-c', rightCollapsed ? '1' : '0'); }, [leftCollapsed, rightCollapsed]);

  /** Aplica uma alteração com histórico (desfazer/refazer). */
  const change = useCallback((fn: (d: EmailDesign) => void) => {
    setDesign((cur) => {
      const next = cloneDesign(cur);
      fn(next);
      setPast((p) => [...p.slice(-60), cur]);
      setFuture([]);
      return next;
    });
    setDirty(true);
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (!p.length) return p;
      const prev = p[p.length - 1];
      setDesign((cur) => { setFuture((f) => [cur, ...f]); return prev; });
      return p.slice(0, -1);
    });
  }, []);
  const redo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const nxt = f[0];
      setDesign((cur) => { setPast((p) => [...p, cur]); return nxt; });
      return f.slice(1);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]');
      if (e.key === 'Control') setHand(true);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) { e.preventDefault(); undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) && !typing) { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && sel.kind === 'block') { e.preventDefault(); removeBlock(sel.id); }
    };
    const onUp = (e: KeyboardEvent) => { if (e.key === 'Control') setHand(false); };
    const onBlur = () => setHand(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', onBlur); };
  });

  const html = useMemo(() => renderEmail(design), [design]);

  const save = async () => {
    setSaving(true);
    try { const r = await onSave(design, name.trim() || t('mk.untitled'), html); if (r !== false) { setDirty(false); toast(t('mk.saved'), 'success'); } }
    catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setSaving(false); }
  };

  // ---------- paleta ----------
  const CONTENT: PaletteItem[] = [
    { key: 'h1', type: 'heading', icon: <Heading size={18} />, label: t('mk.pal.title'), patch: { level: 1, text: t('mk.pal.titleText') } },
    { key: 'p', type: 'text', icon: <Pilcrow size={18} />, label: t('mk.pal.paragraph'), patch: { html: t('mk.pal.paragraphText') } },
    { key: 'text', type: 'text', icon: <Type size={18} />, label: t('mk.block.text') },
    { key: 'menu', type: 'menu', icon: <MenuIcon size={18} />, label: t('mk.block.menu') },
    { key: 'image', type: 'image', icon: <ImageIcon size={18} />, label: t('mk.block.image') },
    { key: 'button', type: 'button', icon: <MousePointerClick size={18} />, label: t('mk.block.button') },
    { key: 'shape', type: 'shape', icon: <CircleDot size={18} />, label: t('mk.block.shape') },
    { key: 'divider', type: 'divider', icon: <Minus size={18} />, label: t('mk.block.divider') },
    { key: 'spacer', type: 'spacer', icon: <MoveVertical size={18} />, label: t('mk.block.spacer') },
    { key: 'social', type: 'social', icon: <Share2 size={18} />, label: t('mk.pal.social') },
    { key: 'html', type: 'html', icon: <Code2 size={18} />, label: 'HTML' },
  ];
  const SPECIAL: PaletteItem[] = [
    { key: 'video', type: 'video', icon: <Video size={18} />, label: t('mk.pal.youtube') },
    { key: 'table', type: 'table', icon: <Table size={18} />, label: t('mk.block.table') },
    { key: 'products', type: 'products', icon: <ShoppingBag size={18} />, label: t('mk.block.products') },
    { key: 'plans', type: 'plans', icon: <BarChart3 size={18} />, label: t('mk.block.plans') },
    { key: 'survey', type: 'survey', icon: <ClipboardList size={18} />, label: t('mk.block.survey') },
    { key: 'icons', type: 'icons', icon: <Shapes size={18} />, label: t('mk.block.icons') },
  ];
  const SECTIONS: PaletteItem[] = [
    { key: 'logo', type: 'logo', icon: <Stamp size={18} />, label: t('mk.block.logo') },
    { key: 'hero', type: 'hero', icon: <PanelTop size={18} />, label: t('mk.block.hero') },
    { key: 'card', type: 'card', icon: <ShoppingBag size={18} />, label: t('mk.block.card') },
    { key: 'event', type: 'event', icon: <CalendarDays size={18} />, label: t('mk.block.event') },
    { key: 'quote', type: 'quote', icon: <Quote size={18} />, label: t('mk.block.quote') },
    { key: 'footer', type: 'footer', icon: <AlignJustify size={18} />, label: t('mk.block.footer') },
  ];
  const ALL = [...CONTENT, ...SPECIAL, ...SECTIONS];
  const iconFor = (type: BlockType) => ALL.find((x) => x.type === type)?.icon ?? <Layers size={18} />;
  const blockLabel = (type: BlockType) => t(`mk.block.${type}`);

  /** Cria um bloco já com o estilo padrão do e-mail (botões) e o remetente (pesquisas). */
  const makeBlock = (key: string): Block => {
    const item = ALL.find((x) => x.key === key) ?? { type: key as BlockType };
    const blk = { ...newBlock(item.type), ...(('patch' in item && item.patch) || {}) } as Block;
    const s = design.settings;
    if (blk.type === 'button') Object.assign(blk, { bg: s.buttonBg ?? blk.bg, color: s.buttonColor ?? blk.color, radius: s.buttonRadius ?? blk.radius });
    if (blk.type === 'survey' && accounts[0]) blk.target = `mailto:${accounts[0].email}`;
    if (blk.type === 'products' || blk.type === 'plans') Object.assign(blk, blk.type === 'products' ? { buttonBg: s.buttonBg ?? blk.buttonBg } : { accent: s.buttonBg ?? blk.accent });
    return blk;
  };

  // ---------- operações ----------
  const insertBlock = (key: string, rowId?: string, col = 0, index?: number) => {
    const blk = makeBlock(key);
    change((d) => {
      const row = rowId ? d.rows.find((r) => r.id === rowId) : undefined;
      if (row) { const cell = row.cells[Math.min(col, row.cells.length - 1)]; cell.splice(index ?? cell.length, 0, blk); }
      else d.rows.push(newRow(1, [[blk]]));
    });
    setSel({ kind: 'block', id: blk.id });
  };
  const insertRow = (at: number, spec: number[], key?: string) => {
    const r = newRow(spec.length, undefined, ratiosFromSpec(spec));
    if (key) r.cells[0].push(makeBlock(key));
    change((d) => { d.rows.splice(at, 0, r); });
    setSel(key ? { kind: 'block', id: r.cells[0][0].id } : { kind: 'row', id: r.id });
  };
  const removeBlock = (id: string) => { change((d) => { const f = findBlock(d, id); if (f) f.row.cells[f.col].splice(f.index, 1); }); setSel({ kind: 'global' }); };
  const duplicateBlock = (id: string) => change((d) => { const f = findBlock(d, id); if (f) f.row.cells[f.col].splice(f.index + 1, 0, reid(f.block)); });
  const moveBlock = (id: string, dir: -1 | 1) => change((d) => {
    const f = findBlock(d, id);
    if (!f) return;
    const cell = f.row.cells[f.col];
    const j = f.index + dir;
    if (j >= 0 && j < cell.length) { [cell[f.index], cell[j]] = [cell[j], cell[f.index]]; return; }
    const ri = d.rows.indexOf(f.row);
    const target = d.rows[ri + dir];
    if (!target) return;
    cell.splice(f.index, 1);
    const tc = target.cells[Math.min(f.col, target.cells.length - 1)];
    if (dir < 0) tc.push(f.block); else tc.unshift(f.block);
  });
  const moveBlockTo = (id: string, rowId: string, col: number, index: number) => change((d) => {
    const f = findBlock(d, id);
    const row = d.rows.find((r) => r.id === rowId);
    if (!f || !row) return;
    f.row.cells[f.col].splice(f.index, 1);
    const adj = f.row.id === rowId && f.col === col && f.index < index ? index - 1 : index;
    row.cells[col].splice(adj, 0, f.block);
  });
  const moveRow = (id: string, dir: -1 | 1) => change((d) => { const i = d.rows.findIndex((r) => r.id === id); const j = i + dir; if (i >= 0 && j >= 0 && j < d.rows.length) [d.rows[i], d.rows[j]] = [d.rows[j], d.rows[i]]; });
  const moveRowTo = (id: string, at: number) => change((d) => { const i = d.rows.findIndex((r) => r.id === id); if (i < 0) return; const [r] = d.rows.splice(i, 1); d.rows.splice(i < at ? at - 1 : at, 0, r); });
  const removeRow = (id: string) => { change((d) => { d.rows = d.rows.filter((r) => r.id !== id); }); setSel({ kind: 'global' }); };
  const duplicateRow = (id: string) => change((d) => { const i = d.rows.findIndex((r) => r.id === id); if (i >= 0) d.rows.splice(i + 1, 0, reid(d.rows[i])); });
  const patchBlock = (id: string, patch: Partial<Block>) => change((d) => { const f = findBlock(d, id); if (f) Object.assign(f.block, patch); });
  const patchRow = (id: string, patch: Partial<Row>) => change((d) => { const r = d.rows.find((x) => x.id === id); if (r) Object.assign(r, patch); });
  const patchSettings = (patch: Partial<DesignSettings>) => change((d) => { Object.assign(d.settings, patch); });
  const setLayout = (id: string, spec: number[]) => change((d) => {
    const r = d.rows.find((x) => x.id === id);
    if (!r) return;
    const cols = spec.length;
    const cells: Block[][] = Array.from({ length: cols }, () => []);
    r.cells.forEach((c, i) => { cells[Math.min(i, cols - 1)].push(...c); });
    r.columns = cols; r.ratios = ratiosFromSpec(spec); r.cells = cells;
  });

  // ---------- arrastar e soltar ----------
  const onDragStartPalette = (e: React.DragEvent, payload: string) => { e.dataTransfer.setData(DT, payload); e.dataTransfer.effectAllowed = 'copyMove'; };
  const readDrag = (e: React.DragEvent) => e.dataTransfer.getData(DT);
  const dropBetweenRows = (e: React.DragEvent, at: number) => {
    e.preventDefault(); e.stopPropagation(); setDropAt(null);
    const pl = readDrag(e);
    if (pl.startsWith('block:')) insertRow(at, [1], pl.slice(6));
    else if (pl.startsWith('layout:')) { const l = LAYOUT_SPECS.find((x) => x.key === pl.slice(7)); if (l) insertRow(at, l.spec); }
    else if (pl.startsWith('row:')) moveRowTo(pl.slice(4), at);
    else if (pl.startsWith('move:')) {
      const id = pl.slice(5);
      const r = newRow(1);
      change((d) => { const f = findBlock(d, id); if (!f) return; f.row.cells[f.col].splice(f.index, 1); r.cells[0].push(f.block); d.rows.splice(at, 0, r); });
    }
  };
  const dropInCell = (e: React.DragEvent, rowId: string, col: number, index: number) => {
    e.preventDefault(); e.stopPropagation(); setDropAt(null);
    const pl = readDrag(e);
    if (pl.startsWith('block:')) insertBlock(pl.slice(6), rowId, col, index);
    else if (pl.startsWith('move:')) moveBlockTo(pl.slice(5), rowId, col, index);
    else if (pl.startsWith('layout:')) { const ri = design.rows.findIndex((r) => r.id === rowId); const l = LAYOUT_SPECS.find((x) => x.key === pl.slice(7)); if (l) insertRow(ri + 1, l.spec); }
  };
  const over = (key: string) => (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); if (dropAt !== key) setDropAt(key); };

  // ---------- zoom e mão ----------
  const fit = () => {
    const el = scrollRef.current;
    if (!el) return;
    const target = Math.min(previewW, design.settings.width + 72);
    setZoom(Math.max(0.25, Math.min(2, Math.floor(((el.clientWidth - 40) / (target + 48)) * 100) / 100)));
    requestAnimationFrame(() => requestAnimationFrame(() => { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; }));
  };
  const panRef = useRef<{ x: number; y: number; sl: number; st: number; moved: boolean } | null>(null);
  const onPanDown = (e: React.MouseEvent) => {
    const el = scrollRef.current;
    if (!el || e.button !== 0) return;
    const onBlock = (e.target as HTMLElement).closest('.mk-block, .mk-row-tools, .mk-block-tools, .mk-cell-drop, .mk-row-drop, input, textarea, [contenteditable="true"]');
    if (onBlock && !e.ctrlKey && !hand) return;
    panRef.current = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop, moved: false };
    if (e.ctrlKey || hand) e.preventDefault();
  };
  useEffect(() => {
    const move = (e: MouseEvent) => {
      const pr = panRef.current; const el = scrollRef.current;
      if (!pr || !el) return;
      const dx = e.clientX - pr.x; const dy = e.clientY - pr.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) pr.moved = true;
      if (pr.moved) { el.scrollLeft = pr.sl - dx; el.scrollTop = pr.st - dy; el.classList.add('is-panning'); }
    };
    const up = () => { const pr = panRef.current; panRef.current = null; scrollRef.current?.classList.remove('is-panning'); if (pr?.moved) { const stop = (ev: MouseEvent) => { ev.stopPropagation(); window.removeEventListener('click', stop, true); }; window.addEventListener('click', stop, true); setTimeout(() => window.removeEventListener('click', stop, true), 0); } };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
  }, []);
  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom((z) => Math.max(0.25, Math.min(2, Math.round((z - e.deltaY * 0.0015) * 100) / 100)));
  };

  // ---------- redimensionar painéis ----------
  const startResize = (side: 'left' | 'right') => (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = side === 'left' ? leftW : rightW;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (side === 'left') setLeftW(Math.max(220, Math.min(480, startW + dx)));
      else setRightW(Math.max(260, Math.min(560, startW - dx)));
    };
    const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); document.body.classList.remove('mk-resizing'); };
    document.body.classList.add('mk-resizing');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selected = sel.kind === 'block' ? findBlock(design, sel.id) : null;
  const selectedRow = sel.kind === 'row' ? design.rows.find((r) => r.id === sel.id) ?? null : null;
  const stacked = previewW < design.settings.width + 20;
  const emailW = Math.min(design.settings.width, previewW - 24);
  const s = design.settings;

  // ---------- render ----------
  const tile = (p: PaletteItem) => (
    <button key={p.key} type="button" className="mk-tile" draggable onDragStart={(e) => onDragStartPalette(e, `block:${p.key}`)} title={p.label}
      onClick={() => { const r = sel.kind === 'row' ? selectedRow : selected?.row; if (r) insertBlock(p.key, r.id, selected?.col ?? 0, selected ? selected.index + 1 : undefined); else insertRow(design.rows.length, [1], p.key); setTab('canvas'); }}>
      <span className="mk-tile-icon">{p.icon}</span>
      <span className="mk-tile-label">{p.label}</span>
    </button>
  );

  const blocksTab = (
    <div className="mk-pal-scroll">
      <div className="section-label">{t('mk.pal.content')}</div>
      <div className="mk-palette-grid">{CONTENT.map(tile)}</div>
      <div className="section-label">{t('mk.pal.special')}</div>
      <div className="mk-palette-grid">{SPECIAL.map(tile)}</div>
      <div className="section-label">{t('mk.pal.sections')}</div>
      <div className="mk-palette-grid">{SECTIONS.map(tile)}</div>
      <p className="mk-hint">{t('mk.dragHint')}</p>
    </div>
  );

  const layoutsTab = (
    <div className="mk-pal-scroll">
      <p className="mk-hint mk-hint-top">{t('mk.layoutsHint')}</p>
      <div className="mk-layout-grid">
        {LAYOUT_SPECS.map((l) => (
          <button key={l.key} type="button" className="mk-layout-card" draggable onDragStart={(e) => onDragStartPalette(e, `layout:${l.key}`)}
            onClick={() => { insertRow(selectedRow ? design.rows.indexOf(selectedRow) + 1 : design.rows.length, l.spec); setTab('canvas'); }}
            title={ratiosFromSpec(l.spec).map((r) => `${Math.round(r)}%`).join(' / ')}>
            <LayoutPreview spec={l.spec} />
            <span>{l.spec.length > 1 && l.spec.every((x) => x === 1) ? t('mk.nColumns', { n: l.spec.length }) : l.spec.length === 1 ? t('mk.oneColumn') : l.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const stylesTab = (
    <div className="mk-pal-scroll mk-styles">
      <div className="section-label">{t('mk.stylePresets')}</div>
      <div className="mk-style-presets">
        {STYLE_PRESETS.map((sp) => (
          <button key={sp.id} type="button" className="mk-style-preset" onClick={() => change((d) => {
            Object.assign(d.settings, sp.settings);
            for (const blk of d.rows.flatMap((r) => r.cells.flat())) if (blk.type === 'button') Object.assign(blk, { bg: sp.settings.buttonBg, color: sp.settings.buttonColor, radius: sp.settings.buttonRadius });
          })}>
            <span className="mk-style-sw">{sp.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
            <span style={{ fontFamily: sp.settings.fontFamily }}>{t(`mk.style.${sp.id}`)}</span>
          </button>
        ))}
      </div>
      <TextField label={t('mk.preheader')} value={s.preheader} placeholder={t('mk.preheaderHint')} onChange={(v) => patchSettings({ preheader: v })} />
      <RangeField label={t('mk.emailWidth')} value={s.width} min={480} max={800} step={10} onChange={(v) => patchSettings({ width: v })} />
      <FontField label={t('mk.font')} value={s.fontFamily} onChange={(v) => v && patchSettings({ fontFamily: v })} />
      <RangeField label={t('mk.baseFontSize')} value={s.fontSize ?? 15} min={12} max={20} onChange={(v) => patchSettings({ fontSize: v })} />
      <ColorField label={t('mk.pageBackground')} value={s.background} onChange={(v) => patchSettings({ background: v })} />
      <ColorField label={t('mk.contentBackground')} value={s.contentBackground} onChange={(v) => patchSettings({ contentBackground: v })} />
      <ColorField label={t('mk.textColor')} value={s.textColor} onChange={(v) => patchSettings({ textColor: v })} />
      <ColorField label={t('mk.headingColor')} value={s.headingColor} onChange={(v) => patchSettings({ headingColor: v })} />
      <ColorField label={t('mk.linkColor')} value={s.linkColor} onChange={(v) => patchSettings({ linkColor: v })} />
      <RangeField label={t('mk.containerRadius')} value={s.radius ?? 12} min={0} max={32} onChange={(v) => patchSettings({ radius: v })} />
      <div className="section-label">{t('mk.buttonDefaults')}</div>
      <ColorField label={t('mk.buttonColor')} value={s.buttonBg} onChange={(v) => patchSettings({ buttonBg: v })} />
      <ColorField label={t('mk.buttonText')} value={s.buttonColor} onChange={(v) => patchSettings({ buttonColor: v })} />
      <RangeField label={t('mk.radius')} value={s.buttonRadius ?? 8} min={0} max={40} onChange={(v) => patchSettings({ buttonRadius: v })} />
      <Button size="sm" icon={<Paintbrush size={14} />} onClick={() => change((d) => { for (const blk of d.rows.flatMap((r) => r.cells.flat())) if (blk.type === 'button') Object.assign(blk, { bg: d.settings.buttonBg, color: d.settings.buttonColor, radius: d.settings.buttonRadius }); })}>{t('mk.applyToButtons')}</Button>
      <div className="mk-merge-help">
        <strong>{t('mk.mergeTags')}</strong>
        <p>{t('mk.mergeTagsHelp')}</p>
        <code>{'{{nome}} {{primeiro_nome}} {{email}} {{empresa}} {{unsubscribe}}'}</code>
      </div>
    </div>
  );

  const left = (
    <aside className={`mk-left ${leftCollapsed ? 'is-collapsed' : ''}`} style={{ width: leftCollapsed ? 44 : leftW }}>
      {leftCollapsed ? (
        <div className="mk-rail">
          <IconButton size="sm" label={t('mk.expandPanel')} icon={<ChevronRight size={16} />} onClick={() => setLeftCollapsed(false)} />
          <IconButton size="sm" label={t('mk.tab.blocks')} icon={<LayoutGrid size={16} />} onClick={() => { setLeftCollapsed(false); setLeftTab('blocks'); }} />
          <IconButton size="sm" label={t('mk.layouts')} icon={<Columns3 size={16} />} onClick={() => { setLeftCollapsed(false); setLeftTab('layouts'); }} />
          <IconButton size="sm" label={t('mk.styles')} icon={<Paintbrush size={16} />} onClick={() => { setLeftCollapsed(false); setLeftTab('styles'); }} />
        </div>
      ) : (
        <>
          <div className="mk-panel-head">
            <div className="grow">
              <strong>{t('mk.builderTitle')}</strong>
              <span>{t('mk.builderSub')}</span>
            </div>
            <IconButton size="sm" className="mk-collapse" label={t('mk.collapsePanel')} icon={<ChevronLeft size={16} />} onClick={() => setLeftCollapsed(true)} />
          </div>
          <div className="mk-left-tabs" role="tablist">
            {([['blocks', <Layers key="b" size={16} />, t('mk.tab.blocks')], ['layouts', <LayoutGrid key="l" size={16} />, t('mk.layoutsTab')], ['styles', <Paintbrush key="s" size={16} />, t('mk.styles')]] as const).map(([k, icon, label]) => (
              <button key={k} type="button" role="tab" aria-selected={leftTab === k} className={leftTab === k ? 'is-active' : ''} onClick={() => setLeftTab(k)}>{icon}<span>{label}</span></button>
            ))}
          </div>
          {leftTab === 'blocks' && blocksTab}
          {leftTab === 'layouts' && layoutsTab}
          {leftTab === 'styles' && stylesTab}
        </>
      )}
    </aside>
  );

  const canvas = (
    <div ref={scrollRef} className={`mk-canvas-scroll ${hand ? 'is-hand' : ''}`} onMouseDown={onPanDown} onWheel={onWheel} onClick={(e) => { if (!(e.target as HTMLElement).closest('.mk-block, .mk-row')) setSel({ kind: 'global' }); }}>
      <div className="mk-zoom" style={{ zoom }}>
        <div className="mk-viewport" style={{ width: previewW, background: s.background }}>
          <div className={`mk-canvas ${stacked ? 'is-stacked' : ''}`} style={{ width: emailW, background: s.contentBackground, fontFamily: s.fontFamily, borderRadius: s.radius ?? 12 }}>
            {design.rows.length === 0 && (
              <div className={`mk-empty-drop ${dropAt === 'r0' ? 'is-over' : ''}`} onDragOver={over('r0')} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropBetweenRows(e, 0)}>
                <span className="mk-empty-icon"><LayoutTemplate size={28} /></span>
                <strong>{t('mk.emptyCanvas')}</strong>
                <span>{t('mk.emptyCanvasHint')}</span>
              </div>
            )}
            {design.rows.map((row, ri) => (
              <div key={row.id}>
                <div className={`mk-row-drop ${dropAt === `r${ri}` ? 'is-over' : ''}`} onDragOver={over(`r${ri}`)} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropBetweenRows(e, ri)} />
                <div className={`mk-row ${sel.kind === 'row' && sel.id === row.id ? 'is-selected' : ''}`} style={{ background: row.background, padding: row.padding }}
                  onClick={(e) => { e.stopPropagation(); setSel({ kind: 'row', id: row.id }); }}>
                  <div className="mk-row-tools" onClick={(e) => e.stopPropagation()}>
                    <span className="mk-row-handle" draggable onDragStart={(e) => onDragStartPalette(e, `row:${row.id}`)} title={t('mk.dragRow')}><GripVertical size={14} /></span>
                    <span className="mk-row-name">{t('mk.row')} · {row.cells.length}</span>
                    <button type="button" title={t('mk.moveUp')} aria-label={t('mk.moveUp')} onClick={() => moveRow(row.id, -1)}><ArrowUp size={13} /></button>
                    <button type="button" title={t('mk.moveDown')} aria-label={t('mk.moveDown')} onClick={() => moveRow(row.id, 1)}><ArrowDown size={13} /></button>
                    <button type="button" title={t('mk.duplicate')} aria-label={t('mk.duplicate')} onClick={() => duplicateRow(row.id)}><Copy size={13} /></button>
                    <button type="button" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => removeRow(row.id)}><Trash2 size={13} /></button>
                  </div>
                  <div className={`mk-cols ${stacked ? 'stack' : ''}`}>
                    {row.cells.map((cell, ci) => {
                      const colW = (emailW - row.padding * 2) * ((stacked ? 100 : row.ratios[ci] ?? 100) / 100);
                      return (
                        <div key={ci} className="mk-col" style={{ flex: stacked ? '1 1 100%' : `0 0 ${row.ratios[ci]}%` }}>
                          {cell.map((blk, bi) => (
                            <div key={blk.id}>
                              <div className={`mk-cell-drop ${dropAt === `${row.id}:${ci}:${bi}` ? 'is-over' : ''}`} onDragOver={over(`${row.id}:${ci}:${bi}`)} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropInCell(e, row.id, ci, bi)} />
                              <BlockView block={blk} width={colW} design={design} selected={sel.kind === 'block' && sel.id === blk.id} label={blockLabel(blk.type)}
                                onSelect={() => { setSel({ kind: 'block', id: blk.id }); if (rightCollapsed) setRightCollapsed(false); }}
                                onPatch={(pp) => patchBlock(blk.id, pp)}
                                onUp={() => moveBlock(blk.id, -1)} onDown={() => moveBlock(blk.id, 1)}
                                onDuplicate={() => duplicateBlock(blk.id)} onDelete={() => removeBlock(blk.id)}
                                onDragStart={(e) => onDragStartPalette(e, `move:${blk.id}`)} t={t} />
                            </div>
                          ))}
                          <div className={`mk-cell-drop end ${cell.length === 0 ? 'empty' : ''} ${dropAt === `${row.id}:${ci}:end` ? 'is-over' : ''}`} onDragOver={over(`${row.id}:${ci}:end`)} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropInCell(e, row.id, ci, cell.length)}>
                            {cell.length === 0 && <span>{t('mk.dropHere')}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
            {design.rows.length > 0 && <div className={`mk-row-drop last ${dropAt === `r${design.rows.length}` ? 'is-over' : ''}`} onDragOver={over(`r${design.rows.length}`)} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropBetweenRows(e, design.rows.length)} />}
          </div>
        </div>
      </div>
    </div>
  );

  const quick: [string, string][] = [['h1', t('mk.pal.title')], ['products', t('mk.block.products')], ['plans', t('mk.block.plans')], ['survey', t('mk.block.survey')]];
  const props = (
    <div className="mk-props">
      {(selected || selectedRow) && (
        <div className="mk-props-head">
          <span className="mk-props-icon">{selected ? iconFor(selected.block.type) : <Columns3 size={18} />}</span>
          <strong>{selected ? blockLabel(selected.block.type) : t('mk.row')}</strong>
          <button type="button" className="mk-link" onClick={() => setSel({ kind: 'global' })}>{t('mk.deselect')}</button>
        </div>
      )}
      <div className="mk-props-body">
        {selected && <BlockProps key={selected.block.id} block={selected.block} onPatch={(pp) => patchBlock(selected.block.id, pp)} t={t} />}
        {selectedRow && (
          <>
            <Prop label={t('mk.layout')}>
              <div className="mk-layout-grid compact">
                {LAYOUT_SPECS.map((l) => {
                  const active = selectedRow.cells.length === l.spec.length && ratiosFromSpec(l.spec).every((r, i) => Math.abs(r - (selectedRow.ratios[i] ?? 0)) < 1);
                  return <button key={l.key} type="button" className={`mk-layout-card ${active ? 'is-active' : ''}`} title={l.label} onClick={() => setLayout(selectedRow.id, l.spec)}><LayoutPreview spec={l.spec} /></button>;
                })}
              </div>
            </Prop>
            <ColorField label={t('mk.background')} value={selectedRow.background} onChange={(v) => patchRow(selectedRow.id, { background: v })} />
            <button type="button" className="mk-link" onClick={() => patchRow(selectedRow.id, { background: undefined })}>{t('mk.clearBackground')}</button>
            <RangeField label={t('mk.padding')} value={selectedRow.padding} min={0} max={64} onChange={(v) => patchRow(selectedRow.id, { padding: v })} />
          </>
        )}
        {sel.kind === 'global' && (
          <div className="mk-props-empty">
            <span className="mk-props-empty-icon"><Sparkles size={26} /></span>
            <strong>{t('mk.selectBlock')}</strong>
            <p>{t('mk.selectBlockHint')}</p>
            <div className="mk-quick">
              {quick.map(([k, label]) => <button key={k} type="button" className="mk-quick-chip" onClick={() => insertRow(design.rows.length, [1], k)}><Plus size={12} /> {label}</button>)}
            </div>
            <button type="button" className="mk-link" onClick={() => { setLeftCollapsed(false); setLeftTab('styles'); }}><Settings2 size={13} /> {t('mk.globalStyles')}</button>
          </div>
        )}
      </div>
    </div>
  );

  const right = (
    <aside className={`mk-right ${rightCollapsed ? 'is-collapsed' : ''}`} style={{ width: rightCollapsed ? 44 : rightW }}>
      {rightCollapsed
        ? <div className="mk-rail"><IconButton size="sm" label={t('mk.expandPanel')} icon={<ChevronLeft size={16} />} onClick={() => setRightCollapsed(false)} /><IconButton size="sm" label={t('mk.tab.props')} icon={<Settings2 size={16} />} onClick={() => setRightCollapsed(false)} /></div>
        : <>
          <div className="mk-panel-head small">
            <strong className="grow">{t('mk.tab.props')}</strong>
            <IconButton size="sm" className="mk-collapse" label={t('mk.collapsePanel')} icon={<ChevronRight size={16} />} onClick={() => setRightCollapsed(true)} />
          </div>
          {props}
        </>}
    </aside>
  );

  const deviceIcon = (w: number) => (w <= 420 ? <Smartphone size={15} /> : w < 800 && w !== 640 ? <Tablet size={15} /> : <Monitor size={15} />);
  const deviceName = (w: number) => (w <= 420 ? t('mk.device.mobile') : w === 768 ? t('mk.device.tablet') : 'PC');

  return (
    <div className="mk-builder">
      <header className="mk-topbar">
        <IconButton label={t('common.back')} icon={<ArrowLeft size={18} />} onClick={() => { if (!dirty || confirm(t('mk.discard'))) onClose(); }} />
        <input className="mk-name input" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} aria-label={t('common.name')} />
        <div className="mk-top-group">
          <IconButton label={`${t('mk.undo')} (Ctrl+Z)`} icon={<Undo2 size={17} />} onClick={undo} disabled={!past.length} />
          <IconButton label={`${t('mk.redo')} (Ctrl+Y)`} icon={<Redo2 size={17} />} onClick={redo} disabled={!future.length} />
        </div>
        <div className="mk-top-spacer" />
        <Button size="sm" variant="ghost" icon={<Wand2 size={16} />} onClick={() => setAiOpen(true)} className="mk-hide-sm">{t('mk.aiTemplate')}</Button>
        <IconButton className="mk-hide-sm" label={t('mk.exportHtml')} icon={<Download size={17} />} onClick={() => downloadHtml(name, html)} />
        <Button size="sm" icon={<Send size={15} />} onClick={() => setTestOpen(true)} className="mk-hide-sm">{t('mk.testSend')}</Button>
        <Button size="sm" variant="primary" icon={<Save size={15} />} loading={saving} onClick={() => void save()}>{saveLabel ?? t('common.save')}</Button>
      </header>

      <div className="mk-viewbar">
        <div className="mk-vb-device">
          <span className="mk-vb-ic">{deviceIcon(previewW)}</span>
          <div>
            <select className="mk-vb-select" value={previewW} onChange={(e) => setPreviewW(Number(e.target.value))} aria-label={t('mk.previewWidth')}>
              {PREVIEW_WIDTHS.map((p) => <option key={p.w} value={p.w}>{deviceName(p.w)} • {p.w}px</option>)}
            </select>
            <small>{t('mk.previewWidthHint')}</small>
          </div>
        </div>
        <div className="mk-zoom-pill" role="group" aria-label={t('mk.canvasZoom')}>
          <button type="button" aria-label={t('mk.zoomOut')} onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.1) * 100) / 100))}><Minus size={14} /></button>
          <div className="mk-zoom-mid">
            <span className="mk-zoom-label"><span>{t('mk.canvasZoom')}</span><b>{Math.round(zoom * 100)}%</b></span>
            <input type="range" min={25} max={200} step={5} value={Math.round(zoom * 100)} onChange={(e) => setZoom(Number(e.target.value) / 100)} aria-label={t('mk.canvasZoom')} />
          </div>
          <button type="button" aria-label={t('mk.zoomIn')} onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 100) / 100))}><Plus size={14} /></button>
        </div>
        <div className="mk-vb-reset">
          <div><b>{t('mk.previewDefault')}</b><small>{t('mk.previewDefaultHint')}</small></div>
          <Button size="sm" onClick={() => setZoom(1)}>100%</Button>
          <Button size="sm" icon={<Maximize size={14} />} onClick={fit}>{t('mk.fit')}</Button>
          <span className="mk-vb-hand" title={`${t('mk.tip')}: ${t('mk.panHint')}`} aria-label={t('mk.panHint')}><Hand size={15} /></span>
        </div>
        <div className="mk-vb-tip"><Hand size={14} /><span><b>{t('mk.tip')}:</b> {t('mk.panHint')}</span> <kbd className="kbd">Ctrl</kbd></div>
      </div>

      <div className="mk-tabs">
        {(['blocks', 'canvas', 'props'] as const).map((k) => <button key={k} type="button" className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`mk.tab.${k}`)}</button>)}
      </div>
      <div className={`mk-body tab-${tab}`}>
        {left}
        {!leftCollapsed && <div className="mk-resizer" onPointerDown={startResize('left')} role="separator" aria-orientation="vertical" aria-label={t('mk.resizePanel')} />}
        <section className="mk-center">{canvas}</section>
        {!rightCollapsed && <div className="mk-resizer" onPointerDown={startResize('right')} role="separator" aria-orientation="vertical" aria-label={t('mk.resizePanel')} />}
        {right}
      </div>
      {testOpen && <TestSendModal design={design} name={name} onClose={() => setTestOpen(false)} />}
      {aiOpen && <AiTemplateModal onClose={() => setAiOpen(false)} onResult={(htmlText) => {
        const r = newRow(1);
        r.padding = 24;
        r.cells[0].push({ ...(newBlock('html') as Extract<Block, { type: 'html' }>), html: htmlText });
        change((d) => { d.rows.push(r); });
        setSel({ kind: 'row', id: r.id });
      }} />}
    </div>
  );
}

// ---------- bloco no canvas ----------
function BlockView({ block, width, design, selected, label, onSelect, onPatch, onUp, onDown, onDuplicate, onDelete, onDragStart, t }: {
  block: Block; width: number; design: EmailDesign; selected: boolean; label: string; onSelect: () => void; onPatch: (p: Partial<Block>) => void;
  onUp: () => void; onDown: () => void; onDuplicate: () => void; onDelete: () => void; onDragStart: (e: React.DragEvent) => void; t: (k: string) => string;
}) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => renderBlockHtml(block, width, design), [block, width, design]);
  const inlineEditable = block.type === 'text' || block.type === 'heading';
  useEffect(() => { if (!selected) setEditing(false); }, [selected]);
  useEffect(() => {
    if (editing && ref.current) {
      ref.current.innerHTML = block.type === 'text' ? block.html : block.type === 'heading' ? block.text : '';
      ref.current.focus();
      const range = document.createRange(); range.selectNodeContents(ref.current); range.collapse(false);
      const sl = window.getSelection(); sl?.removeAllRanges(); sl?.addRange(range);
    }
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    if (!ref.current) return;
    if (block.type === 'text') onPatch({ html: ref.current.innerHTML } as Partial<Block>);
    if (block.type === 'heading') onPatch({ text: ref.current.innerText.replace(/\n+/g, ' ').trim() } as Partial<Block>);
    setEditing(false);
  };
  const editStyle = (): React.CSSProperties => {
    const s = design.settings;
    const font = block.font ?? s.fontFamily;
    if (block.type === 'heading') return { fontFamily: font, fontWeight: 800, fontSize: block.size ?? (block.level === 1 ? 30 : block.level === 2 ? 24 : 19), lineHeight: 1.25, color: block.color ?? s.headingColor ?? s.textColor, textAlign: block.align, padding: block.padding ?? 12 };
    if (block.type === 'text') return { fontFamily: font, fontSize: block.size ?? s.fontSize ?? 15, lineHeight: block.lineHeight ?? 1.6, color: block.color ?? s.textColor, textAlign: block.align, padding: block.padding ?? 12 };
    return {};
  };
  return (
    <div className={`mk-block ${selected ? 'is-selected' : ''}`} onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onDoubleClick={(e) => { if (inlineEditable) { e.stopPropagation(); setEditing(true); } }}>
      {selected && !editing && (
        <div className="mk-block-tools" onClick={(e) => e.stopPropagation()}>
          <span className="mk-block-handle" draggable onDragStart={onDragStart} title={t('mk.drag')}><GripVertical size={13} /> {label}</span>
          <button type="button" title={t('mk.moveUp')} aria-label={t('mk.moveUp')} onClick={onUp}><ArrowUp size={13} /></button>
          <button type="button" title={t('mk.moveDown')} aria-label={t('mk.moveDown')} onClick={onDown}><ArrowDown size={13} /></button>
          <button type="button" title={t('mk.duplicate')} aria-label={t('mk.duplicate')} onClick={onDuplicate}><Copy size={13} /></button>
          <button type="button" title={t('common.delete')} aria-label={t('common.delete')} onClick={onDelete}><Trash2 size={13} /></button>
        </div>
      )}
      {editing ? (
        <div ref={ref} className="mk-inline-edit" contentEditable suppressContentEditableWarning style={editStyle()} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); commit(); } if (block.type === 'heading' && e.key === 'Enter') { e.preventDefault(); commit(); } }} />
      ) : (
        <div className="mk-block-html" draggable={!selected} onDragStart={onDragStart} dangerouslySetInnerHTML={{ __html: html }} />
      )}
      {selected && inlineEditable && !editing && <span className="mk-edit-hint">{t('mk.dblclickEdit')}</span>}
    </div>
  );
}

// ---------- modais ----------
export function TestSendModal({ design, name, onClose }: { design: EmailDesign; name: string; onClose: () => void }) {
  const t = useT();
  const accounts = useApp((s) => s.accounts);
  const toast = useApp((s) => s.toast);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [to, setTo] = useState(accounts[0]?.email ?? '');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc || !/.+@.+\..+/.test(to)) return;
    setBusy(true);
    try {
      const merge = { nome: acc.name, email: to, empresa: acc.name, unsubscribe: `mailto:${acc.email}?subject=unsubscribe` };
      const { html, attachments } = await inlineDataImages(renderEmail(design, { mergeData: merge }));
      const r = await api.send({ accountId, to: [{ email: to }], subject: `[${t('mk.test')}] ${name}`, html, text: designToText(design), attachments, saveToSent: false });
      if (r.ok) { toast(t('mk.testSent', { to }), 'success'); onClose(); }
      else toast(r.errorDetail ?? r.errorCode ?? 'erro', 'error');
    } catch (e) { toast(String(e), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={t('mk.testSend')} subtitle={t('mk.testSendHint')} icon={<Send size={20} />}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Send size={15} />} loading={busy} disabled={!accountId} onClick={() => void send()}>{t('mk.sendTest')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        {accounts.length ? <Select label={t('mk.fromAccount')} value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: `${a.name} <${a.email}>` }))} /> : <p className="muted">{t('mk.noAccounts')}</p>}
        <Input label={t('mk.testTo')} type="email" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
    </Modal>
  );
}

function AiTemplateModal({ onClose, onResult }: { onClose: () => void; onResult: (html: string) => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    try {
      const out = await aiRun('template', prompt);
      onResult(out.replace(/^```html?\s*|```$/g, '').trim());
      onClose();
    } catch (e) { toast(String(e instanceof Error ? e.message : e), 'error'); }
    finally { setBusy(false); }
  };
  const ideas = [t('mk.ai.idea1'), t('mk.ai.idea2'), t('mk.ai.idea3')];
  return (
    <Modal open onClose={onClose} title={t('mk.aiTemplate')} subtitle={t('mk.aiTemplateHint')} icon={<Wand2 size={20} />}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={busy ? <Spinner size={15} /> : <Sparkles size={15} />} loading={busy} onClick={() => void run()}>{t('mk.generate')}</Button></>}>
      <textarea className="input textarea" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t('mk.aiPlaceholder')} autoFocus />
      <div className="mk-ideas">{ideas.map((i) => <button key={i} type="button" className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
    </Modal>
  );
}

export { uid };
