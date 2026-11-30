// Extensões do TipTap: blocos de e-mail (destaque, colunas, botão, enquete, reunião,
// assinatura, citação, HTML bruto) e os menus de sugestão "/" e "@".
import { Extension, Node, mergeAttributes, type Editor, type Range } from '@tiptap/core';
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import { PluginKey } from '@tiptap/pm/state';
import { useApp } from '../../store/app';
import { translate } from '../../i18n';
import { dec, enc, meetingHtml, pollHtml, sanitize, buttonHtml, CALLOUTS, mediaHtml, youtubeHtml, embedHtml, type YouTubeData } from '../../lib/emailHtml';
import Image from '@tiptap/extension-image';
import { TableCell, TableHeader } from '@tiptap/extension-table';

const tr = (k: string, v?: Record<string, string | number>) => translate(useApp.getState().lang, k, v);

// ---------------------------------------------------------------- blocos editáveis
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return { variant: { default: 'info', parseHTML: (el) => el.getAttribute('data-callout') || 'info', renderHTML: (a) => ({ 'data-callout': a.variant }) } };
  },
  parseHTML() { return [{ tag: 'div[data-callout]' }]; },
  renderHTML({ HTMLAttributes, node }) {
    return ['div', mergeAttributes(HTMLAttributes, { class: `ed-callout ed-callout-${node.attrs.variant}`, 'data-icon': CALLOUTS[node.attrs.variant]?.icon ?? 'ℹ️' }), 0];
  },
});

export const Column = Node.create({
  name: 'column',
  content: 'block+',
  isolating: true,
  parseHTML() { return [{ tag: 'div[data-column]' }]; },
  renderHTML({ HTMLAttributes }) { return ['div', mergeAttributes(HTMLAttributes, { 'data-column': '', class: 'ed-column' }), 0]; },
});

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column column',
  isolating: true,
  parseHTML() { return [{ tag: 'div[data-columns]' }]; },
  renderHTML({ HTMLAttributes }) { return ['div', mergeAttributes(HTMLAttributes, { 'data-columns': '', class: 'ed-columns' }), 0]; },
});

// ---------------------------------------------------------------- blocos atômicos
type AttrSpec = Record<string, string>; // nome do atributo → atributo data- no HTML

function shadowPaper(host: HTMLElement, html: string, transparent = false) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>:host{display:block}.paper{background:${transparent ? 'transparent' : '#fff'};color:#1f1f24;border-radius:10px;padding:6px 10px;font:14px/1.5 -apple-system,'Segoe UI',Roboto,Inter,sans-serif;overflow:auto;max-width:100%}.paper img{max-width:100%;height:auto}.paper a{color:#4b2fd6}</style><div class="paper">${html}</div>`;
}

function removeButton(editor: Editor, getPos: () => number | undefined, label: string) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ed-block-remove';
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const node = editor.state.doc.nodeAt(pos);
    if (node) editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run();
  });
  return btn;
}

function atom(name: string, attrs: AttrSpec, marker: string, render: (dom: HTMLElement, a: Record<string, string>, editor: Editor, getPos: () => number | undefined) => void, cls: string, selectable = true) {
  return Node.create({
    name,
    group: 'block',
    atom: true,
    selectable,
    draggable: true,
    addAttributes() {
      const out: Record<string, unknown> = {};
      for (const [key, dataAttr] of Object.entries(attrs)) {
        out[key] = {
          default: '',
          parseHTML: (el: HTMLElement) => dec(el.getAttribute(dataAttr)),
          renderHTML: (a: Record<string, string>) => ({ [dataAttr]: key === 'kind' || key === 'color' || key === 'placement' || key === 'logoWidth' || key === 'accountId' || key === 'logo' ? a[key] : enc(a[key] ?? '') }),
        };
      }
      return out;
    },
    parseHTML() { return [{ tag: `div[${marker}]` }]; },
    renderHTML({ HTMLAttributes }) { return ['div', mergeAttributes({ [marker]: HTMLAttributes[marker] ?? '' }, HTMLAttributes)]; },
    addNodeView() {
      return ({ node, editor, getPos }) => {
        const dom = document.createElement('div');
        dom.className = `ed-atom ${cls}`;
        dom.contentEditable = 'false';
        const paint = (a: Record<string, string>) => { dom.replaceChildren(); render(dom, a, editor, getPos as () => number | undefined); };
        paint(node.attrs as Record<string, string>);
        return {
          dom,
          ignoreMutation: () => true,
          stopEvent: (e) => !!(e.target as HTMLElement)?.closest?.('button'),
          update: (n) => { if (n.type.name !== name) return false; paint(n.attrs as Record<string, string>); return true; },
        };
      };
    },
  });
}

export const EmailButton = atom('emailButton', { label: 'data-label', url: 'data-url', color: 'data-color' }, 'data-email-button', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  shadowPaper(host, buttonHtml(a.label || 'Link', a.url || '#', a.color || '#5e3feb'), true);
  dom.append(host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-button');

export const Poll = atom('poll', { data: 'data-poll' }, 'data-poll-block', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  try { shadowPaper(host, pollHtml(JSON.parse(a.data))); } catch { host.textContent = '—'; }
  dom.append(host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-paper');

export const Meeting = atom('meeting', { data: 'data-meeting' }, 'data-meeting-block', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  try { shadowPaper(host, meetingHtml(JSON.parse(a.data))); } catch { host.textContent = '—'; }
  dom.append(host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-paper');

export const RawHtml = atom('rawHtml', { html: 'data-raw-html', design: 'data-raw-design', templateName: 'data-raw-template-name' }, 'data-raw-block', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  const styles = (a.html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? []).join('');
  const body = a.html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? a.html;
  shadowPaper(host, safeCss(styles) + sanitize(body));
  const bar = document.createElement('div');
  bar.className = 'ed-raw-bar';
  const label = document.createElement('span');
  label.textContent = tr('editor.htmlMode');
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'ed-raw-edit';
  edit.textContent = tr('editor.editAsText');
  edit.addEventListener('mousedown', (e) => e.preventDefault());
  edit.addEventListener('click', () => {
    const pos = getPos();
    if (typeof pos !== 'number') return;
    const node = editor.state.doc.nodeAt(pos);
    if (node) editor.chain().focus().insertContentAt({ from: pos, to: pos + node.nodeSize }, sanitize(body)).run();
  });
  bar.append(label);
  if (a.design) {
    const design = document.createElement('button');
    design.type = 'button';
    design.className = 'ed-raw-edit';
    design.textContent = tr('tpl.editDesign');
    design.addEventListener('mousedown', (event) => event.preventDefault());
    design.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('gcp-edit-template-design', { detail: { editor, getPos, design: a.design, name: a.templateName } }));
    });
    bar.append(design);
  }
  bar.append(edit);
  dom.append(bar, host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-paper ed-raw');

/** CSS de modelos próprios: mantém só blocos <style>, sem @import nem expressões perigosas. */
export function safeCss(styles: string): string {
  return styles.replace(/@import[^;]*;/gi, '').replace(/expression\s*\(/gi, '(').replace(/javascript:/gi, '').replace(/<\/?(?!style)[a-z][^>]*>/gi, '');
}

/**
 * Assinatura editável: entra no e-mail exatamente como foi salva (logo, linhas em branco, alinhamento e cores)
 * e o usuário pode escrever nos espaços entre a logo e o texto para personalizar cada mensagem.
 */
export const SignatureBlock = Node.create({
  name: 'signatureBlock',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      accountId: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-account') || '', renderHTML: (a: Record<string, string>) => (a.accountId ? { 'data-account': a.accountId } : {}) },
      headerLogo: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-header-logo') || '', renderHTML: (a: Record<string, string>) => (a.headerLogo ? { 'data-header-logo': a.headerLogo } : {}) },
      logoWidth: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-logo-width') || '', renderHTML: (a: Record<string, string>) => (a.logoWidth ? { 'data-logo-width': a.logoWidth } : {}) },
    };
  },
  parseHTML() { return [{ tag: 'div[data-sig-block]' }]; },
  renderHTML({ HTMLAttributes }) { return ['div', mergeAttributes(HTMLAttributes, { 'data-sig-block': '', class: 'ed-sig-block' }), 0]; },
});

export const SignatureNode = atom('signature', { html: 'data-html', logo: 'data-logo', logoWidth: 'data-logo-width', placement: 'data-placement', accountId: 'data-account' }, 'data-signature', (dom, a, editor, getPos) => {
  const body = document.createElement('div');
  body.className = 'ed-signature-body';
  // no editor a assinatura herda as cores do tema (cores fixas são removidas só na exibição)
  body.innerHTML = sanitize(a.html).replace(/(^|;|")\s*(background-)?color\s*:[^;"]*/gi, '$1');
  if (a.logo) {
    const img = document.createElement('img');
    img.src = a.logo;
    img.style.width = `${Number(a.logoWidth) || 144}px`;
    img.className = 'ed-signature-logo';
    if (a.placement === 'header') {
      const note = document.createElement('div');
      note.className = 'ed-signature-note';
      note.textContent = tr('editor.sigLogoHeader');
      img.classList.add('is-header');
      dom.append(note, img, body);
    } else dom.append(body, img);
  } else dom.append(body);
  dom.append(removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-signature', false);

export const Quoted = atom('quoted', { kind: 'data-quoted', header: 'data-header', html: 'data-html' }, 'data-quoted', (dom, a, editor, getPos) => {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'ed-quote-toggle';
  const label = () => (host.hidden ? tr('editor.showOriginal') : tr('editor.hideOriginal'));
  const host = document.createElement('div');
  host.hidden = true;
  const head = document.createElement('div');
  head.className = 'ed-quote-head';
  head.textContent = a.header;
  shadowPaper(host, sanitize(a.html));
  toggle.innerHTML = '<span>•••</span>';
  const txt = document.createElement('span');
  txt.textContent = label();
  toggle.append(txt);
  toggle.addEventListener('mousedown', (e) => e.preventDefault());
  toggle.addEventListener('click', () => { host.hidden = !host.hidden; txt.textContent = label(); });
  dom.append(toggle, head, host, removeButton(editor, getPos, tr('editor.removeQuote')));
}, 'ed-quote', false);


// ---------------------------------------------------------------- menus de sugestão
export interface MenuState<T> {
  open: boolean;
  kind: 'slash' | 'mention';
  items: T[];
  selected: number;
  rect: DOMRect | null;
  command: ((item: T) => void) | null;
}

type Listener = () => void;
function createMenuStore<T>(kind: 'slash' | 'mention') {
  let state: MenuState<T> = { open: false, kind, items: [], selected: 0, rect: null, command: null };
  const listeners = new Set<Listener>();
  const emit = () => listeners.forEach((l) => l());
  return {
    get: () => state,
    subscribe: (l: Listener) => { listeners.add(l); return () => listeners.delete(l); },
    set: (p: Partial<MenuState<T>>) => { state = { ...state, ...p }; emit(); },
    keydown(event: KeyboardEvent): boolean {
      if (!state.open) return false;
      const n = state.items.length;
      if (event.key === 'ArrowDown') { state = { ...state, selected: n ? (state.selected + 1) % n : 0 }; emit(); return true; }
      if (event.key === 'ArrowUp') { state = { ...state, selected: n ? (state.selected - 1 + n) % n : 0 }; emit(); return true; }
      if (event.key === 'Enter' || event.key === 'Tab') {
        const it = state.items[state.selected];
        if (it && state.command) { state.command(it); return true; }
        return n === 0 ? false : true;
      }
      if (event.key === 'Escape') { state = { ...state, open: false }; emit(); return true; }
      return false;
    },
  };
}

export interface SlashItem {
  id: string;
  group: string;
  icon: string; // nome lucide
  aliases: string;
  label?: string;
  description?: string;
  run: (editor: Editor, range: Range) => void;
}

export interface MentionItem { name: string; email: string }

export const slashStore = createMenuStore<SlashItem>('slash');
export const mentionStore = createMenuStore<MentionItem>('mention');

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

let slashSource: () => SlashItem[] = () => [];
let mentionSource: () => MentionItem[] = () => [];
export function setSlashSource(fn: () => SlashItem[]) { slashSource = fn; }
export function setMentionSource(fn: () => MentionItem[]) { mentionSource = fn; }

export function filterSlash(query: string): SlashItem[] {
  const q = norm(query.trim());
  const all = slashSource();
  if (!q) return all;
  const matches = all.filter((it) => norm(`${it.label ?? tr(`slash.${it.id}`)} ${it.description ?? tr(`slash.${it.id}.d`)} ${it.aliases}`).includes(q));
  const exact = matches.findIndex((it) => it.label && norm(it.label.trim()) === q);
  if (exact > 0) matches.unshift(...matches.splice(exact, 1));
  return matches;
}

function renderer<T>(store: ReturnType<typeof createMenuStore<T>>) {
  return () => ({
    onStart: (props: SuggestionProps<T>) => {
      store.set({ open: true, items: props.items, selected: 0, rect: props.clientRect?.() ?? null, command: (it: T) => props.command(it as never) });
    },
    onUpdate: (props: SuggestionProps<T>) => {
      store.set({ open: true, items: props.items, selected: Math.min(store.get().selected, Math.max(0, props.items.length - 1)), rect: props.clientRect?.() ?? null, command: (it: T) => props.command(it as never) });
    },
    onKeyDown: (props: SuggestionKeyDownProps) => store.keydown(props.event),
    onExit: () => store.set({ open: false, items: [], command: null }),
  });
}

export const SlashCommand = Extension.create({
  name: 'slashCommand',
  addProseMirrorPlugins() {
    return [Suggestion<SlashItem>({
      editor: this.editor,
      char: '/',
      pluginKey: new PluginKey('slash'),
      allowSpaces: true,
      items: ({ query }) => filterSlash(query),
      command: ({ editor, range, props }) => { (props as unknown as SlashItem).run(editor, range); },
      render: renderer<SlashItem>(slashStore),
    })];
  },
});

let onMention: (m: MentionItem) => void = () => {};
export function setMentionHandler(fn: (m: MentionItem) => void) { onMention = fn; }

export const MentionCommand = Extension.create({
  name: 'mentionCommand',
  addProseMirrorPlugins() {
    return [Suggestion<MentionItem>({
      editor: this.editor,
      char: '@',
      pluginKey: new PluginKey('mention'),
      allowSpaces: true,
      items: ({ query }) => {
        const q = norm(query);
        return mentionSource().filter((c) => norm(`${c.name} ${c.email}`).includes(q)).slice(0, 8);
      },
      command: ({ editor, range, props }) => {
        const m = props as unknown as MentionItem;
        editor.chain().focus().deleteRange(range).insertContent([
          { type: 'text', text: `@${m.name || m.email}`, marks: [{ type: 'link', attrs: { href: `mailto:${m.email}` } }] },
          { type: 'text', text: ' ' },
        ]).run();
        onMention(m);
      },
      render: renderer<MentionItem>(mentionStore),
    })];
  },
});

// ---------------------------------------------------------------- mídia, YouTube e incorporações
export const MediaCard = atom('mediaCard', { data: 'data-media' }, 'data-media-block', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  try { shadowPaper(host, mediaHtml(JSON.parse(a.data))); } catch { host.textContent = '—'; }
  dom.append(host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-paper');

export const YouTubeCard = atom('youtube', { data: 'data-youtube' }, 'data-youtube-block', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  try {
    const y = JSON.parse(a.data) as YouTubeData;
    // no editor mostra a miniatura remota com o botão de play desenhado por cima
    shadowPaper(host, youtubeHtml({ ...y, poster: y.poster || `https://img.youtube.com/vi/${y.id}/hqdefault.jpg` }).replace('<img ', '<img data-yt '));
    const root = host.shadowRoot;
    if (root && !y.poster) {
      const st = document.createElement('style');
      st.textContent = 'a{position:relative;display:inline-block}a:has(img[data-yt])::after{content:"▶";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:68px;height:48px;border-radius:14px;background:#e00000;color:#fff;font:700 22px/48px sans-serif;text-align:center}';
      root.appendChild(st);
    }
  } catch { host.textContent = '—'; }
  dom.append(host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-paper');

export const EmbedCard = atom('embed', { data: 'data-embed' }, 'data-embed-block', (dom, a, editor, getPos) => {
  const host = document.createElement('div');
  try { shadowPaper(host, embedHtml(JSON.parse(a.data))); } catch { host.textContent = '—'; }
  dom.append(host, removeButton(editor, getPos, tr('editor.removeBlock')));
}, 'ed-atom-paper');

// ---------------------------------------------------------------- imagem com tamanho, alinhamento e link
export const EmailImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el: HTMLElement) => { const w = el.getAttribute('width') || el.style.width; const n = parseInt(String(w ?? ''), 10); return Number.isFinite(n) && n > 0 ? n : null; },
        renderHTML: () => ({}),
      },
      align: { default: 'left', parseHTML: (el: HTMLElement) => el.getAttribute('data-align') || 'left', renderHTML: () => ({}) },
      href: { default: '', parseHTML: (el: HTMLElement) => el.getAttribute('data-href') || '', renderHTML: () => ({}) },
    };
  },
  renderHTML({ HTMLAttributes, node }) {
    const w = node.attrs.width as number | null;
    const align = (node.attrs.align as string) || 'left';
    const margin = align === 'center' ? '0 auto 12px' : align === 'right' ? '0 0 12px auto' : '0 0 12px';
    const style = `display:block;${w ? `width:${w}px;` : ''}max-width:100%;height:auto;border:0;margin:${margin}`;
    return ['img', mergeAttributes(HTMLAttributes, {
      ...(w ? { width: String(w) } : {}),
      style,
      'data-align': align,
      ...(node.attrs.href ? { 'data-href': node.attrs.href } : {}),
    })];
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      let cur = node;
      const dom = document.createElement('div');
      dom.className = 'ed-img';
      const img = document.createElement('img');
      const paint = () => {
        img.src = cur.attrs.src;
        img.alt = cur.attrs.alt ?? '';
        img.style.width = cur.attrs.width ? `${cur.attrs.width}px` : '';
        dom.dataset.align = cur.attrs.align || 'left';
        dom.classList.toggle('has-link', !!cur.attrs.href);
      };
      paint();
      dom.append(img);
      for (const corner of ['nw', 'ne', 'sw', 'se']) {
        const h = document.createElement('span');
        h.className = `ed-img-handle ${corner}`;
        h.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startW = img.getBoundingClientRect().width;
          const max = (dom.parentElement?.clientWidth ?? 900) - 4;
          const sign = corner.includes('w') ? -1 : 1;
          let w = startW;
          const move = (ev: PointerEvent) => { w = Math.round(Math.max(32, Math.min(max, startW + sign * (ev.clientX - startX)))); img.style.width = `${w}px`; label.textContent = `${w}px`; };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            dom.classList.remove('is-resizing');
            const pos = (getPos as () => number | undefined)();
            if (typeof pos === 'number') editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...cur.attrs, width: w }));
          };
          dom.classList.add('is-resizing');
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
        });
        dom.append(h);
      }
      const label = document.createElement('span');
      label.className = 'ed-img-size';
      dom.append(label);
      return {
        dom,
        update: (n) => { if (n.type.name !== cur.type.name) return false; cur = n; paint(); label.textContent = cur.attrs.width ? `${cur.attrs.width}px` : `${Math.round(img.naturalWidth || img.getBoundingClientRect().width)}px`; return true; },
        selectNode: () => { dom.classList.add('is-selected'); label.textContent = cur.attrs.width ? `${cur.attrs.width}px` : `${Math.round(img.getBoundingClientRect().width)}px`; },
        deselectNode: () => dom.classList.remove('is-selected'),
      };
    };
  },
});

// ---------------------------------------------------------------- células com cor de fundo, cor do texto e alinhamento
const cellAttrs = {
  backgroundColor: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.backgroundColor || el.getAttribute('bgcolor') || null,
    renderHTML: (a: Record<string, unknown>) => (a.backgroundColor ? { style: `background-color:${a.backgroundColor}` } : {}),
  },
  textColor: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.color || null,
    renderHTML: (a: Record<string, unknown>) => (a.textColor ? { style: `color:${a.textColor}` } : {}),
  },
  cellAlign: {
    default: null,
    parseHTML: (el: HTMLElement) => el.style.textAlign || null,
    renderHTML: (a: Record<string, unknown>) => (a.cellAlign ? { style: `text-align:${a.cellAlign}` } : {}),
  },
};
export const StyledCell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cellAttrs }; } });
export const StyledHeader = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cellAttrs }; } });
