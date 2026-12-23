// Backup na nuvem pelo Google Drive: cópias na pasta "GCP-Mail Backups" da conta Google conectada.
// Escopo drive.file: o app só vê os arquivos que ele mesmo criou. Restaurar em outro computador
// (ou depois de formatar) traz contas, contatos, modelos, Neuro Mails, campanhas e configurações.
import { saveBackupPreferences } from './backupPreferences';
import { api } from './api';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const FOLDER_NAME = 'GCP-Mail Backups';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
export const VAULT_PASSWORD = 'drive:backup-password';

export type DriveAuto = 'off' | 'daily' | 'weekly';

export interface DriveBackupSettings {
  id: 'driveBackup';
  email?: string;
  mirrors?: string[];
  auto: DriveAuto;
  keep: number;
  folderId?: string;
  usePassword?: boolean; // senha guardada no cofre do sistema (backup automático completo, com senhas das contas)
  lastAt?: number;
  lastTryAt?: number;
  lastError?: string;
}

export interface DriveFile { id: string; name: string; size?: string; createdTime: string; appProperties?: Record<string, string> }

export async function loadDriveSettings(): Promise<DriveBackupSettings> {
  const s = await api.get<DriveBackupSettings>('settings', 'driveBackup').catch(() => null);
  return { id: 'driveBackup', auto: 'off', keep: 10, ...(s ?? {}) };
}

export async function saveDriveSettings(s: DriveBackupSettings): Promise<DriveBackupSettings> {
  await api.put('settings', s);
  return s;
}

async function gfetch(email: string, method: string, url: string, body?: unknown) {
  const r = await api.oauthFetch('google', email, method, url, body);
  let data: any = null;
  try { data = r.body ? JSON.parse(r.body) : null; } catch { /* sem JSON */ }
  if (r.status === 401 || r.status === 403) {
    const msg = String(data?.error?.message ?? '');
    throw new Error(/insufficient|scope/i.test(msg) || r.status === 403 ? 'drive-scope' : `Google Drive ${r.status}`);
  }
  if (r.status >= 300) throw new Error(`Google Drive ${r.status}: ${data?.error?.message ?? ''}`);
  return data;
}

/** Encontra (ou cria) a pasta de backups do GCP-Mail no Drive. */
export async function ensureFolder(s: DriveBackupSettings): Promise<string> {
  const email = s.email!;
  if (s.folderId) {
    const f = await gfetch(email, 'GET', `${DRIVE}/files/${s.folderId}?fields=id,trashed`).catch(() => null);
    if (f?.id && !f.trashed) return f.id;
  }
  const q = encodeURIComponent(`name = '${FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`);
  const found = await gfetch(email, 'GET', `${DRIVE}/files?q=${q}&fields=files(id)&spaces=drive`);
  const id: string = found?.files?.[0]?.id ?? (await gfetch(email, 'POST', `${DRIVE}/files?fields=id`, { name: FOLDER_NAME, mimeType: FOLDER_MIME })).id;
  return id;
}

export async function listBackups(s: DriveBackupSettings): Promise<DriveFile[]> {
  if (!s.email) return [];
  const folder = await ensureFolder(s);
  const q = encodeURIComponent(`'${folder}' in parents and trashed = false`);
  const r = await gfetch(s.email, 'GET', `${DRIVE}/files?q=${q}&orderBy=createdTime desc&pageSize=100&fields=files(id,name,size,createdTime,appProperties)`);
  return (r?.files ?? []) as DriveFile[];
}

const backupName = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `gcp-mail-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.gcpbak`;
};

/** Envia um backup agora. `password`: senha digitada; null = usa a do cofre (se ativada) ou nenhuma. */
let running = false;
export async function backupNow(password: string | null = null): Promise<DriveFile> {
  if (running) throw new Error('drive-backup-running');
  running = true;
  try { return await uploadBackups(password); }
  finally { running = false; }
}

async function uploadBackups(password: string | null): Promise<DriveFile> {
  let s = await loadDriveSettings();
  if (!s.email) throw new Error('drive-no-account');
  const primary = s.email;
  const destinations = [...new Set([primary, ...(s.mirrors ?? [])])];
  const pw = (password || null) ?? (s.usePassword ? '@vault' : null);
  // Outras contas recebem sempre cópias protegidas.
  if (destinations.length > 1 && !pw) throw new Error('drive-mirror-password');
  await saveBackupPreferences();
  const name = backupName();
  const failures: string[] = [];
  let primaryFile: DriveFile | undefined;
  for (const email of destinations) {
    try {
      const target = { ...s, email, folderId: email === primary ? s.folderId : undefined };
      const folderId = await ensureFolder(target);
      const raw = await api.driveBackupUpload(email, folderId, name, pw);
      if (email === primary) primaryFile = JSON.parse(raw) as DriveFile;
      await prune({ ...target, folderId }).catch(() => {});
    } catch (e) {
      failures.push(`${email}: ${String(e instanceof Error ? e.message : e)}`);
    }
  }
  s = await loadDriveSettings();
  if (failures.length || !primaryFile) {
    const message = failures.join(' · ') || 'drive-backup-failed';
    await saveDriveSettings({ ...s, lastTryAt: Date.now(), lastError: message });
    throw new Error(message);
  }
  await saveDriveSettings({ ...s, lastAt: Date.now(), lastError: undefined });
  return primaryFile;
}

/** Mantém só as N cópias mais recentes. */
async function prune(s: DriveBackupSettings) {
  const keep = Math.max(1, s.keep || 10);
  const files = (await listBackups(s)).filter((file) => file.appProperties?.app === 'GCP-Mail');
  for (const f of files.slice(keep)) await gfetch(s.email!, 'DELETE', `${DRIVE}/files/${f.id}`).catch(() => {});
}

export async function deleteBackup(s: DriveBackupSettings, id: string) {
  await gfetch(s.email!, 'DELETE', `${DRIVE}/files/${id}`);
}

export async function restoreBackup(s: DriveBackupSettings, id: string, password: string | null) {
  await api.driveBackupRestore(s.email!, id, password);
}

export function isDue(s: DriveBackupSettings, now = Date.now()): boolean {
  if (!s.email || s.auto === 'off') return false;
  const every = s.auto === 'daily' ? 24 * 3600_000 : 7 * 24 * 3600_000;
  return !s.lastAt || now - s.lastAt >= every;
}

let started = false;
/** Backup automático: confere a cada hora se está na hora de enviar uma nova cópia. */
export function startDriveBackup() {
  if (started) return;
  started = true;
  const tick = async () => {
    const s = await loadDriveSettings().catch(() => null);
    if (!s || !isDue(s)) return;
    // falhas recentes: espera 6 h antes de tentar de novo
    if (s.lastError && s.lastTryAt && Date.now() - s.lastTryAt < 6 * 3600_000) return;
    await backupNow().catch(() => {});
  };
  setTimeout(() => void tick(), 2 * 60_000);
  setInterval(() => void tick(), 3600_000);
}

/** Uma assinatura por endereço. O id da conta é específico do aparelho. */
export async function transferSignature(email: string, address: string, upload?: import('./types').Signature) {
  const name = 'GCP-Mail-signature-' + encodeURIComponent(address.trim().toLowerCase()).replace(/'/g, '%27') + '.json';
  const q = encodeURIComponent(`trashed=false and name='${name}' and appProperties has { key='kind' and value='gcp-signature' }`);
  const result = await gfetch(email, 'GET', `${DRIVE}/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id)`);
  let id = result.files?.[0]?.id;
  if (upload) {
    if (!id) {
      const file = await gfetch(email, 'POST', DRIVE + '/files', { name, mimeType: 'application/json', appProperties: { kind: 'gcp-signature' } });
      id = file.id;
    }
    const { html, logoDataUrl, logoWidth, logoPlacement } = upload;
    await gfetch(email, 'PATCH', `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { html, logoDataUrl, logoWidth, logoPlacement });
    return;
  }
  if (!id) throw new Error('Nenhuma assinatura salva no Drive para este endereço.');
  const data = await gfetch(email, 'GET', `${DRIVE}/files/${id}?alt=media`);
  if (typeof data?.html !== 'string') throw new Error('Arquivo de assinatura inválido.');
  const { default: purifier } = await import('dompurify');
  return {
    html: purifier.sanitize(data.html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form'], FORBID_ATTR: ['srcset'] }),
    logoDataUrl: typeof data.logoDataUrl === 'string' && /^data:image\/(png|jpeg);base64,[a-z0-9+/=]+$/i.test(data.logoDataUrl) ? data.logoDataUrl : undefined,
    logoWidth: Number.isFinite(data.logoWidth) ? Math.max(16, Math.min(data.logoWidth, 480)) : 144,
    logoPlacement: data.logoPlacement === 'header' ? 'header' as const : 'signature' as const,
  };
}
