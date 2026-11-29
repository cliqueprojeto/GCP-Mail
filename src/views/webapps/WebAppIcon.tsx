import { useState } from 'react';
import { contrast, ensureContrast } from '../../theme/color';
import { logoSources, type WebApp } from './catalog';
import { BRAND_ICONS } from './brandIcons';

/** Logo do WebApp: tenta favicon do Google, depois DuckDuckGo e por fim uma letra colorida. */
export function WebAppIcon({ app, size = 32 }: { app: WebApp; size?: number }) {
  const sources = logoSources(app);
  const [i, setI] = useState(0);
  const r = Math.round(size * 0.26);
  const Brand = !app.icon && !app.custom ? BRAND_ICONS[app.id] : undefined;
  if (Brand) return <span className="wa-brand" style={{ width: size, height: size, borderRadius: r }} aria-hidden><Brand /></span>;
  if (i >= sources.length) {
    // Letra legível: texto escuro em cores claras; nas demais, escurece o fundo até 4.5:1 com texto branco.
    const dark = contrast('#111018', app.color) >= 4.5;
    const bg = dark ? app.color : ensureContrast(app.color, '#ffffff', 4.6);
    return (
      <span className="wa-letter" style={{ width: size, height: size, borderRadius: r, background: bg, color: dark ? '#111018' : '#ffffff', fontSize: size * 0.46 }} aria-hidden>
        {app.name.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <span className="wa-logo" style={{ width: size, height: size, borderRadius: r }}>
      <img src={sources[i]} alt="" width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} draggable={false} loading="lazy" referrerPolicy="no-referrer"
        onError={() => setI(i + 1)}
        onLoad={(e) => { const im = e.currentTarget; if (im.naturalWidth <= 16 && i === 0 && sources.length > 1) setI(1); }} />
    </span>
  );
}
