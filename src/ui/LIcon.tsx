import { lazy, Suspense, type ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { Circle, COMMON_ICONS } from './lucideCommon';

// Antes este componente importava o mapa com todos os ~2.000 ícones (1,4 MB lidos na abertura do app).
// Agora os ícones comuns vêm prontos e qualquer outro nome carrega sozinho quando aparece.
const Dynamic = lazy(() => import('lucide-react/dynamic').then((m) => ({ default: m.DynamicIcon as unknown as ComponentType<LucideProps & { name: string }> })));
let names: Set<string> | null = null;
void import('lucide-react/dynamic').then((m) => { names = new Set(m.iconNames as readonly string[]); }).catch(() => {});

/** Ícone lucide por nome (kebab-case), usado em categorias, marcadores e espaços configuráveis. */
export function LIcon({ name, ...props }: { name: string } & LucideProps) {
  const key = (name || '').trim().toLowerCase().replace(/[_ ]/g, '-');
  const Common = COMMON_ICONS[key];
  if (Common) return <Common {...props} />;
  const size = props.size ?? 24;
  const ph = <span style={{ display: 'inline-block', width: size, height: size, flex: 'none' }} aria-hidden />;
  if (names && !names.has(key)) return <Circle {...props} />;
  return <Suspense fallback={ph}><Dynamic name={key} {...props} /></Suspense>;
}
/** Conjunto curado para seletores de ícone. */
export const ICON_CHOICES = [
  'inbox', 'star', 'tag', 'info', 'users', 'messages-square', 'folder', 'folder-kanban', 'briefcase', 'wallet', 'receipt', 'flame',
  'heart', 'bookmark', 'calendar', 'clock', 'bell', 'megaphone', 'graduation-cap', 'eighth-notes', 'guitar', 'building', 'theater', 'palette', 'camera', 'film',
  'landmark', 'handshake', 'plane', 'shopping-bag', 'truck', 'shield', 'lock', 'code', 'sparkles', 'lightbulb', 'rocket',
  'globe', 'house', 'leaf', 'coffee', 'gift', 'trophy', 'file-text', 'newspaper', 'bot', 'zap',
];
