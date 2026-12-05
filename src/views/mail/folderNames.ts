// Nomes das pastas do servidor no idioma da interface. Pastas de sistema (Caixa de entrada, Enviados, Lixeira,
// "Important" do Gmail…) vêm do servidor no idioma da conta; aqui aparecem sempre na língua escolhida no app.
// Pastas criadas pelo usuário mantêm o nome original.
import type { Folder } from '../../lib/types';

type Lang = 'pt' | 'en' | 'es' | string;
const T: Record<string, [string, string, string]> = {
  inbox: ['Caixa de entrada', 'Inbox', 'Bandeja de entrada'],
  sent: ['Enviados', 'Sent', 'Enviados'],
  drafts: ['Rascunhos', 'Drafts', 'Borradores'],
  trash: ['Lixeira', 'Trash', 'Papelera'],
  spam: ['Spam', 'Spam', 'Spam'],
  archive: ['Arquivados', 'Archive', 'Archivados'],
  all: ['Todos os e-mails', 'All mail', 'Todos los correos'],
  flagged: ['Com estrela', 'Starred', 'Destacados'],
  important: ['Importantes', 'Important', 'Importantes'],
  chats: ['Chats', 'Chats', 'Chats'],
  labels: ['Marcadores', 'Labels', 'Etiquetas'],
  scheduled: ['Programados', 'Scheduled', 'Programados'],
  snoozed: ['Adiados', 'Snoozed', 'Pospuestos'],
};
// nomes de sistema conhecidos que chegam como pasta comum (o servidor não marca o papel)
const LEAF: Record<string, string> = {
  important: 'important', importante: 'important', importantes: 'important',
  chats: 'chats', 'bate-papo': 'chats',
  labels: 'labels', etiquetas: 'labels', marcadores: 'labels',
  scheduled: 'scheduled', programados: 'scheduled', programado: 'scheduled',
  snoozed: 'snoozed', adiados: 'snoozed', pospuestos: 'snoozed',
};
const idx = (lang: Lang) => (lang === 'en' ? 1 : lang === 'es' ? 2 : 0);

/** Papel de sistema de uma pasta (inclusive as que o servidor não marca). */
export function systemKey(f: Pick<Folder, 'role' | 'path' | 'name'>): string | null {
  if (f.role && f.role !== 'other') return f.role;
  const leaf = f.path.split(/[/.]/).pop()!.trim().toLowerCase();
  // só dentro da área de sistema do Gmail ("[Gmail]/…", "[Google Mail]/…") ou com nome exato de sistema
  if (/^\[(gmail|google mail)\]/i.test(f.path) || LEAF[leaf]) return LEAF[leaf] ?? null;
  return null;
}

export function folderLabel(f: Pick<Folder, 'role' | 'path' | 'name'>, lang: Lang): string {
  const k = systemKey(f);
  return k && T[k] ? T[k][idx(lang)] : f.name || f.path;
}

/** Pasta de sistema (não criada pelo usuário). */
export const isSystemFolder = (f: Pick<Folder, 'role' | 'path' | 'name'>) => systemKey(f) !== null || /^\[(gmail|google mail)\]$/i.test(f.path);
