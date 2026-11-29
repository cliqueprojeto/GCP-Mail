/** Ícone do Neuro Mails: cérebro com um envelope no pensamento (traço no estilo lucide). */
export function NeuroIcon({ size = 18, strokeWidth = 1.9, className }: { size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {/* hemisférios */}
      <path d="M12 5.2a3 3 0 0 0-5.6-1.3A3 3 0 0 0 3.6 7.6a3.2 3.2 0 0 0-.4 5.3 3.3 3.3 0 0 0 1.9 5A3 3 0 0 0 12 19.5" />
      <path d="M12 5.2a3 3 0 0 1 5.6-1.3 3 3 0 0 1 2.8 3.7 3.2 3.2 0 0 1 .4 5.3 3.3 3.3 0 0 1-1.9 5A3 3 0 0 1 12 19.5" />
      <path d="M12 5.2v14.3" opacity=".45" />
      {/* envelope no pensamento */}
      <rect x="7.3" y="8.6" width="9.4" height="6.6" rx="1.3" fill="var(--neuro-fill, transparent)" />
      <path d="m7.6 9.2 4.4 3.1 4.4-3.1" />
      {/* sinapses */}
      <circle cx="4.6" cy="16.8" r=".6" fill="currentColor" />
      <circle cx="19.4" cy="16.8" r=".6" fill="currentColor" />
    </svg>
  );
}
