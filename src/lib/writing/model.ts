// Motor de previsão de escrita (puro, sem DOM): aprende palavras, sequências e frases do próprio usuário
// e sugere o complemento do que está sendo digitado. Tudo local; nada sai do aparelho.

export type Lang = 'pt' | 'en' | 'es';

/** Frase ou palavra salva pelo usuário (opção "Minhas frases"). */
export interface Phrase {
  id: string;
  text: string;
  /** atalho opcional: digite "att" + Tab e ele vira o texto completo */
  trigger?: string;
  category: string;
  pinned?: boolean;
  uses: number;
  createdAt: string;
  lastUsedAt?: string;
}

/** Modelo aprendido (contagens). Mantido pequeno: poda pelas mais usadas. */
export interface WritingModel {
  id: 'model';
  v: 1;
  /** palavra (minúscula) → contagem */
  words: Record<string, number>;
  /** forma de exibição preferida (maiúsculas, acentos) */
  forms: Record<string, string>;
  /** contexto ("a" ou "a b") → próxima palavra → contagem */
  next: Record<string, Record<string, number>>;
  /** sequência de 3 a 7 palavras (minúsculas) → contagem */
  phrases: Record<string, number>;
  /** ids de e-mails enviados já lidos (para não aprender duas vezes) */
  learned: string[];
  updatedAt: string;
}

export interface Suggestion {
  /** texto a inserir no cursor */
  insert: string;
  /** quantos caracteres antes do cursor são trocados (atalho ou acento diferente) */
  replace: number;
  /** de onde veio: frase própria, atalho, frase aprendida, palavra, próxima palavra ou frase pronta */
  source: 'mine' | 'trigger' | 'learned' | 'word' | 'next' | 'base';
  /** id da frase própria, quando for o caso */
  phraseId?: string;
  /** texto completo que vai ficar (para mostrar quando há troca) */
  full?: string;
}

export const LIMITS = { words: 5000, next: 8000, phrases: 2000, learned: 3000 };

const BASE: Record<Lang, string[]> = {
  pt: ['fico à disposição para qualquer dúvida', 'obrigado pelo retorno', 'obrigada pelo retorno', 'agradeço a atenção', 'espero que esteja bem', 'aguardo seu retorno', 'segue em anexo', 'seguem em anexo', 'bom dia', 'boa tarde', 'boa noite', 'até breve', 'atenciosamente', 'cordialmente', 'um abraço', 'qualquer dúvida, estou à disposição', 'conforme combinado', 'peço a gentileza de', 'por gentileza', 'desde já agradeço'],
  en: ['thank you for your time', 'thanks for getting back to me', 'please let me know', 'i hope you are doing well', 'i look forward to hearing from you', 'please find attached', 'best regards', 'kind regards', 'good morning', 'good afternoon', 'as discussed', 'feel free to reach out'],
  es: ['quedo a su disposición', 'gracias por su respuesta', 'muchas gracias', 'espero que se encuentre bien', 'quedo a la espera de su respuesta', 'adjunto el documento', 'saludos cordiales', 'buenos días', 'buenas tardes', 'un saludo', 'como lo acordamos'],
};

export function emptyModel(): WritingModel {
  return { id: 'model', v: 1, words: {}, forms: {}, next: {}, phrases: {}, learned: [], updatedAt: new Date().toISOString() };
}

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
/** sem acentos e minúsculo, para comparar */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Divide em frases e palavras (ignora endereços, links e números soltos). */
export function sentences(text: string): string[][] {
  const out: string[][] = [];
  for (const raw of text.replace(/https?:\/\/\S+|\S+@\S+/g, ' ').split(/[.!?;:\n\r()[\]{}"“”«»•|]+/)) {
    const words = raw.match(WORD_RE)?.filter((w) => !/^\d+$/.test(w)) ?? [];
    if (words.length) out.push(words);
  }
  return out;
}

function bump(map: Record<string, number>, key: string, by = 1) { map[key] = (map[key] ?? 0) + by; }

/** Aprende um texto escrito pelo usuário. `weight` > 1 para coisas que ele aceitou/salvou. */
export function learn(model: WritingModel, text: string, weight = 1) {
  for (const sent of sentences(text)) {
    if (sent.length > 60) continue; // listas e colagens longas não ensinam frases
    const low = sent.map((w) => w.toLocaleLowerCase());
    for (let i = 0; i < sent.length; i++) {
      const w = low[i];
      if (w.length >= 3) {
        bump(model.words, w, weight);
        const shown = sent[i];
        // guarda nomes próprios e siglas como foram escritos (não no início da frase)
        if (i > 0 && shown !== w) model.forms[w] = shown;
        else if (!model.forms[w] && shown === w) model.forms[w] = w;
      }
      if (i > 0) {
        (model.next[low[i - 1]] ??= {})[w] = (model.next[low[i - 1]][w] ?? 0) + weight;
        if (i > 1) {
          const k2 = `${low[i - 2]} ${low[i - 1]}`;
          (model.next[k2] ??= {})[w] = (model.next[k2][w] ?? 0) + weight;
        }
      }
    }
    for (let n = 3; n <= 7; n++) {
      for (let i = 0; i + n <= low.length; i++) bump(model.phrases, low.slice(i, i + n).join(' '), weight);
    }
  }
  model.updatedAt = new Date().toISOString();
  prune(model);
}

function topKeys(map: Record<string, number>, max: number): boolean {
  const keys = Object.keys(map);
  if (keys.length <= max) return false;
  keys.sort((a, b) => map[b] - map[a]);
  for (let i = max; i < keys.length; i++) delete map[keys[i]];
  return true;
}

export function prune(model: WritingModel) {
  const prunedWords = topKeys(model.words, LIMITS.words);
  // frases vistas uma vez só são ruído: saem primeiro
  if (Object.keys(model.phrases).length > LIMITS.phrases) {
    for (const k in model.phrases) if (model.phrases[k] < 2) delete model.phrases[k];
    topKeys(model.phrases, LIMITS.phrases);
  }
  const ctx = Object.keys(model.next);
  if (ctx.length > LIMITS.next) {
    // Pré-calcula os totais uma vez (evita O(N log N) alocações durante a ordenação)
    const totals = new Map<string, number>();
    for (const k of ctx) {
      let sum = 0;
      const inner = model.next[k];
      for (const w in inner) sum += inner[w];
      totals.set(k, sum);
    }
    ctx.sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));
    for (let i = LIMITS.next; i < ctx.length; i++) delete model.next[ctx[i]];
  }
  if (prunedWords) {
    for (const f in model.forms) if (!(f in model.words)) delete model.forms[f];
  }
  if (model.learned.length > LIMITS.learned) model.learned = model.learned.slice(-LIMITS.learned);
}

/** Índices prontos para consulta rápida (refeitos só quando o modelo muda). */
export interface Index {
  words: [string, number][]; // ordenadas por contagem
  phrases: [string, number][];
  mine: Phrase[];
  base: string[];
  /** listas já com o texto sem acentos, para não recalcular a cada tecla */
  lists: { mine: Cand[]; learned: Cand[]; base: Cand[] };
}
interface Cand { text: string; f: string; src: Suggestion['source']; id?: string; n?: number }

export function buildIndex(model: WritingModel, mine: Phrase[], lang: Lang): Index {
  const phrases = Object.entries(model.phrases).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]);
  const sortedMine = [...mine].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.uses - a.uses);
  return {
    words: Object.entries(model.words).sort((a, b) => b[1] - a[1]),
    phrases,
    mine: sortedMine,
    base: BASE[lang],
    lists: {
      mine: sortedMine.map((p) => ({ text: p.text, f: fold(p.text), src: 'mine' as const, id: p.id })),
      learned: phrases.map(([t, n]) => ({ text: t, f: fold(t), src: 'learned' as const, n })),
      base: BASE[lang].map((t) => ({ text: t, f: fold(t), src: 'base' as const })),
    },
  };
}

const matchCase = (typed: string, word: string) => {
  if (typed.length > 1 && typed === typed.toLocaleUpperCase() && /\p{L}/u.test(typed)) return word.toLocaleUpperCase();
  if (typed[0] && typed[0] === typed[0].toLocaleUpperCase() && /\p{L}/u.test(typed[0])) return word[0].toLocaleUpperCase() + word.slice(1);
  return word;
};

/** Junta o que falta: se o começo bate exatamente, só completa; senão troca a palavra (ex.: "voce" → "você"). */
export function complete(typed: string, target: string): { insert: string; replace: number } | null {
  if (target.length <= typed.length) return null;
  if (target.toLocaleLowerCase().startsWith(typed.toLocaleLowerCase())) return { insert: target.slice(typed.length), replace: 0 };
  if (fold(target).startsWith(fold(typed))) return { insert: target, replace: typed.length };
  return null;
}

/**
 * Sugestão para o texto antes do cursor (só o parágrafo atual).
 * Ordem: atalho → frase própria → frase aprendida → frase pronta → próxima palavra → completar palavra.
 */
export function suggest(before: string, model: WritingModel, idx: Index): Suggestion | null {
  const sentence = (before.split(/[.!?;\n]/).at(-1) ?? '').replace(/^\s+/, '');
  if (!sentence || sentence.length > 240) return null;
  const endsWithSpace = /\s$/.test(sentence);
  const words = sentence.match(WORD_RE) ?? [];
  const partial = endsWithSpace ? '' : (sentence.match(/[\p{L}\p{N}'’-]+$/u)?.[0] ?? '');
  if (/^\d+$/.test(partial)) return null;


  // trecho final com 1..8 palavras, do maior para o menor
  const tails: string[] = [];
  for (let k = Math.min(8, words.length); k >= 1; k--) {
    const tail = words.slice(-k).join(' ') + (endsWithSpace ? ' ' : '');
    if (!endsWithSpace && k === 1 && partial.length < 2) continue;
    tails.push(tail);
  }
  if (!tails.length && sentence.length >= 2) tails.push(sentence);

  const upper = partial.length > 1 && partial === partial.toLocaleUpperCase() && /\p{L}/u.test(partial);
  const tryList = (list: Cand[], minTail: number): Suggestion | null => {
    for (const tail of tails) {
      if (tail.trim().length < minTail) continue;
      const ft = fold(tail);
      let pick: Cand | null = null;
      for (const item of list) {
        if (pick && item.n !== undefined && item.n < (pick.n ?? 0) * 0.75) break;
        if (item.text.length <= tail.length || !item.f.startsWith(ft) || !item.text.slice(tail.length).trim()) continue;
        if (!pick) { pick = item; if (item.n === undefined) break; continue; }
        // frases aprendidas: entre as quase tão frequentes quanto a melhor, fica a mais completa
        if (item.text.length > pick.text.length) pick = item;
      }
      if (!pick) continue;
      let insert = pick.text.slice(tail.length);
      if (upper) insert = insert.toLocaleUpperCase();
      return { insert, replace: 0, source: pick.src, phraseId: pick.id };
    }
    return null;
  };

  // 1. frases próprias (a partir de 2 letras): continuar a frase vem antes do atalho
  const mine = tryList(idx.lists.mine, 2);
  if (mine) return mine;

  // 2. atalho: a última palavra inteira é o atalho de uma frase própria
  if (partial && partial.length >= 2) {
    const p = idx.mine.find((x) => x.trigger && fold(x.trigger) === fold(partial));
    if (p) return { insert: p.text, replace: partial.length, source: 'trigger', phraseId: p.id, full: p.text };
  }

  // 3. frases aprendidas (vistas 2+ vezes): só a partir de 4 letras ou 2 palavras
  const learned = tryList(idx.lists.learned, 4);
  if (learned) return { ...learned, insert: limitWords(learned.insert, 6) };

  // 4. frases prontas do idioma
  const base = tryList(idx.lists.base, 4);
  if (base) return base;

  // 5. próxima palavra pelo contexto (depois de um espaço)
  const low = words.map((w) => w.toLocaleLowerCase());
  if (endsWithSpace && low.length) {
    const ctxs = [low.length >= 2 ? `${low[low.length - 2]} ${low[low.length - 1]}` : '', low[low.length - 1]].filter(Boolean);
    for (const c of ctxs) {
      const nx = model.next[c];
      if (!nx) continue;
      const entries = Object.entries(nx).sort((a, b) => b[1] - a[1]);
      const total = entries.reduce((a, [, v]) => a + v, 0);
      const [w, n] = entries[0];
      if (n >= 3 && n / total >= 0.45 && w.length >= 2) return { insert: model.forms[w] ?? w, replace: 0, source: 'next' };
    }
    return null;
  }

  // 6. completar a palavra (3+ letras), preferindo a que costuma vir depois da anterior
  if (partial.length >= 3) {
    const fp = fold(partial);
    const prev = low.length >= 2 ? model.next[low[low.length - 2]] : undefined;
    let best: [string, number] | null = null;
    if (prev) {
      for (const [w, n] of Object.entries(prev)) {
        if (n >= 2 && w.length >= partial.length + 2 && fold(w).startsWith(fp) && (!best || n > best[1])) best = [w, n];
      }
    }
    if (!best) {
      for (const [w, n] of idx.words) {
        if (n < 3) break;
        if (w.length >= partial.length + 2 && fold(w).startsWith(fp)) { best = [w, n]; break; }
      }
    }
    if (best) {
      const shown = matchCase(partial, model.forms[best[0]] ?? best[0]);
      const c = complete(partial, shown);
      if (c) return { ...c, source: 'word', full: c.replace ? shown : undefined };
    }
  }
  return null;
}

function limitWords(s: string, n: number) {
  const parts = s.split(/(\s+)/);
  let count = 0;
  let out = '';
  for (const p of parts) {
    if (p.trim()) { if (count >= n) break; count++; }
    out += p;
  }
  return out.trimEnd();
}

/** Só a próxima palavra da sugestão (Ctrl/Alt + →). */
export function firstWord(insert: string) {
  const m = insert.match(/^\s*[^\s]+/);
  return m ? m[0] : insert;
}

/** Remove a parte citada de respostas ("Em ... escreveu:", linhas com ">") e assinaturas comuns. */
export function ownText(text: string) {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    if (/^\s*>/.test(line)) continue;
    if (/^(em|on|el) .{4,120}(escreveu|wrote|escribió)\s*:?\s*$/i.test(line.trim())) break;
    if (/^-{2,}\s*(mensagem original|original message|mensaje original|forwarded message|mensagem encaminhada)/i.test(line.trim())) break;
    out.push(line);
  }
  return out.join('\n');
}
