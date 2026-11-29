// Catálogo de WebApps prontos. Os presets usam ícones locais (brandIcons.tsx); favicon só para apps personalizados.
export type WebAppCategory = 'comunicacao' | 'produtividade' | 'ia' | 'entretenimento' | 'custom';

export interface WebApp {
  id: string;
  name: string;
  url: string;
  category: WebAppCategory;
  color: string;
  icon?: string; // data URL enviada pelo usuário (opcional)
  custom?: boolean;
}

const A = (id: string, name: string, url: string, category: WebAppCategory, color: string): WebApp => ({ id, name, url, category, color });

export const CATALOG: WebApp[] = [
  // Comunicação
  A('whatsapp', 'WhatsApp Web', 'https://web.whatsapp.com', 'comunicacao', '#25d366'),
  A('telegram', 'Telegram Web', 'https://web.telegram.org', 'comunicacao', '#229ed9'),
  A('instagram', 'Instagram', 'https://www.instagram.com', 'comunicacao', '#e1306c'),
  A('discord', 'Discord', 'https://discord.com/app', 'comunicacao', '#5865f2'),
  A('teams', 'Microsoft Teams', 'https://teams.microsoft.com', 'comunicacao', '#5059c9'),
  A('gchat', 'Google Chat', 'https://chat.google.com', 'comunicacao', '#1a73e8'),
  A('meet', 'Google Meet', 'https://meet.google.com', 'comunicacao', '#00897b'),
  A('jitsi', 'Jitsi Meet', 'https://meet.jit.si', 'comunicacao', '#1d76ba'),
  A('slack', 'Slack', 'https://app.slack.com/client', 'comunicacao', '#4a154b'),
  A('messenger', 'Messenger', 'https://www.messenger.com', 'comunicacao', '#0084ff'),
  A('linkedin', 'LinkedIn', 'https://www.linkedin.com/feed/', 'comunicacao', '#0a66c2'),
  A('facebook', 'Facebook', 'https://www.facebook.com', 'comunicacao', '#0866ff'),
  A('x', 'X (Twitter)', 'https://x.com', 'comunicacao', '#000000'),
  A('tiktok', 'TikTok', 'https://www.tiktok.com', 'comunicacao', '#000000'),
  // Produtividade
  A('google', 'Google', 'https://www.google.com', 'produtividade', '#4285f4'),
  A('gmail', 'Gmail', 'https://mail.google.com', 'produtividade', '#ea4335'),
  A('gcalendar', 'Google Agenda', 'https://calendar.google.com', 'produtividade', '#1a73e8'),
  A('gkeep', 'Google Keep', 'https://keep.google.com', 'produtividade', '#fbbc04'),
  A('gdrive', 'Google Drive', 'https://drive.google.com', 'produtividade', '#1fa463'),
  A('gdocs', 'Google Docs', 'https://docs.google.com', 'produtividade', '#4285f4'),
  A('gsheets', 'Google Planilhas', 'https://sheets.google.com', 'produtividade', '#0f9d58'),
  A('gslides', 'Google Apresentações', 'https://slides.google.com', 'produtividade', '#f4b400'),
  A('gphotos', 'Google Fotos', 'https://photos.google.com', 'produtividade', '#fbbc04'),
  A('gtasks', 'Google Tarefas', 'https://tasks.google.com', 'produtividade', '#1a73e8'),
  A('notion', 'Notion', 'https://www.notion.so', 'produtividade', '#191919'),
  A('trello', 'Trello', 'https://trello.com', 'produtividade', '#0079bf'),
  A('asana', 'Asana', 'https://app.asana.com', 'produtividade', '#f06a6a'),
  A('clickup', 'ClickUp', 'https://app.clickup.com', 'produtividade', '#7b68ee'),
  A('affine', 'AFFiNE', 'https://app.affine.pro', 'produtividade', '#1e96eb'),
  A('obsidian', 'Obsidian (Publish)', 'https://obsidian.md', 'produtividade', '#7c3aed'),
  A('gtranslate', 'Google Tradutor', 'https://translate.google.com', 'produtividade', '#4285f4'),
  A('gmaps', 'Google Maps', 'https://maps.google.com', 'produtividade', '#34a853'),
  A('gcloud', 'Google Cloud Console', 'https://console.cloud.google.com', 'produtividade', '#4285f4'),
  A('ganalytics', 'Google Analytics', 'https://analytics.google.com', 'produtividade', '#e37400'),
  A('github', 'GitHub', 'https://github.com', 'produtividade', '#24292f'),
  // IA
  A('gemini', 'Gemini', 'https://gemini.google.com', 'ia', '#4e7cf6'),
  A('aistudio', 'Google AI Studio', 'https://aistudio.google.com', 'ia', '#4285f4'),
  A('chatgpt', 'ChatGPT', 'https://chatgpt.com', 'ia', '#10a37f'),
  A('claude', 'Claude', 'https://claude.ai', 'ia', '#d97757'),
  A('deepseek', 'DeepSeek', 'https://chat.deepseek.com', 'ia', '#4d6bfe'),
  A('groq', 'Groq', 'https://groq.com', 'ia', '#f55036'),
  A('perplexity', 'Perplexity', 'https://www.perplexity.ai', 'ia', '#20808d'),
  A('opencode', 'OpenCode', 'https://opencode.ai', 'ia', '#111827'),
  // Entretenimento
  A('youtube', 'YouTube', 'https://www.youtube.com', 'entretenimento', '#ff0000'),
  A('ytmusic', 'YouTube Music', 'https://music.youtube.com', 'entretenimento', '#ff0000'),
  A('spotify', 'Spotify', 'https://open.spotify.com', 'entretenimento', '#1db954'),
  A('netflix', 'Netflix', 'https://www.netflix.com', 'entretenimento', '#e50914'),
  A('primevideo', 'Prime Video', 'https://www.primevideo.com', 'entretenimento', '#00a8e1'),
  A('amazonmusic', 'Amazon Music', 'https://music.amazon.com.br', 'entretenimento', '#25d1da'),
  A('globoplay', 'Globoplay', 'https://globoplay.globo.com', 'entretenimento', '#fb0234'),
  A('deezer', 'Deezer', 'https://www.deezer.com', 'entretenimento', '#a238ff'),
  A('twitch', 'Twitch', 'https://www.twitch.tv', 'entretenimento', '#9146ff'),
];

/** Apps já ativados e fixados na primeira execução. */
export const DEFAULT_PINNED = ['google', 'gcalendar', 'gkeep', 'gdrive', 'whatsapp', 'chatgpt', 'gemini', 'gtranslate', 'netflix', 'youtube', 'gmaps', 'spotify', 'instagram', 'facebook', 'primevideo', 'discord', 'x', 'tiktok'];
export const DEFAULT_ENABLED = [...DEFAULT_PINNED, 'gmail', 'telegram', 'claude', 'meet', 'gdocs', 'gsheets'];

export const CATEGORIES: { id: WebAppCategory; icon: string }[] = [
  { id: 'comunicacao', icon: 'messages-square' },
  { id: 'produtividade', icon: 'briefcase' },
  { id: 'ia', icon: 'bot' },
  { id: 'entretenimento', icon: 'clapperboard' },
  { id: 'custom', icon: 'plus' },
];

export function domainOf(url: string): string {
  try { return new URL(url).hostname; } catch { return ''; }
}

/** Sequência de fontes de logo (a interface tenta a próxima quando uma falha). */
export function logoSources(app: WebApp): string[] {
  if (app.icon) return [app.icon];
  const d = domainOf(app.url);
  if (!d) return [];
  return [`https://www.google.com/s2/favicons?domain=${d}&sz=128`, `https://icons.duckduckgo.com/ip3/${d}.ico`];
}
