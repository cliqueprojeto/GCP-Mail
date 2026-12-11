import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { firstWord, type Suggestion } from '../../lib/writing/model';
import { acceptedSuggestion, suggestFor } from '../../lib/writing/store';

type Language = 'pt' | 'en' | 'es';

interface WsState {
  s: Suggestion | null;
  before: string;
  /** dispensada com Esc: some até o texto mudar */
  dismissed: string | null;
}

const key = new PluginKey<WsState>('writingSuggestions');

/** Texto do parágrafo antes do cursor, ou null quando não cabe sugestão (seleção, link, meio de palavra…). */
function textBefore(state: EditorState): string | null {
  const { empty, $from } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  for (let depth = $from.depth - 1; depth > 0; depth--) {
    const n = $from.node(depth).type.name;
    if (!['blockquote', 'callout', 'listItem', 'taskItem', 'bulletList', 'orderedList', 'taskList', 'column', 'columns', 'tableCell', 'tableHeader', 'tableRow', 'table'].includes(n)) return null;
  }
  // só no fim do parágrafo ou antes de espaço/pontuação
  const after = $from.parent.textBetween($from.parentOffset, Math.min($from.parent.content.size, $from.parentOffset + 1), '', ' ');
  if (after && /[\p{L}\p{N}]/u.test(after)) return null;
  if (state.storedMarks?.some((m) => m.type.name === 'link') || $from.marks().some((m) => m.type.name === 'link')) return null;
  const start = Math.max(0, $from.parentOffset - 240);
  return $from.parent.textBetween(start, $from.parentOffset, '\n', ' ');
}

function compute(state: EditorState, prev?: WsState): WsState {
  const before = textBefore(state);
  if (before === null || !before.trim()) return { s: null, before: '', dismissed: null };
  const dismissed = prev?.dismissed && prev.dismissed === before ? prev.dismissed : null;
  if (dismissed) return { s: null, before, dismissed };
  return { s: suggestFor(before), before, dismissed: null };
}

function accept(view: EditorView, s: Suggestion, before: string, oneWord = false) {
  const { from } = view.state.selection;
  const text = oneWord && !s.replace ? firstWord(s.insert) : s.insert;
  const parts = text.split('\n');
  let tr = view.state.tr;
  if (s.replace) tr = tr.delete(from - s.replace, from);
  // quebra de linha dentro da frase salva vira um novo parágrafo (ex.: assinatura em duas linhas)
  tr = tr.insertText(parts[0]);
  for (const line of parts.slice(1)) {
    tr = tr.split(tr.selection.from);
    if (line) tr = tr.insertText(line);
  }
  view.dispatch(tr.scrollIntoView());
  if (!oneWord || s.replace) acceptedSuggestion(s, before);
}

export const WritingSuggestions = Extension.create<{ language: () => Language }>({
  name: 'writingSuggestions',
  addOptions() { return { language: () => 'pt' }; },
  addProseMirrorPlugins() {
    return [new Plugin<WsState>({
      key,
      state: {
        init: (_, state) => compute(state),
        // recalcula só quando o texto ou o cursor mudam (não a cada foco, rolagem etc.)
        apply: (tr: Transaction, value: WsState, _old, state) => {
          const meta = tr.getMeta(key) as 'dismiss' | 'refresh' | undefined;
          if (meta === 'dismiss') return { s: null, before: value.before, dismissed: value.before };
          if (!tr.docChanged && !tr.selectionSet && meta !== 'refresh') return value;
          return compute(state, value);
        },
      },
      props: {
        decorations(state) {
          const v = key.getState(state);
          if (!v?.s) return null;
          const s = v.s;
          const pos = state.selection.from;
          return DecorationSet.create(state.doc, [
            Decoration.widget(pos, (view) => {
              const hint = document.createElement('span');
              hint.className = `cmp-writing-suggestion is-${s.source}`;
              hint.setAttribute('aria-hidden', 'true');
              hint.contentEditable = 'false';
              const shown = s.replace ? ` → ${s.full ?? s.insert}` : s.insert;
              hint.textContent = shown.length > 140 ? `${shown.slice(0, 140)}…` : shown.replace(/\n/g, ' ⏎ ');
              const k = document.createElement('kbd');
              k.className = 'cmp-ws-key';
              k.textContent = 'Tab';
              hint.append(k);
              hint.addEventListener('pointerdown', (event) => {
                if (view.composing) return;
                event.preventDefault();
                const cur = key.getState(view.state);
                if (cur?.s) accept(view, cur.s, cur.before);
                view.focus();
              });
              return hint;
            }, { key: `${s.source}:${s.insert}`, side: 1, ignoreSelection: true }),
          ]);
        },
        handleKeyDown(view, event) {
          if (event.isComposing || view.composing) return false;
          const v = key.getState(view.state);
          if (!v?.s) return false;
          if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
            accept(view, v.s, v.before);
            return true;
          }
          if (event.key === 'ArrowRight' && (event.ctrlKey || event.altKey) && !event.shiftKey && !v.s.replace) {
            accept(view, v.s, v.before, true);
            return true;
          }
          if (event.key === 'Escape') {
            view.dispatch(view.state.tr.setMeta(key, 'dismiss'));
            return true;
          }
          return false;
        },
      },
    })];
  },
});

/** Pede para recalcular (ex.: depois de salvar uma frase nova). */
export function refreshWritingSuggestion(view: EditorView) {
  view.dispatch(view.state.tr.setMeta(key, 'refresh'));
}

/** Só o que o usuário escreveu neste e-mail (sem citação da mensagem anterior nem assinatura). */
export function ownEditorText(editor: { state: EditorState }): string {
  const lines: string[] = [];
  editor.state.doc.descendants((node) => {
    if (['quoted', 'signature', 'signatureBlock', 'rawHtml', 'poll', 'meeting'].includes(node.type.name)) return false;
    if (node.isTextblock) { lines.push(node.textContent); return false; }
    return true;
  });
  return lines.join('\n');
}
