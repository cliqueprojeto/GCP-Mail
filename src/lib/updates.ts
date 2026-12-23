import { api, isTauri } from './api';

async function call<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const core = await import('@tauri-apps/api/core');
  return core.invoke<T>(cmd, args);
}
import { useApp } from '../store/app';

declare const __APP_VERSION__: string;
/** Versão do package.json (a mesma do tauri.conf.json e do Cargo.toml). */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const REPO = 'cliqueprojeto/GCP-Mail';
export const RELEASES_URL = `https://github.com/${REPO}/releases`;

export interface ReleaseInfo {
  version: string;
  url: string;
  notes: string;
  assets: { name: string; url: string; size: number; digest?: string }[];
  publishedAt?: string;
}

function cmp(a: string, b: string) {
  const pa = a.replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export async function fetchLatest(): Promise<ReleaseInfo> {
  const raw = JSON.parse(await api.httpGet(`https://api.github.com/repos/${REPO}/releases/latest`));
  return {
    version: String(raw.tag_name ?? '').replace(/^v/, ''),
    url: raw.html_url ?? RELEASES_URL,
    notes: raw.body ?? '',
    publishedAt: raw.published_at,
    assets: (raw.assets ?? []).map((a: any) => ({ name: a.name, url: a.browser_download_url, size: a.size, digest: a.digest ?? undefined })),
  };
}

/** Escolhe o instalador mais adequado à plataforma atual. */
export function bestAsset(info: ReleaseInfo, platform: string) {
  const by = (re: RegExp) => info.assets.find((a) => re.test(a.name));
  if (platform === 'windows') return by(/setup\.exe$/i) ?? by(/\.msi$/i);
  if (platform === 'android') return by(/\.apk$/i);
  if (platform === 'macos') return by(/\.dmg$/i);
  return by(/^gcp-mail-(?!debug)[^/]*\.pkg\.tar\.zst$/i) ?? by(/\.deb$/i) ?? by(/\.AppImage$/i) ?? by(/\.rpm$/i);
}

/** Verifica conforme a frequência escolhida (ou sempre, se manual). */
export async function checkForUpdates(manual: boolean): Promise<ReleaseInfo | null> {
  const s = useApp.getState();
  const freq = s.settings.updateCheck;
  if (!manual) {
    if (freq === 'off') return null;
    const last = s.settings.lastUpdateCheck ? new Date(s.settings.lastUpdateCheck).getTime() : 0;
    const gap = freq === 'weekly' ? 7 * 86400_000 : freq === 'monthly' ? 30 * 86400_000 : 0;
    if (Date.now() - last < gap) return null;
  }
  try {
    const info = await fetchLatest();
    s.patchSettings({ lastUpdateCheck: new Date().toISOString() });
    if (info.version && cmp(info.version, APP_VERSION) > 0 && (manual || s.settings.skippedVersion !== info.version)) {
      useApp.setState({ updateAvailable: { version: info.version, url: info.url, notes: info.notes } });
      return info;
    }
    useApp.setState({ updateAvailable: null });
    return info;
  } catch (e) {
    if (manual) throw e;
    return null;
  }
}

export { cmp as compareVersions };

export type InstallKind = 'pacman' | 'deb' | 'rpm' | 'appimage' | 'windows' | 'macos' | 'android' | 'unknown';

export async function installKind(): Promise<InstallKind> {
  if (!isTauri) return 'unknown';
  return (await call<string>('update_install_kind', {}).catch(() => 'unknown')) as InstallKind;
}

/** Instalador certo para a forma como o app foi instalado (pacote Arch, .deb, .rpm, AppImage, Windows…). */
export function assetForKind(info: ReleaseInfo, kind: InstallKind) {
  const by = (re: RegExp) => info.assets.find((a) => re.test(a.name));
  switch (kind) {
    case 'pacman': return by(/^gcp-mail-(?!debug)[^/]*\.pkg\.tar\.zst$/i);
    case 'deb': return by(/\.deb$/i);
    case 'rpm': return by(/\.rpm$/i);
    case 'appimage': return by(/\.AppImage$/i);
    case 'windows': return by(/setup\.exe$/i) ?? by(/\.msi$/i);
    case 'android': return by(/\.apk$/i);
    case 'macos': return by(/\.dmg$/i);
    default: return undefined;
  }
}

/** Pode atualizar sem sair do app (baixa, confere e instala)? */
export const canSelfUpdate = (kind: InstallKind) => ['pacman', 'deb', 'rpm', 'appimage', 'windows', 'macos', 'android'].includes(kind);

/** Android: entrega o APK baixado ao instalador do sistema. "permission": o usuário precisa liberar a instalação. */
export function androidInstall(path: string): 'ok' | 'permission' | string {
  const bridge = (window as unknown as { GcpAndroid?: { installApk: (p: string) => string } }).GcpAndroid;
  if (!bridge) return 'unavailable';
  return bridge.installApk(path);
}

/** Baixa e instala; depois reinicia (Linux) ou deixa o instalador do Windows terminar. */
export async function installUpdate(asset: ReleaseInfo['assets'][number], onProgress: (done: number, total: number, stage?: string) => void) {
  const { listen } = await import('@tauri-apps/api/event');
  const off = await listen<{ done: number; total: number; stage?: string }>('update-progress', (e) => onProgress(e.payload.done, e.payload.total, e.payload.stage));
  try {
    const next = await call<string>('update_install', { url: asset.url, name: asset.name, size: asset.size, sha256: asset.digest ?? null });
    return next as 'restart' | 'exit' | `android-ready:${string}`;
  } finally { off(); }
}

export const restartApp = () => call<void>('app_restart', {});
export const exitApp = () => call<void>('app_exit', {});

