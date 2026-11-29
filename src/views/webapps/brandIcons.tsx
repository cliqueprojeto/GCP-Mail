// Ícones locais (SVG) dos WebApps, desenhados no estilo dos logotipos oficiais.
// Não dependem de rede e diferenciam bem os produtos Google entre si.
import type { ReactElement } from 'react';

type Icon = () => ReactElement;
const S = ({ children, bg, r = 11 }: { children: React.ReactNode; bg?: string; r?: number }) => (
  <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden>
    {bg && <rect width="48" height="48" rx={r} fill={bg} />}
    {children}
  </svg>
);
const G4 = { b: '#4285F4', r: '#EA4335', y: '#FBBC04', g: '#34A853' };

export const BRAND_ICONS: Record<string, Icon> = {
  // ---------------- Google ----------------
  google: () => (
    <S bg="#ffffff">
      <path d="M38.6 24.4c0-1.1-.1-2.2-.3-3.2H24v6.1h8.2a7 7 0 0 1-3 4.6v3.8h4.9c2.9-2.6 4.5-6.5 4.5-11.3z" fill={G4.b} />
      <path d="M24 39c4.1 0 7.5-1.4 10-3.7l-4.9-3.8c-1.3.9-3.1 1.5-5.1 1.5-3.9 0-7.2-2.7-8.4-6.2h-5v3.9A15 15 0 0 0 24 39z" fill={G4.g} />
      <path d="M15.6 26.8a9 9 0 0 1 0-5.6v-3.9h-5a15 15 0 0 0 0 13.4z" fill={G4.y} />
      <path d="M24 15c2.2 0 4.2.8 5.8 2.3l4.3-4.3A15 15 0 0 0 10.6 17.3l5 3.9C16.8 17.7 20.1 15 24 15z" fill={G4.r} />
    </S>
  ),
  gmail: () => (
    <S bg="#ffffff">
      <path d="M10 36h6V22.5l-8-6V34a2 2 0 0 0 2 2z" fill={G4.b} />
      <path d="M32 36h6a2 2 0 0 0 2-2V16.5l-8 6z" fill={G4.g} />
      <path d="M32 13v9.5l8-6V14c0-2.6-3-4.1-5.1-2.5z" fill={G4.y} />
      <path d="M16 22.5V13l8 6 8-6v9.5l-8 6z" fill={G4.r} />
      <path d="M8 14v2.5l8 6V13l-2.9-1.5C11 9.9 8 11.4 8 14z" fill="#C5221F" />
    </S>
  ),
  gcalendar: () => (
    <S>
      <rect x="6" y="6" width="36" height="36" rx="5" fill="#ffffff" stroke="#dadce0" />
      <path d="M6 13a5 5 0 0 1 5-5h26a5 5 0 0 1 5 5v2H6z" fill={G4.b} />
      <path d="M33 42h4a5 5 0 0 0 5-5v-4z" fill={G4.r} />
      <rect x="6" y="15" width="3.5" height="27" fill={G4.b} opacity=".12" />
      <text x="24" y="35.5" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="17" fill={G4.b}>31</text>
    </S>
  ),
  gkeep: () => (
    <S>
      <path d="M12 5h18l10 10v26a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill="#FBBC04" />
      <path d="M30 5v8a2 2 0 0 0 2 2h8z" fill="#F29900" />
      <circle cx="24.5" cy="25" r="6" fill="#ffffff" />
      <rect x="22" y="31" width="5" height="4" rx="1" fill="#ffffff" />
    </S>
  ),
  gdrive: () => (
    <S>
      <path d="M17 8h14l13 22.5-7 12.1z" fill="#FBBC04" />
      <path d="M17 8 4 30.5l7 12.1L24 20.1z" fill="#0F9D58" />
      <path d="M11 42.6h26l7-12.1H17.9z" fill={G4.b} />
    </S>
  ),
  gdocs: () => (
    <S>
      <path d="M12 4h17l10 10v29a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill={G4.b} />
      <path d="M29 4v8a2 2 0 0 0 2 2h8z" fill="#A1C2FA" />
      <path d="M16 23h16M16 28h16M16 33h16M16 38h10" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </S>
  ),
  gsheets: () => (
    <S>
      <path d="M12 4h17l10 10v29a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#0F9D58" />
      <path d="M29 4v8a2 2 0 0 0 2 2h8z" fill="#87CEAC" />
      <rect x="15.5" y="22" width="17" height="15" rx="1" fill="none" stroke="#fff" strokeWidth="2.2" />
      <path d="M15.5 29.5h17M22.5 22v15" stroke="#fff" strokeWidth="2.2" />
    </S>
  ),
  gslides: () => (
    <S>
      <path d="M12 4h17l10 10v29a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#F4B400" />
      <path d="M29 4v8a2 2 0 0 0 2 2h8z" fill="#FADA80" />
      <rect x="15" y="23" width="18" height="12" rx="1.5" fill="none" stroke="#fff" strokeWidth="2.4" />
    </S>
  ),
  gtasks: () => (
    <S bg="#ffffff">
      <circle cx="24" cy="24" r="16" fill="#2684FC" />
      <path d="m16.5 24.5 5 5 10-11" stroke="#fff" strokeWidth="3.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </S>
  ),
  gtranslate: () => (
    <S>
      <rect x="4" y="4" width="26" height="30" rx="4" fill={G4.b} />
      <rect x="18" y="14" width="26" height="30" rx="4" fill="#ffffff" stroke="#dadce0" />
      <text x="17" y="26" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="15" fill="#fff">G</text>
      <text x="31" y="35" textAnchor="middle" fontFamily="'Noto Sans CJK SC', 'Microsoft YaHei', sans-serif" fontWeight="700" fontSize="13" fill="#5f6368">文</text>
    </S>
  ),
  gmaps: () => (
    <S>
      <path d="M24 4a13 13 0 0 0-13 13c0 9.8 13 27 13 27s13-17.2 13-27A13 13 0 0 0 24 4z" fill={G4.r} />
      <path d="M14.2 8.3 24 18.1 33.8 8.3A13 13 0 0 0 14.2 8.3z" fill={G4.b} />
      <path d="M11 17a13 13 0 0 0 1.6 6.3L24 11.9V4a13 13 0 0 0-13 13z" fill={G4.y} opacity=".95" />
      <path d="M12.6 23.3c2.7 7.9 11.4 20.7 11.4 20.7l6.9-13.6z" fill={G4.g} />
      <circle cx="24" cy="17" r="4.6" fill="#ffffff" />
    </S>
  ),
  gcloud: () => (
    <S bg="#ffffff">
      <path d="M29.5 16.5h1.3l3.7-3.7.2-1.6a16.6 16.6 0 0 0-27 8.1 2 2 0 0 1 1.3-.1l7.4-1.2s.4-.6.6-.6a9.2 9.2 0 0 1 12.5-1z" fill={G4.r} />
      <path d="M39.8 19.3a16.7 16.7 0 0 0-5-8.1l-5.3 5.3a9.2 9.2 0 0 1 3.4 7.3v.9a4.6 4.6 0 1 1 0 9.2h-9.2l-.9 1v5.5l.9.9h9.2a12 12 0 0 0 6.9-21z" fill={G4.b} />
      <path d="M14.4 41h9.2v-7.4h-9.2a4.5 4.5 0 0 1-1.9-.4l-1.3.4-3.7 3.7-.3 1.3a11.9 11.9 0 0 0 7.2 2.4z" fill={G4.g} />
      <path d="M14.4 17a12 12 0 0 0-7.2 21.5l5.3-5.3a4.6 4.6 0 1 1 6.1-6.1l5.3-5.3A12 12 0 0 0 14.4 17z" fill={G4.y} />
    </S>
  ),
  ganalytics: () => (
    <S bg="#ffffff">
      <rect x="29" y="7" width="9" height="34" rx="4.5" fill="#F9AB00" />
      <rect x="19.5" y="18" width="9" height="23" rx="4.5" fill="#E37400" />
      <circle cx="14.5" cy="36.5" r="4.5" fill="#E37400" />
    </S>
  ),
  gphotos: () => (
    <S bg="#ffffff">
      <path d="M24 8a8 8 0 0 1 8 8v8H24z" fill={G4.r} />
      <path d="M40 24a8 8 0 0 1-8 8h-8v-8z" fill={G4.b} />
      <path d="M24 40a8 8 0 0 1-8-8v-8h8z" fill={G4.g} />
      <path d="M8 24a8 8 0 0 1 8-8h8v8z" fill={G4.y} />
    </S>
  ),
  meet: () => (
    <S bg="#ffffff">
      <path d="M27 24 31 28.4l5.4 3.5.9-7.9-.9-7.6-5.5 3z" fill="#00832D" />
      <path d="M4 31.2V38a3 3 0 0 0 3 3h6.8l1.4-5-1.4-4.8-4.7-1.4z" fill="#0066DA" />
      <path d="M13.8 7 4 16.8l5 1.4 4.8-1.4 1.4-4.6z" fill="#E94235" />
      <path d="M4 31.2h9.8V16.8H4z" fill="#2684FC" />
      <path d="m43.4 11.3-6.1 5v15.6l6.1 5.1c.9.7 2.6.3 2.6-1V12.4c0-1.4-1.7-1.8-2.6-1.1z" fill="#00AC47" />
      <path d="M27 24v7.2H13.8V41h20.4a3 3 0 0 0 3-3v-6.1z" fill="#00AC47" />
      <path d="M34.2 7H13.8v9.8H27V24l10.2-8.4V10a3 3 0 0 0-3-3z" fill="#FFBA00" />
    </S>
  ),
  gchat: () => (
    <S>
      <path d="M8 9a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H19l-8 7v-7H11a3 3 0 0 1-3-3z" fill="#00AC47" />
      <path d="M8 9a3 3 0 0 1 3-3h7v26h-7a3 3 0 0 1-3-3z" fill="#00832D" />
      <rect x="18" y="13" width="15" height="12" rx="1.5" fill="#fff" />
    </S>
  ),
  gemini: () => (
    <S>
      <defs>
        <linearGradient id="gem" x1="8" y1="40" x2="40" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1C7DFF" /><stop offset=".52" stopColor="#1C69FF" /><stop offset=".75" stopColor="#9168C0" /><stop offset="1" stopColor="#F0DCD6" />
        </linearGradient>
      </defs>
      <path d="M24 4c.9 10.6 9.4 19.1 20 20-10.6.9-19.1 9.4-20 20-.9-10.6-9.4-19.1-20-20C14.6 23.1 23.1 14.6 24 4z" fill="url(#gem)" />
    </S>
  ),
  aistudio: () => (
    <S bg="#1E1F22">
      <path d="M24 10c.6 7.6 6.4 13.4 14 14-7.6.6-13.4 6.4-14 14-.6-7.6-6.4-13.4-14-14 7.6-.6 13.4-6.4 14-14z" fill="none" stroke="#8AB4F8" strokeWidth="2.6" strokeLinejoin="round" />
      <circle cx="35" cy="13" r="3" fill="#F28B82" />
    </S>
  ),
  // ---------------- Vídeo e música ----------------
  youtube: () => (
    <S>
      <rect x="3" y="10" width="42" height="28" rx="9" fill="#FF0000" />
      <path d="m20 17 12 7-12 7z" fill="#fff" />
    </S>
  ),
  ytmusic: () => (
    <S>
      <circle cx="24" cy="24" r="21" fill="#FF0000" />
      <circle cx="24" cy="24" r="11" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="m21 18.5 8 5.5-8 5.5z" fill="#fff" />
    </S>
  ),
  spotify: () => (
    <S>
      <circle cx="24" cy="24" r="21" fill="#1ED760" />
      <path d="M13 18.5c7.3-2.2 16-1.6 22.6 2.2M14.3 25c6-1.7 13.3-1.1 18.6 2M15.6 31c4.8-1.2 10.4-.8 14.5 1.6" stroke="#000" strokeWidth="2.8" fill="none" strokeLinecap="round" />
    </S>
  ),
  netflix: () => (
    <S bg="#000000">
      <path d="M15 6h6l6 17V6h6v36c-2-.3-4-.4-6-.4L21 24.5V41.3c-2 .2-4 .4-6 .7z" fill="#E50914" />
      <path d="M21 6 33 42c-2-.3-4-.4-6-.4L15 6z" fill="#B1060F" opacity=".55" />
    </S>
  ),
  primevideo: () => (
    <S bg="#00A8E1">
      <text x="24" y="22" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="11" fill="#fff">prime</text>
      <path d="M12 27c7 4 17 4 24 0" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="m33 25 4 2-3 3" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <text x="24" y="40" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="7.5" fill="#fff">video</text>
    </S>
  ),
  amazonmusic: () => (
    <S bg="#25D1DA">
      <path d="M20 31V15l12-3v16" stroke="#0F1111" strokeWidth="2.8" fill="none" strokeLinejoin="round" />
      <circle cx="17" cy="31" r="3.8" fill="#0F1111" /><circle cx="29" cy="28" r="3.8" fill="#0F1111" />
      <path d="M11 38c7.5 3.5 18.5 3.5 26 0" stroke="#0F1111" strokeWidth="2" fill="none" strokeLinecap="round" />
    </S>
  ),
  globoplay: () => (
    <S bg="#FB0234">
      <circle cx="24" cy="24" r="14" fill="#fff" />
      <circle cx="24" cy="24" r="9.5" fill="#FB0234" />
      <path d="m21.5 19.5 7 4.5-7 4.5z" fill="#fff" />
    </S>
  ),
  deezer: () => (
    <S bg="#A238FF">
      {[0, 1, 2, 3].map((i) => <rect key={i} x={8 + i * 8.5} y={32 - [6, 14, 20, 10][i]} width="6.5" height={[6, 14, 20, 10][i]} rx="1.5" fill="#fff" />)}
    </S>
  ),
  twitch: () => (
    <S bg="#9146FF">
      <path d="M13 9 10 16v20h7v4h4l4-4h6l8-8V9zm23 18-4 4h-7l-4 4v-4h-6V12h21z" fill="#fff" />
      <path d="M28 17h3v8h-3zm-8 0h3v8h-3z" fill="#fff" />
    </S>
  ),
  // ---------------- Comunicação ----------------
  whatsapp: () => (
    <S>
      <path d="M24 4a20 20 0 0 0-17.3 30L4 44l10.3-2.7A20 20 0 1 0 24 4z" fill="#25D366" />
      <path d="M33.3 28.6c-.5-.3-3-1.5-3.4-1.6-.5-.2-.8-.3-1.1.2s-1.3 1.6-1.6 2c-.3.3-.6.4-1.1.1a13.6 13.6 0 0 1-6.8-5.9c-.5-.9.5-.8 1.5-2.7.2-.3.1-.6 0-.9l-1.5-3.6c-.4-1-.8-.8-1.1-.8h-1a1.9 1.9 0 0 0-1.4.7 5.8 5.8 0 0 0-1.8 4.3c0 2.6 1.8 5 2.1 5.4.3.3 3.6 5.5 8.8 7.7 3.3 1.4 4.6 1.5 6.2 1.3 1-.2 3-1.2 3.5-2.4.4-1.2.4-2.2.3-2.4-.1-.2-.5-.3-1-.6z" fill="#fff" />
    </S>
  ),
  telegram: () => (
    <S>
      <circle cx="24" cy="24" r="21" fill="#29A9EB" />
      <path d="M11.5 23.3 33 14.9c1-.4 1.9.2 1.6 1.7l-3.7 17.3c-.3 1.2-1 1.5-2 .9l-5.6-4.1-2.7 2.6c-.3.3-.6.5-1.1.5l.4-5.7 10.4-9.4c.5-.4-.1-.6-.7-.2l-12.8 8.1-5.5-1.7c-1.2-.4-1.2-1.2.2-1.6z" fill="#fff" />
    </S>
  ),
  instagram: () => (
    <S>
      <defs>
        <radialGradient id="ig" cx="14" cy="46" r="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFDD55" /><stop offset=".1" stopColor="#FFDD55" /><stop offset=".5" stopColor="#FF543E" /><stop offset="1" stopColor="#C837AB" />
        </radialGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="12" fill="url(#ig)" />
      <rect x="11" y="11" width="26" height="26" rx="8" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="24" cy="24" r="6.3" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="32" cy="16" r="1.9" fill="#fff" />
    </S>
  ),
  facebook: () => (
    <S>
      <circle cx="24" cy="24" r="21" fill="#0866FF" />
      <path d="M26.6 45V31h4.7l.9-5.8h-5.6v-3.8c0-1.6.8-3.1 3.3-3.1h2.5v-5s-2.3-.4-4.5-.4c-4.6 0-7.6 2.8-7.6 7.8v4.5h-5.1V31h5.1v14z" fill="#fff" />
    </S>
  ),
  x: () => (
    <S bg="#000000">
      <path d="M12 11h7.5l6 8.3L32.4 11H36l-8.9 10.4L37 37h-7.5l-6.4-8.8L15.6 37H12l9.5-11z" fill="#fff" />
      <path d="M16.3 13h2.3l13.2 22h-2.3z" fill="#000" />
    </S>
  ),
  tiktok: () => (
    <S bg="#000000">
      <path d="M27 9h5c.4 3.3 2.6 5.6 6 5.9v5c-2.3 0-4.3-.7-6-1.9v9.6a9 9 0 1 1-9-9h.8v5.1a4 4 0 1 0 3.2 3.9z" fill="#25F4EE" transform="translate(-1.2 -1)" />
      <path d="M27 9h5c.4 3.3 2.6 5.6 6 5.9v5c-2.3 0-4.3-.7-6-1.9v9.6a9 9 0 1 1-9-9h.8v5.1a4 4 0 1 0 3.2 3.9z" fill="#FE2C55" transform="translate(1.2 1)" />
      <path d="M27 9h5c.4 3.3 2.6 5.6 6 5.9v5c-2.3 0-4.3-.7-6-1.9v9.6a9 9 0 1 1-9-9h.8v5.1a4 4 0 1 0 3.2 3.9z" fill="#fff" />
    </S>
  ),
  discord: () => (
    <S bg="#5865F2">
      <path d="M35.6 14.2a26.3 26.3 0 0 0-6.6-2l-.8 1.7a24.4 24.4 0 0 0-7.3 0l-.8-1.7a26.3 26.3 0 0 0-6.6 2C9.3 20.4 8.2 26.5 8.8 32.5a26.5 26.5 0 0 0 8 4l1.7-2.8a17 17 0 0 1-2.7-1.3l.7-.5a19 19 0 0 0 16.2 0l.7.5c-.9.5-1.8 1-2.7 1.3l1.7 2.8a26.4 26.4 0 0 0 8-4c.7-7-1.2-13-4.8-18.3zM19 28.8c-1.6 0-2.9-1.4-2.9-3.2s1.3-3.2 2.9-3.2 2.9 1.5 2.9 3.2-1.3 3.2-2.9 3.2zm10.1 0c-1.6 0-2.9-1.4-2.9-3.2s1.3-3.2 2.9-3.2 2.9 1.5 2.9 3.2-1.3 3.2-2.9 3.2z" fill="#fff" />
    </S>
  ),
  teams: () => (
    <S>
      <circle cx="35" cy="13" r="5" fill="#7B83EB" />
      <rect x="27" y="19.5" width="17" height="17" rx="4" fill="#7B83EB" />
      <circle cx="24" cy="11" r="6.5" fill="#5059C9" />
      <path d="M14 18h20v14a10 10 0 0 1-20 0z" fill="#5059C9" />
      <rect x="4" y="14" width="22" height="22" rx="3" fill="#4B53BC" />
      <path d="M10 20h10M15 20v11" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </S>
  ),
  slack: () => (
    <S bg="#ffffff">
      <path d="M17.5 27.6a3.5 3.5 0 1 1-3.5-3.5h3.5zm1.8 0a3.5 3.5 0 0 1 7 0v8.8a3.5 3.5 0 0 1-7 0z" fill="#E01E5A" />
      <path d="M22.8 17.5a3.5 3.5 0 1 1 3.5-3.5v3.5zm0 1.8a3.5 3.5 0 0 1 0 7H14a3.5 3.5 0 0 1 0-7z" fill="#36C5F0" />
      <path d="M32.9 22.8a3.5 3.5 0 1 1 3.5 3.5h-3.5zm-1.8 0a3.5 3.5 0 0 1-7 0V14a3.5 3.5 0 0 1 7 0z" fill="#2EB67D" />
      <path d="M27.6 32.9a3.5 3.5 0 1 1-3.5 3.5v-3.5zm0-1.8a3.5 3.5 0 0 1 0-7h8.8a3.5 3.5 0 0 1 0 7z" fill="#ECB22E" />
    </S>
  ),
  messenger: () => (
    <S>
      <defs>
        <radialGradient id="msg" cx="10" cy="44" r="50" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0099FF" /><stop offset=".6" stopColor="#A033FF" /><stop offset=".9" stopColor="#FF5280" /><stop offset="1" stopColor="#FF7061" />
        </radialGradient>
      </defs>
      <path d="M24 4C12.7 4 4 12.3 4 23.5c0 5.9 2.4 11 6.3 14.5.3.3.5.7.5 1.2l.1 3.6c0 1.1 1.2 1.9 2.3 1.4l4-1.8c.3-.1.7-.2 1.1-.1 1.8.5 3.7.8 5.7.8 11.3 0 20-8.3 20-19.5S35.3 4 24 4z" fill="url(#msg)" />
      <path d="m12 29.1 5.9-9.3c.9-1.5 2.9-1.9 4.3-.8l4.7 3.5c.4.3 1 .3 1.4 0l6.3-4.8c.8-.6 1.9.4 1.4 1.3L30 28.3c-.9 1.5-2.9 1.9-4.3.8l-4.7-3.5a1.2 1.2 0 0 0-1.4 0l-6.3 4.8c-.8.6-1.9-.4-1.3-1.3z" fill="#fff" />
    </S>
  ),
  linkedin: () => (
    <S bg="#0A66C2">
      <path d="M13 19h5v16h-5zm2.5-8a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8zM21 19h4.8v2.2h.1c.7-1.3 2.3-2.6 4.7-2.6 5 0 6 3.3 6 7.6V35h-5v-7.8c0-1.9 0-4.2-2.6-4.2s-3 2-3 4.1V35h-5z" fill="#fff" />
    </S>
  ),
  jitsi: () => (
    <S bg="#1D76BA">
      <rect x="9" y="15" width="22" height="18" rx="4" fill="#fff" />
      <path d="m31 21 8-5v16l-8-5z" fill="#fff" />
      <text x="20" y="28.5" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="10" fill="#1D76BA">J</text>
    </S>
  ),
  // ---------------- IA ----------------
  chatgpt: () => (
    <S bg="#ffffff">
      <g fill="none" stroke="#0D0D0D" strokeWidth="2.6" strokeLinejoin="round">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <path key={a} d="M24 13.5c2.6-2.4 6.6-2.6 9.4-.4 2.8 2.3 3.4 6.2 1.6 9.3l-6.1 3.5V18.2L22 14.3" transform={`rotate(${a} 24 24)`} />
        ))}
      </g>
    </S>
  ),
  claude: () => (
    <S bg="#D97757">
      <g stroke="#fff" strokeWidth="3.2" strokeLinecap="round">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a, i) => (
          <line key={a} x1="24" y1="24" x2="24" y2={i % 2 ? 11 : 8.5} transform={`rotate(${a} 24 24)`} />
        ))}
      </g>
      <circle cx="24" cy="24" r="3.4" fill="#fff" />
    </S>
  ),
  deepseek: () => (
    <S bg="#4D6BFE">
      <path d="M39 16.3c-.4-.2-.6.2-.9.4l-.2.2c-.6.6-1.3 1-2.2 1-1.4-.1-2.5.4-3.6 1.4-.2-1.3-.9-2.1-2-2.6-.6-.3-1.2-.5-1.6-1.1-.3-.4-.4-.9-.5-1.3-.1-.3-.2-.6-.5-.6s-.4.3-.5.5c-.6 1-.8 2.2-.8 3.4.1 2.6 1.2 4.7 3.3 6.2.2.2.3.3.2.6l-.5 1.4c-.1.3-.3.4-.6.3a10.2 10.2 0 0 1-3.2-2.2c-1.6-1.5-3-3.3-4.8-4.6l-1.3-.9c-1.8-1.8.3-3.3.7-3.5.5-.2.2-.8-1.4-.8s-3.1.6-5 1.3l-.8.2a17 17 0 0 0-5.1-.2c-3.4.4-6.1 2-8 4.7-2.3 3.3-2.9 7-2.2 10.9.7 4 2.8 7.4 6 10 3.3 2.8 7.1 4.1 11.5 3.9 2.6-.2 5.6-.5 8.9-3.3.8.4 1.7.6 3.2.7 1.1.1 2.2 0 3-.2 1.3-.3 1.2-1.5.8-1.7-3.8-1.8-3-1.1-3.7-1.7 1.9-2.3 4.8-4.6 5.9-12.3.1-.6 0-1 0-1.5 0-.3.1-.4.4-.5a7 7 0 0 0 2.6-.8c2.4-1.3 3.4-3.5 3.6-6.1 0-.4 0-.8-.4-1z" fill="#fff" transform="translate(1 1) scale(.95)" />
    </S>
  ),
  groq: () => (
    <S bg="#F55036">
      <circle cx="23" cy="21" r="9.5" fill="none" stroke="#fff" strokeWidth="3.4" />
      <path d="M32.5 21v6.5a9.5 9.5 0 0 1-16 7" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
    </S>
  ),
  perplexity: () => (
    <S bg="#091717">
      <path d="M24 6v36M13 12l11 9 11-9v12H13zM13 24l11 9 11-9v12l-11-9-11 9z" fill="none" stroke="#20B8CD" strokeWidth="2.4" strokeLinejoin="round" />
    </S>
  ),
  opencode: () => (
    <S bg="#111827">
      <path d="m18 16-8 8 8 8M30 16l8 8-8 8" stroke="#fff" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m26.5 13-5 22" stroke="#9CA3AF" strokeWidth="3" strokeLinecap="round" />
    </S>
  ),
  // ---------------- Produtividade ----------------
  github: () => (
    <S bg="#ffffff">
      <path d="M24 5a19 19 0 0 0-6 37c1 .2 1.3-.4 1.3-.9v-3.3c-5.3 1.1-6.4-2.3-6.4-2.3-.9-2.2-2.1-2.8-2.1-2.8-1.7-1.2.1-1.2.1-1.2 1.9.1 2.9 2 2.9 2 1.7 2.9 4.5 2.1 5.5 1.6.2-1.2.7-2.1 1.2-2.5-4.2-.5-8.7-2.1-8.7-9.4 0-2.1.7-3.8 2-5.1-.2-.5-.8-2.4.2-5 0 0 1.6-.5 5.2 2a18 18 0 0 1 9.5 0c3.6-2.5 5.2-2 5.2-2 1 2.6.4 4.5.2 5 1.2 1.3 2 3 2 5.1 0 7.3-4.5 8.9-8.7 9.4.7.6 1.3 1.8 1.3 3.6v5.3c0 .5.3 1.1 1.3.9A19 19 0 0 0 24 5z" fill="#1F2328" />
    </S>
  ),
  notion: () => (
    <S bg="#ffffff">
      <path d="M10 9.5 30.4 8c2.5-.2 3.2-.1 4.7 1.1l6.5 4.6c1.1.8 1.4 1 1.4 1.8v24.9c0 1.6-.6 2.5-2.6 2.6L16.6 44.4c-1.5.1-2.2-.2-3-1.2l-4.7-6.1C8 36 7.6 35.2 7.6 34.2V12c0-1.3.6-2.4 2.4-2.5z" fill="#fff" stroke="#111" strokeWidth="2" />
      <path d="M17 19v18M17 19l13 18V19" stroke="#111" strokeWidth="2.8" fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </S>
  ),
  trello: () => (
    <S bg="#0C66E4">
      <rect x="10" y="10" width="12" height="25" rx="2.5" fill="#fff" />
      <rect x="26" y="10" width="12" height="16" rx="2.5" fill="#fff" />
    </S>
  ),
  asana: () => (
    <S bg="#ffffff">
      <circle cx="24" cy="15" r="7" fill="#F06A6A" />
      <circle cx="14" cy="31" r="7" fill="#F06A6A" />
      <circle cx="34" cy="31" r="7" fill="#F06A6A" />
    </S>
  ),
  clickup: () => (
    <S bg="#ffffff">
      <path d="m10 31 5-4c2.7 3.4 5.6 5 9 5s6.3-1.6 9-5l5 4c-3.8 5-8.6 7.6-14 7.6S13.8 36 10 31z" fill="#8930FD" />
      <path d="m24 17.4-9 7.8-4-4.7L24 9.3l13 11.2-4 4.7z" fill="#49CCF9" />
    </S>
  ),
  affine: () => (
    <S bg="#1E96EB">
      <path d="M24 9 11 39h6l2.7-6.6h8.6L31 39h6zm-2.4 18.4 2.4-6 2.4 6z" fill="#fff" />
    </S>
  ),
  obsidian: () => (
    <S bg="#262626">
      <path d="M30.5 7.5 17 12.6 11.6 28l8.5 12.6 13.8-3.3 3.5-17z" fill="#7C3AED" />
      <path d="M17 12.6 22 26l-10.4 2z" fill="#A78BFA" />
      <path d="m22 26 8.5-18.5 6.9 12.3z" fill="#5B21B6" />
      <path d="m22 26-1.9 14.6 13.8-3.3z" fill="#C4B5FD" opacity=".7" />
    </S>
  ),
};

export function hasBrandIcon(id: string) {
  return id in BRAND_ICONS;
}
