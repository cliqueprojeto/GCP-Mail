import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe, RotateCcw, Save, Search, Type } from 'lucide-react';
import '../../../i18n/editor';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { Button, Card, Select } from '../../../ui';
import { EMAIL_FONTS, loadPreviewFonts, type EmailFont } from '../../../lib/fonts';
import { buildEmail } from '../../../lib/emailHtml';
import { DEFAULT_STYLE, fontStack, loadComposerStyle, saveComposerStyle, type ComposerStyle } from '../../compose/composerStyle';
import '../../compose/compose.css';

const CATS: EmailFont['category'][] = ['sans', 'serif', 'display', 'handwriting', 'mono'];
const SIZES = [12, 13, 14, 15, 16, 17, 18, 20];
const LINE_HEIGHTS = [1.3, 1.45, 1.6, 1.75, 1.9];
const COLORS = ['#1f1f24', '#333333', '#4a4a55', '#1d1838', '#0f2a4a', '#1e3a2f', '#3b1d1d'];

/** Configurações → Aparência: fonte padrão de envio e resposta, com prévia em tempo real. */
export function DefaultFontSection() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [style, setStyle] = useState<ComposerStyle>(DEFAULT_STYLE);
  const [saved, setSaved] = useState<ComposerStyle>(DEFAULT_STYLE);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => { loadPreviewFonts(); void loadComposerStyle().then((s) => { setStyle(s); setSaved(s); loaded.current = true; }); }, []);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    return CATS.map((c) => ({ c, items: EMAIL_FONTS.filter((f) => f.category === c && (!term || f.name.toLowerCase().includes(term))) })).filter((g) => g.items.length);
  }, [q]);

  // Prévia montada com o mesmo gerador do envio, isolada em Shadow DOM com fundo branco (como chega ao destinatário).
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const sample = `<p>${t('font.sample1')}</p><p>${t('font.sample2')}</p><ul><li><p>${t('font.sample3')}</p></li><li><p>${t('font.sample4')}</p></li></ul><p>${t('font.sample5')}</p>`
      + `<div data-signature="" data-html="${encodeURIComponent('<p><strong>Ana Ribeiro</strong></p><p>Coletivo Aurora</p>')}" data-logo="" data-logo-width="144" data-placement="signature"></div>`;
    const built = buildEmail(sample, { preview: true, base: { font: fontStack(style), fontSize: style.fontSize, lineHeight: style.lineHeight, color: style.color } });
    const body = built.html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? built.html;
    const head = built.html.match(/<head[^>]*>([\s\S]*)<\/head>/i)?.[1] ?? '';
    const links = head.match(/<link[^>]*>/gi)?.join('') ?? '';
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    root.innerHTML = `${links}<style>:host{display:block}.mail{background:#fff;border-radius:12px;padding:20px 22px;color:#1f1f24}</style><div class="mail">${body}</div>`;
  }, [style, t]);

  const dirty = JSON.stringify(style) !== JSON.stringify(saved);
  // salva sozinho a cada escolha: o editor de e-mail já abre com a nova fonte e o novo tamanho
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) { if (JSON.stringify(style) === JSON.stringify(saved)) return; }
    if (!dirty) return;
    const h = setTimeout(() => { void saveComposerStyle(style).then(() => setSaved(style)); }, 400);
    return () => clearTimeout(h);
  }, [style, saved, dirty]);
  const cur = EMAIL_FONTS.find((f) => f.id === style.fontId);

  return (
    <Card icon={<Type size={20} />} title={t('font.title')} subtitle={t('font.sub')}
      actions={<>
        <Button variant="ghost" icon={<RotateCcw size={15} />} onClick={() => setStyle(DEFAULT_STYLE)}>{t('font.reset')}</Button>
        <Button variant="primary" icon={<Save size={15} />} loading={busy} disabled={!dirty} onClick={async () => { setBusy(true); await saveComposerStyle(style); setSaved(style); setBusy(false); toast(t('font.saved'), 'success'); }}>{t('common.save')}</Button>
      </>}>
      <div className="fontdef">
        <div className="fontdef-list">
          <div className="font-pop-search"><Search size={15} /><input placeholder={t('editor.font.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="fontdef-scroll" role="listbox" aria-label={t('editor.font.family')}>
            {!q && (
              <button type="button" role="option" aria-selected={!style.fontId} className={`font-item ${!style.fontId ? 'is-active' : ''}`} onClick={() => setStyle({ ...style, fontId: '' })}>
                <span className="font-item-name">{t('editor.font.default')}</span>{!style.fontId && <Check size={15} />}
              </button>
            )}
            {groups.map((g) => (
              <div key={g.c}>
                <div className="font-group">{t(`editor.font.${g.c}`)}</div>
                {g.items.map((f) => (
                  <button key={f.id} type="button" role="option" aria-selected={style.fontId === f.id} className={`font-item ${style.fontId === f.id ? 'is-active' : ''}`} onClick={() => setStyle({ ...style, fontId: f.id })}>
                    <span className="font-item-name" style={{ fontFamily: f.stack }}>{f.name}</span>
                    {f.google && <span className="font-item-web" title={t('editor.font.webHint')}><Globe size={11} /> {t('editor.font.web')}</span>}
                    {style.fontId === f.id && <Check size={15} />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="fontdef-side">
          <div className="fontdef-opts">
            <Select label={t('editor.font.size')} value={String(style.fontSize)} onChange={(v) => setStyle({ ...style, fontSize: Number(v) })} options={SIZES.map((n) => ({ value: String(n), label: `${n}px` }))} />
            <Select label={t('font.lineHeight')} value={String(style.lineHeight)} onChange={(v) => setStyle({ ...style, lineHeight: Number(v) })} options={LINE_HEIGHTS.map((n) => ({ value: String(n), label: String(n) }))} />
            <div className="field">
              <span className="field-label">{t('font.color')}</span>
              <div className="row wrap">
                {COLORS.map((c) => <button key={c} type="button" className={`swatch ${style.color === c ? 'is-active' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setStyle({ ...style, color: c })} />)}
                <input type="color" value={style.color} onChange={(e) => setStyle({ ...style, color: e.target.value })} aria-label={t('font.color')} />
              </div>
            </div>
          </div>
          <div className="fontdef-preview-label section-label">{t('font.preview')} · {cur?.name ?? t('editor.font.default')} · {style.fontSize}px</div>
          <div className="fontdef-preview" ref={host} />
          {cur?.google && <p className="muted fontdef-hint">{t('editor.font.webHint')}</p>}
        </div>
      </div>
    </Card>
  );
}
