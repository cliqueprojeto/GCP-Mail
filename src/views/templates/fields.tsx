// Campos do painel de propriedades do construtor.
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePopupDismiss } from '../../ui';
import { AlignCenter, AlignLeft, AlignRight, Bold, Check, ChevronDown, ImageUp, Italic, Link2, Search, Smile, Underline } from 'lucide-react';
import { EMAIL_FONTS, FONT_CATEGORIES, loadPreviewFonts } from '../../lib/fonts';
import { IconBank } from '../../ui/IconBank';
import type { Align } from '../../lib/blocks/model';
import { useT } from '../../i18n';
import '../../i18n/marketing';

export const SWATCHES = ['#5e3feb', '#7048e8', '#ff5fae', '#e8590c', '#f59f00', '#2f9e44', '#0b7285', '#1c7ed6', '#2b2640', '#6b6585', '#ffffff', '#f3f1fb', '#111111'];

export function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="mk-prop"><span className="mk-prop-label">{label}</span>{children}</div>;
}

export function ColorField({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string) => void }) {
  const v = value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  return (
    <Prop label={label}>
      <div className="mk-color">
        <input type="color" value={v} onChange={(e) => onChange(e.target.value)} aria-label={label} />
        <input className="input mk-color-hex" value={value ?? ''} placeholder="auto" onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      </div>
      <div className="mk-swatches">
        {SWATCHES.map((c) => <button key={c} type="button" className={`mk-swatch ${c === value ? 'is-active' : ''}`} style={{ background: c }} title={c} aria-label={c} onClick={() => onChange(c)} />)}
      </div>
    </Prop>
  );
}

export function TextField({ label, value, onChange, placeholder, multiline }: { label: string; value: string | undefined; onChange: (v: string) => void; placeholder?: string; multiline?: boolean }) {
  return (
    <Prop label={label}>
      {multiline
        ? <textarea className="input textarea mk-textarea" value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input className="input" value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </Prop>
  );
}

export function RangeField({ label, value, min, max, step = 1, unit = 'px', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <Prop label={label}>
      <div className="mk-range">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
        <span className="mk-range-val">{value}{unit}</span>
      </div>
    </Prop>
  );
}

export function AlignField({ label, value, onChange }: { label: string; value: Align; onChange: (a: Align) => void }) {
  const opts: [Align, React.ReactNode][] = [['left', <AlignLeft size={16} />], ['center', <AlignCenter size={16} />], ['right', <AlignRight size={16} />]];
  return (
    <Prop label={label}>
      <div className="segmented segmented-sm">
        {opts.map(([a, icon]) => <button key={a} type="button" className={value === a ? 'is-active' : ''} aria-label={a} title={a} onClick={() => onChange(a)}>{icon}</button>)}
      </div>
    </Prop>
  );
}

/** Lê um arquivo de imagem e reduz para no máximo `max` px de largura (mantém transparência em PNG). */
export async function readImage(file: File, max = 1200): Promise<string> {
  const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return url;
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  if (img.naturalWidth <= max) return url;
  const c = document.createElement('canvas');
  c.width = max;
  c.height = Math.round(img.naturalHeight * (max / img.naturalWidth));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
}

export function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Prop label={label}>
      <div className="mk-image-field">
        <img src={value} alt="" />
        <div className="col grow">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => ref.current?.click()}><ImageUp size={15} /><span>{t('mk.upload')}</span></button>
          <input className="input" placeholder="https://…" value={value.startsWith('data:') ? '' : value} onChange={(e) => onChange(e.target.value)} />
        </div>
      </div>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange(await readImage(f)); e.target.value = ''; }} />
    </Prop>
  );
}

/** Editor rico mínimo (negrito, itálico, sublinhado, link) sobre contentEditable. */
export function RichField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [emoji, setEmoji] = useState(false);
  const saved = useRef<Range | null>(null);
  const keepSelection = () => { const s = window.getSelection(); if (s && s.rangeCount && ref.current?.contains(s.anchorNode)) saved.current = s.getRangeAt(0).cloneRange(); };
  const insertEmoji = (ch: string) => {
    ref.current?.focus();
    if (saved.current) { const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(saved.current); }
    document.execCommand('insertText', false, ch);
    onChange(ref.current?.innerHTML ?? '');
    setEmoji(false);
  };
  useEffect(() => { if (ref.current && ref.current.innerHTML !== value && document.activeElement !== ref.current) ref.current.innerHTML = value; }, [value]);
  const cmd = (c: string, v?: string) => { ref.current?.focus(); document.execCommand(c, false, v); onChange(ref.current?.innerHTML ?? ''); };
  return (
    <Prop label={label}>
      <div className="mk-rich">
        <div className="mk-rich-bar">
          <button type="button" aria-label={t('mk.bold')} title={t('mk.bold')} onMouseDown={(e) => { e.preventDefault(); cmd('bold'); }}><Bold size={15} /></button>
          <button type="button" aria-label={t('mk.italic')} title={t('mk.italic')} onMouseDown={(e) => { e.preventDefault(); cmd('italic'); }}><Italic size={15} /></button>
          <button type="button" aria-label={t('mk.underline')} title={t('mk.underline')} onMouseDown={(e) => { e.preventDefault(); cmd('underline'); }}><Underline size={15} /></button>
          <button type="button" aria-label={t('mk.link')} title={t('mk.link')} onMouseDown={(e) => { e.preventDefault(); const u = prompt('URL', 'https://'); if (u) cmd('createLink', u); }}><Link2 size={15} /></button>
          <button type="button" aria-label={t('mk.insertEmoji')} title={t('mk.insertEmoji')} className={emoji ? 'is-on' : ''} onMouseDown={(e) => { e.preventDefault(); keepSelection(); setEmoji(!emoji); }}><Smile size={15} /></button>
          <span className="mk-rich-tags">
            {['{{primeiro_nome}}', '{{nome}}', '{{empresa}}'].map((tag) => <button type="button" key={tag} onMouseDown={(e) => { e.preventDefault(); cmd('insertText', tag); }}>{tag}</button>)}
          </span>
        </div>
        {emoji && <div className="mk-rich-emoji"><IconBank mode="emoji" compact onPick={(pk) => insertEmoji(pk.value)} /></div>}
        <div ref={ref} className="mk-rich-area" contentEditable suppressContentEditableWarning onKeyUp={keepSelection} onMouseUp={keepSelection} onInput={() => onChange(ref.current?.innerHTML ?? '')} />
      </div>
    </Prop>
  );
}

/** Seletor de fontes para e-mail, agrupado por categoria e com prévia de cada fonte. */
export function FontField({ label, value, onChange, allowInherit }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void; allowInherit?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { loadPreviewFonts(); }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  usePopupDismiss(open, () => setOpen(false));
  const current = EMAIL_FONTS.find((f) => f.stack === value) ?? (value ? EMAIL_FONTS.find((f) => value.includes(f.name)) : undefined);
  const list = useMemo(() => EMAIL_FONTS.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase())), [q]);
  return (
    <Prop label={label}>
      <div className="mk-font" ref={ref}>
        <button type="button" className="input mk-font-btn" onClick={() => setOpen(!open)} style={{ fontFamily: value }} aria-expanded={open}>
          <span className="grow ellipsis">{current?.name ?? (value ? value.split(',')[0].replace(/'/g, '') : t('mk.fontInherit'))}</span>
          <ChevronDown size={15} />
        </button>
        {open && (
          <div className="mk-font-pop">
            <div className="mk-font-search"><Search size={14} /><input className="input" autoFocus value={q} placeholder={t('mk.searchFont')} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="mk-font-list">
              {allowInherit && <button type="button" className={`mk-font-opt ${!value ? 'is-active' : ''}`} onClick={() => { onChange(undefined); setOpen(false); }}><span className="grow">{t('mk.fontInherit')}</span>{!value && <Check size={14} />}</button>}
              {FONT_CATEGORIES.map((c) => {
                const items = list.filter((f) => f.category === c.id);
                if (!items.length) return null;
                return (
                  <div key={c.id}>
                    <div className="mk-font-cat">{t(`mk.fontCat.${c.id}`)}</div>
                    {items.map((f) => (
                      <button key={f.id} type="button" className={`mk-font-opt ${current?.id === f.id ? 'is-active' : ''}`} onClick={() => { onChange(f.stack); setOpen(false); }}>
                        <span className="grow" style={{ fontFamily: f.stack }}>{f.name}</span>
                        {f.google ? <small>Web</small> : <small>{t('mk.fontSafe')}</small>}
                        {current?.id === f.id && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
            <p className="mk-font-note">{t('mk.fontNote')}</p>
          </div>
        )}
      </div>
    </Prop>
  );
}

/** Lista de linhas (um item por linha) editável em textarea. */
export function LinesField({ label, value, onChange, placeholder }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  return (
    <Prop label={label}>
      <textarea className="input textarea mk-textarea" value={value.join('\n')} placeholder={placeholder} onChange={(e) => onChange(e.target.value.split('\n'))} onBlur={(e) => onChange(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))} />
    </Prop>
  );
}
