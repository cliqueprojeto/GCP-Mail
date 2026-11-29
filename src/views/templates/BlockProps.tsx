// Painel de propriedades de cada bloco do construtor.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, BrainCircuit, Trash2 } from 'lucide-react';
import { Button, IconButton, Modal, Select, Spinner, Toggle } from '../../ui';
import { useApp } from '../../store/app';
import { aiRun } from '../../lib/ai';
import { placeholderImage, type Align, type Block, type IconItem, type MenuItem, type PlanItem, type ProductItem, type SocialNetwork } from '../../lib/blocks/model';
import { SOCIAL, youtubeId } from '../../lib/blocks/render';
import { IconBank, type IconPick } from '../../ui/IconBank';
import { AlignField, ColorField, FontField, ImageField, LinesField, Prop, RangeField, RichField, TextField } from './fields';

type T = (k: string, v?: Record<string, string | number>) => string;

/** Editor genérico de lista de itens (adicionar, remover, mover). */
function ItemList<I>({ items, onChange, render, make, addLabel, t, title }: {
  items: I[]; onChange: (v: I[]) => void; render: (it: I, set: (patch: Partial<I>) => void, i: number) => React.ReactNode; make: () => I; addLabel: string; t: T; title: (it: I, i: number) => string;
}) {
  const [open, setOpen] = useState<number>(0);
  const set = (i: number, patch: Partial<I>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= items.length) return; const n = [...items]; [n[i], n[j]] = [n[j], n[i]]; onChange(n); setOpen(j); };
  return (
    <div className="mk-items">
      {items.map((it, i) => (
        <div key={i} className={`mk-item ${open === i ? 'is-open' : ''}`}>
          <div className="mk-item-head">
            <button type="button" className="mk-item-title" onClick={() => setOpen(open === i ? -1 : i)}>{title(it, i)}</button>
            <IconButton size="sm" label={t('mk.moveUp')} icon={<ArrowUp size={13} />} onClick={() => move(i, -1)} />
            <IconButton size="sm" label={t('mk.moveDown')} icon={<ArrowDown size={13} />} onClick={() => move(i, 1)} />
            <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={13} />} onClick={() => onChange(items.filter((_, j) => j !== i))} />
          </div>
          {open === i && <div className="mk-item-body">{render(it, (p) => set(i, p), i)}</div>}
        </div>
      ))}
      <Button size="sm" icon={<Plus size={14} />} onClick={() => { onChange([...items, make()]); setOpen(items.length); }}>{addLabel}</Button>
    </div>
  );
}

function Seg<V extends string | number>({ label, value, options, onChange }: { label: string; value: V; options: { value: V; label: React.ReactNode }[]; onChange: (v: V) => void }) {
  return (
    <Prop label={label}>
      <div className="segmented segmented-sm mk-seg">{options.map((o) => <button key={String(o.value)} type="button" className={value === o.value ? 'is-active' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>
    </Prop>
  );
}

/** Editor da tabela (cabeçalho, linhas, alinhamentos e totais). */
function TableEditor({ b, p, t }: { b: Extract<Block, { type: 'table' }>; p: (x: Record<string, unknown>) => void; t: T }) {
  const cols = b.headers.length;
  const setCell = (r: number, c: number, v: string) => p({ rows: b.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) });
  const addCol = () => p({ headers: [...b.headers, `Coluna ${cols + 1}`], colAlign: [...b.colAlign, 'left'], rows: b.rows.map((r) => [...r, '']) });
  const delCol = (c: number) => cols > 1 && p({ headers: b.headers.filter((_, j) => j !== c), colAlign: b.colAlign.filter((_, j) => j !== c), rows: b.rows.map((r) => r.filter((_, j) => j !== c)) });
  return (
    <>
      <Prop label={t('mk.tableData')}>
        <div className="mk-table-edit">
          <table>
            <thead>
              <tr>{b.headers.map((h, c) => (
                <th key={c}>
                  <input className="input" value={h} onChange={(e) => p({ headers: b.headers.map((x, j) => (j === c ? e.target.value : x)) })} />
                  <div className="mk-table-colbar">
                    <select value={b.colAlign[c] ?? 'left'} onChange={(e) => p({ colAlign: b.headers.map((_, j) => (j === c ? e.target.value : b.colAlign[j] ?? 'left')) })} aria-label={t('mk.align')}>
                      <option value="left">⟸</option><option value="center">⟺</option><option value="right">⟹</option>
                    </select>
                    <button type="button" onClick={() => delCol(c)} aria-label={t('mk.removeColumn')} title={t('mk.removeColumn')}>×</button>
                  </div>
                </th>
              ))}<th /></tr>
            </thead>
            <tbody>
              {b.rows.map((row, r) => (
                <tr key={r}>
                  {b.headers.map((_, c) => <td key={c}><input className="input" value={row[c] ?? ''} onChange={(e) => setCell(r, c, e.target.value)} /></td>)}
                  <td><button type="button" className="mk-table-del" onClick={() => p({ rows: b.rows.filter((_, i) => i !== r) })} aria-label={t('mk.removeRow')} title={t('mk.removeRow')}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row wrap">
          <Button size="sm" icon={<Plus size={14} />} onClick={() => p({ rows: [...b.rows, Array.from({ length: cols }, () => '')] })}>{t('mk.addRow')}</Button>
          <Button size="sm" icon={<Plus size={14} />} onClick={addCol}>{t('mk.addColumn')}</Button>
        </div>
      </Prop>
      <Prop label={t('mk.totals')}>
        {b.totals.map((x, i) => (
          <div key={i} className="mk-pair">
            <input className="input" value={x.label} onChange={(e) => p({ totals: b.totals.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) })} />
            <input className="input" value={x.value} onChange={(e) => p({ totals: b.totals.map((y, j) => (j === i ? { ...y, value: e.target.value } : y)) })} />
            <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={13} />} onClick={() => p({ totals: b.totals.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Button size="sm" icon={<Plus size={14} />} onClick={() => p({ totals: [...b.totals, { label: t('mk.totalLabel'), value: 'R$ 0,00' }] })}>{t('mk.addTotal')}</Button>
      </Prop>
      <ColorField label={t('mk.headerBg')} value={b.headerBg} onChange={(v) => p({ headerBg: v })} />
      <ColorField label={t('mk.headerText')} value={b.headerColor} onChange={(v) => p({ headerColor: v })} />
      <ColorField label={t('mk.stripe')} value={b.stripe} onChange={(v) => p({ stripe: v })} />
      <ColorField label={t('mk.totalBg')} value={b.totalBg} onChange={(v) => p({ totalBg: v })} />
      <ColorField label={t('mk.border')} value={b.border} onChange={(v) => p({ border: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? 14} min={11} max={18} onChange={(v) => p({ size: v })} />
    </>
  );
}

function IconGlyph({ it }: { it: IconItem }) {
  return it.kind === 'icon' && it.dataUrl ? <img src={it.dataUrl} alt="" width={22} height={22} /> : <span className="mk-glyph-emoji">{it.value}</span>;
}

export function BlockProps({ block: b, onPatch, t }: { block: Block; onPatch: (p: Partial<Block>) => void; t: T }) {
  const p = onPatch as (x: Record<string, unknown>) => void;
  const [aiBusy, setAiBusy] = useState(false);
  const [bankFor, setBankFor] = useState<number | 'new' | null>(null);
  const toast = useApp((s) => s.toast);
  const accounts = useApp((s) => s.accounts);
  const fontField = <FontField label={t('mk.font')} value={b.font} allowInherit onChange={(v) => p({ font: v })} />;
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
  const alignOpts = (v: Align, k = 'align') => <AlignField label={t('mk.align')} value={v} onChange={(a) => p({ [k]: a })} />;

  switch (b.type) {
    case 'heading': return (<>
      <TextField label={t('mk.text')} value={b.text} onChange={(v) => p({ text: v })} />
      <Prop label={t('mk.level')}><div className="segmented segmented-sm">{([1, 2, 3] as const).map((l) => <button key={l} type="button" className={b.level === l ? 'is-active' : ''} onClick={() => p({ level: l, size: undefined })}>H{l}</button>)}</div></Prop>
      {alignOpts(b.align)}
      {fontField}
      <RangeField label={t('mk.fontSize')} value={b.size ?? (b.level === 1 ? 30 : b.level === 2 ? 24 : 19)} min={14} max={56} onChange={(v) => p({ size: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      {common}
    </>);
    case 'text': return (<>
      <RichField label={t('mk.text')} value={b.html} onChange={(v) => p({ html: v })} />
      <Prop label={t('mk.writeWithAi')}>
        <div className="mk-ai-row">
          {aiBusy ? <Spinner /> : <BrainCircuit size={15} className="accent-text" />}
          <button type="button" disabled={aiBusy} onClick={() => void runAi('rewrite')}>{t('mk.ai.improve')}</button>
          <button type="button" disabled={aiBusy} onClick={() => void runAi('shorten')}>{t('mk.ai.shorten')}</button>
          <button type="button" disabled={aiBusy} onClick={() => void runAi('expand')}>{t('mk.ai.expand')}</button>
          <button type="button" disabled={aiBusy} onClick={() => void runAi('fix')}>{t('mk.ai.fix')}</button>
          <button type="button" disabled={aiBusy} onClick={() => { const q = prompt(t('mk.ai.customPrompt')); if (q) void runAi('custom', q); }}>{t('mk.ai.custom')}</button>
        </div>
      </Prop>
      {alignOpts(b.align)}
      {fontField}
      <RangeField label={t('mk.fontSize')} value={b.size ?? 15} min={11} max={28} onChange={(v) => p({ size: v })} />
      <RangeField label={t('mk.lineHeight')} value={b.lineHeight ?? 1.6} min={1.1} max={2.2} step={0.1} unit="" onChange={(v) => p({ lineHeight: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      {common}
    </>);
    case 'image': return (<>
      <ImageField label={t('mk.image')} value={b.src} onChange={(v) => p({ src: v })} />
      <TextField label={t('mk.alt')} value={b.alt} onChange={(v) => p({ alt: v })} />
      <TextField label={t('mk.linkUrl')} value={b.href} placeholder="https://" onChange={(v) => p({ href: v || undefined })} />
      <RangeField label={t('mk.width')} value={b.width} min={10} max={100} unit="%" onChange={(v) => p({ width: v })} />
      <RangeField label={t('mk.radius')} value={b.radius ?? 0} min={0} max={200} onChange={(v) => p({ radius: v })} />
      {alignOpts(b.align)}
      {common}
    </>);
    case 'logo': return (<>
      <ImageField label={t('mk.logo')} value={b.src} onChange={(v) => p({ src: v })} />
      <TextField label={t('mk.alt')} value={b.alt} onChange={(v) => p({ alt: v })} />
      <TextField label={t('mk.tagline')} value={b.tagline} onChange={(v) => p({ tagline: v || undefined })} />
      <TextField label={t('mk.linkUrl')} value={b.href} placeholder="https://" onChange={(v) => p({ href: v || undefined })} />
      <RangeField label={t('mk.width')} value={b.width} min={40} max={400} onChange={(v) => p({ width: v })} />
      {alignOpts(b.align)}
      {common}
    </>);
    case 'button': return (<>
      <TextField label={t('mk.label')} value={b.label} onChange={(v) => p({ label: v })} />
      <TextField label={t('mk.linkUrl')} value={b.url} placeholder="https://" onChange={(v) => p({ url: v })} />
      <ColorField label={t('mk.buttonColor')} value={b.bg} onChange={(v) => p({ bg: v })} />
      <ColorField label={t('mk.buttonText')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.radius')} value={b.radius} min={0} max={40} onChange={(v) => p({ radius: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? 15} min={12} max={24} onChange={(v) => p({ size: v })} />
      {alignOpts(b.align)}
      <Toggle checked={b.fullWidth} onChange={(v) => p({ fullWidth: v })} label={t('mk.fullWidth')} />
      {fontField}
      {common}
    </>);
    case 'divider': return (<>
      <ColorField label={t('common.color')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.thickness')} value={b.thickness} min={1} max={8} onChange={(v) => p({ thickness: v })} />
      <RangeField label={t('mk.width')} value={b.width} min={10} max={100} unit="%" onChange={(v) => p({ width: v })} />
      <Prop label={t('mk.style')}><Select value={b.style} onChange={(v) => p({ style: v })} options={[{ value: 'solid', label: t('mk.solid') }, { value: 'dashed', label: t('mk.dashed') }, { value: 'dotted', label: t('mk.dotted') }]} /></Prop>
      {common}
    </>);
    case 'spacer': return <RangeField label={t('mk.height')} value={b.height} min={4} max={160} onChange={(v) => p({ height: v })} />;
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
      <RangeField label={t('mk.size')} value={b.size} min={20} max={56} onChange={(v) => p({ size: v })} />
      {alignOpts(b.align)}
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
      {alignOpts(b.align)}
      {fontField}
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
      {fontField}
      {common}
    </>);
    case 'quote': return (<>
      <TextField label={t('mk.text')} value={b.text} multiline onChange={(v) => p({ text: v })} />
      <TextField label={t('mk.author')} value={b.author} onChange={(v) => p({ author: v })} />
      <ColorField label={t('mk.accent')} value={b.accent} onChange={(v) => p({ accent: v })} />
      {alignOpts(b.align)}
      {common}
    </>);
    case 'video': {
      const id = youtubeId(b.url);
      return (<>
        <TextField label={t('mk.videoUrl')} value={b.url} placeholder="https://www.youtube.com/watch?v=…" onChange={(v) => { const yid = youtubeId(v); p(yid ? { url: v, thumbnail: `https://img.youtube.com/vi/${yid}/hqdefault.jpg` } : { url: v }); }} />
        {id ? <p className="mk-hint">✓ {t('mk.youtubeDetected')}</p> : <p className="mk-hint">{t('mk.youtubeHint')}</p>}
        <ImageField label={t('mk.thumbnail')} value={b.thumbnail} onChange={(v) => p({ thumbnail: v })} />
        <TextField label={t('mk.label')} value={b.alt} onChange={(v) => p({ alt: v })} />
        <RangeField label={t('mk.width')} value={b.width} min={30} max={100} unit="%" onChange={(v) => p({ width: v })} />
        {common}
      </>);
    }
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
      {fontField}
      {common}
    </>);
    case 'menu': return (<>
      <ItemList<MenuItem> t={t} items={b.items} onChange={(v) => p({ items: v })} addLabel={t('mk.addLink')} title={(it) => it.label || '—'}
        make={() => ({ label: t('mk.newLink'), url: 'https://' })}
        render={(it, set) => (<><TextField label={t('mk.label')} value={it.label} onChange={(v) => set({ label: v })} /><TextField label={t('mk.linkUrl')} value={it.url} onChange={(v) => set({ url: v })} /></>)} />
      <TextField label={t('mk.separator')} value={b.separator} onChange={(v) => p({ separator: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.fontSize')} value={b.size ?? 14} min={11} max={22} onChange={(v) => p({ size: v })} />
      <Toggle checked={!!b.bold} onChange={(v) => p({ bold: v })} label={t('mk.bold')} />
      {alignOpts(b.align)}
      {fontField}
      {common}
    </>);
    case 'shape': return (<>
      <Seg label={t('mk.shape')} value={b.shape} onChange={(v) => p({ shape: v })} options={[{ value: 'circle', label: '●' }, { value: 'rounded', label: '▢' }, { value: 'square', label: '■' }, { value: 'pill', label: '⬭' }]} />
      <TextField label={t('mk.text')} value={b.text} onChange={(v) => p({ text: v })} />
      <ColorField label={t('mk.background')} value={b.bg} onChange={(v) => p({ bg: v })} />
      <ColorField label={t('mk.textColor')} value={b.color} onChange={(v) => p({ color: v })} />
      <RangeField label={t('mk.size')} value={b.size} min={24} max={200} onChange={(v) => p({ size: v })} />
      <TextField label={t('mk.linkUrl')} value={b.href} placeholder="https://" onChange={(v) => p({ href: v || undefined })} />
      {alignOpts(b.align)}
      {fontField}
      {common}
    </>);
    case 'table': return (<><TableEditor b={b} p={p} t={t} />{fontField}{common}</>);
    case 'products': return (<>
      <Seg label={t('mk.perRow')} value={b.perRow} onChange={(v) => p({ perRow: v })} options={[{ value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }]} />
      <ItemList<ProductItem> t={t} items={b.items} onChange={(v) => p({ items: v })} addLabel={t('mk.addProduct')} title={(it) => `${it.name} · ${it.price}`}
        make={() => ({ image: placeholderImage(600, 420, 'Produto'), name: t('mk.newProduct'), price: 'R$ 0,00', buttonLabel: t('mk.buy'), url: 'https://' })}
        render={(it, set) => (<>
          <ImageField label={t('mk.image')} value={it.image} onChange={(v) => set({ image: v })} />
          <TextField label={t('common.name')} value={it.name} onChange={(v) => set({ name: v })} />
          <div className="mk-pair2"><TextField label={t('mk.price')} value={it.price} onChange={(v) => set({ price: v })} /><TextField label={t('mk.oldPrice')} value={it.oldPrice} onChange={(v) => set({ oldPrice: v || undefined })} /></div>
          <TextField label={t('mk.label')} value={it.buttonLabel} onChange={(v) => set({ buttonLabel: v })} />
          <TextField label={t('mk.linkUrl')} value={it.url} onChange={(v) => set({ url: v })} />
        </>)} />
      <ColorField label={t('mk.buttonColor')} value={b.buttonBg} onChange={(v) => p({ buttonBg: v })} />
      <ColorField label={t('mk.buttonText')} value={b.buttonColor} onChange={(v) => p({ buttonColor: v })} />
      <ColorField label={t('mk.priceColor')} value={b.priceColor} onChange={(v) => p({ priceColor: v })} />
      <ColorField label={t('mk.border')} value={b.border} onChange={(v) => p({ border: v })} />
      {fontField}
      {common}
    </>);
    case 'plans': return (<>
      <ItemList<PlanItem> t={t} items={b.items} onChange={(v) => p({ items: v })} addLabel={t('mk.addPlan')} title={(it) => `${it.highlight ? '★ ' : ''}${it.name} · ${it.price}`}
        make={() => ({ name: t('mk.newPlan'), price: 'R$ 0', period: '/mês', audience: '', pain: '', features: [t('mk.feature')], buttonLabel: t('mk.choose'), url: 'https://' })}
        render={(it, set) => (<>
          <TextField label={t('common.name')} value={it.name} onChange={(v) => set({ name: v })} />
          <div className="mk-pair2"><TextField label={t('mk.price')} value={it.price} onChange={(v) => set({ price: v })} /><TextField label={t('mk.period')} value={it.period} onChange={(v) => set({ period: v })} /></div>
          <TextField label={b.audienceLabel} value={it.audience} multiline onChange={(v) => set({ audience: v })} />
          <TextField label={b.painLabel} value={it.pain} multiline onChange={(v) => set({ pain: v })} />
          <LinesField label={`${b.featuresLabel} (${t('mk.onePerLine')})`} value={it.features} onChange={(v) => set({ features: v })} />
          <TextField label={t('mk.label')} value={it.buttonLabel} onChange={(v) => set({ buttonLabel: v })} />
          <TextField label={t('mk.linkUrl')} value={it.url} onChange={(v) => set({ url: v })} />
          <Toggle checked={!!it.highlight} onChange={(v) => set({ highlight: v })} label={t('mk.highlightPlan')} />
        </>)} />
      <TextField label={t('mk.audienceLabel')} value={b.audienceLabel} onChange={(v) => p({ audienceLabel: v })} />
      <TextField label={t('mk.painLabel')} value={b.painLabel} onChange={(v) => p({ painLabel: v })} />
      <TextField label={t('mk.featuresLabel')} value={b.featuresLabel} onChange={(v) => p({ featuresLabel: v })} />
      <ColorField label={t('mk.accent')} value={b.accent} onChange={(v) => p({ accent: v })} />
      <ColorField label={t('mk.border')} value={b.border} onChange={(v) => p({ border: v })} />
      {fontField}
      {common}
    </>);
    case 'survey': {
      const isMail = /^mailto:/i.test(b.target) || !b.target;
      return (<>
        <TextField label={t('mk.question')} value={b.question} multiline onChange={(v) => p({ question: v })} />
        <Seg label={t('mk.answerType')} value={b.mode} onChange={(v) => p({ mode: v })} options={[{ value: 'stars', label: '★ ' + t('mk.stars') }, { value: 'options', label: t('mk.options') }, { value: 'nps', label: 'NPS 0–10' }]} />
        {b.mode === 'options' && <LinesField label={`${t('mk.options')} (${t('mk.onePerLine')})`} value={b.options} onChange={(v) => p({ options: v })} />}
        {b.mode === 'nps' && <div className="mk-pair2"><TextField label="0 =" value={b.lowLabel} onChange={(v) => p({ lowLabel: v })} /><TextField label="10 =" value={b.highLabel} onChange={(v) => p({ highLabel: v })} /></div>}
        <Seg label={t('mk.answersGo')} value={isMail ? 'mail' : 'url'} onChange={(v) => p({ target: v === 'mail' ? `mailto:${accounts[0]?.email ?? ''}` : 'https://' })} options={[{ value: 'mail', label: t('mk.byEmail') }, { value: 'url', label: t('mk.byLink') }]} />
        {isMail
          ? <TextField label={t('mk.answersEmail')} value={b.target.replace(/^mailto:/i, '')} placeholder="voce@exemplo.com" onChange={(v) => p({ target: `mailto:${v.trim()}` })} />
          : <TextField label={t('mk.answersUrl')} value={b.target} placeholder="https://forms…" onChange={(v) => p({ target: v })} />}
        <p className="mk-hint">{isMail ? t('mk.surveyMailHint') : t('mk.surveyUrlHint')}</p>
        <ColorField label={t('mk.accent')} value={b.accent} onChange={(v) => p({ accent: v })} />
        {alignOpts(b.align)}
        {fontField}
        {common}
      </>);
    }
    case 'icons': return (<>
      <Seg label={t('mk.layoutStyle')} value={b.layout} onChange={(v) => p({ layout: v })} options={[{ value: 'grid', label: t('mk.grid') }, { value: 'list', label: t('mk.list') }]} />
      {b.layout === 'grid' && <Seg label={t('mk.perRow')} value={b.perRow} onChange={(v) => p({ perRow: v })} options={[1, 2, 3, 4].map((n) => ({ value: n as 1 | 2 | 3 | 4, label: String(n) }))} />}
      <ItemList<IconItem> t={t} items={b.items} onChange={(v) => p({ items: v })} addLabel={t('mk.addIcon')} title={(it) => `${it.kind === 'emoji' ? it.value : '◆'} ${it.title || '—'}`}
        make={() => ({ kind: 'emoji', value: '⭐', title: t('mk.newItem'), text: '' })}
        render={(it, set, i) => (<>
          <Prop label={t('mk.glyph')}>
            <button type="button" className="mk-glyph-btn" onClick={() => setBankFor(i)}><IconGlyph it={it} /> <span>{t('mk.chooseIcon')}</span></button>
          </Prop>
          <TextField label={t('mk.title')} value={it.title} onChange={(v) => set({ title: v })} />
          <TextField label={t('mk.text')} value={it.text} multiline onChange={(v) => set({ text: v })} />
        </>)} />
      <RangeField label={t('mk.size')} value={b.size} min={20} max={96} onChange={(v) => p({ size: v })} />
      <ColorField label={t('mk.titleColor')} value={b.titleColor} onChange={(v) => p({ titleColor: v })} />
      {alignOpts(b.align)}
      {fontField}
      {common}
      {bankFor !== null && (
        <Modal open onClose={() => setBankFor(null)} title={t('mk.iconBank')} subtitle={t('mk.iconBankHint')} width={640}>
          <IconBank onPick={(pk: IconPick) => {
            const item: Partial<IconItem> = pk.kind === 'emoji' ? { kind: 'emoji', value: pk.value, dataUrl: undefined } : { kind: 'icon', value: pk.value, dataUrl: pk.dataUrl, color: pk.color };
            const items = typeof bankFor === 'number' ? b.items.map((x, j) => (j === bankFor ? { ...x, ...item } : x)) : [...b.items, { title: '', text: '', ...item } as IconItem];
            p({ items, ...(pk.kind === 'icon' && pk.size ? { size: pk.size } : {}) });
            setBankFor(null);
          }} />
        </Modal>
      )}
    </>);
  }
}
