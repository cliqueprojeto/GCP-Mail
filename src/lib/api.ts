// Ponte com o núcleo nativo. No app (Tauri) chama comandos Rust; no navegador
// usa o backend de demonstração em memória (útil para testes de interface).
import type {
  Account, AccountConfig, AiProfile, AppInfo, ChatMessage, Collection, ConnectionReport, Doc, Folder,
  LocalPatch, MessageFull, MessageQuery, MessageSummary, OutgoingMail, ProviderPreset, SendResult, SyncReport,
} from './types';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

let invokeImpl: Invoke | null = null;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!invokeImpl) {
    if (isTauri) {
      const core = await import('@tauri-apps/api/core');
      invokeImpl = core.invoke as Invoke;
    } else {
      const mock = await import('./mock');
      invokeImpl = mock.mockInvoke as Invoke;
    }
  }
  return invokeImpl<T>(cmd, args);
}

export interface CloudItem { k: string; s?: string | null; r?: string | null; t: string[]; c?: string | null; at: number }

/** Avisa a sincronização entre aparelhos de que algo do app mudou neste aparelho. */
function localChanged(kind: 'msgs' | 'docs', ids: string[] = []) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('gcp-local-change', { detail: { kind, ids } }));
}

/** Lista de comandos. Cada nome corresponde a um #[tauri::command] em src-tauri/src/commands.rs. */
export const api = {
  appInfo: () => call<AppInfo>('app_info'),

  // Provedores e contas
  providers: () => call<ProviderPreset[]>('providers_list'),
  autoconfig: (email: string) => call<AccountConfig | null>('provider_autoconfig', { email }),
  testAccount: (config: AccountConfig, password: string) => call<ConnectionReport>('account_test', { config, password }),
  addAccount: (config: AccountConfig, password: string) => call<Account>('account_add', { config, password }),
  updateAccount: (account: Account, password?: string) => call<Account>('account_update', { account, password: password ?? null }),
  removeAccount: (id: string) => call<void>('account_remove', { id }),
  accounts: () => call<Account[]>('accounts_list'),
  reorderAccounts: (ids: string[]) => call<void>('accounts_reorder', { ids }),

  // Sincronização e mensagens
  sync: (accountId: string, folder?: string, limit = 200) => call<SyncReport>('sync_account', { accountId, folder: folder ?? null, limit }),
  syncPriority: (accountId: string) => isTauri ? call<SyncReport>('sync_account_priority', { accountId }) : call<SyncReport>('sync_account', { accountId, folder: null, limit: 60 }),
  folders: (accountId: string) => call<Folder[]>('folders_list', { accountId }),
  query: (q: MessageQuery) => call<MessageSummary[]>('messages_query', { q }),
  count: (q: MessageQuery) => call<number>('messages_count', { q }),
  markAllRead: (q: MessageQuery) => call<number>('messages_mark_all_read', { q }),
  rulesReapply: () => call<number>('rules_reapply'),
  message: (id: string) => call<MessageFull>('message_get', { id }),
  setFlags: (ids: string[], flags: { seen?: boolean; flagged?: boolean }) => call<void>('message_set_flags', { ids, seen: flags.seen ?? null, flagged: flags.flagged ?? null }),
  move: (ids: string[], target: string) => call<void>('message_move', { ids, target }),
  updateLocal: (ids: string[], patch: LocalPatch) => call<void>('message_update_local', { ids, patch }).then(() => { localChanged('msgs', ids); }),
  serverSearch: (accountId: string, text: string) => call<number>('server_search', { accountId, text }),
  fetchOlder: (accountId: string, folder: string | null, role: string | null, count = 200) => call<number>('messages_fetch_older', { accountId, folder, role, count }),
  send: (mail: OutgoingMail) => call<SendResult>('send_mail', { mail }),
  attachmentsZip: (ids: string[], path: string) => call<number>('attachments_zip', { ids, path }),
  saveAttachment: (messageId: string, index: number, path: string) => call<void>('attachment_save', { messageId, index, path }),
  attachmentData: (messageId: string, index: number) => call<string>('attachment_data', { messageId, index }),

  // Armazenamento local de documentos
  list: <T extends { id: string }>(collection: Collection) => call<T[]>('store_list', { collection }),
  get: <T extends { id: string }>(collection: Collection, id: string) => call<T | null>('store_get', { collection, id }),
  put: <T extends { id: string }>(collection: Collection, doc: T) =>
    call<T>('store_put', { collection, doc }).then((result) => {
      if (collection === 'templates') window.dispatchEvent(new Event('gcp-templates-changed'));
      if (collection === 'tags' || collection === 'categories' || collection === 'rules') localChanged('docs');
      return result;
    }),
  remove: (collection: Collection, id: string) =>
    call<void>('store_delete', { collection, id }).then(() => {
      if (collection === 'templates') window.dispatchEvent(new Event('gcp-templates-changed'));
      if (collection === 'tags' || collection === 'categories' || collection === 'rules') localChanged('docs');
    }),

  // Sincronização entre aparelhos (adiados, marcadores e categorias do app)
  cloudSync: (email: string, body: string) => call<string>('cloud_sync', { email, body }),
  cloudItems: (ids: string[], at: number) => call<CloudItem[]>('cloud_state_items', { ids, at }),
  cloudApply: (items: CloudItem[]) => call<number>('cloud_state_apply', { items }),

  // Cofre de segredos (chaveiro do sistema, com alternativa local protegida)
  setSecret: (key: string, value: string) => call<void>('secret_set', { key, value }),
  hasSecret: (key: string) => call<boolean>('secret_has', { key }),
  deleteSecret: (key: string) => call<void>('secret_delete', { key }),

  // IA (requisições feitas pelo núcleo para evitar CORS e manter a chave fora da interface)
  aiChat: (profile: AiProfile, messages: ChatMessage[]) => call<string>('ai_chat', { profile, messages }),
  aiTest: (profile: AiProfile) => call<string>('ai_test', { profile }),

  // Rede utilitária (somente HTTPS): calendários ICS, releases do GitHub, autoconfig
  httpGet: (url: string) => call<string>('http_get_text', { url }),
  httpRequest: (method: string, url: string, headers?: Record<string, string>, body?: string) => call<{ status: number; body: string }>('http_request', { method, url, headers: headers ?? null, body: body ?? null }),

  // Backup, bloqueio e sistema
  backupExport: (path: string, password: string | null) => call<void>('backup_export', { path, password }),
  backupImport: (path: string, password: string | null) => call<void>('backup_import', { path, password }),
  driveBackupUpload: (email: string, folderId: string, name: string, password: string | null) => call<string>('drive_backup_upload', { email, folderId, name, password }),
  driveBackupRestore: (email: string, fileId: string, password: string | null) => call<void>('drive_backup_restore', { email, fileId, password }),
  lockSet: (password: string | null) => call<void>('lock_set', { password }),
  lockEnabled: () => call<boolean>('lock_enabled'),
  lockVerify: (password: string) => call<boolean>('lock_verify', { password }),
  openUrl: (url: string) => call<void>('open_url', { url }),
  attachmentTemp: (messageId: string, index: number, filename: string) => call<string>('attachment_temp', { messageId, index, filename }),
  readDroppedFile: (path: string) => call<{ name: string; mime: string; size: number; data: string }>('file_read_dropped', { path }),
  writeTextFile: (path: string, contents: string) => call<void>('file_write_text', { path, contents }),
  writeBase64File: (path: string, data: string) => call<void>('file_write_base64', { path, data }),
  saveEml: (id: string, path: string) => call<void>('message_save_eml', { id, path }),
  rawMessageBase64: (id: string) => call<string>('message_raw_base64', { id }),
  imageDataUrl: (url: string) => call<string>('http_image_data_url', { url }),
  readTextFile: (path: string) => call<string>('file_read_text', { path }),

  // OAuth (Google / Microsoft): login pelo navegador e chamadas autenticadas às APIs oficiais
  oauthStatus: () => call<{ googleConfigured: boolean; microsoftConfigured: boolean; googleMail: boolean; googleCustom?: string | null; microsoftCustom?: string | null; identities: { provider: 'google' | 'microsoft'; email: string; name: string }[] }>('oauth_status'),
  oauthSignIn: (provider: 'google' | 'microsoft', purpose: 'mail' | 'api' = 'api', loginHint?: string) => call<{ provider: 'google' | 'microsoft'; email: string; name: string }>('oauth_sign_in', { provider, purpose, loginHint: loginHint ?? null }),
  oauthSetClient: (provider: 'google' | 'microsoft', clientId: string, clientSecret: string | null) => call<void>('oauth_set_client', { provider, clientId, clientSecret }),
  oauthSignOut: (provider: string, email: string) => call<void>('oauth_sign_out', { provider, email }),
  oauthFetch: (provider: string, email: string, method: string, url: string, body?: unknown) => call<{ status: number; body: string }>('oauth_fetch', { provider, email, method, url, body: body === undefined ? null : JSON.stringify(body) }),
};

export type Api = typeof api;
