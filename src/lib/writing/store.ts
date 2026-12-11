// Guarda e carrega o modelo de escrita e as "Minhas frases"; aprende com o que o usuário envia.
import { create } from 'zustand';
import { api } from '../api';
import { useApp } from '../../store/app';
import { buildIndex, emptyModel, learn, ownText, suggest as suggestRaw, type Index, type Lang, type Phrase, type Suggestion, type WritingModel } from './model';

export const PHRASE_CATEGORIES = ['greetings', 'closings', 'replies', 'signature', 'other'] as const;

interface State {
  loaded: boolean;
  phrases: Phrase[];
  /** progresso do aprendizado com os enviados (0..1), null = parado */
  learning: number | null;
  learnedCount: number;
  load: () => Promise<void>;
  savePhrase: (p: Partial<Phrase> & { text: string }) => Promise<Phrase>;
  removePhrase: (id: string) => Promise<void>;
}

let model: WritingModel = emptyModel();
let index: Index | null = null;
let indexLang: Lang = 'pt';
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let loading: Promise<void> | null = null;

const lang = (): Lang => (useApp.getState().lang as Lang) ?? 'pt';
const dirty = () => { index = null; };
const scheduleSave = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void api.put('writing', model as never).catch(() => {}); }, 2500);
};
const newId = () => `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const useWriting = create<State>((set, get) => ({
  loaded: false,
  phrases: [],
  learning: null,
  learnedCount: 0,
  load: () => {
    if (get().loaded) return Promise.resolve();
    loading ??= (async () => {
      const [m, ph] = await Promise.all([
        api.get<WritingModel>('writing', 'model').catch(() => null),
        api.list<Phrase>('phrases').catch(() => [] as Phrase[]),
      ]);
      if (m && m.v === 1) model = { ...emptyModel(), ...m };
      dirty();
      set({ loaded: true, phrases: ph, learnedCount: Object.keys(model.words).length });
      // primeira vez: aprende com os e-mails já enviados, sem atrapalhar
      if (useApp.getState().settings.writingLearn !== false && !model.learned.length) scheduleBackfill();
    })();
    return loading;
  },
  savePhrase: async (p) => {
    const cur = get().phrases.find((x) => x.id === p.id);
    const text = p.text.replace(/\s+$/g, '');
    const phrase: Phrase = { uses: 0, category: 'other', createdAt: new Date().toISOString(), ...cur, ...p, text, id: p.id ?? cur?.id ?? newId(), trigger: p.trigger?.trim() || undefined };
    await api.put('phrases', phrase as never);
    set({ phrases: [...get().phrases.filter((x) => x.id !== phrase.id), phrase] });
    dirty();
    return phrase;
  },
  removePhrase: async (id) => {
    await api.remove('phrases', id).catch(() => {});
    set({ phrases: get().phrases.filter((x) => x.id !== id) });
    dirty();
  },
}));

/** Sugestão para o texto antes do cursor (síncrona e rápida: chamada a cada tecla). */
export function suggestFor(before: string): Suggestion | null {
  const st = useWriting.getState();
  if (!st.loaded || useApp.getState().settings.writingSuggest === false) return null;
  if (!index || indexLang !== lang()) { indexLang = lang(); index = buildIndex(model, st.phrases, indexLang); }
  return suggestRaw(before, model, index);
}

/** O usuário aceitou a sugestão: reforça o aprendizado e conta o uso das frases próprias. */
export function acceptedSuggestion(s: Suggestion, before: string) {
  if (s.phraseId) {
    const p = useWriting.getState().phrases.find((x) => x.id === s.phraseId);
    if (p) void useWriting.getState().savePhrase({ ...p, uses: p.uses + 1, lastUsedAt: new Date().toISOString() });
    return;
  }
  if (useApp.getState().settings.writingLearn === false) return;
  const sentence = (before.split(/[.!?;\n]/).at(-1) ?? '') + s.insert;
  learn(model, sentence, 2);
  dirty();
  scheduleSave();
}

/** Aprende com um e-mail enviado (só o texto escrito agora, sem a parte citada). */
export function learnFromSent(text: string) {
  if (useApp.getState().settings.writingLearn === false) return;
  const own = ownText(text).trim();
  if (own.length < 8) return;
  learn(model, own);
  dirty();
  scheduleSave();
}

let backfillTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleBackfill() {
  clearTimeout(backfillTimer);
  backfillTimer = setTimeout(() => { void learnFromSentFolder(); }, 8000);
}

const idle = () => new Promise<void>((r) => {
  const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void };
  if (w.requestIdleCallback) w.requestIdleCallback(() => r(), { timeout: 1500 }); else setTimeout(r, 30);
});

/** Lê os últimos e-mails enviados (em pequenos lotes, nos momentos livres) e aprende o jeito de escrever. */
export async function learnFromSentFolder(max = 250) {
  const st = useWriting.getState();
  if (st.learning !== null) return;
  await st.load();
  useWriting.setState({ learning: 0 });
  try {
    const sent = await api.query({ folderRole: 'sent', limit: max }).catch(() => []);
    const seen = new Set(model.learned);
    const todo = sent.filter((m) => !seen.has(m.id));
    for (let i = 0; i < todo.length; i++) {
      if (useApp.getState().settings.writingLearn === false) break;
      await idle();
      try {
        const full = await api.message(todo[i].id);
        const text = full.text || (full.html ? htmlText(full.html) : '');
        if (text) learn(model, ownText(text));
      } catch { /* mensagem sem corpo local */ }
      model.learned.push(todo[i].id);
      if (i % 10 === 9) { useWriting.setState({ learning: (i + 1) / todo.length }); scheduleSave(); }
    }
  } finally {
    dirty();
    scheduleSave();
    useWriting.setState({ learning: null, learnedCount: Object.keys(model.words).length });
  }
}

function htmlText(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('blockquote, .gmail_quote, style, script').forEach((n) => n.remove());
  doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  doc.querySelectorAll('p, div, li, tr').forEach((n) => n.append('\n'));
  return doc.body.textContent ?? '';
}

/** Frases e palavras mais usadas (para a tela de configurações). */
export function topLearned(n = 30) {
  const phrases = Object.entries(model.phrases).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  // tira frases contidas em outra frase mais longa e quase tão frequente
  const out: [string, number][] = [];
  for (const p of phrases) {
    if (out.some(([t, c]) => t.includes(p[0]) && c >= p[1] * 0.75)) continue;
    out.push(p);
    if (out.length >= n) break;
  }
  const words = Object.entries(model.words).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([w, c]) => [model.forms[w] ?? w, c] as [string, number]);
  return { phrases: out, words };
}

export function forgetLearned(text: string) {
  const t = text.toLocaleLowerCase();
  for (const k of Object.keys(model.phrases)) if (k.includes(t)) delete model.phrases[k];
  dirty();
  scheduleSave();
}

export async function resetLearned() {
  model = emptyModel();
  dirty();
  await api.put('writing', model as never).catch(() => {});
  useWriting.setState({ learnedCount: 0 });
}

export function modelStats() {
  return { words: Object.keys(model.words).length, phrases: Object.values(model.phrases).filter((c) => c >= 2).length, emails: model.learned.length };
}
