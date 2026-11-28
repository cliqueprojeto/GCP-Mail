import { api, isTauri } from './api';
import type { Category, Space, Tag } from './types';
import { defaultSettings, useApp, type Settings } from '../store/app';
import { detectLang } from '../i18n';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'principal', name: 'Principal', icon: 'inbox', color: '#5e3feb', order: 0, builtin: true, match: [], enabled: true },
  { id: 'promocoes', name: 'Promoções', icon: 'tag', color: '#16a34a', order: 1, builtin: true, match: [], enabled: true },
  { id: 'atualizacoes', name: 'Atualizações', icon: 'info', color: '#f59e0b', order: 2, builtin: true, match: [], enabled: true },
  { id: 'social', name: 'Social', icon: 'users', color: '#2563eb', order: 3, builtin: true, match: [], enabled: true },
  { id: 'foruns', name: 'Fóruns', icon: 'messages-square', color: '#db2777', order: 4, builtin: true, match: [], enabled: true },
];

export async function reloadAccounts() {
  const accounts = await api.accounts();
  useApp.setState({ accounts });
  return accounts;
}

export async function reloadTags() {
  const tags = await api.list<Tag>('tags');
  useApp.setState({ tags });
}

export async function reloadCategories() {
  let categories = await api.list<Category>('categories');
  if (!categories.length) {
    for (const c of DEFAULT_CATEGORIES) await api.put('categories', c);
    categories = DEFAULT_CATEGORIES;
  }
  useApp.setState({ categories: [...categories].sort((a, b) => a.order - b.order) });
}

export async function reloadSpaces() {
  useApp.setState({ spaces: await api.list<Space>('spaces') });
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export async function bootstrap() {
  const stored = await api.get<Settings & { id: string }>('settings', 'app').catch(() => null);
  const settings: Settings = { ...defaultSettings, ...(stored ?? {}) };
  const lang = settings.lang ?? detectLang();
  const locked = await api.lockEnabled().catch(() => false);
  useApp.setState({ settings, lang, locked });
  await Promise.all([reloadAccounts(), reloadTags(), reloadCategories(), reloadSpaces()]);
  useApp.setState({ ready: true });
  startBackgroundServices();

  // Persiste configurações ao mudar
  useApp.subscribe((s, prev) => {
    if (s.settings === prev.settings) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { void api.put('settings', { id: 'app', ...useApp.getState().settings }); }, 300);
  });

  if (isTauri) {
    const { listen } = await import('@tauri-apps/api/event');
    await listen<{ accountId: string; count: number }>('mail-new', async (e) => {
      useApp.getState().refresh();
      if (useApp.getState().settings.notifications && e.payload.count > 0) {
        try {
          const n = await import('@tauri-apps/plugin-notification');
          let ok = await n.isPermissionGranted();
          if (!ok) ok = (await n.requestPermission()) === 'granted';
          const acc = useApp.getState().accounts.find((a) => a.id === e.payload.accountId);
          if (ok) n.sendNotification({ title: 'GCP-Mail', body: `${e.payload.count} novo(s) e-mail(s) · ${acc?.email ?? ''}` });
        } catch { /* notificações indisponíveis */ }
      }
    });
    await listen<{ accountId: string; stage: string }>('sync-progress', (e) => {
      const syncing = { ...useApp.getState().syncing, [e.payload.accountId]: e.payload.stage !== 'done' };
      useApp.setState({ syncing });
      if (e.payload.stage === 'done') { useApp.getState().refresh(); void reloadAccounts(); }
    });
  }
}

export async function syncAll(silent = false) {
  const { accounts, toast } = useApp.getState();
  const results = await Promise.all(accounts.map(async (a) => {
    useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: true } });
    try { return await api.sync(a.id); }
    catch (e) { return { accountId: a.id, ok: false, newMessages: 0, folders: 0, errorDetail: String(e) }; }
    finally { useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: false } }); }
  }));
  await reloadAccounts();
  useApp.getState().refresh();
  const failed = results.filter((r) => !r.ok);
  if (failed.length && !silent) {
    const acc = accounts.find((a) => a.id === failed[0].accountId);
    toast(`${acc?.email ?? ''}: ${failed[0].errorDetail ?? failed[0].errorCode ?? 'erro'}`, 'error');
  }
  return results;
}

let servicesStarted = false;
/** Serviços que rodam enquanto o app está aberto: envios agendados, lembretes, campanhas e adiamentos. */
function startBackgroundServices() {
  if (servicesStarted) return;
  servicesStarted = true;
  void import('./scheduler').then((m) => m.startScheduler()).catch(() => {});
  void import('./reminders').then((m) => m.startReminders()).catch(() => {});
  void import('../views/campaigns/sender').then((m) => m.startCampaignScheduler()).catch(() => {});
  void import('../views/mail/actions').then((m) => m.startSnoozeWatcher()).catch(() => {});
}
