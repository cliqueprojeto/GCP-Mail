import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { redoDepth, undoDepth } from '@tiptap/pm/history';
import { BubbleMenu } from '@tiptap/react/menus';
import {
  AlignJustify, SeparatorHorizontal, Table2, AlignCenter, AlignLeft, AlignRight, Bold, Ellipsis, Highlighter, Image as ImageIcon, Italic, LayoutTemplate, Link as LinkIcon, List, ListChecks,
  ListOrdered, Paperclip, Palette, Quote, Redo2, RemoveFormatting, Signature, Slash, Bot, Strikethrough, Underline as UnderlineIcon, Undo2, Mic, Video, SquarePlay, Plug, ChartColumn, BookmarkPlus, Shapes } from 'lucide-react';
import '../../i18n/writing';
import { useT } from '../../i18n';
import '../../i18n/assistant';
import { Menu, type MenuItem } from '../../ui';
import { FaceSlightlySmiling } from 'lucide-react';
import { FontFamilyPicker, FontSizePicker } from './FontPicker';

export const TEXT_COLORS = ['#e03131', '#f76707', '#2f9e44', '#1c7ed6', '#7950f2', '#d6336c', '#0c8599'];

export const AI_ACTIONS = [
  'rewrite', 'fix', 'shorten', 'expand', 'simplify', 'summarize',
  'tone:formal', 'tone:friendly', 'tone:persuasive', 'tone:neutral',
  'translate:pt', 'translate:en', 'translate:es',
];
export const aiActionLabelKey = (a: string) => (a.startsWith('tone:') ? `ai.tone.${a.slice(5)}` : a.startsWith('translate:') ? `ai.translate.${a.slice(10)}` : `ai.${a}`);

export type ToolAction = 'link' | 'image' | 'attach' | 'emoji' | 'signature' | 'template' | 'slash' | 'divider' | 'table'
  | 'iconBank' | 'recordAudio' | 'recordVideo' | 'youtube' | 'embed' | 'chart' | 'saveTemplate';

function Btn({ active, label, onClick, children, className = '' }: { active?: boolean; label: string; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" className={`tb-btn ${active ? 'is-active' : ''} ${className}`} title={label} aria-label={label} aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>
  );
}

function ColorMenu({ editor, kind }: { editor: Editor; kind: 'color' | 'highlight' }) {
  const t = useT();
  const items: MenuItem[] = [
    ...TEXT_COLORS.map((c) => ({
      label: c,
      icon: <span className="color-dot" style={{ background: c }} />,
      onClick: () => (kind === 'color' ? editor.chain().focus().setColor(c).run() : editor.chain().focus().toggleHighlight({ color: '#fff1a8' }).run()),
    })),
    { divider: true, label: '' },
    { label: t('editor.removeColor'), icon: <RemoveFormatting size={15} />, onClick: () => (kind === 'color' ? editor.chain().focus().unsetColor().run() : editor.chain().focus().unsetHighlight().run()) },
  ];
  if (kind === 'highlight') {
    return <Btn label={t('editor.tb.highlight')} active={editor.isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight({ color: '#fff1a8' }).run()}><Highlighter size={16} /></Btn>;
  }
  return (
    <Menu width={170} items={items} trigger={(open) => (
      <Btn label={t('editor.tb.color')} onClick={open}><Palette size={16} /></Btn>
    )} />
  );
}

export function Toolbar({ editor, onTool, onAi, variant = 'full' }: { editor: Editor; onTool: (a: ToolAction) => void; onAi?: (action: string) => void; variant?: 'full' | 'signature' }) {
  const sig = variant === 'signature';
  const t = useT();
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'),
      link: e.isActive('link'), bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), task: e.isActive('taskList'),
      quote: e.isActive('blockquote'), left: e.isActive({ textAlign: 'left' }), center: e.isActive({ textAlign: 'center' }), right: e.isActive({ textAlign: 'right' }), justify: e.isActive({ textAlign: 'justify' }),
      // undoDepth/redoDepth custam quase nada; e.can() simulava o comando a cada tecla
      canUndo: undoDepth(e.state) > 0, canRedo: redoDepth(e.state) > 0,
    }),
  });
  const c = () => editor.chain().focus();
  const aiItems: MenuItem[] = [
    { label: t('ax.workspace'), icon: <Bot size={15} />, onClick: () => onAi?.('workspace') },
    { label: '', divider: true },
    ...AI_ACTIONS.map((a) => ({ label: t(aiActionLabelKey(a)), icon: <Bot size={15} />, onClick: () => onAi?.(a) })),
  ];
  const moreItems: MenuItem[] = [
    { label: t('editor.tb.strike'), icon: <Strikethrough size={15} />, onClick: () => c().toggleStrike().run() },
    { label: t('editor.tb.quote'), icon: <Quote size={15} />, onClick: () => c().toggleBlockquote().run() },
    { label: t('editor.tb.task'), icon: <ListChecks size={15} />, onClick: () => c().toggleTaskList().run() },
    { label: t('editor.tb.alignLeft'), icon: <AlignLeft size={15} />, onClick: () => c().setTextAlign('left').run() },
    { label: t('editor.tb.alignCenter'), icon: <AlignCenter size={15} />, onClick: () => c().setTextAlign('center').run() },
    { label: t('editor.tb.alignRight'), icon: <AlignRight size={15} />, onClick: () => c().setTextAlign('right').run() },
    { label: t('editor.tb.alignJustify'), icon: <AlignJustify size={15} />, onClick: () => c().setTextAlign('justify').run() },
    { label: t('editor.tb.divider'), icon: <SeparatorHorizontal size={15} />, onClick: () => onTool('divider') },
    { label: t('editor.tb.table'), icon: <Table2 size={15} />, onClick: () => onTool('table') },
    { divider: true, label: '' },
    { label: t('editor.tb.commands'), icon: <Slash size={15} />, onClick: () => onTool('slash') },
    { label: t('editor.tb.image'), icon: <ImageIcon size={15} />, onClick: () => onTool('image') },
    { label: t('editor.tb.attach'), icon: <Paperclip size={15} />, onClick: () => onTool('attach') },
    { label: t('editor.tb.iconBank'), icon: <Shapes size={15} />, onClick: () => onTool('iconBank') },
    { label: t('editor.tb.recordAudio'), icon: <Mic size={15} />, onClick: () => onTool('recordAudio') },
    { label: t('editor.tb.recordVideo'), icon: <Video size={15} />, onClick: () => onTool('recordVideo') },
    { label: t('editor.tb.youtube'), icon: <SquarePlay size={15} />, onClick: () => onTool('youtube') },
    { label: t('editor.tb.embed'), icon: <Plug size={15} />, onClick: () => onTool('embed') },
    { label: t('editor.tb.chart'), icon: <ChartColumn size={15} />, onClick: () => onTool('chart') },
    { label: t('tpl.save'), icon: <BookmarkPlus size={15} />, onClick: () => onTool('saveTemplate') },
    { label: t('editor.tb.signature'), icon: <Signature size={15} />, onClick: () => onTool('signature') },
    { label: t('editor.tb.template'), icon: <LayoutTemplate size={15} />, onClick: () => onTool('template') },
    { label: t('editor.tb.clear'), icon: <RemoveFormatting size={15} />, onClick: () => c().unsetAllMarks().clearNodes().run() },
  ].filter((it) => !sig || !['editor.tb.commands', 'editor.tb.attach', 'editor.tb.signature', 'editor.tb.template', 'editor.tb.task', 'editor.tb.quote', 'editor.tb.recordAudio', 'editor.tb.recordVideo', 'editor.tb.youtube', 'editor.tb.embed', 'editor.tb.chart', 'tpl.save'].some((k) => it.label === t(k)));
  return (
    <div className={`cmp-toolbar ${sig ? 'is-sig' : ''}`} role="toolbar">
      <Btn label={t('editor.tb.undo')} onClick={() => c().undo().run()} className={st.canUndo ? '' : 'is-disabled'}><Undo2 size={16} /></Btn>
      <Btn label={t('editor.tb.redo')} onClick={() => c().redo().run()} className={`tb-secondary ${st.canRedo ? '' : 'is-disabled'}`}><Redo2 size={16} /></Btn>
      <span className="tb-sep" />
      <FontFamilyPicker editor={editor} />
      <FontSizePicker editor={editor} />
      <span className="tb-sep" />
      <Btn label={t('editor.tb.bold')} active={st.bold} onClick={() => c().toggleBold().run()}><Bold size={16} /></Btn>
      <Btn label={t('editor.tb.italic')} active={st.italic} onClick={() => c().toggleItalic().run()}><Italic size={16} /></Btn>
      <Btn label={t('editor.tb.underline')} active={st.underline} onClick={() => c().toggleUnderline().run()}><UnderlineIcon size={16} /></Btn>
      <Btn label={t('editor.tb.strike')} active={st.strike} onClick={() => c().toggleStrike().run()} className="tb-secondary"><Strikethrough size={16} /></Btn>
      <span className="tb-secondary"><ColorMenu editor={editor} kind="color" /></span>
      <span className="tb-secondary"><ColorMenu editor={editor} kind="highlight" /></span>
      <span className="tb-sep" />
      <Btn label={t('editor.tb.bullet')} active={st.bullet} onClick={() => c().toggleBulletList().run()}><List size={16} /></Btn>
      <Btn label={t('editor.tb.ordered')} active={st.ordered} onClick={() => c().toggleOrderedList().run()}><ListOrdered size={16} /></Btn>
      {!sig && <Btn label={t('editor.tb.task')} active={st.task} onClick={() => c().toggleTaskList().run()} className="tb-secondary"><ListChecks size={16} /></Btn>}
      {!sig && <Btn label={t('editor.tb.quote')} active={st.quote} onClick={() => c().toggleBlockquote().run()} className="tb-secondary"><Quote size={16} /></Btn>}
      <span className="tb-sep tb-secondary" />
      <Btn label={t('editor.tb.alignLeft')} active={st.left} onClick={() => c().setTextAlign('left').run()} className="tb-tertiary"><AlignLeft size={16} /></Btn>
      <Btn label={t('editor.tb.alignCenter')} active={st.center} onClick={() => c().setTextAlign('center').run()} className="tb-tertiary"><AlignCenter size={16} /></Btn>
      <Btn label={t('editor.tb.alignRight')} active={st.right} onClick={() => c().setTextAlign('right').run()} className="tb-tertiary"><AlignRight size={16} /></Btn>
      <Btn label={t('editor.tb.alignJustify')} active={st.justify} onClick={() => c().setTextAlign('justify').run()} className="tb-tertiary"><AlignJustify size={16} /></Btn>
      <span className="tb-sep tb-tertiary" />
      <Btn label={t('editor.tb.link')} active={st.link} onClick={() => onTool('link')}><LinkIcon size={16} /></Btn>
      <Btn label={t('editor.tb.image')} onClick={() => onTool('image')} className="tb-narrow"><ImageIcon size={16} /></Btn>
      {!sig && <Btn label={t('editor.tb.attach')} onClick={() => onTool('attach')} className="tb-narrow"><Paperclip size={16} /></Btn>}
      <Btn label={t('editor.tb.iconBank')} onClick={() => onTool('iconBank')} className="tb-secondary"><FaceSlightlySmiling size={16} /></Btn>
      {!sig && <Btn label={t('editor.tb.recordAudio')} onClick={() => onTool('recordAudio')} className="tb-tertiary"><Mic size={16} /></Btn>}
      {!sig && <Btn label={t('editor.tb.recordVideo')} onClick={() => onTool('recordVideo')} className="tb-tertiary"><Video size={16} /></Btn>}
      {!sig && <Btn label={t('editor.tb.youtube')} onClick={() => onTool('youtube')} className="tb-tertiary"><SquarePlay size={16} /></Btn>}
      <Btn label={t('editor.tb.divider')} onClick={() => onTool('divider')} className="tb-tertiary"><SeparatorHorizontal size={16} /></Btn>
      <Btn label={t('editor.tb.table')} onClick={() => onTool('table')} className="tb-tertiary"><Table2 size={16} /></Btn>
      {!sig && <Btn label={t('editor.tb.signature')} onClick={() => onTool('signature')} className="tb-tertiary"><Signature size={16} /></Btn>}
      {!sig && <Btn label={t('editor.tb.template')} onClick={() => onTool('template')} className="tb-tertiary"><LayoutTemplate size={16} /></Btn>}
      {!sig && <Btn label={t('editor.tb.commands')} onClick={() => onTool('slash')} className="tb-narrow"><Slash size={16} /></Btn>}
      <span className="grow" />
      {!sig && onAi && (
        <Menu align="right" width={230} items={aiItems} trigger={(open) => (
          <button type="button" className="tb-ai" onMouseDown={(e) => e.preventDefault()} onClick={open} title={t('editor.adjustAi')}><Bot size={15} /><span>{t('editor.tb.ai')}</span></button>
        )} />
      )}
      <span className="tb-more">
        <Menu align="right" width={230} items={moreItems} trigger={(open) => <Btn label={t('editor.tb.more')} onClick={open}><Ellipsis size={16} /></Btn>} />
      </span>
    </div>
  );
}

export function SelectionBubble({ editor, onTool, onAi, onSavePhrase }: { editor: Editor; onTool: (a: ToolAction) => void; onAi: (action: string) => void; onSavePhrase?: (text: string) => void }) {
  const t = useT();
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'), link: e.isActive('link'), highlight: e.isActive('highlight') }),
  });
  const c = () => editor.chain().focus();
  return (
    <BubbleMenu editor={editor} className="cmp-bubble" options={{ placement: 'bottom', offset: 8 }}
      shouldShow={({ editor: e, state }) => {
        const { from, to, empty } = state.selection;
        if (empty || !e.isEditable) return false;
        const node = e.state.doc.nodeAt(from);
        if (node && (node.isAtom && !node.isText)) return false;
        return e.state.doc.textBetween(from, to).trim().length > 0;
      }}>
      <Btn label={t('editor.tb.bold')} active={st.bold} onClick={() => c().toggleBold().run()}><Bold size={15} /></Btn>
      <Btn label={t('editor.tb.italic')} active={st.italic} onClick={() => c().toggleItalic().run()}><Italic size={15} /></Btn>
      <Btn label={t('editor.tb.underline')} active={st.underline} onClick={() => c().toggleUnderline().run()}><UnderlineIcon size={15} /></Btn>
      <Btn label={t('editor.tb.strike')} active={st.strike} onClick={() => c().toggleStrike().run()}><Strikethrough size={15} /></Btn>
      <Btn label={t('editor.tb.link')} active={st.link} onClick={() => onTool('link')}><LinkIcon size={15} /></Btn>
      <Btn label={t('editor.tb.highlight')} active={st.highlight} onClick={() => c().toggleHighlight({ color: '#fff1a8' }).run()}><Highlighter size={15} /></Btn>
      <ColorMenu editor={editor} kind="color" />
      <span className="tb-sep" />
      <Menu width={230} items={[
        { label: t('ax.workspace'), icon: <Bot size={15} />, onClick: () => onAi?.('workspace') },
        { label: '', divider: true },
        ...AI_ACTIONS.map((a) => ({ label: t(aiActionLabelKey(a)), icon: <Bot size={15} />, onClick: () => onAi(a) })),
      ]} trigger={(open) => (
        <button type="button" className="tb-ai" onMouseDown={(e) => e.preventDefault()} onClick={open}><Bot size={14} /><span>{t('editor.adjustAi')}</span></button>
      )} />
      {onSavePhrase && (
        <Btn label={t('wr.saveSelection')} onClick={() => { const { from, to } = editor.state.selection; onSavePhrase(editor.state.doc.textBetween(from, to, '\n', ' ')); }} className="tb-phrase"><BookmarkPlus size={15} /></Btn>
      )}
    </BubbleMenu>
  );
}
