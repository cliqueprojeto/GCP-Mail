// Banco de ícones e emojis reutilizável (construtor de modelos, editor de mensagens).
import { memo, useMemo, useState } from 'react';
import { Search, Smile, Shapes, Loader2 } from 'lucide-react';
import { defineBundle } from '../i18n/define';
import { registerBundle, useT } from '../i18n';
import { EMOJI_CATEGORIES, SKIN_TONES, iconComponent, iconToPng, searchEmojis, searchIcons, supportsSkinTone, withSkinTone } from '../lib/iconBank';
import './icon-bank.css';

registerBundle(defineBundle({
  'ib.emojis': ['Emojis', 'Emojis', 'Emojis'],
  'ib.icons': ['Ícones', 'Icons', 'Iconos'],
  'ib.search': ['Buscar por nome (ex.: calendário, música, money)…', 'Search by name (e.g. calendar, music, dinheiro)…', 'Buscar por nombre (ej.: calendario, música, money)…'],
  'ib.all': ['Todos', 'All', 'Todos'],
  'ib.color': ['Cor', 'Color', 'Color'],
  'ib.size': ['Tamanho', 'Size', 'Tamaño'],
  'ib.more': ['Mostrar mais', 'Show more', 'Mostrar más'],
  'ib.count': ['{n} resultados', '{n} results', '{n} resultados'],
  'ib.none': ['Nada encontrado. Tente outra palavra em português ou inglês.', 'Nothing found. Try another word in English or Portuguese.', 'Nada encontrado. Prueba otra palabra en portugués o inglés.'],
  'ib.tone': ['Tom de pele', 'Skin tone', 'Tono de piel'],
  'ib.toneDefault': ['Padrão', 'Default', 'Predeterminado'],
  'ib.iconHint': ['Ícones viram imagem PNG na cor escolhida, compatível com Gmail, Outlook e celulares.', 'Icons become PNG images in the chosen color, compatible with Gmail, Outlook and phones.', 'Los iconos se convierten en PNG del color elegido, compatibles con Gmail, Outlook y móviles.'],
}));

export interface IconPick {
  kind: 'emoji' | 'icon';
  value: string; // emoji ou nome do ícone (kebab-case)
  dataUrl?: string; // PNG do ícone
  color?: string;
  size?: number;
}

const ICON_COLORS = ['#5e3feb', '#7048e8', '#e64980', '#f03e3e', '#e8590c', '#f59f00', '#2f9e44', '#0c8599', '#1971c2', '#1d1838', '#495057', '#ffffff'];
const PAGE = 240;

const IconCell = memo(function IconCell({ name, color, onPick }: { name: string; color: string; onPick: (n: string) => void }) {
  const Cmp = iconComponent(name);
  if (!Cmp) return null;
  return <button type="button" className="ib-cell" title={name} aria-label={name} onClick={() => onPick(name)}><Cmp size={22} color={color} strokeWidth={2} /></button>;
});

export function IconBank({ onPick, mode = 'both', initialColor = '#5e3feb', initialTab, compact }: {
  onPick: (p: IconPick) => void;
  mode?: 'both' | 'emoji' | 'icon';
  initialColor?: string;
  initialTab?: 'emoji' | 'icon';
  compact?: boolean;
}) {
  const t = useT();
  const [tab, setTab] = useState<'emoji' | 'icon'>(initialTab ?? (mode === 'icon' ? 'icon' : 'emoji'));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | undefined>();
  const [color, setColor] = useState(initialColor);
  const [size, setSize] = useState(48);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<string | null>(null);
  const [tone, setToneState] = useState<string>(() => { try { return localStorage.getItem('gcp-emoji-tone') ?? ''; } catch { return ''; } });
  const setTone = (v: string) => { setToneState(v); try { localStorage.setItem('gcp-emoji-tone', v); } catch { /* sem armazenamento */ } };

  const emojis = useMemo(() => searchEmojis(q, q ? undefined : cat), [q, cat]);
  const icons = useMemo(() => searchIcons(q), [q]);
  // Na tela, ícones claros (ex.: branco) recebem um fundo escuro para continuar visíveis.
  const preview = color.toLowerCase() === '#ffffff' ? 'light' : '';

  const pickIcon = async (name: string) => {
    setBusy(name);
    try { onPick({ kind: 'icon', value: name, color, size, dataUrl: await iconToPng(name, color, size) }); }
    finally { setBusy(null); }
  };

  return (
    <div className={`ib ${compact ? 'ib-compact' : ''}`}>
      {mode === 'both' && (
        <div className="segmented segmented-sm ib-tabs" role="tablist">
          <button type="button" className={tab === 'emoji' ? 'is-active' : ''} onClick={() => { setTab('emoji'); setLimit(PAGE); }}><Smile size={14} /> {t('ib.emojis')}</button>
          <button type="button" className={tab === 'icon' ? 'is-active' : ''} onClick={() => { setTab('icon'); setLimit(PAGE); }}><Shapes size={14} /> {t('ib.icons')}</button>
        </div>
      )}
      <div className="ib-search">
        <Search size={15} />
        <input className="input" value={q} placeholder={t('ib.search')} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} autoFocus={!compact} />
      </div>
      {tab === 'emoji' && !q && (
        <div className="ib-cats">
          <button type="button" className={!cat ? 'is-active' : ''} onClick={() => setCat(undefined)}>{t('ib.all')}</button>
          {EMOJI_CATEGORIES.map((c) => <button key={c.id} type="button" className={cat === c.id ? 'is-active' : ''} onClick={() => setCat(c.id)} title={c.label}>{c.items[0].char} {c.label}</button>)}
        </div>
      )}
      {tab === 'icon' && (
        <div className="ib-icon-opts">
          <span className="ib-label">{t('ib.color')}</span>
          {ICON_COLORS.map((c) => <button key={c} type="button" className={`ib-swatch ${c === color ? 'is-active' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setColor(c)} />)}
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={t('ib.color')} />
          <span className="ib-label">{t('ib.size')}</span>
          <select className="input ib-size" value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label={t('ib.size')}>
            {[24, 32, 40, 48, 64, 80, 96].map((s) => <option key={s} value={s}>{s}px</option>)}
          </select>
        </div>
      )}
      {tab === 'emoji' && (
        <div className="ib-tones" role="radiogroup" aria-label={t('ib.tone')}>
          <span className="ib-label">{t('ib.tone')}</span>
          {SKIN_TONES.map((tn) => (
            <button key={tn || 'default'} type="button" role="radio" aria-checked={tone === tn} className={`ib-tone ${tone === tn ? 'is-active' : ''}`}
              title={tn ? withSkinTone('👋', tn) : t('ib.toneDefault')} onClick={() => setTone(tn)}>{withSkinTone('👋', tn)}</button>
          ))}
        </div>
      )}
      <div className="ib-count muted">{t('ib.count', { n: tab === 'emoji' ? emojis.length : icons.length })}</div>
      <div className={`ib-grid ${tab} ${preview}`}>
        {tab === 'emoji' && emojis.slice(0, limit).map((e) => (
          <button key={e.char + e.keys.slice(0, 6)} type="button" className={`ib-cell ib-emoji ${tone && supportsSkinTone(e.char) ? 'has-tone' : ''}`} title={e.keys} aria-label={e.keys.split(' ')[0]} onClick={() => onPick({ kind: 'emoji', value: withSkinTone(e.char, tone) })}>{withSkinTone(e.char, tone)}</button>
        ))}
        {tab === 'icon' && icons.slice(0, limit).map((ic) => busy === ic.name
          ? <span key={ic.name} className="ib-cell"><Loader2 size={18} className="spin" /></span>
          : <IconCell key={ic.name} name={ic.name} color={color} onPick={(n) => void pickIcon(n)} />)}
      </div>
      {(tab === 'emoji' ? emojis.length : icons.length) === 0 && <p className="muted ib-none">{t('ib.none')}</p>}
      {(tab === 'emoji' ? emojis.length : icons.length) > limit && <button type="button" className="btn btn-secondary btn-sm ib-more" onClick={() => setLimit(limit + PAGE)}>{t('ib.more')}</button>}
      {tab === 'icon' && <p className="muted ib-hint">{t('ib.iconHint')}</p>}
    </div>
  );
}
