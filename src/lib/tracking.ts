// Rastreamento de campanhas (aberturas, cliques e descadastro) via servidor gratuito Cloudflare Workers + D1.
//
// Privacidade: o servidor só recebe códigos aleatórios. A relação código → e-mail fica neste computador.
// Isolamento: cada instalação tem um espaço próprio (workspaceId + segredo). O segredo fica no cofre do
// sistema e é inserido nas requisições pelo núcleo nativo (marcador {{secret:tracking}}), nunca pela interface.
import { api } from './api';

/**
 * Servidor comunitário publicado pelo desenvolvedor no Google Cloud Run + Firestore (projeto gcp-mail-app).
 * Vem ligado por padrão: quem instala o GCP-Mail já tem campanhas rastreadas sem configurar nada.
 * Vazio = opção "Comunitário" aparece como "em breve". Veja tracking/README.md → "Para o desenvolvedor".
 */
export const COMMUNITY_TRACKING_URL = 'https://gcp-mail-tracking-230618927284.us-central1.run.app';

export const DEPLOY_BUTTON_URL = 'https://deploy.workers.cloudflare.com/?url=https://github.com/cliqueprojeto/GCP-Mail/tree/main/tracking';
export const CLOUDFLARE_SIGNUP_URL = 'https://dash.cloudflare.com/sign-up';

export type TrackingMode = 'community' | 'custom' | 'off';

export interface TrackingSettings {
  id: 'tracking';
  mode: TrackingMode;
  customUrl?: string;
  workspaceId?: string;
  secretHash?: string;
  registered?: string[]; // servidores onde o espaço já foi registrado
  lastUnsubSync?: number;
}

const SECRET_KEY = 'tracking:secret';
const AUTH = { authorization: 'Bearer {{secret:tracking}}', 'content-type': 'application/json' };

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const randomId = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const normalizeUrl = (u: string) => u.trim().replace(/\/+$/, '');
export const isValidServerUrl = (u: string) => /^https:\/\/[^\s/]+(\/[^\s]*)?$/i.test(u.trim()) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(u.trim());

export async function loadTracking(): Promise<TrackingSettings> {
  const s = await api.get<TrackingSettings>('settings', 'tracking').catch(() => null);
  return { id: 'tracking', mode: COMMUNITY_TRACKING_URL ? 'community' : 'off', ...(s ?? {}) };
}

export async function saveTracking(s: TrackingSettings): Promise<TrackingSettings> {
  await api.put('settings', s);
  return s;
}

/** Endereço do servidor em uso (ou null se desligado / não configurado). */
export function serverOf(s: TrackingSettings): string | null {
  if (s.mode === 'community') return COMMUNITY_TRACKING_URL ? normalizeUrl(COMMUNITY_TRACKING_URL) : null;
  if (s.mode === 'custom' && s.customUrl && isValidServerUrl(s.customUrl)) return normalizeUrl(s.customUrl);
  return null;
}

/** Cria (uma única vez) as credenciais do espaço deste computador. */
async function ensureCredentials(s: TrackingSettings): Promise<TrackingSettings> {
  if (s.workspaceId && s.secretHash && (await api.hasSecret(SECRET_KEY).catch(() => false))) return s;
  const secret = randomId(32);
  await api.setSecret(SECRET_KEY, secret);
  return saveTracking({ ...s, workspaceId: randomId(16), secretHash: await sha256Hex(secret), registered: [] });
}

async function req(method: string, url: string, body?: unknown, auth = true) {
  const r = await api.httpRequest(method, url, auth ? AUTH : { 'content-type': 'application/json' }, body === undefined ? undefined : JSON.stringify(body));
  let data: any = null;
  try { data = r.body ? JSON.parse(r.body) : null; } catch { /* resposta não-JSON */ }
  return { status: r.status, data };
}

/** Testa se um endereço é um servidor de rastreamento do GCP-Mail. */
export async function testServer(url: string): Promise<boolean> {
  const r = await req('GET', `${normalizeUrl(url)}/v1/health`, undefined, false);
  return r.status === 200 && r.data?.service === 'gcp-mail-tracking';
}

/** Garante credenciais e registro no servidor atual. Retorna as configurações prontas ou null se desligado. */
export async function ensureReady(): Promise<{ settings: TrackingSettings; base: string } | null> {
  let s = await loadTracking();
  const base = serverOf(s);
  if (!base) return null;
  s = await ensureCredentials(s);
  if (!s.registered?.includes(base)) {
    const r = await req('POST', `${base}/v1/register`, { workspaceId: s.workspaceId, secretHash: s.secretHash }, false);
    if (r.status === 409) {
      // espaço já usado com outro segredo (ex.: backup restaurado sem cofre): cria um novo espaço
      await api.deleteSecret(SECRET_KEY).catch(() => {});
      s = await ensureCredentials({ ...s, workspaceId: undefined, secretHash: undefined });
      return ensureReady();
    }
    if (r.status !== 200 && r.status !== 201) throw new Error(`Servidor de rastreamento respondeu ${r.status}`);
    s = await saveTracking({ ...s, registered: [...(s.registered ?? []), base] });
  }
  return { settings: s, base };
}

/** Código aleatório de um destinatário: <workspaceId>.<campaignId>.<aleatório>. */
export function recipientToken(workspaceId: string, campaignId: string): string {
  return `${workspaceId}.${campaignId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 64)}.${randomId(12)}`;
}

export function tokenMatches(token: string, workspaceId: string, campaignId: string) {
  return token.startsWith(`${workspaceId}.${campaignId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 64)}.`);
}

export const pixelUrl = (base: string, tk: string) => `${base}/o/${tk}.gif`;
export const clickUrl = (base: string, tk: string, i: number) => `${base}/c/${tk}/${i}`;
export const unsubUrl = (base: string, tk: string) => `${base}/u/${tk}`;

/** Extrai os links rastreáveis do HTML (ordem estável, sem repetição). */
export function collectLinks(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/href="(https?:\/\/[^"]+)"/g)) {
    const url = m[1].replace(/&amp;/g, '&');
    if (!url.includes('{{') && !out.includes(url)) out.push(url);
  }
  return out.slice(0, 200);
}

/** Troca cada link registrado pelo endereço de clique do destinatário. */
export function rewriteLinks(html: string, links: string[], base: string, tk: string): string {
  return html.replace(/href="(https?:\/\/[^"]+)"/g, (m, raw: string) => {
    const i = links.indexOf(raw.replace(/&amp;/g, '&'));
    return i >= 0 ? `href="${clickUrl(base, tk, i)}"` : m;
  });
}

export async function registerCampaign(base: string, s: TrackingSettings, campaignId: string, links: string[]) {
  const r = await req('POST', `${base}/v1/campaigns`, { workspaceId: s.workspaceId, campaignId: campaignId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 64), links });
  if (r.status === 429) throw new Error('Limite diário de campanhas do servidor de rastreamento atingido. Tente amanhã ou use seu próprio servidor.');
  if (r.status !== 200) throw new Error(`Servidor de rastreamento respondeu ${r.status}`);
}

export interface TrackingStats {
  opens: number; uniqueOpens: number; clicks: number; uniqueClicks: number; unsubscribes: number;
  perToken: { token: string; opens: number; clicks: number; unsubscribed: boolean }[];
  links: { i: number; url: string; clicks: number }[];
}

export async function fetchStats(campaignId: string): Promise<TrackingStats | null> {
  const ready = await ensureReady();
  if (!ready) return null;
  const { settings: s, base } = ready;
  const r = await req('GET', `${base}/v1/stats?workspaceId=${encodeURIComponent(s.workspaceId!)}&campaignId=${encodeURIComponent(campaignId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 64))}`);
  if (r.status === 404) return { opens: 0, uniqueOpens: 0, clicks: 0, uniqueClicks: 0, unsubscribes: 0, perToken: [], links: [] };
  if (r.status !== 200) throw new Error(`Servidor de rastreamento respondeu ${r.status}`);
  return r.data as TrackingStats;
}

/** Códigos que pediram descadastro desde a última sincronização. */
export async function fetchUnsubscribes(): Promise<string[]> {
  const ready = await ensureReady();
  if (!ready) return [];
  const { settings: s, base } = ready;
  const r = await req('GET', `${base}/v1/unsubscribes?workspaceId=${encodeURIComponent(s.workspaceId!)}&since=${s.lastUnsubSync ?? 0}`);
  if (r.status !== 200) return [];
  await saveTracking({ ...s, lastUnsubSync: r.data?.now ?? Date.now() });
  return ((r.data?.unsubscribes ?? []) as { token: string }[]).map((x) => x.token);
}

export async function deleteCampaignData(campaignId: string) {
  const ready = await ensureReady().catch(() => null);
  if (!ready) return;
  await req('DELETE', `${ready.base}/v1/campaigns/${encodeURIComponent(campaignId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 64))}?workspaceId=${encodeURIComponent(ready.settings.workspaceId!)}`).catch(() => {});
}
