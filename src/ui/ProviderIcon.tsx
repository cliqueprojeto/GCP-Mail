import { useState } from 'react';
import { Download, Server } from 'lucide-react';
import { bestText } from '../theme/color';
import { PRESETS } from '../lib/presets';

/** Ícones dos provedores desenhados localmente (sem downloads). */
export function ProviderIcon({ id, size = 36 }: { id: string; size?: number }) {
  const s = size;
  const r = Math.round(s * 0.26);
  const box = (bg: string, children: React.ReactNode, border = false) => (
    <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden className="provider-icon">
      <rect x="0.5" y="0.5" width="39" height="39" rx={(r * 40) / s} fill={bg} stroke={border ? 'rgba(0,0,0,.08)' : 'none'} />
      {children}
    </svg>
  );
  switch (id) {
    case 'gmail':
      return box('#ffffff', (
        <g transform="translate(6 10)">
          <path d="M2 20h5V8.5L0 3.6V18a2 2 0 0 0 2 2z" fill="#4285f4" />
          <path d="M21 20h5a2 2 0 0 0 2-2V3.6l-7 4.9z" fill="#34a853" />
          <path d="M21 1.5v7l7-4.9V2.2C28 .2 25.7-1 24.1.2z" fill="#fbbc04" />
          <path d="M7 8.5v-7l7 5.2 7-5.2v7l-7 5.2z" fill="#ea4335" />
          <path d="M0 2.2v1.4l7 4.9v-7L4.9.2C3.3-1 0 .2 0 2.2z" fill="#c5221f" />
        </g>
      ), true);
    case 'outlook':
    case 'office365':
      return box(id === 'outlook' ? '#0a64c8' : '#d83b01', (
        <g>
          <rect x="17" y="11" width="16" height="18" rx="2" fill="rgba(255,255,255,.28)" />
          <path d="M17 16l8 5 8-5" stroke="#fff" strokeWidth="1.6" fill="none" />
          <rect x="7" y="9" width="17" height="22" rx="3" fill="#fff" />
          <ellipse cx="15.5" cy="20" rx="4.6" ry="5.6" fill="none" stroke={id === 'outlook' ? '#0a64c8' : '#d83b01'} strokeWidth="2.6" />
        </g>
      ));
    case 'yahoo':
      return box('#6001d2', (
        <text x="20" y="27" textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontSize="17" fill="#fff">Y!</text>
      ));
    case 'icloud':
      return box('#ffffff', (
        <path d="M13 28h15a6 6 0 0 0 .9-11.9A8 8 0 0 0 13.6 15 6.5 6.5 0 0 0 13 28z" fill="#3693f3" />
      ), true);
    case 'proton':
      return box('#6d4aff', (<path d="M12 29V12h9a6 6 0 0 1 0 12h-4v5z" fill="#fff" />));
    case 'custom-imap':
      return <span className="provider-icon-lucide" style={{ width: s, height: s, borderRadius: (r * 40) / s }}><Server size={s * 0.52} /></span>;
    case 'custom-pop3':
      return <span className="provider-icon-lucide pop" style={{ width: s, height: s, borderRadius: (r * 40) / s }}><Download size={s * 0.52} /></span>;
    default: {
      if (BRAND_DOMAINS[id]) return <BrandLogo id={id} size={s} radius={(r * 40) / s} />;
      const p = PRESETS.find((x) => x.id === id);
      const color = p?.color ?? '#5e3feb';
      const label = (p?.name ?? id).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
      return box(color, (
        <text x="20" y="25.5" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="13" fill={bestText(color)}>{label}</text>
      ));
    }
  }
}

/** Domínio oficial de cada provedor, usado para exibir o logotipo real (favicon de alta resolução). */
const BRAND_DOMAINS: Record<string, string> = {
  hostinger: 'hostinger.com.br', kinghost: 'kinghost.com.br', locaweb: 'locaweb.com.br', uol: 'uol.com.br', bol: 'bol.uol.com.br',
  terra: 'terra.com.br', zoho: 'zoho.com', aol: 'aol.com', gmx: 'gmx.com', yandex: 'yandex.com', fastmail: 'fastmail.com',
  titan: 'titan.email', godaddy: 'godaddy.com', ionos: 'ionos.com', umbler: 'umbler.com', mailcom: 'mail.com', hostgator: 'hostgator.com.br',
};

function BrandLogo({ id, size, radius }: { id: string; size: number; radius: number }) {
  const [failed, setFailed] = useState(false);
  const p = PRESETS.find((x) => x.id === id);
  const color = p?.color ?? '#5e3feb';
  if (failed) {
    const label = (p?.name ?? id).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="provider-icon">
        <rect x="0.5" y="0.5" width="39" height="39" rx={radius} fill={color} />
        <text x="20" y="25.5" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="13" fill={bestText(color)}>{label}</text>
      </svg>
    );
  }
  return (
    <span className="provider-icon provider-brand" style={{ width: size, height: size, borderRadius: (radius * size) / 40 }}>
      <img src={`https://www.google.com/s2/favicons?domain=${BRAND_DOMAINS[id]}&sz=128`} alt="" referrerPolicy="no-referrer" width={size * 0.72} height={size * 0.72}
        onLoad={(e) => { if ((e.currentTarget as HTMLImageElement).naturalWidth < 32) setFailed(true); }} onError={() => setFailed(true)} />
    </span>
  );
}
