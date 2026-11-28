import { create } from 'zustand';
import type { Account, Category, FolderRole, MessageFull, Space, Tag } from '../lib/types';
import type { Lang } from '../i18n';

export type View = 'mail' | 'neuro' | 'calendar' | 'contacts' | 'campaigns' | 'templates' | 'settings' | 'support' | 'about';

export interface Settings {
  theme: string; // id do tema ou 'system'
  lightTheme: string; // usado quando theme === 'system'
  darkTheme: string;
  custom?: { bg: string; accent: string; text?: string };
  density: 'comfortable' | 'compact';
  groupThreads: boolean;
  onboarded: boolean;
  updateCheck: 'open' | 'weekly' | 'monthly' | 'off';
  lastUpdateCheck?: string;
  skippedVersion?: string;
  syncIntervalMinutes: number;
  notifications: boolean;
  undoSendSeconds: number;
  defaultAccountId?: string;
  showCategories: boolean;
  remoteImages: 'ask' | 'always' | 'never';
  aiPanel: boolean;
  sidebarCollapsed: boolean;
  lang?: Lang;
}

export const defaultSettings: Settings = {
  theme: 'system',
  lightTheme: 'gcp',
  darkTheme: 'gcp-dark',
  density: 'comfortable',
  groupThreads: true,
  onboarded: false,
  updateCheck: 'open',
  syncIntervalMinutes: 5,
  notifications: true,
  undoSendSeconds: 5,
  showCategories: true,
  remoteImages: 'ask',
  aiPanel: false,
  sidebarCollapsed: false,
};

export interface Mailbox {
  scope: 'all' | 'account' | 'space' | 'provider';
  id?: string; // accountId, spaceId ou providerId
  role: FolderRole;
  folder?: string; // caminho exato de pasta (opcional)
  category?: string; // aba de categoria (só na caixa de entrada)
  tag?: string;
  special?: 'snoozed' | 'starred' | 'archived';
}

export interface ComposerInit {
  mode: 'new' | 'reply' | 'replyAll' | 'forward';
  accountId?: string;
  to?: string;
  cc?: string;
  bcc?: string;
  subject?: string;
  html?: string;
  source?: MessageFull; // mensagem respondida/encaminhada
  draftId?: string;
  templateId?: string;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'error';
  action?: { label: string; run: () => void };
}

interface AppState {
  ready: boolean;
  lang: Lang;
  view: View;
  settings: Settings;
  accounts: Account[];
  tags: Tag[];
  categories: Category[];
  spaces: Space[];
  mailbox: Mailbox;
  search: string;
  selectedId: string | null;
  composer: ComposerInit | null;
  neuroFocus: string[]; // ids de mensagens enviadas ao Neuro Mails
  toasts: Toast[];
  refreshTick: number; // incrementa para recarregar listas
  syncing: Record<string, boolean>;
  updateAvailable: { version: string; url: string; notes: string } | null;
  locked: boolean;
  setLang: (l: Lang) => void;
  go: (v: View) => void;
  patchSettings: (p: Partial<Settings>) => void;
  setMailbox: (m: Partial<Mailbox>, replace?: boolean) => void;
  select: (id: string | null) => void;
  openComposer: (c: ComposerInit) => void;
  closeComposer: () => void;
  toast: (text: string, kind?: Toast['kind'], action?: Toast['action']) => void;
  dismissToast: (id: number) => void;
  refresh: () => void;
  sendToNeuro: (ids: string[]) => void;
}

let toastSeq = 1;

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  lang: 'pt',
  view: 'mail',
  settings: defaultSettings,
  accounts: [],
  tags: [],
  categories: [],
  spaces: [],
  mailbox: { scope: 'all', role: 'inbox', category: 'principal' },
  search: '',
  selectedId: null,
  composer: null,
  neuroFocus: [],
  toasts: [],
  refreshTick: 0,
  syncing: {},
  updateAvailable: null,
  locked: false,
  setLang: (lang) => { set({ lang }); get().patchSettings({ lang }); },
  go: (view) => set({ view }),
  patchSettings: (p) => set({ settings: { ...get().settings, ...p } }),
  setMailbox: (m, replace) => set({ mailbox: replace ? ({ scope: 'all', role: 'inbox', ...m } as Mailbox) : { ...get().mailbox, ...m }, selectedId: null, view: 'mail' }),
  select: (selectedId) => set({ selectedId }),
  openComposer: (composer) => set({ composer }),
  closeComposer: () => set({ composer: null }),
  toast: (text, kind = 'info', action) => {
    const id = toastSeq++;
    set({ toasts: [...get().toasts, { id, text, kind, action }] });
    setTimeout(() => get().dismissToast(id), action ? 7000 : 4200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  refresh: () => set({ refreshTick: get().refreshTick + 1 }),
  sendToNeuro: (ids) => set({ neuroFocus: ids, view: 'neuro' }),
}));
