// Contrato compartilhado entre a interface (TypeScript) e o núcleo nativo (Rust).
// Os nomes de campo seguem camelCase dos dois lados (serde rename_all = "camelCase").

export type Security = 'tls' | 'starttls' | 'none';
export type IncomingProtocol = 'imap' | 'pop3';
export type AuthKind = 'password' | 'app-password' | 'oauth2';

export interface ServerConfig {
  host: string;
  port: number;
  security: Security;
}

export interface AccountConfig {
  name: string; // nome exibido do remetente
  email: string;
  username: string; // normalmente o próprio e-mail
  provider: string; // id do preset (gmail, outlook, yahoo, icloud, custom...)
  incomingProtocol: IncomingProtocol;
  incoming: ServerConfig;
  smtp: ServerConfig;
  auth: AuthKind;
  color?: string;
}

export interface Account extends AccountConfig {
  id: string;
  createdAt: string;
  lastSync?: string;
  status?: 'ok' | 'error' | 'syncing';
  lastError?: string;
}

export interface ProviderPreset {
  id: string;
  name: string;
  domains: string[];
  incomingProtocol: IncomingProtocol;
  imap?: ServerConfig;
  pop3?: ServerConfig;
  smtp: ServerConfig;
  auth: AuthKind;
  /** link oficial onde o usuário gera a senha de app */
  appPasswordUrl?: string;
  /** instruções curtas por idioma ficam no i18n: provider.<id>.help */
  color: string;
  notes?: string;
}

export interface ConnectionStep {
  step: 'dns' | 'connect' | 'tls' | 'login' | 'list' | 'smtp';
  ok: boolean;
  detail?: string;
}

export interface ConnectionReport {
  ok: boolean;
  steps: ConnectionStep[];
  /** código estável para tradução: auth-failed, app-password-required, tls, timeout, dns, refused, oauth-required, unknown */
  errorCode?: string;
  errorDetail?: string;
  folders?: number;
}

export type FolderRole = 'inbox' | 'sent' | 'drafts' | 'trash' | 'spam' | 'archive' | 'all' | 'flagged' | 'other';

export interface Folder {
  accountId: string;
  path: string;
  name: string;
  role: FolderRole;
  unread: number;
  total: number;
}

export interface Address {
  name?: string;
  email: string;
}

export interface MessageSummary {
  id: string; // `${accountId}:${folder}:${uid}` (estável)
  accountId: string;
  folder: string;
  uid: number;
  messageId?: string;
  threadId: string;
  subject: string;
  from: Address;
  to: Address[];
  cc?: Address[];
  date: string; // ISO 8601
  snippet: string;
  seen: boolean;
  flagged: boolean;
  answered: boolean;
  hasAttachments: boolean;
  size?: number;
  /** categoria configurável (principal, promocoes, atualizacoes, social, foruns, ...) */
  category: string;
  tags: string[]; // ids de tags locais
  snoozedUntil?: string | null;
  /** quando um adiamento terminou: a conversa volta ao topo da caixa */
  resurfacedAt?: string | null;
  archived?: boolean;
  listUnsubscribe?: string;
  inReplyTo?: string;
  references?: string[];
  /** nomes dos arquivos anexados (sem baixar o conteúdo) */
  attachmentNames?: string[];
}

export interface Attachment {
  index: number;
  filename: string;
  mime: string;
  size: number;
  contentId?: string;
  inline: boolean;
}

export interface MessageFull extends MessageSummary {
  html?: string;
  text?: string;
  attachments: Attachment[];
  bcc?: Address[];
  replyTo?: Address[];
  headers?: Record<string, string>;
}

export interface MessageQuery {
  accountIds?: string[]; // vazio = todas (caixa unificada)
  folderRole?: FolderRole; // padrão: inbox
  folder?: string; // caminho exato (sobrepõe folderRole)
  category?: string;
  tag?: string;
  starred?: boolean;
  unread?: boolean;
  snoozed?: boolean; // true = somente adiados ativos; padrão: oculta adiados ativos
  archived?: boolean;
  threadId?: string; // todas as mensagens da conversa (ignora pasta/adiamento), ordem crescente
  text?: string; // busca: suporta from:, to:, subject:, tag:, has:attachment, is:unread
  limit?: number;
  offset?: number;
  hasAttachments?: boolean;
  attachmentExts?: string[];
  attachmentName?: string;
  largerThan?: number;
  smallerThan?: number;
  after?: string;
  before?: string;
  exclude?: string;
  sort?: 'newest' | 'oldest' | 'sender' | 'subject' | 'size';
}

export interface LocalPatch {
  tags?: string[];
  addTags?: string[];
  removeTags?: string[];
  category?: string;
  snoozedUntil?: string | null;
  archived?: boolean;
  /** adiamento venceu: limpa e sobe para o topo da caixa */
  resurface?: boolean;
}

export interface OutgoingAttachment {
  filename: string;
  mime: string;
  /** conteúdo em base64 */
  data: string;
  contentId?: string; // para imagens inline (cid:)
  inline?: boolean;
}

export interface OutgoingMail {
  accountId: string;
  to: Address[];
  cc?: Address[];
  bcc?: Address[];
  subject: string;
  html: string;
  text: string;
  attachments?: OutgoingAttachment[];
  inReplyTo?: string;
  references?: string[];
  /** cabeçalhos extras, ex.: List-Unsubscribe em campanhas */
  headers?: Record<string, string>;
  saveToSent?: boolean;
}

export interface SendResult {
  ok: boolean;
  messageId?: string;
  errorCode?: string;
  errorDetail?: string;
}

export interface SyncReport {
  accountId: string;
  ok: boolean;
  newMessages: number;
  folders: number;
  errorCode?: string;
  errorDetail?: string;
}

// ---------- IA ----------
export type AiProvider = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'groq' | 'ollama' | 'custom';

export interface AiProfile {
  id: string;
  name: string;
  provider: AiProvider;
  baseUrl: string;
  model: string;
  /** chave guardada no cofre do sistema sob `ai:${id}` */
  hasKey?: boolean;
  temperature?: number;
  isDefault?: boolean;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// ---------- Documentos locais (armazenamento genérico) ----------
/** Coleções guardadas como documentos JSON no SQLite local. */
export type Collection =
  | 'settings'
  | 'tags'
  | 'categories'
  | 'rules'
  | 'spaces'
  | 'neuroNodes'
  | 'neuroEdges'
  | 'neuroGroups'
  | 'contacts'
  | 'segments'
  | 'calendars'
  | 'events'
  | 'scheduled'
  | 'campaigns'
  | 'templates'
  | 'signatures'
  | 'aiProfiles'
  | 'aiHistory'
  | 'drafts'
  | 'snoozePresets'
  | 'campaignRecipients'
  | 'reminders'
  | 'calendarEvents'
  | 'syncOutbox'
  | 'webapps'
  | 'tasks'
  | 'writing'
  | 'phrases';

export interface Doc {
  id: string;
  [key: string]: unknown;
}

export interface Tag extends Doc {
  name: string;
  color: string;
  icon?: string;
}

export interface Category extends Doc {
  name: string;
  icon: string; // nome lucide
  color: string;
  order: number;
  builtin?: boolean;
  /** condições simples: from/domain/subject/header contém */
  match: { field: 'from' | 'domain' | 'subject' | 'header' | 'to'; contains: string }[];
  enabled: boolean;
}

export interface Rule extends Doc {
  name: string;
  enabled: boolean;
  conditions: { field: 'from' | 'domain' | 'subject' | 'to' | 'body'; op: 'contains' | 'equals' | 'startsWith'; value: string }[];
  matchAll: boolean;
  actions: { type: 'category' | 'tag' | 'star' | 'read' | 'archive' | 'folder'; value?: string; accountId?: string }[];
}

export interface Space extends Doc {
  name: string;
  icon: string;
  color: string;
  accountIds: string[];
}

export interface Signature extends Doc {
  accountId: string;
  html: string;
  logoDataUrl?: string;
  logoWidth?: number;
  logoPlacement?: 'signature' | 'header';
}

export interface AppInfo {
  version: string;
  platform: string; // linux, windows, macos, android, ios, web
  dataDir?: string;
  secretBackend?: 'keyring' | 'file' | 'memory';
}

// ---------- Contatos e segmentos (usados por Contatos, Mail marketing e Editor) ----------
export interface Contact extends Doc {
  name: string;
  email: string;
  phone?: string;
  org?: string;
  notes?: string;
  tags: string[]; // nomes livres em minúsculas
  unsubscribed?: boolean;
  source: 'manual' | 'import' | 'mail';
  createdAt: string;
  lastContact?: string;
  count?: number; // mensagens trocadas
  /** cópias deste contato em contas Google/Microsoft conectadas */
  remoteRefs?: { provider: 'google' | 'microsoft'; accountEmail: string; resourceName: string; etag?: string }[];
}

export interface SegmentRule {
  field: 'tag' | 'domain' | 'email' | 'name' | 'org';
  op: 'contains' | 'equals' | 'notContains';
  value: string;
}

export interface Segment extends Doc {
  name: string;
  color: string;
  icon?: string;
  rules: SegmentRule[];
  matchAll: boolean;
  contactIds?: string[]; // membros fixos adicionados manualmente
}

export interface Draft extends Doc {
  accountId?: string;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  html: string;
  attachments?: (OutgoingAttachment & { id: string; size: number })[];
  mode: 'new' | 'reply' | 'replyAll' | 'forward';
  sourceId?: string;
  updatedAt: string;
}

export interface EmailTemplate extends Doc {
  name: string;
  kind: 'email' | 'campaign';
  subject?: string;
  html: string; // HTML pronto para e-mail
  editorHtml?: string; // conteúdo editável para modelos criados no Composer
  design?: unknown; // estrutura do construtor de blocos (kind = campaign)
  thumbnail?: string;
  category?: string;
  description?: string;
  icon?: string; // nome lucide
  color?: string;
  updatedAt: string;
}
