// Ações de IA de alto nível usadas pelo editor, leitor, Neuro Mails e assistente.
import { api } from './api';
import type { AiProfile, ChatMessage } from './types';
import { useApp } from '../store/app';
import { translate } from '../i18n';

export type AiAction =
  | 'summarize' | 'rewrite' | 'translate' | 'tone' | 'simplify' | 'expand' | 'fix' | 'shorten'
  | 'reply' | 'tasks' | 'tags' | 'classify' | 'template' | 'subject' | 'custom';

const LANG_NAME: Record<string, string> = { pt: 'português do Brasil', en: 'English', es: 'español' };

export async function defaultProfile(): Promise<AiProfile | null> {
  const list = await api.list<AiProfile & { id: string }>('aiProfiles');
  return list.find((p) => p.isDefault) ?? list[0] ?? null;
}

function instruction(action: AiAction, opts: { tone?: string; target?: string; prompt?: string; lang: string }): string {
  const out = `Responda em ${LANG_NAME[opts.lang] ?? opts.lang}, somente com o resultado, sem comentários.`;
  switch (action) {
    case 'summarize': return `Resuma o e-mail a seguir em até 5 tópicos curtos, destacando pedidos, prazos e valores. ${out}`;
    case 'rewrite': return `Reescreva o texto a seguir com clareza e boa fluidez, mantendo o sentido. Preserve HTML simples se houver. ${out}`;
    case 'translate': return `Traduza o texto a seguir para ${LANG_NAME[opts.target ?? 'en'] ?? opts.target}. Preserve a formatação. Responda só com a tradução.`;
    case 'tone': return `Reescreva o texto a seguir com tom ${opts.tone ?? 'profissional'}. Preserve HTML simples se houver. ${out}`;
    case 'simplify': return `Simplifique o texto a seguir com frases curtas e linguagem direta. ${out}`;
    case 'expand': return `Detalhe e desenvolva o texto a seguir, com exemplos e próximos passos quando fizer sentido. ${out}`;
    case 'fix': return `Corrija ortografia, gramática e pontuação do texto a seguir sem mudar o estilo. ${out}`;
    case 'shorten': return `Encurte o texto a seguir pela metade preservando o essencial. ${out}`;
    case 'reply': return `Escreva uma resposta cordial e objetiva ao e-mail a seguir. ${opts.prompt ? `Orientação: ${opts.prompt}.` : ''} ${out}`;
    case 'tasks': return `Extraia do e-mail a seguir as tarefas acionáveis como lista com "- ", incluindo prazos quando existirem. ${out}`;
    case 'tags': return 'Sugira de 1 a 4 tags curtas (uma ou duas palavras, minúsculas) para organizar o e-mail a seguir. Responda apenas com um array JSON de strings.';
    case 'classify': return 'Classifique o e-mail a seguir em exatamente uma categoria entre: principal, promocoes, atualizacoes, social, foruns. Responda só com a palavra.';
    case 'template': return `Crie um modelo de e-mail em HTML simples (p, h2, ul, strong, a) conforme o pedido a seguir. Use {{nome}} para personalização quando fizer sentido. ${out}`;
    case 'subject': return `Sugira um assunto curto e atraente para o e-mail a seguir. Responda só com o assunto, em ${LANG_NAME[opts.lang]}.`;
    case 'custom': return `${opts.prompt ?? ''} ${out}`;
  }
}

export async function aiRun(action: AiAction, input: string, opts: { tone?: string; target?: string; prompt?: string } = {}): Promise<string> {
  const profile = await defaultProfile();
  const lang = useApp.getState().lang;
  if (!profile) throw new Error(translate(lang, 'ai.noProfile'));
  const messages: ChatMessage[] = [
    { role: 'system', content: 'Você é o assistente de e-mail do GCP-Mail. Seja preciso, cordial e conciso.' },
    { role: 'user', content: `${instruction(action, { ...opts, lang })}\n---\n${input}` },
  ];
  const text = (await api.aiChat(profile, messages)).trim();
  void logHistory(action, input, text);
  return text;
}

async function logHistory(action: AiAction, input: string, output: string) {
  try {
    await api.put('aiHistory', { id: `h-${Date.now()}`, action, input: input.slice(0, 2000), output: output.slice(0, 4000), at: new Date().toISOString() });
  } catch { /* histórico é opcional */ }
}

export function parseTags(text: string): string[] {
  try {
    const m = text.match(/\[[\s\S]*\]/);
    const arr = JSON.parse(m ? m[0] : text);
    if (Array.isArray(arr)) return arr.map((s) => String(s).trim().toLowerCase()).filter(Boolean).slice(0, 4);
  } catch { /* cai para separação por vírgula */ }
  return text.split(/[,\n]/).map((s) => s.replace(/[-*"#]/g, '').trim().toLowerCase()).filter(Boolean).slice(0, 4);
}

/** Converte HTML em texto simples (para alternativa text/plain e prompts). */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  doc.querySelectorAll('p, div, h1, h2, h3, li, tr, blockquote').forEach((el) => el.append('\n'));
  doc.querySelectorAll('a[href]').forEach((a) => { const href = a.getAttribute('href'); if (href && !href.startsWith('mailto:') && a.textContent !== href) a.append(` (${href})`); });
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}
