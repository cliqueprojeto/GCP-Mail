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
  /** como abrir ao clicar na barra: painel integrado ao lado da barra ou janela separada */
  openMode?: 'panel' | 'window';
  panelWidths?: Record<string, number>;
  /** WebApps que abrem em tela cheia (ocupam toda a área ao lado da barra) */
  panelFull?: string[];
  /** minutos sem uso até descarregar um WebApp aberto em segundo plano (0 = nunca) */
  idleUnloadMin?: number;
}

const defaults: WebAppsConfig = { id: 'config', enabled: DEFAULT_ENABLED, pinned: DEFAULT_PINNED, custom: [], showDock: true, dockSide: 'right', openMode: 'panel', panelWidths: {} };

interface State {
  loaded: boolean;
  cfg: WebAppsConfig;
  /** WebApp aberto no painel integrado (null = fechado) */
  panel: string | null;
  setPanel: (id: string | null) => void;
  /** WebApps já carregados (recolhidos continuam vivos, mantendo login e conversa) */
  running: string[];
  /** Fecha de vez: descarrega a página */
  unload: (id: string) => void;
  load: () => Promise<void>;
  save: (p: Partial<WebAppsConfig>) => Promise<void>;
}

/** Android: não há janelas nem painéis nativos; o site abre no navegador do celular e o "voltar" retorna ao app. */
const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

export const useWebApps = create<State>((set, get) => ({
  loaded: false,
  cfg: defaults,
  panel: null,
  setPanel: (panel) => {
    // Android: painel integrado não existe; abre no navegador do celular
    if (panel && isAndroid) { const a = appById(get().cfg, panel); if (a) void openWebApp(a); return; }
    set((s) => ({ panel, running: panel && !s.running.includes(panel) ? [...s.running, panel] : s.running }));
  },
  running: [],
  unload: (id) => set((s) => ({ running: s.running.filter((x) => x !== id), panel: s.panel === id ? null : s.panel })),
  load: async () => {
    if (get().loaded) return;
    const doc = await api.get<WebAppsConfig & { lastPanel?: string | null }>('webapps', 'config').catch(() => null);
    const { lastPanel: _lastPanel, ...stored } = doc ?? {};
    const cfg = { ...defaults, ...stored };
    set({ cfg, loaded: true });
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
  if (isAndroid) { await openInBrowser(app); return; }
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

/** Clique na barra: abre no painel integrado (padrão) ou em janela separada. */
export function activateWebApp(app: WebApp) {
  const st = useWebApps.getState();
  if (isAndroid || (st.cfg.openMode ?? 'panel') === 'window') return openWebApp(app);
  st.setPanel(st.panel === app.id ? null : app.id);
  return Promise.resolve();
}

async function panelAction(id: string, action: string) {
  if (!isTauri) return;
  const core = await import('@tauri-apps/api/core');
  await core.invoke('webapp_panel_action', { id, action }).catch(() => {});
}

/** Recolhe o painel aberto; o site continua carregado em segundo plano. */
export function collapseWebApp() {
  const st = useWebApps.getState();
  if (st.panel) void panelAction(st.panel, 'hide');
  st.setPanel(null);
}

/** Fecha de vez (descarrega a página e libera memória). */
export function closeWebApp(id: string) {
  void panelAction(id, 'close');
  useWebApps.getState().unload(id);
}

// ---- descarregar WebApps parados (sites como o WhatsApp Web seguram muita memória em segundo plano)
const hiddenSince = new Map<string, number>();
let idleTimer: ReturnType<typeof setInterval> | undefined;
useWebApps.subscribe((s, prev) => {
  if (s.panel === prev.panel && s.running === prev.running) return;
  const now = Date.now();
  for (const id of s.running) {
    if (id === s.panel) hiddenSince.delete(id);
    else if (!hiddenSince.has(id)) hiddenSince.set(id, now);
  }
  for (const id of [...hiddenSince.keys()]) if (!s.running.includes(id)) hiddenSince.delete(id);
  if (!idleTimer && s.running.length) {
    idleTimer = setInterval(() => {
      const st = useWebApps.getState();
      const min = st.cfg.idleUnloadMin ?? 20;
      if (!st.running.length) { clearInterval(idleTimer); idleTimer = undefined; return; }
      if (min <= 0) return;
      for (const [id, since] of hiddenSince) if (id !== st.panel && Date.now() - since > min * 60_000) closeWebApp(id);
    }, 60_000);
  }
});

export function closeAllWebApps() {
  for (const id of [...useWebApps.getState().running]) closeWebApp(id);
}
