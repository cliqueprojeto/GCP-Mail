import type { Editor, Range } from '@tiptap/core';
import type { SlashItem } from './extensions';
import { useApp } from '../../store/app';
import type { EmailTemplate } from '../../lib/types';
import { locales } from '../../i18n';

/** Ações que precisam de interface (diálogos, IA) são entregues ao Composer. */
export type SlashAction =
  | 'image' | 'attach' | 'button' | 'link' | 'emoji' | 'signature' | 'template' | 'poll' | 'meeting'
  | 'aiContinue' | 'aiWrite' | 'aiSummarize' | 'aiTranslate' | 'aiTone' | 'aiTemplate'
  | 'iconBank' | 'recordAudio' | 'recordVideo' | 'youtube' | 'embed' | 'chart' | 'saveTemplate';

export function buildSlashItems(onAction: (a: SlashAction, editor: Editor) => void): SlashItem[] {
  const chain = (e: Editor, r: Range) => e.chain().focus().deleteRange(r);
  const ui = (id: SlashAction, group: string, icon: string, aliases: string): SlashItem => ({
    id, group, icon, aliases, run: (e, r) => { chain(e, r).run(); onAction(id, e); },
  });
  const callout = (variant: string, icon: string, aliases: string): SlashItem => ({
    id: `callout.${variant}`, group: 'blocks', icon, aliases,
    run: (e, r) => chain(e, r).insertContent({ type: 'callout', attrs: { variant }, content: [{ type: 'paragraph' }] }).run(),
  });
  return [
    { id: 'text', group: 'basic', icon: 'pilcrow', aliases: 'paragrafo paragraph parrafo texto text p', run: (e, r) => chain(e, r).setParagraph().run() },
    { id: 'h1', group: 'basic', icon: 'heading-1', aliases: 'titulo heading title h1 encabezado', run: (e, r) => chain(e, r).setNode('heading', { level: 1 }).run() },
    { id: 'h2', group: 'basic', icon: 'heading-2', aliases: 'titulo heading subtitle h2 subtitulo', run: (e, r) => chain(e, r).setNode('heading', { level: 2 }).run() },
    { id: 'h3', group: 'basic', icon: 'heading-3', aliases: 'titulo heading h3', run: (e, r) => chain(e, r).setNode('heading', { level: 3 }).run() },
    { id: 'bullet', group: 'lists', icon: 'list', aliases: 'lista list bullets marcadores vinetas ul', run: (e, r) => chain(e, r).toggleBulletList().run() },
    { id: 'ordered', group: 'lists', icon: 'list-ordered', aliases: 'numerada numbered ordered ol passos steps pasos', run: (e, r) => chain(e, r).toggleOrderedList().run() },
    { id: 'task', group: 'lists', icon: 'list-checks', aliases: 'checklist tarefas tasks todo tareas caixas', run: (e, r) => chain(e, r).toggleTaskList().run() },
    { id: 'quote', group: 'blocks', icon: 'quote', aliases: 'citacao quote blockquote cita', run: (e, r) => chain(e, r).toggleBlockquote().run() },
    callout('info', 'info', 'destaque callout aviso nota note info informacao destacado'),
    callout('warning', 'triangle-exclamation-point', 'destaque callout atencao warning alerta prazo deadline'),
    callout('success', 'circle-check', 'destaque callout sucesso success ok confirmado exito'),
    callout('idea', 'lightbulb', 'destaque callout ideia idea dica tip sugestao'),
    { id: 'divider', group: 'blocks', icon: 'minus', aliases: 'divisor divider linha line hr separador', run: (e, r) => chain(e, r).setHorizontalRule().run() },
    { id: 'code', group: 'blocks', icon: 'code', aliases: 'codigo code bloco pre monospace', run: (e, r) => chain(e, r).toggleCodeBlock().run() },
    { id: 'table', group: 'blocks', icon: 'table', aliases: 'tabela table grade grid tabla', run: (e, r) => chain(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    {
      id: 'columns', group: 'blocks', icon: 'columns-2', aliases: 'colunas columns lado layout columnas',
      run: (e, r) => chain(e, r).insertContent({ type: 'columns', content: [{ type: 'column', content: [{ type: 'paragraph' }] }, { type: 'column', content: [{ type: 'paragraph' }] }] }).run(),
    },
    ui('image', 'media', 'image', 'imagem image foto photo picture imagen'),
    ui('attach', 'media', 'paperclip', 'anexo anexar attach file arquivo adjuntar archivo pdf'),
    ui('button', 'interactive', 'mouse-pointer-click', 'botao button cta chamada acao boton'),
    ui('poll', 'interactive', 'chart-bar-big', 'enquete pesquisa poll survey votacao encuesta questionario'),
    ui('meeting', 'interactive', 'calendar-plus', 'reuniao meeting agenda evento calendario reunion convite invite'),
    ui('link', 'insert', 'link', 'link url endereco enlace'),
    ui('iconBank', 'insert', 'shapes', 'emoji emoticon carinha icone icon icono simbolo banco tons pele skin'),
    ui('recordAudio', 'media2', 'mic', 'gravar audio record voz voice microfone microphone grabar mensagem'),
    ui('recordVideo', 'media2', 'video', 'gravar video record camera webcam grabar camara'),
    ui('youtube', 'media2', 'square-play', 'youtube video play assistir'),
    ui('embed', 'media2', 'plug', 'incorporar embed forms typeform calendly figma loom vimeo spotify codigo code iframe'),
    ui('chart', 'blocks', 'chart-column', 'grafico chart barras pizza linha bi dados data tabela'),
    ui('saveTemplate', 'insert', 'bookmark-plus', 'salvar modelo save template plantilla guardar'),
    {
      id: 'date', group: 'insert', icon: 'calendar-clock', aliases: 'data hora date time hoje today fecha',
      run: (e, r) => {
        const loc = locales[useApp.getState().lang];
        chain(e, r).insertContent(new Date().toLocaleString(loc, { dateStyle: 'long', timeStyle: 'short' })).run();
      },
    },
    { id: 'mention', group: 'insert', icon: 'at-sign', aliases: 'mencionar mention contato contact arroba mencion', run: (e, r) => chain(e, r).insertContent('@').run() },
    { id: 'varName', group: 'insert', icon: 'braces', aliases: 'variavel variable nome name personalizar merge', run: (e, r) => chain(e, r).insertContent('{{nome}}').run() },
    { id: 'varEmail', group: 'insert', icon: 'braces', aliases: 'variavel variable email personalizar merge correo', run: (e, r) => chain(e, r).insertContent('{{email}}').run() },
    ui('signature', 'insert', 'signature', 'assinatura signature firma'),
    ui('template', 'insert', 'layout-template', 'modelo template plantilla layout'),
    ui('aiContinue', 'ai', 'bot', 'ia ai continuar continue escrever write seguir'),
    ui('aiWrite', 'ai', 'wand', 'ia ai escrever write gerar generate redactar prompt'),
    ui('aiSummarize', 'ai', 'list-collapse', 'ia ai resumir summarize resumen'),
    ui('aiTranslate', 'ai', 'languages', 'ia ai traduzir translate traducir idioma'),
    ui('aiTone', 'ai', 'mic-vocal', 'ia ai tom tone formal amigavel tono'),
    ui('aiTemplate', 'ai', 'layout-dashboard', 'ia ai modelo template gerar generate plantilla'),
  ];
}

export function templateSlashItems(templates: EmailTemplate[], insert: (editor: Editor, tpl: EmailTemplate, range: Range) => void): SlashItem[] {
  return templates.map((tpl) => ({
    id: `template:${tpl.id}`,
    group: 'savedTemplates',
    icon: tpl.icon || (tpl.kind === 'campaign' ? 'layout-template' : 'mail'),
    aliases: 'modelo template plantilla',
    label: tpl.name,
    description: tpl.description,
    run: (editor, range) => insert(editor, tpl, range),
  }));
}

/** "Minhas frases" no menu "/" (insere a frase inteira; atalhos aparecem como descrição). */
export function phraseSlashItems(phrases: { id: string; text: string; trigger?: string }[], insert: (editor: Editor, text: string, id: string, range: Range) => void): SlashItem[] {
  return phrases.map((p) => ({
    id: `phrase:${p.id}`,
    group: 'myPhrases',
    icon: 'quote',
    aliases: `frase phrase atalho shortcut ${p.trigger ?? ''} ${p.text.slice(0, 80)}`,
    label: p.text.length > 60 ? `${p.text.slice(0, 60).replace(/\n/g, ' ')}…` : p.text.replace(/\n/g, ' '),
    description: p.trigger ? `${p.trigger} + Tab` : undefined,
    run: (editor, range) => insert(editor, p.text, p.id, range),
  }));
}

export const SLASH_GROUPS = ['savedTemplates', 'myPhrases', 'basic', 'lists', 'blocks', 'media', 'media2', 'interactive', 'insert', 'ai'];
