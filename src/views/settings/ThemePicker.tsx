import { Check, Palette, SunMoon } from 'lucide-react';
import '../../i18n/settings';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { THEMES, type ThemeBase, type ThemeGroup, customTheme, resolveTheme } from '../../theme/themes';
import { Select } from '../../ui';
import './theme-picker.css';

const GROUPS: ThemeGroup[] = ['brand', 'premium-dark', 'premium-light', 'editor', 'retro', 'dark', 'light'];

function Swatch({ theme }: { theme: ThemeBase }) {
  const r = resolveTheme(theme).vars;
  return (
    <span className="tp-swatch" style={{ background: r['--bg'], borderColor: r['--border'] }}>
      {(theme.swatch ?? [theme.accent]).slice(0, 3).map((c, i) => <i key={i} style={{ background: c }} />)}
    </span>
  );
}

export function ThemePicker({ compact }: { compact?: boolean }) {
  const t = useT();
  const settings = useApp((s) => s.settings);
  const patch = useApp((s) => s.patchSettings);
  const custom = settings.custom ?? { bg: '#14111f', accent: '#8b6cff' };
  const pick = (id: string) => patch({ theme: id });
  const groups = compact ? (['brand', 'premium-dark', 'premium-light', 'editor', 'retro'] as ThemeGroup[]) : GROUPS;
  const darkThemes = THEMES.filter((x) => resolveTheme(x).dark);
  const lightThemes = THEMES.filter((x) => !resolveTheme(x).dark);
  const nameOf = (id: string) => THEMES.find((x) => x.id === id)?.name ?? id;

  return (
    <div className="theme-picker">
      {groups.map((g) => (
        <div key={g} className="tp-group">
          <div className="section-label">{t(`theme.group.${g}`)}</div>
          <div className="tp-grid">
            {THEMES.filter((x) => x.group === g).map((x) => (
              <button key={x.id} type="button" className={`tp-card ${settings.theme === x.id ? 'is-active' : ''}`} onClick={() => pick(x.id)} title={x.name}>
                <Swatch theme={x} />
                <span className="tp-name">{x.name}</span>
                {settings.theme === x.id && <Check size={16} className="tp-check" />}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="tp-group">
        <div className="tp-grid">
          <button type="button" className={`tp-card ${settings.theme === 'system' ? 'is-active' : ''}`} onClick={() => pick('system')}>
            <span className="tp-swatch tp-system"><SunMoon size={16} /></span>
            <span className="tp-name">{t('theme.system')}</span>
            {settings.theme === 'system' && <Check size={16} className="tp-check" />}
          </button>
          <button type="button" className={`tp-card ${settings.theme === 'custom' ? 'is-active' : ''}`} onClick={() => patch({ theme: 'custom', custom })}>
            <span className="tp-swatch" style={{ background: custom.accent }}><Palette size={16} color="#fff" /></span>
            <span className="tp-name">{t('theme.custom')}</span>
            {settings.theme === 'custom' && <Check size={16} className="tp-check" />}
          </button>
        </div>
      </div>
      {settings.theme === 'system' && (
        <div className="tp-extra">
          <p className="muted">{t('theme.systemHint', { light: nameOf(settings.lightTheme), dark: nameOf(settings.darkTheme) })}</p>
          <div className="tp-extra-row">
            <Select label={t('theme.lightFor')} value={settings.lightTheme} onChange={(v) => patch({ lightTheme: v })} options={lightThemes.map((x) => ({ value: x.id, label: x.name }))} />
            <Select label={t('theme.darkFor')} value={settings.darkTheme} onChange={(v) => patch({ darkTheme: v })} options={darkThemes.map((x) => ({ value: x.id, label: x.name }))} />
          </div>
        </div>
      )}
      {settings.theme === 'custom' && (
        <div className="tp-extra">
          <div className="tp-extra-row">
            {(['bg', 'accent', 'text'] as const).map((k) => (
              <label key={k} className="tp-color">
                <input type="color" value={custom[k] ?? (k === 'text' ? '#f1f1f5' : '#000000')} onChange={(e) => patch({ theme: 'custom', custom: { ...custom, [k]: e.target.value } })} />
                <span>{t(k === 'bg' ? 'theme.customBg' : k === 'accent' ? 'theme.customAccent' : 'theme.customText')}</span>
              </label>
            ))}
            <span className="tp-preview" style={Object.fromEntries(Object.entries(resolveTheme(customTheme(custom)).vars).map(([k, v]) => [k, v])) as React.CSSProperties}>
              <span className="tp-preview-text">Aa · GCP-Mail</span>
              <span className="tp-preview-btn">OK</span>
            </span>
          </div>
          <p className="muted">{t('theme.customHint')}</p>
        </div>
      )}
    </div>
  );
}
