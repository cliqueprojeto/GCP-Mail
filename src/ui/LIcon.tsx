import { icons, type LucideProps } from 'lucide-react';

const pascal = (s: string) => s.replace(/(^|[-_ ])(\w)/g, (_, __, c: string) => c.toUpperCase());

/** Ícone lucide por nome (kebab-case), usado em categorias, marcadores e espaços configuráveis. */
export function LIcon({ name, ...props }: { name: string } & LucideProps) {
  const Cmp = (icons as Record<string, React.ComponentType<LucideProps>>)[pascal(name)] ?? icons.Circle;
  return <Cmp {...props} />;
}

/** Conjunto curado para seletores de ícone. */
export const ICON_CHOICES = [
  'inbox', 'star', 'tag', 'info', 'users', 'messages-square', 'folder', 'folder-kanban', 'briefcase', 'wallet', 'receipt', 'flame',
  'heart', 'bookmark', 'calendar', 'clock', 'bell', 'megaphone', 'graduation-cap', 'eighth-notes', 'guitar', 'building', 'theater', 'palette', 'camera', 'film',
  'landmark', 'handshake', 'plane', 'shopping-bag', 'truck', 'shield', 'lock', 'code', 'sparkles', 'lightbulb', 'rocket',
  'globe', 'house', 'leaf', 'coffee', 'gift', 'trophy', 'file-text', 'newspaper', 'bot', 'zap',
];
