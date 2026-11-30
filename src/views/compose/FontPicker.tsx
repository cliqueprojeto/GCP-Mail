import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePopupDismiss } from '../../ui';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { Check, ChevronDown, Globe, Search, Type } from 'lucide-react';
import { useT } from '../../i18n';
import { EMAIL_FONTS, loadPreviewFonts, type EmailFont } from '../../lib/fonts';
import { useComposerStyle } from './composerStyle';

const CATS: EmailFont['category'][] = ['sans', 'serif', 'display', 'handwriting', 'mono'];
export const FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 42, 48];

/** Popover posicionado em camada própria (fora de barras com overflow). */
function usePopover(open: boolean, anchor: React.RefObject<HTMLElement | null>, width: number, height: number) {
  const [pos, setPos] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = height > below && above > below;
      const maxHeight = Math.max(200, Math.min(height, up ? above : below));
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      setPos({ top: up ? r.top - 6 - maxHeight : r.bottom + 6, left, maxHeight });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, anchor, width, height]);
  return pos;
}

function useOutside(open: boolean, refs: React.RefObject<HTMLElement | null>[], close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!refs.some((r) => r.current?.contains(e.target as Node))) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', down);
    window.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', down); window.removeEventListener('keydown', key, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  usePopupDismiss(open, close);
}

function currentFont(stack: string | undefined): EmailFont | undefined {
  if (!stack) return undefined;
  const first = stack.split(',')[0].replace(/['"]/g, '').trim().toLowerCase();
  return EMAIL_FONTS.find((f) => f.stack === stack) ?? EMAIL_FONTS.find((f) => f.name.toLowerCase() === first);
}

export function FontFamilyPicker({ editor, compact = false }: { editor: Editor; compact?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const anchor = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const pos = usePopover(open, anchor, 300, 420);
  useOutside(open, [anchor, pop], () => setOpen(false));
  const family = useEditorState({ editor, selector: ({ editor: e }) => (e.getAttributes('textStyle').fontFamily as string | undefined) });
  const cur = currentFont(family);
  // sem fonte aplicada no trecho: vale a fonte padrão das Configurações
  const defId = useComposerStyle().fontId;
  const defFont = EMAIL_FONTS.find((f) => f.id === defId);
  useEffect(() => { if (open) { loadPreviewFonts(); setQ(''); } }, [open]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    return CATS.map((c) => ({ c, items: EMAIL_FONTS.filter((f) => f.category === c && (!term || f.name.toLowerCase().includes(term))) })).filter((g) => g.items.length);
  }, [q]);

  const pick = (f: EmailFont | null) => {
    if (f) editor.chain().focus().setFontFamily(f.stack).run();
    else editor.chain().focus().unsetFontFamily().run();
    setOpen(false);
  };

  return (
    <>
      <button ref={anchor} type="button" className={`tb-select ${compact ? 'is-compact' : ''}`} title={t('editor.font.family')} aria-label={t('editor.font.family')} aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <Type size={15} />
        <span className="tb-select-text ellipsis" style={(cur ?? defFont) ? { fontFamily: (cur ?? defFont)!.stack } : undefined}>{cur?.name ?? defFont?.name ?? t('editor.font.default')}</span>
        <ChevronDown size={13} />
      </button>
      {open && createPortal(
        <div ref={pop} className="font-pop" role="listbox" style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxHeight }} onMouseDown={(e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault(); }}>
          <div className="font-pop-search">
            <Search size={15} />
            <input autoFocus placeholder={t('editor.font.search')} value={q} onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && groups[0]?.items[0]) pick(groups[0].items[0]); }} />
          </div>
          <div className="font-pop-list">
            {!q && (
              <button type="button" className={`font-item ${!cur ? 'is-active' : ''}`} onClick={() => pick(null)}>
                <span className="font-item-name" style={defFont ? { fontFamily: defFont.stack } : undefined}>{t('editor.font.default')}{defFont ? ` · ${defFont.name}` : ''}</span>{!cur && <Check size={15} />}
              </button>
            )}
            {groups.map((g) => (
              <div key={g.c}>
                <div className="font-group">{t(`editor.font.${g.c}`)}</div>
                {g.items.map((f) => (
                  <button key={f.id} type="button" role="option" aria-selected={cur?.id === f.id} className={`font-item ${cur?.id === f.id ? 'is-active' : ''}`} onClick={() => pick(f)}>
                    <span className="font-item-name" style={{ fontFamily: f.stack }}>{f.name}</span>
                    {f.google && <span className="font-item-web" title={t('editor.font.webHint')}><Globe size={11} /> {t('editor.font.web')}</span>}
                    {cur?.id === f.id && <Check size={15} />}
                  </button>
                ))}
              </div>
            ))}
            {!groups.length && <div className="font-empty">{t('editor.font.none')}</div>}
          </div>
          <div className="font-pop-hint">{t('editor.font.webHint')}</div>
        </div>,
        document.body,
      )}
    </>
  );
}

export function FontSizePicker({ editor }: { editor: Editor }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const pos = usePopover(open, anchor, 120, 360);
  useOutside(open, [anchor, pop], () => setOpen(false));
  const size = useEditorState({ editor, selector: ({ editor: e }) => (e.getAttributes('textStyle').fontSize as string | undefined) });
  const cur = size ? parseInt(size, 10) : undefined;
  const defSize = useComposerStyle().fontSize;
  const pick = (n: number | null) => {
    if (n) editor.chain().focus().setFontSize(`${n}px`).run();
    else editor.chain().focus().unsetFontSize().run();
    setOpen(false);
  };
  return (
    <>
      <button ref={anchor} type="button" className="tb-select tb-size" title={t('editor.font.size')} aria-label={t('editor.font.size')} aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <span className="tb-select-text">{cur ?? defSize}</span>
        <ChevronDown size={13} />
      </button>
      {open && createPortal(
        <div ref={pop} className="font-pop font-pop-size" role="listbox" style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxHeight }} onMouseDown={(e) => e.preventDefault()}>
          <div className="font-pop-list">
            <button type="button" className={`font-item ${!cur ? 'is-active' : ''}`} onClick={() => pick(null)}><span className="font-item-name">{t('editor.font.default')} · {defSize}px</span></button>
            {FONT_SIZES.map((n) => (
              <button key={n} type="button" className={`font-item ${cur === n ? 'is-active' : ''}`} onClick={() => pick(n)}>
                <span className="font-item-name">{n}px</span>{cur === n && <Check size={14} />}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
