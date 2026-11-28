import { api } from './api';
import { useApp } from '../store/app';

export const APP_VERSION = '1.0.0';
export const REPO = 'cliqueprojeto/CGP-Mail';
export const RELEASES_URL = `https://github.com/${REPO}/releases`;

export interface ReleaseInfo {
  version: string;
  url: string;
  notes: string;
  assets: { name: string; url: string; size: number }[];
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
    assets: (raw.assets ?? []).map((a: any) => ({ name: a.name, url: a.browser_download_url, size: a.size })),
  };
}

/** Escolhe o instalador mais adequado à plataforma atual. */
export function bestAsset(info: ReleaseInfo, platform: string) {
  const by = (re: RegExp) => info.assets.find((a) => re.test(a.name));
  if (platform === 'windows') return by(/setup\.exe$/i) ?? by(/\.msi$/i);
  if (platform === 'android') return by(/\.apk$/i);
  if (platform === 'macos') return by(/\.dmg$/i);
  return by(/\.pkg\.tar\.zst$/i) ?? by(/\.deb$/i) ?? by(/\.AppImage$/i) ?? by(/\.rpm$/i);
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
