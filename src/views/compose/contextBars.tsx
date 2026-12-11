import { useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { NodeSelection } from '@tiptap/pm/state';
import {
  AlignCenter, AlignLeft, AlignRight, BetweenHorizontalEnd, BetweenHorizontalStart, BetweenVerticalEnd, BetweenVerticalStart, ChartColumn, Columns3,
  Heading, ImageUp, Link2, PaintBucket, Baseline, Rows3, TableCellsMerge, TableCellsSplit, Trash2, Type, Unlink,
} from 'lucide-react';
import { useT } from '../../i18n';
import { Menu, type MenuItem } from '../../ui';
import type { ContextItem } from '../../ui/ContextMenu';

export const CELL_COLORS = ['#ffffff', '#f6f5fb', '#ede9fe', '#dbeafe', '#dcfce7', '#fef9c3', '#ffedd5', '#fee2e2', '#fce7f3', '#e5e7eb', '#1d1838', '#5e3feb', '#2563eb', '#16a34a', '#d97706', '#dc2626'];
export const TEXT_COLORS2 = ['#1f1f24', '#4a4a55', '#ffffff', '#5e3feb', '#2563eb', '#16a34a', '#d97706', '#dc2626', '#db2777'];

const SIZES: { key: string; width: number | null }[] = [
  { key: 'small', width: 200 }, { key: 'medium', width: 360 }, { key: 'large', width: 600 }, { key: 'original', width: null },
];

function selectedImage(editor: Editor) {
  const sel = editor.state.selection;
  return sel instanceof NodeSelection && sel.node.type.name === 'image' ? sel.node : null;
}

/** Barra flutuante da imagem incorporada: tamanhos rápidos, alinhamento, texto alternativo, link, trocar e remover. */
export function ImageBar({ editor, onReplace, onAlt, onLink }: { editor: Editor; onReplace: () => void; onAlt: () => void; onLink: () => void }) {
  const t = useT();
  const st = useEditorState({ editor, selector: ({ editor: e }) => { const n = selectedImage(e); return { width: (n?.attrs.width as number | null) ?? null, align: (n?.attrs.align as string) || 'left', href: (n?.attrs.href as string) || '' }; } });
  const set = (attrs: Record<string, unknown>) => editor.chain().focus().updateAttributes('image', attrs).run();
  return (
    <BubbleMenu editor={editor} pluginKey="imageBar" className="cmp-bubble cmp-imgbar" options={{ placement: 'top', offset: 8 }}
      shouldShow={({ editor: e }) => !!selectedImage(e as Editor)}>
      <div className="imgbar-sizes" role="group" aria-label={t('img.size')}>
        {SIZES.map((s) => (
          <button key={s.key} type="button" className={`imgbar-size ${st.width === s.width ? 'is-active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => set({ width: s.width })} title={s.width ? `${s.width}px` : t('img.original')}>
            {t(`img.${s.key}`)}
          </button>
        ))}
        <label className="imgbar-px" title={t('img.custom')}>
          <input type="number" min={32} max={900} value={st.width ?? ''} placeholder="auto" onChange={(e) => { const n = parseInt(e.target.value, 10); set({ width: Number.isFinite(n) && n >= 32 ? Math.min(900, n) : null }); }} />px
        </label>
      </div>
      <span className="tb-sep" />
      {(['left', 'center', 'right'] as const).map((a) => (
        <button key={a} type="button" className={`tb-btn ${st.align === a ? 'is-active' : ''}`} title={t(`img.align.${a}`)} aria-label={t(`img.align.${a}`)} onMouseDown={(e) => e.preventDefault()} onClick={() => set({ align: a })}>
          {a === 'left' ? <AlignLeft size={15} /> : a === 'center' ? <AlignCenter size={15} /> : <AlignRight size={15} />}
        </button>
      ))}
      <span className="tb-sep" />
      <button type="button" className="tb-btn" title={t('img.alt')} aria-label={t('img.alt')} onMouseDown={(e) => e.preventDefault()} onClick={onAlt}><Type size={15} /></button>
      <button type="button" className={`tb-btn ${st.href ? 'is-active' : ''}`} title={t('img.link')} aria-label={t('img.link')} onMouseDown={(e) => e.preventDefault()} onClick={onLink}><Link2 size={15} /></button>
      {st.href && <button type="button" className="tb-btn" title={t('img.unlink')} aria-label={t('img.unlink')} onMouseDown={(e) => e.preventDefault()} onClick={() => set({ href: '' })}><Unlink size={15} /></button>}
      <button type="button" className="tb-btn" title={t('img.replace')} aria-label={t('img.replace')} onMouseDown={(e) => e.preventDefault()} onClick={onReplace}><ImageUp size={15} /></button>
      <button type="button" className="tb-btn" title={t('img.remove')} aria-label={t('img.remove')} onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().deleteSelection().run()}><Trash2 size={15} /></button>
    </BubbleMenu>
  );
}

/** Remove larguras fixas de todas as células da tabela atual (colunas voltam a dividir o espaço igualmente). */
function evenColumns(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name !== 'table') continue;
    const start = $from.before(d);
    const tr = editor.state.tr;
    node.descendants((child, pos) => {
      if ((child.type.name === 'tableCell' || child.type.name === 'tableHeader') && child.attrs.colwidth) tr.setNodeMarkup(start + 1 + pos, undefined, { ...child.attrs, colwidth: null });
      return child.type.name !== 'tableCell' && child.type.name !== 'tableHeader';
    });
    editor.view.dispatch(tr);
    return;
  }
}

function cellAttr(editor: Editor, name: string, value: string | null) {
  editor.chain().focus().setCellAttribute(name, value).run();
}

/** Itens de tabela (usados no menu do botão direito). */
export function tableContextItems(editor: Editor, t: (k: string) => string, onChart: () => void): ContextItem[] {
  const c = () => editor.chain().focus();
  return [
    { label: t('tbl.rowAbove'), icon: <BetweenHorizontalStart size={15} />, onClick: () => c().addRowBefore().run() },
    { label: t('tbl.rowBelow'), icon: <BetweenHorizontalEnd size={15} />, onClick: () => c().addRowAfter().run() },
    { label: t('tbl.colLeft'), icon: <BetweenVerticalStart size={15} />, onClick: () => c().addColumnBefore().run() },
    { label: t('tbl.colRight'), icon: <BetweenVerticalEnd size={15} />, onClick: () => c().addColumnAfter().run() },
    { divider: true },
    { label: t('tbl.merge'), icon: <TableCellsMerge size={15} />, disabled: !editor.can().mergeCells(), onClick: () => c().mergeCells().run() },
    { label: t('tbl.split'), icon: <TableCellsSplit size={15} />, disabled: !editor.can().splitCell(), onClick: () => c().splitCell().run() },
    { label: t('tbl.header'), icon: <Heading size={15} />, onClick: () => c().toggleHeaderRow().run() },
    { divider: true },
    ...CELL_COLORS.slice(1, 10).map((col) => ({ label: `${t('tbl.cellBg')} ${col}`, icon: <span className="color-dot" style={{ background: col }} />, onClick: () => cellAttr(editor, 'backgroundColor', col) })),
    { label: t('tbl.clearBg'), icon: <PaintBucket size={15} />, onClick: () => cellAttr(editor, 'backgroundColor', null) },
    { divider: true },
    { label: t('tbl.chart'), icon: <ChartColumn size={15} />, onClick: onChart },
    { divider: true },
    { label: t('tbl.deleteRow'), icon: <Rows3 size={15} />, danger: true, onClick: () => c().deleteRow().run() },
    { label: t('tbl.deleteCol'), icon: <Columns3 size={15} />, danger: true, onClick: () => c().deleteColumn().run() },
    { label: t('tbl.deleteTable'), icon: <Trash2 size={15} />, danger: true, onClick: () => c().deleteTable().run() },
  ];
}

function ColorPick({ editor, attr, colors, icon, label }: { editor: Editor; attr: string; colors: string[]; icon: React.ReactNode; label: string }) {
  const t = useT();
  const custom = useRef<HTMLInputElement>(null);
  const items: MenuItem[] = [
    ...colors.map((col) => ({ label: col, icon: <span className="color-dot" style={{ background: col }} />, onClick: () => cellAttr(editor, attr, col) })),
    { divider: true, label: '' },
    { label: t('tbl.customColor'), icon: <PaintBucket size={15} />, onClick: () => custom.current?.click() },
    { label: t('tbl.noColor'), icon: <Unlink size={15} />, onClick: () => cellAttr(editor, attr, null) },
  ];
  return (
    <>
      <Menu width={190} items={items} trigger={(open) => (
        <button type="button" className="tb-btn" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={open}>{icon}</button>
      )} />
      <input ref={custom} type="color" hidden onChange={(e) => cellAttr(editor, attr, e.target.value)} />
    </>
  );
}

/** Sub-barra que aparece quando o cursor está numa tabela. */
export function TableBar({ editor, onChart }: { editor: Editor; onChart: () => void }) {
  const t = useT();
  // Só simula mesclar/dividir quando o cursor está numa tabela (antes rodava a cada tecla em qualquer texto)
  const st = useEditorState({ editor, selector: ({ editor: e }) => { const inTable = e.isActive('table'); return { inTable, canMerge: inTable && e.can().mergeCells(), canSplit: inTable && e.can().splitCell() }; } });
  const [, force] = useState(0);
  if (!st.inTable) return null;
  const c = () => editor.chain().focus();
  const B = ({ label, onClick, children, danger, disabled }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean; disabled?: boolean }) => (
    <button type="button" className={`tb-btn ${danger ? 'is-danger' : ''} ${disabled ? 'is-disabled' : ''}`} title={label} aria-label={label} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={() => { onClick(); force((n) => n + 1); }}>{children}</button>
  );
  const alignItems: MenuItem[] = (['left', 'center', 'right'] as const).map((a) => ({
    label: t(`img.align.${a}`), icon: a === 'left' ? <AlignLeft size={15} /> : a === 'center' ? <AlignCenter size={15} /> : <AlignRight size={15} />,
    onClick: () => cellAttr(editor, 'cellAlign', a),
  }));
  return (
    <div className="cmp-tablebar" role="toolbar" aria-label={t('tbl.toolbar')}>
      <span className="tablebar-label">{t('tbl.toolbar')}</span>
      <B label={t('tbl.rowAbove')} onClick={() => c().addRowBefore().run()}><BetweenHorizontalStart size={15} /></B>
      <B label={t('tbl.rowBelow')} onClick={() => c().addRowAfter().run()}><BetweenHorizontalEnd size={15} /></B>
      <B label={t('tbl.colLeft')} onClick={() => c().addColumnBefore().run()}><BetweenVerticalStart size={15} /></B>
      <B label={t('tbl.colRight')} onClick={() => c().addColumnAfter().run()}><BetweenVerticalEnd size={15} /></B>
      <span className="tb-sep" />
      <B label={t('tbl.merge')} disabled={!st.canMerge} onClick={() => c().mergeCells().run()}><TableCellsMerge size={15} /></B>
      <B label={t('tbl.split')} disabled={!st.canSplit} onClick={() => c().splitCell().run()}><TableCellsSplit size={15} /></B>
      <B label={t('tbl.header')} onClick={() => c().toggleHeaderRow().run()}><Heading size={15} /></B>
      <span className="tb-sep" />
      <ColorPick editor={editor} attr="backgroundColor" colors={CELL_COLORS} icon={<PaintBucket size={15} />} label={t('tbl.cellBg')} />
      <ColorPick editor={editor} attr="textColor" colors={TEXT_COLORS2} icon={<Baseline size={15} />} label={t('tbl.textColor')} />
      <Menu width={180} items={alignItems} trigger={(open) => <button type="button" className="tb-btn" title={t('tbl.align')} aria-label={t('tbl.align')} onMouseDown={(e) => e.preventDefault()} onClick={open}><AlignCenter size={15} /></button>} />
      <B label={t('tbl.evenCols')} onClick={() => evenColumns(editor)}><Columns3 size={15} /></B>
      <span className="tb-sep" />
      <button type="button" className="tb-ai" onMouseDown={(e) => e.preventDefault()} onClick={onChart}><ChartColumn size={15} /><span>{t('tbl.chart')}</span></button>
      <span className="grow" />
      <B label={t('tbl.deleteRow')} danger onClick={() => c().deleteRow().run()}><Rows3 size={15} /></B>
      <B label={t('tbl.deleteCol')} danger onClick={() => c().deleteColumn().run()}><Columns3 size={15} /></B>
      <B label={t('tbl.deleteTable')} danger onClick={() => c().deleteTable().run()}><Trash2 size={15} /></B>
    </div>
  );
}
