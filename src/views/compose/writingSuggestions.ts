import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { EditorState } from '@tiptap/pm/state';

type Language = 'pt' | 'en' | 'es';

const phrases: Record<Language, string[]> = {
  pt: ['fico à disposição', 'obrigado pelo retorno', 'obrigada pelo retorno', 'agradeço a atenção', 'espero que esteja bem', 'aguardo seu retorno', 'segue em anexo', 'bom dia', 'boa tarde', 'boa noite', 'até breve'],
  en: ['thank you for your time', 'thanks for getting back to me', 'please let me know', 'i hope you are doing well', 'i look forward to hearing from you', 'please find attached', 'best regards', 'good morning', 'good afternoon'],
  es: ['quedo a su disposición', 'gracias por su respuesta', 'muchas gracias', 'espero que se encuentre bien', 'quedo a la espera de su respuesta', 'adjunto el documento', 'saludos cordiales', 'buenos días', 'buenas tardes'],
};

export function writingCompletion(text: string, lang: Language): string {
  const fragment = text.split(/[.!?;\n]/).at(-1)?.trimStart().toLocaleLowerCase(lang) ?? '';
  if (fragment.length < 4 || !/^[\p{L} ]+$/u.test(fragment)) return '';
  const matches = phrases[lang].filter((phrase) => phrase.startsWith(fragment));
  return matches.length === 1 ? matches[0].slice(fragment.length) : '';
}

function completionAtCursor(state: EditorState, language: Language): string {
  const { empty, $from } = state.selection;
  if (!empty || $from.parent.type.name !== 'paragraph' || $from.parentOffset !== $from.parent.content.size) return '';
  for (let depth = $from.depth - 1; depth > 0; depth--) {
    if (!['blockquote', 'callout'].includes($from.node(depth).type.name)) return '';
  }
  if ($from.parentOffset > 96 || state.storedMarks?.some((mark) => mark.type.name === 'link') || $from.marks().some((mark) => mark.type.name === 'link')) return '';
  return writingCompletion($from.parent.textContent, language);
}

export const WritingSuggestions = Extension.create<{ language: () => Language }>({
  name: 'writingSuggestions',
  addOptions() { return { language: () => 'pt' }; },
  addProseMirrorPlugins() {
    const language = this.options.language;
    return [new Plugin({
      props: {
        decorations(state) {
          const suffix = completionAtCursor(state, language());
          if (!suffix) return null;
          return DecorationSet.create(state.doc, [
            Decoration.widget(state.selection.from, (view) => {
              const hint = document.createElement('span');
              hint.className = 'cmp-writing-suggestion';
              hint.setAttribute('aria-hidden', 'true');
              hint.contentEditable = 'false';
              hint.textContent = suffix;
              hint.addEventListener('pointerdown', (event) => {
                if (event.pointerType !== 'touch' || view.composing || completionAtCursor(view.state, language()) !== suffix) return;
                event.preventDefault();
                view.dispatch(view.state.tr.insertText(suffix).scrollIntoView());
                view.focus();
              });
              return hint;
            }, { key: suffix, side: 1 }),
          ]);
        },
        handleKeyDown(view, event) {
          if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing || view.composing) return false;
          const suffix = completionAtCursor(view.state, language());
          if (!suffix) return false;
          view.dispatch(view.state.tr.insertText(suffix).scrollIntoView());
          return true;
        },
      },
    })];
  },
});
