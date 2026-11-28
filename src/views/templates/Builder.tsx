// Construtor de e-mails por blocos (arrastar e soltar), no estilo Mailchimp/Brevo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify, ArrowDown, ArrowLeft, ArrowUp, CalendarDays, Code2, Columns2, Columns3, Copy, Download, GripVertical, Heading,
  Image as ImageIcon, LayoutTemplate, Minus, Monitor, MousePointerClick, MoveVertical, PanelTop, Quote, Redo2, Save, Send,
  Settings2, Share2, ShoppingBag, Smartphone, Sparkles, Square, Stamp, Trash2, Type, Undo2, Video, Wand2,
} from 'lucide-react';
import { Button, IconButton, Input, Modal, Select, Spinner, Toggle } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { aiRun } from '../../lib/ai';
import { cloneDesign, FONTS, newBlock, newRow, reid, uid, type Block, type BlockType, type EmailDesign, type Row, type SocialNetwork } from '../../lib/blocks/model';
import { designToText, renderBlockHtml, renderEmail, SOCIAL } from '../../lib/blocks/render';
import { inlineDataImages } from '../../lib/blocks/attachments';
import { AlignField, ColorField, ImageField, Prop, RangeField, RichField, TextField } from './fields';
import './builder.css';

type Sel = { kind: 'block'; id: string } | { kind: 'row'; id: string } | { kind: 'global' };

const PALETTE: { type: BlockType; icon: React.ReactNode }[] = [
  { type: 'heading', icon: <Heading size={18} /> },
  { type: 'text', icon: <Type size={18} /> },
  { type: 'image', icon: <ImageIcon size={18} /> },
  { type: 'button', icon: <MousePointerClick size={18} /> },
  { type: 'logo', icon: <Stamp size={18} /> },
  { type: 'hero', icon: <PanelTop size={18} /> },
  { type: 'card', icon: <ShoppingBag size={18} /> },
  { type: 'event', icon: <CalendarDays size={18} /> },
  { type: 'quote', icon: <Quote size={18} /> },
  { type: 'video', icon: <Video size={18} /> },
  { type: 'social', icon: <Share2 size={18} /> },
  { type: 'divider', icon: <Minus size={18} /> },
  { type: 'spacer', icon: <MoveVertical size={18} /> },
  { type: 'html', icon: <Code2 size={18} /> },
  { type: 'footer', icon: <AlignJustify size={18} /> },
];

const LAYOUTS: { cols: 1 | 2 | 3; ratios: number[]; icon: React.ReactNode; key: string }[] = [
  { cols: 1, ratios: [100], icon: <Square size={18} />, key: '1' },
  { cols: 2, ratios: [50, 50], icon: <Columns2 size={18} />, key: '2' },
  { cols: 2, ratios: [33.33, 66.67], icon: <Columns2 size={18} />, key: '2a' },
  { cols: 2, ratios: [66.67, 33.33], icon: <Columns2 size={18} />, key: '2b' },
  { cols: 3, ratios: [33.33, 33.33, 33.34], icon: <Columns3 size={18} />, key: '3' },
];

const DT = 'application/x-gcp-mk';

export interface BuilderProps {
  initial: EmailDesign;
  name: string;
  onSave: (design: EmailDesign, name: string, html: string) => Promise<void> | void;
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
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/[^\w\-À-ú ]+/g, '').trim() || 'modelo'}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function Builder({ initial, name: initialName, onSave, onClose, saveLabel }: BuilderProps) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [design, setDesign] = useState<EmailDesign>(() => cloneDesign(initial));
  const [name, setName] = useState(initialName);
  const [past, setPast] = useState<EmailDesign[]>([]);
  const [future, setFuture] = useState<EmailDesign[]>([]);
  const [sel, setSel] = useState<Sel>({ kind: 'global' });
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [tab, setTab] = useState<'blocks' | 'canvas' | 'props'>('canvas');
  const [dropAt, setDropAt] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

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
      const typing = (e.target as HTMLElement)?.closest('input, textarea, [contenteditable="true"]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) { e.preventDefault(); undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) && !typing) { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && sel.kind === 'block') { e.preventDefault(); removeBlock(sel.id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const html = useMemo(() => renderEmail(design), [design]);

  const save = async () => {
    setSaving(true);
    try { await onSave(design, name.trim() || t('mk.untitled'), html); setDirty(false); toast(t('mk.saved'), 'success'); }
    catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setSaving(false); }
  };

  // ---------- operações ----------
  const insertBlock = (type: BlockType, rowId?: string, col = 0, index?: number) => {
    const blk = newBlock(type);
    change((d) => {
      const row = rowId ? d.rows.find((r) => r.id === rowId) : undefined;
      if (row) { const cell = row.cells[col]; cell.splice(index ?? cell.length, 0, blk); }
      else d.rows.push(newRow(1, [[blk]]));
    });
    setSel({ kind: 'block', id: blk.id });
  };
  const insertRow = (at: number, cols: 1 | 2 | 3, ratios: number[], type?: BlockType) => {
    const r = newRow(cols);
    r.ratios = ratios;
    if (type) r.cells[0].push(newBlock(type));
    change((d) => { d.rows.splice(at, 0, r); });
    setSel(type ? { kind: 'block', id: r.cells[0][0].id } : { kind: 'row', id: r.id });
  };
  const removeBlock = (id: string) => { change((d) => { const f = findBlock(d, id); if (f) f.row.cells[f.col].splice(f.index, 1); }); setSel({ kind: 'global' }); };
  const duplicateBlock = (id: string) => change((d) => { const f = findBlock(d, id); if (f) f.row.cells[f.col].splice(f.index + 1, 0, reid(f.block)); });
  const moveBlock = (id: string, dir: -1 | 1) => change((d) => {
    const f = findBlock(d, id);
    if (!f) return;
    const cell = f.row.cells[f.col];
    const j = f.index + dir;
    if (j >= 0 && j < cell.length) { [cell[f.index], cell[j]] = [cell[j], cell[f.index]]; return; }
    // passa para a linha vizinha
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
  const setLayout = (id: string, cols: 1 | 2 | 3, ratios: number[]) => change((d) => {
    const r = d.rows.find((x) => x.id === id);
    if (!r) return;
    const all = r.cells.flat();
    const cells: Block[][] = Array.from({ length: cols }, () => []);
    if (cols >= r.columns) r.cells.forEach((c, i) => { cells[i] = c; });
    else { r.cells.forEach((c, i) => { cells[Math.min(i, cols - 1)].push(...c); }); }
    if (!all.length) cells.forEach((c, i) => { cells[i] = c; });
    r.columns = cols; r.ratios = ratios; r.cells = cells;
  });

  // ---------- arrastar e soltar ----------
  const onDragStartPalette = (e: React.DragEvent, payload: string) => { e.dataTransfer.setData(DT, payload); e.dataTransfer.effectAllowed = 'copyMove'; };
  const readDrag = (e: React.DragEvent) => e.dataTransfer.getData(DT);
  const dropBetweenRows = (e: React.DragEvent, at: number) => {
    e.preventDefault(); e.stopPropagation(); setDropAt(null);
    const p = readDrag(e);
    if (p.startsWith('block:')) insertRow(at, 1, [100], p.slice(6) as BlockType);
    else if (p.startsWith('layout:')) { const l = LAYOUTS.find((x) => x.key === p.slice(7))!; insertRow(at, l.cols, l.ratios); }
    else if (p.startsWith('row:')) moveRowTo(p.slice(4), at);
    else if (p.startsWith('move:')) {
      const id = p.slice(5);
      const r = newRow(1);
      change((d) => { const f = findBlock(d, id); if (!f) return; f.row.cells[f.col].splice(f.index, 1); r.cells[0].push(f.block); d.rows.splice(at, 0, r); });
    }
  };
  const dropInCell = (e: React.DragEvent, rowId: string, col: number, index: number) => {
    e.preventDefault(); e.stopPropagation(); setDropAt(null);
    const p = readDrag(e);
    if (p.startsWith('block:')) insertBlock(p.slice(6) as BlockType, rowId, col, index);
    else if (p.startsWith('move:')) moveBlockTo(p.slice(5), rowId, col, index);
  };
  const over = (key: string) => (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); if (dropAt !== key) setDropAt(key); };

  const selected = sel.kind === 'block' ? findBlock(design, sel.id) : null;
  const selectedRow = sel.kind === 'row' ? design.rows.find((r) => r.id === sel.id) ?? null : null;
  const canvasWidth = device === 'mobile' ? 375 : design.settings.width;

  const blockLabel = (type: BlockType) => t(`mk.block.${type}`);

  // ---------- render ----------
  const palette = (
    <div className="mk-palette">
      <div className="section-label">{t('mk.blocks')}</div>
      <div className="mk-palette-grid">
        {PALETTE.map((p) => (
          <button key={p.type} type="button" className="mk-tile" draggable onDragStart={(e) => onDragStartPalette(e, `block:${p.type}`)}
            onClick={() => { const r = sel.kind === 'row' ? selectedRow : selected?.row; if (r) insertBlock(p.type, r.id, selected?.col ?? 0, selected ? selected.index + 1 : undefined); else insertRow(design.rows.length, 1, [100], p.type); setTab('canvas'); }}>
            <span className="mk-tile-icon">{p.icon}</span>
            <span>{blockLabel(p.type)}</span>
          </button>
        ))}
      </div>
      <div className="section-label">{t('mk.layouts')}</div>
      <div className="mk-layouts">
        {LAYOUTS.map((l) => (
          <button key={l.key} type="button" className="mk-layout" draggable onDragStart={(e) => onDragStartPalette(e, `layout:${l.key}`)} onClick={() => { insertRow(design.rows.length, l.cols, l.ratios); setTab('canvas'); }} title={l.ratios.map((r) => `${Math.round(r)}%`).join(' / ')}>
            {l.ratios.map((r, i) => <span key={i} style={{ flex: r }} />)}
          </button>
        ))}
      </div>
      <p className="mk-hint">{t('mk.dragHint')}</p>
    </div>
  );

  const canvas = (
    <div className="mk-canvas-scroll" onClick={() => setSel({ kind: 'global' })}>
      <div className="mk-canvas-bg" style={{ background: design.settings.background }}>
        <div className={`mk-canvas ${device}`} style={{ width: canvasWidth, background: design.settings.contentBackground, fontFamily: design.settings.fontFamily }}>
          {design.rows.length === 0 && (
            <div className={`mk-empty-drop ${dropAt === 'r0' ? 'is-over' : ''}`} onDragOver={over('r0')} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropBetweenRows(e, 0)}>
              <LayoutTemplate size={28} />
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
                  <span className="mk-row-name">{t('mk.row')} · {row.columns}</span>
                  <button type="button" title={t('mk.moveUp')} aria-label={t('mk.moveUp')} onClick={() => moveRow(row.id, -1)}><ArrowUp size={13} /></button>
                  <button type="button" title={t('mk.moveDown')} aria-label={t('mk.moveDown')} onClick={() => moveRow(row.id, 1)}><ArrowDown size={13} /></button>
                  <button type="button" title={t('mk.duplicate')} aria-label={t('mk.duplicate')} onClick={() => duplicateRow(row.id)}><Copy size={13} /></button>
                  <button type="button" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => removeRow(row.id)}><Trash2 size={13} /></button>
                </div>
                <div className={`mk-cols ${device === 'mobile' ? 'stack' : ''}`}>
                  {row.cells.map((cell, ci) => {
                    const colW = (canvasWidth - row.padding * 2) * ((device === 'mobile' ? 100 : row.ratios[ci] ?? 100) / 100);
                    return (
                      <div key={ci} className="mk-col" style={{ flex: device === 'mobile' ? '1 1 100%' : `0 0 ${row.ratios[ci]}%` }}>
                        {cell.map((blk, bi) => (
                          <div key={blk.id}>
                            <div className={`mk-cell-drop ${dropAt === `${row.id}:${ci}:${bi}` ? 'is-over' : ''}`} onDragOver={over(`${row.id}:${ci}:${bi}`)} onDragLeave={() => setDropAt(null)} onDrop={(e) => dropInCell(e, row.id, ci, bi)} />
                            <BlockView block={blk} width={colW} design={design} selected={sel.kind === 'block' && sel.id === blk.id} label={blockLabel(blk.type)}
                              onSelect={() => setSel({ kind: 'block', id: blk.id })}
                              onPatch={(p) => patchBlock(blk.id, p)}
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
  );

  const props = (
    <div className="mk-props">
      <div className="mk-props-head">
        {selected ? <><span className="mk-props-icon">{PALETTE.find((p) => p.type === selected.block.type)?.icon}</span><strong>{blockLabel(selected.block.type)}</strong></>
          : selectedRow ? <><span className="mk-props-icon"><Columns2 size={18} /></span><strong>{t('mk.row')}</strong></>
            : <><span className="mk-props-icon"><Settings2 size={18} /></span><strong>{t('mk.globalStyles')}</strong></>}
        {sel.kind !== 'global' && <button type="button" className="mk-link" onClick={() => setSel({ kind: 'global' })}>{t('mk.globalStyles')}</button>}
      </div>
      <div className="mk-props-body">
        {selected && <BlockProps block={selected.block} onPatch={(p) => patchBlock(selected.block.id, p)} t={t} />}
        {selectedRow && (
          <>
            <Prop label={t('mk.layout')}>
              <div className="mk-layouts">
                {LAYOUTS.map((l) => (
                  <button key={l.key} type="button" className={`mk-layout ${selectedRow.columns === l.cols && Math.round(selectedRow.ratios[0]) === Math.round(l.ratios[0]) ? 'is-active' : ''}`} onClick={() => setLayout(selectedRow.id, l.cols, l.ratios)}>
                    {l.ratios.map((r, i) => <span key={i} style={{ flex: r }} />)}
                  </button>
                ))}
              </div>
            </Prop>
            <ColorField label={t('mk.background')} value={selectedRow.background} onChange={(v) => patchRow(selectedRow.id, { background: v })} />
            <button type="button" className="mk-link" onClick={() => patchRow(selectedRow.id, { background: undefined })}>{t('mk.clearBackground')}</button>
            <RangeField label={t('mk.padding')} value={selectedRow.padding} min={0} max={64} onChange={(v) => patchRow(selectedRow.id, { padding: v })} />
          </>
        )}
        {sel.kind === 'global' && (
          <>
            <TextField label={t('mk.preheader')} value={design.settings.preheader} placeholder={t('mk.preheaderHint')} onChange={(v) => change((d) => { d.settings.preheader = v; })} />
            <RangeField label={t('mk.width')} value={design.settings.width} min={480} max={800} step={10} onChange={(v) => change((d) => { d.settings.width = v; })} />
            <Prop label={t('mk.font')}>
              <Select value={design.settings.fontFamily} onChange={(v) => change((d) => { d.settings.fontFamily = v; })} options={FONTS.map((f) => ({ value: f.value, label: f.label }))} />
            </Prop>
            <ColorField label={t('mk.pageBackground')} value={design.settings.background} onChange={(v) => change((d) => { d.settings.background = v; })} />
            <ColorField label={t('mk.contentBackground')} value={design.settings.contentBackground} onChange={(v) => change((d) => { d.settings.contentBackground = v; })} />
            <ColorField label={t('mk.textColor')} value={design.settings.textColor} onChange={(v) => change((d) => { d.settings.textColor = v; })} />
            <ColorField label={t('mk.linkColor')} value={design.settings.linkColor} onChange={(v) => change((d) => { d.settings.linkColor = v; })} />
            <div className="mk-merge-help">
              <strong>{t('mk.mergeTags')}</strong>
              <p>{t('mk.mergeTagsHelp')}</p>
              <code>{'{{nome}} {{primeiro_nome}} {{email}} {{empresa}} {{unsubscribe}}'}</code>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="mk-builder">
      <header className="mk-topbar">
        <IconButton label={t('common.back')} icon={<ArrowLeft size={18} />} onClick={() => { if (!dirty || confirm(t('mk.discard'))) onClose(); }} />
        <input className="mk-name input" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} aria-label={t('common.name')} />
        <div className="mk-top-group">
          <IconButton label={`${t('mk.undo')} (Ctrl+Z)`} icon={<Undo2 size={17} />} onClick={undo} disabled={!past.length} />
          <IconButton label={`${t('mk.redo')} (Ctrl+Y)`} icon={<Redo2 size={17} />} onClick={redo} disabled={!future.length} />
        </div>
        <div className="segmented segmented-sm mk-device mk-hide-sm">
          <button type="button" className={device === 'desktop' ? 'is-active' : ''} onClick={() => setDevice('desktop')} title={t('mk.desktop')} aria-label={t('mk.desktop')}><Monitor size={15} /></button>
          <button type="button" className={device === 'mobile' ? 'is-active' : ''} onClick={() => setDevice('mobile')} title={t('mk.mobile')} aria-label={t('mk.mobile')}><Smartphone size={15} /></button>
        </div>
        <div className="mk-top-spacer" />
        <Button size="sm" variant="ghost" icon={<Wand2 size={16} />} onClick={() => setAiOpen(true)} className="mk-hide-sm">{t('mk.aiTemplate')}</Button>
        <IconButton className="mk-hide-sm" label={t('mk.exportHtml')} icon={<Download size={17} />} onClick={() => downloadHtml(name, html)} />
        <Button size="sm" icon={<Send size={15} />} onClick={() => setTestOpen(true)} className="mk-hide-sm">{t('mk.testSend')}</Button>
        <Button size="sm" variant="primary" icon={<Save size={15} />} loading={saving} onClick={() => void save()}>{saveLabel ?? t('common.save')}</Button>
      </header>
      <div className="mk-tabs">
        {(['blocks', 'canvas', 'props'] as const).map((k) => <button key={k} type="button" className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`mk.tab.${k}`)}</button>)}
      </div>
      <div className={`mk-body tab-${tab}`}>
        <aside className="mk-left">{palette}</aside>
        <section className="mk-center">{canvas}</section>
        <aside className="mk-right">{props}</aside>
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
      const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(range);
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
    if (block.type === 'heading') return { fontFamily: s.fontFamily, fontWeight: 800, fontSize: block.size ?? (block.level === 1 ? 30 : block.level === 2 ? 24 : 19), lineHeight: 1.25, color: block.color ?? s.textColor, textAlign: block.align, padding: block.padding ?? 12 };
    if (block.type === 'text') return { fontFamily: s.fontFamily, fontSize: block.size ?? 15, lineHeight: block.lineHeight ?? 1.6, color: block.color ?? s.textColor, textAlign: block.align, padding: block.padding ?? 12 };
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

// ---------- propriedades do bloco ----------
function BlockProps({ block: b, onPatch, t }: { block: Block; onPatch: (p: Partial<Block>) => void; t: (k: string) => string }) {
  const p = onPatch as (x: Record<string, unknown>) => void;
  const [aiBusy, setAiBusy] = useState(false);
  const toast = useApp((s) => s.toast);
  const common = (
    <>
      <RangeField label={t('mk.padding')} value={b.padding ?? 12} min={0} max={48} onChange={(v) => p({ padding: v })} />
      <ColorField label={t('mk.blockBackground')} value={b.background} onChange={(v) => p({ background: v })} />
      {b.background && <button type="button" className="mk-link" onClick={() => p({ background: undefined })}>{t('mk.clearBackground')}</button>}
    </>
  );
  const runAi = async (action: 'rewrite' | 'shorten' | 'expand' | 'fix' | 'custom', prompt?: string) => {
    if (b.type !== 'text') return;
    setAiBusy(true);
    try { p({ html: (await aiRun(action, b.html, { prompt })).replace(/\n/g, '<br>') }); }
    catch (e) { toast(String(e instanceof Error ? e.message : e), 'error'); }
    finally { setAiBusy(false); }
  };
  switch (b.type) {
    case 'heading': return (<>
      <TextField label={t('mk.text')} value={b.text} onChange={(v) => p({ text: v })} />
      <Prop label={t('mk.level')}><div className="segmented segmented-sm">{([1, 2, 3] as const).map((l) => <button key={l} type="button" className={b.level === l ? 'is-active' : ''} onClick={() => p({ level: l, size: undefined })}>H{l}</button>)}</div></Prop>
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? (b.level === 1 ? 30 : b.level === 2 ? 24 : 19)} min={14} max={48} onChange={(v) => p({ size: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      {common}
    </>);
    case 'text': return (<>
      <RichField label={t('mk.text')} value={b.html} onChange={(v) => p({ html: v })} />
      <Prop label={t('mk.writeWithAi')}>
        <div className="mk-ai-row">
          {aiBusy ? <Spinner /> : <Sparkles size={15} className="accent-text" />}
          <button type="button" disabled={aiBusy} onClick={() => void runAi('rewrite')}>{t('mk.ai.improve')}</button>
          <button type="button" disabled={aiBusy} onClick={() => void runAi('shorten')}>{t('mk.ai.shorten')}</button>
          <button type="button" disabled={aiBusy} onClick={() => void runAi('expand')}>{t('mk.ai.expand')}</button>
          <button type="button" disabled={aiBusy} onClick={() => void runAi('fix')}>{t('mk.ai.fix')}</button>
          <button type="button" disabled={aiBusy} onClick={() => { const q = prompt(t('mk.ai.customPrompt')); if (q) void runAi('custom', q); }}>{t('mk.ai.custom')}</button>
        </div>
      </Prop>
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? 15} min={11} max={24} onChange={(v) => p({ size: v })} />
      <RangeField label={t('mk.lineHeight')} value={b.lineHeight ?? 1.6} min={1.1} max={2.2} step={0.1} unit="" onChange={(v) => p({ lineHeight: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      {common}
    </>);
    case 'image': return (<>
      <ImageField label={t('mk.image')} value={b.src} onChange={(v) => p({ src: v })} />
      <TextField label={t('mk.alt')} value={b.alt} onChange={(v) => p({ alt: v })} />
      <TextField label={t('mk.linkUrl')} value={b.href} placeholder="https://" onChange={(v) => p({ href: v || undefined })} />
      <RangeField label={t('mk.width')} value={b.width} min={10} max={100} unit="%" onChange={(v) => p({ width: v })} />
      <RangeField label={t('mk.radius')} value={b.radius ?? 0} min={0} max={40} onChange={(v) => p({ radius: v })} />
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      {common}
    </>);
    case 'logo': return (<>
      <ImageField label={t('mk.logo')} value={b.src} onChange={(v) => p({ src: v })} />
      <TextField label={t('mk.alt')} value={b.alt} onChange={(v) => p({ alt: v })} />
      <TextField label={t('mk.tagline')} value={b.tagline} onChange={(v) => p({ tagline: v || undefined })} />
      <TextField label={t('mk.linkUrl')} value={b.href} placeholder="https://" onChange={(v) => p({ href: v || undefined })} />
      <RangeField label={t('mk.width')} value={b.width} min={40} max={400} onChange={(v) => p({ width: v })} />
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      {common}
    </>);
    case 'button': return (<>
      <TextField label={t('mk.label')} value={b.label} onChange={(v) => p({ label: v })} />
      <TextField label={t('mk.linkUrl')} value={b.url} placeholder="https://" onChange={(v) => p({ url: v })} />
      <ColorField label={t('mk.buttonColor')} value={b.bg} onChange={(v) => p({ bg: v })} />
      <ColorField label={t('mk.buttonText')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.radius')} value={b.radius} min={0} max={40} onChange={(v) => p({ radius: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? 15} min={12} max={22} onChange={(v) => p({ size: v })} />
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      <Toggle checked={b.fullWidth} onChange={(v) => p({ fullWidth: v })} label={t('mk.fullWidth')} />
      {common}
    </>);
    case 'divider': return (<>
      <ColorField label={t('common.color')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.thickness')} value={b.thickness} min={1} max={8} onChange={(v) => p({ thickness: v })} />
      <RangeField label={t('mk.width')} value={b.width} min={10} max={100} unit="%" onChange={(v) => p({ width: v })} />
      <Prop label={t('mk.style')}><Select value={b.style} onChange={(v) => p({ style: v })} options={[{ value: 'solid', label: t('mk.solid') }, { value: 'dashed', label: t('mk.dashed') }, { value: 'dotted', label: t('mk.dotted') }]} /></Prop>
      {common}
    </>);
    case 'spacer': return <RangeField label={t('mk.height')} value={b.height} min={4} max={120} onChange={(v) => p({ height: v })} />;
    case 'social': return (<>
      {b.networks.map((n, i) => (
        <div key={i} className="mk-social-row">
          <Select value={n.network} onChange={(v) => { const list = [...b.networks]; list[i] = { ...n, network: v as SocialNetwork }; p({ networks: list }); }} options={Object.entries(SOCIAL).map(([k, v]) => ({ value: k, label: v.label }))} />
          <input className="input" value={n.url} onChange={(e) => { const list = [...b.networks]; list[i] = { ...n, url: e.target.value }; p({ networks: list }); }} />
          <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={14} />} onClick={() => p({ networks: b.networks.filter((_, j) => j !== i) })} />
        </div>
      ))}
      <Button size="sm" onClick={() => p({ networks: [...b.networks, { network: 'linkedin', url: 'https://' }] })}>{t('mk.addNetwork')}</Button>
      <Prop label={t('mk.style')}><Select value={b.style} onChange={(v) => p({ style: v })} options={[{ value: 'color', label: t('mk.colored') }, { value: 'mono', label: t('mk.mono') }]} /></Prop>
      <RangeField label={t('mk.size')} value={b.size} min={20} max={48} onChange={(v) => p({ size: v })} />
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      {common}
    </>);
    case 'hero': return (<>
      <ImageField label={t('mk.image')} value={b.image} onChange={(v) => p({ image: v })} />
      <TextField label={t('mk.title')} value={b.title} onChange={(v) => p({ title: v })} />
      <TextField label={t('mk.text')} value={b.text} multiline onChange={(v) => p({ text: v })} />
      <TextField label={t('mk.label')} value={b.buttonLabel} onChange={(v) => p({ buttonLabel: v })} />
      <TextField label={t('mk.linkUrl')} value={b.buttonUrl} onChange={(v) => p({ buttonUrl: v })} />
      <ColorField label={t('mk.background')} value={b.overlayColor} onChange={(v) => p({ overlayColor: v })} />
      <ColorField label={t('mk.textColor')} value={b.textColor} onChange={(v) => p({ textColor: v })} />
      <ColorField label={t('mk.buttonColor')} value={b.buttonBg} onChange={(v) => p({ buttonBg: v })} />
      <ColorField label={t('mk.buttonText')} value={b.buttonColor} onChange={(v) => p({ buttonColor: v })} />
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
    </>);
    case 'card': return (<>
      <ImageField label={t('mk.image')} value={b.image} onChange={(v) => p({ image: v })} />
      <TextField label={t('mk.title')} value={b.title} onChange={(v) => p({ title: v })} />
      <TextField label={t('mk.text')} value={b.text} multiline onChange={(v) => p({ text: v })} />
      <TextField label={t('mk.price')} value={b.price} onChange={(v) => p({ price: v })} />
      <TextField label={t('mk.label')} value={b.buttonLabel} onChange={(v) => p({ buttonLabel: v })} />
      <TextField label={t('mk.linkUrl')} value={b.buttonUrl} onChange={(v) => p({ buttonUrl: v })} />
      <ColorField label={t('mk.buttonColor')} value={b.buttonBg} onChange={(v) => p({ buttonBg: v })} />
      <ColorField label={t('mk.buttonText')} value={b.buttonColor} onChange={(v) => p({ buttonColor: v })} />
      <ColorField label={t('mk.border')} value={b.border} onChange={(v) => p({ border: v })} />
      {common}
    </>);
    case 'quote': return (<>
      <TextField label={t('mk.text')} value={b.text} multiline onChange={(v) => p({ text: v })} />
      <TextField label={t('mk.author')} value={b.author} onChange={(v) => p({ author: v })} />
      <ColorField label={t('mk.accent')} value={b.accent} onChange={(v) => p({ accent: v })} />
      <AlignField label={t('mk.align')} value={b.align} onChange={(v) => p({ align: v })} />
      {common}
    </>);
    case 'video': return (<>
      <ImageField label={t('mk.thumbnail')} value={b.thumbnail} onChange={(v) => p({ thumbnail: v })} />
      <TextField label={t('mk.videoUrl')} value={b.url} onChange={(v) => p({ url: v })} />
      <TextField label={t('mk.label')} value={b.alt} onChange={(v) => p({ alt: v })} />
      <RangeField label={t('mk.width')} value={b.width} min={30} max={100} unit="%" onChange={(v) => p({ width: v })} />
      {common}
    </>);
    case 'html': return (<>
      <TextField label="HTML" value={b.html} multiline onChange={(v) => p({ html: v })} />
      <p className="mk-hint">{t('mk.htmlHint')}</p>
      {common}
    </>);
    case 'footer': return (<>
      <TextField label={t('mk.company')} value={b.company} onChange={(v) => p({ company: v })} />
      <TextField label={t('mk.address')} value={b.address} onChange={(v) => p({ address: v })} />
      <TextField label={t('mk.reason')} value={b.reason} multiline onChange={(v) => p({ reason: v })} />
      <TextField label={t('mk.unsubscribeLabel')} value={b.unsubscribeLabel} onChange={(v) => p({ unsubscribeLabel: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? 12} min={10} max={16} onChange={(v) => p({ size: v })} />
      {common}
    </>);
    case 'event': return (<>
      <TextField label={t('mk.title')} value={b.title} onChange={(v) => p({ title: v })} />
      <TextField label={t('mk.date')} value={b.date} onChange={(v) => p({ date: v })} />
      <TextField label={t('mk.time')} value={b.time} onChange={(v) => p({ time: v })} />
      <TextField label={t('mk.place')} value={b.place} onChange={(v) => p({ place: v })} />
      <TextField label={t('mk.label')} value={b.buttonLabel} onChange={(v) => p({ buttonLabel: v })} />
      <TextField label={t('mk.linkUrl')} value={b.buttonUrl} onChange={(v) => p({ buttonUrl: v })} />
      <ColorField label={t('mk.accent')} value={b.accent} onChange={(v) => p({ accent: v })} />
      {common}
    </>);
  }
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
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Sparkles size={15} />} loading={busy} onClick={() => void run()}>{t('mk.generate')}</Button></>}>
      <textarea className="input textarea" rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t('mk.aiPlaceholder')} autoFocus />
      <div className="mk-ideas">{ideas.map((i) => <button key={i} type="button" className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
    </Modal>
  );
}

export { uid };
