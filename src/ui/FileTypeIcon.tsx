/** Ícones de tipo de arquivo no estilo dos programas (documento com dobra e selo colorido). */
const KINDS: Record<string, { color: string; label: string }> = {
  pdf: { color: '#e5252a', label: 'PDF' },
  word: { color: '#2b579a', label: 'W' },
  excel: { color: '#1d6f42', label: 'X' },
  powerpoint: { color: '#d24726', label: 'P' },
  image: { color: '#8b5cf6', label: 'IMG' },
  video: { color: '#db2777', label: '▶' },
  audio: { color: '#0d9488', label: '♪' },
  archive: { color: '#b45309', label: 'ZIP' },
  text: { color: '#64748b', label: 'TXT' },
  code: { color: '#334155', label: '</>' },
  calendar: { color: '#1a73e8', label: '31' },
  contact: { color: '#0891b2', label: '@' },
  email: { color: '#5e3feb', label: '✉' },
  design: { color: '#c026d3', label: 'Ai' },
  xml: { color: '#475569', label: 'XML' },
  other: { color: '#6b7280', label: '•••' },
};

export function FileTypeIcon({ kind, size = 20 }: { kind: string; size?: number }) {
  const k = KINDS[kind] ?? KINDS.other;
  const fs = k.label.length >= 3 ? 6.2 : 8.5;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="file-type-icon">
      <path d="M6 1.5h8.5L20 7v14a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 21V3A1.5 1.5 0 0 1 6.5 1.5z" fill="#ffffff" stroke={k.color} strokeWidth="1.3" />
      <path d="M14.5 1.5V7H20" fill={`${k.color}22`} stroke={k.color} strokeWidth="1.3" strokeLinejoin="round" />
      <rect x="2.5" y="11.5" width="15" height="8.5" rx="2" fill={k.color} />
      <text x="10" y="17.6" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize={fs} fill="#ffffff">{k.label}</text>
    </svg>
  );
}
