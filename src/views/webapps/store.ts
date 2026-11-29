import { create } from 'zustand';
import { api, isTauri } from '../../lib/api';
import { CATALOG, DEFAULT_ENABLED, DEFAULT_PINNED, type WebApp } from './catalog';

export interface WebAppsConfig {
  id: 'config';
  enabled: string[];
  pinned: string[]; // ordem da barra lateral
  custom: WebApp[];
  showDock: boolean;
  dockSide: 'left' | 'right';
}

const defaults: WebAppsConfig = { id: 'config', enabled: DEFAULT_ENABLED, pinned: DEFAULT_PINNED, custom: [], showDock: false, dockSide: 'left' };

interface State {
  loaded: boolean;
  cfg: WebAppsConfig;
  load: () => Promise<void>;
  save: (p: Partial<WebAppsConfig>) => Promise<void>;
}

export const useWebApps = create<State>((set, get) => ({
  loaded: false,
  cfg: defaults,
  load: async () => {
    if (get().loaded) return;
    const doc = await api.get<WebAppsConfig>('webapps', 'config').catch(() => null);
    set({ cfg: { ...defaults, ...(doc ?? {}) }, loaded: true });
  },
  save: async (p) => {
    const cfg = { ...get().cfg, ...p };
    set({ cfg });
    await api.put('webapps', cfg).catch(() => {});
  },
}));

export function allApps(cfg: WebAppsConfig): WebApp[] {
  return [...CATALOG, ...cfg.custom];
}

export function appById(cfg: WebAppsConfig, id: string): WebApp | undefined {
  return allApps(cfg).find((a) => a.id === id);
}

// Agente de usuário de navegador desktop recente: WhatsApp Web, Teams e outros recusam WebViews desconhecidos.
const CHROME_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

/**
 * Abre o WebApp em uma janela nativa própria. Essas janelas carregam sites externos e NÃO recebem
 * permissões do aplicativo (as capacidades valem só para a janela "main").
 */
export async function openWebApp(app: WebApp): Promise<void> {
  if (!isTauri) { window.open(app.url, '_blank', 'noopener'); return; }
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const label = `webapp-${app.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const existing = await WebviewWindow.getByLabel(label);
  if (existing) {
    await existing.unminimize().catch(() => {});
    await existing.show().catch(() => {});
    await existing.setFocus().catch(() => {});
    return;
  }
  const win = new WebviewWindow(label, {
    url: app.url,
    title: `${app.name} · GCP-Mail`,
    width: 1200,
    height: 820,
    minWidth: 360,
    minHeight: 480,
    center: true,
    resizable: true,
    focus: true,
    userAgent: CHROME_UA,
  });
  await new Promise<void>((resolve, reject) => {
    void win.once('tauri://created', () => resolve());
    void win.once('tauri://error', (e) => reject(new Error(String((e as { payload?: unknown }).payload ?? 'erro'))));
  });
}

export function openInBrowser(app: WebApp) {
  void api.openUrl(app.url);
}
