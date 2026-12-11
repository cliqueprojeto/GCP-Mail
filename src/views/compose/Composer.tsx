import { AiWorkDialog } from './AiWorkDialog';
import type { EmailDesign } from '../../lib/blocks/model';
import type { Range } from '@tiptap/core';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import { Table, TableRow } from '@tiptap/extension-table';
import {
  Archive, AppWindow, PanelTop, CalendarClock, ChevronDown, ChevronUp, Clock, Eye, File as FileIcon, FileArchive, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, Forward,
  Mail, Maximize2, Minimize2, Minus, Monitor, Paperclip, PenLine, Reply, ReplyAll, Send, Smartphone, Bot, Trash2, TriangleExclamationPoint, Upload, X, Type, Link2,
} from 'lucide-react';
import { useApp, type ComposerInit } from '../../store/app';
import { locales, translate, useT } from '../../i18n';
import '../../i18n/editor';
import { api } from '../../lib/api';
import { aiRun, htmlToText, type AiAction } from '../../lib/ai';
import { buildEmail, dec, enc, sanitize } from '../../lib/emailHtml';
import { fileSentReply, refreshSentFolder } from '../mail/actions';
import { WritingSuggestions } from './writingSuggestions';
import { scheduleMail } from '../../lib/scheduler';
import type { Contact, Draft, EmailTemplate, MessageFull, OutgoingAttachment, OutgoingMail, Signature } from '../../lib/types';
import { Button, IconButton, Menu, Modal, Segmented, Spinner, type MenuItem } from '../../ui';
import { ProviderIcon } from '../../ui/ProviderIcon';
import {
  Callout, Column, Columns, EmailButton, MentionCommand, Meeting, Poll, Quoted, RawHtml, SignatureBlock, SignatureNode, SlashCommand,
  setMentionHandler, setMentionSource, setSlashSource, EmailImage, StyledCell, StyledHeader, MediaCard, YouTubeCard, EmbedCard,
} from './extensions';
import { ImageBar, TableBar, tableContextItems } from './contextBars';
import { ChartDialog, EmbedDialog, IconBankDialog, RecordDialog, SaveTemplateDialog, YouTubeDialog, type Recording } from './dialogs2';
import { tableAtSelection, type TableData } from './chart';
import { blobToBase64, fmtDuration, youtubeId, youtubePoster } from './mediaTools';
import { loadRecipientIndex, type RecipientIndex } from './recipientIndex';
import { fontStack, styleVars, useComposerStyle } from './composerStyle';
import { useContextMenu } from '../../ui/ContextMenu';
import { CellSelection } from '@tiptap/pm/tables';
import { Input } from '../../ui';
import { buildSlashItems, templateSlashItems, phraseSlashItems, type SlashAction } from './slashItems';
import { MentionMenu, SlashMenu } from './SuggestionMenu';
import { RecipientField, tokenize, type Recipient } from './RecipientField';
import { PhraseDialog } from './PhraseDialog';
import { ownEditorText, refreshWritingSuggestion } from './writingSuggestions';
import { learnFromSent, useWriting } from '../../lib/writing/store';
import { SelectionBubble, Toolbar, AI_ACTIONS, aiActionLabelKey, type ToolAction } from './Toolbar';
import {
   AiResultDialog, ButtonDialog, EmojiDialog, LinkDialog, MeetingDialog, PollDialog, ScheduleDialog, ScheduledListDialog, TemplateDialog,
  type AiResultState,
} from './dialogs';
import { applySignature, fileToBase64, imageForEmail, loadSignatures, signatureFor } from './signature';
import { FilePreview } from '../../ui/FilePreview';
import { ImageChoiceDialog, rememberedImageChoice, setRememberedImageChoice, type ImageChoice } from './ImageChoice';
import { EDGES, useComposerWindow } from './useComposerWindow';
import './compose.css';

type T = (k: string, v?: Record<string, string | number>) => string;
const tNow: T = (k, v) => translate(useApp.getState().lang, k, v);

interface LocalAttachment extends OutgoingAttachment { id: string; size: number }

/** Anexos não persistem no rascunho (podem ser grandes); ficam em memória durante a sessão. */
const draftAttachments = new Map<string, LocalAttachment[]>();
const MAX_TOTAL = 25 * 1024 * 1024;

const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const addrStr = (list: Recipient[]) => list.filter((r) => !r.invalid).map((r) => (r.name ? `${r.name} <${r.email}>` : r.email)).join(', ');
const toAddr = (list: Recipient[]) => list.filter((r) => !r.invalid).map((r) => ({ name: r.name, email: r.email }));

function mimeIcon(mime: string) {
  if (mime.startsWith('image/')) return <FileImage size={16} />;
  if (mime.startsWith('video/')) return <FileVideo size={16} />;
  if (mime.startsWith('audio/')) return <FileAudio size={16} />;
  if (/zip|rar|7z|tar|gzip/.test(mime)) return <FileArchive size={16} />;
  if (/sheet|excel|csv/.test(mime)) return <FileSpreadsheet size={16} />;
  if (/pdf|word|document|text/.test(mime)) return <FileText size={16} />;
  return <FileIcon size={16} />;
}

export function sendErrorText(code?: string, detail?: string): string {
  const known = ['auth-failed', 'app-password-required', 'oauth-required', 'tls', 'timeout', 'dns', 'refused'];
  if (code && known.includes(code)) return tNow(`editor.err.${code}`);
  return tNow('editor.err.unknown', { d: detail || code || '?' });
}

async function rememberContacts(list: { name?: string; email: string }[]) {
  try {
    const contacts = await api.list<Contact>('contacts');
    const now = new Date().toISOString();
    for (const [i, r] of list.entries()) {
      const found = contacts.find((c) => c.email.toLowerCase() === r.email.toLowerCase());
      if (found) await api.put('contacts', { ...found, name: found.name || r.name || '', count: (found.count ?? 0) + 1, lastContact: now });
      else await api.put<Contact>('contacts', { id: `c-${Date.now().toString(36)}-${i}`, name: r.name || r.email.split('@')[0], email: r.email, tags: [], source: 'mail', createdAt: now, lastContact: now, count: 1 });
    }
  } catch { /* contatos são opcionais */ }
}

/** Envio com janela de "Desfazer". Fica fora do componente porque o editor fecha antes. */
function dispatchSend(mail: OutgoingMail, draftId: string, mode: ComposerInit['mode'], replySourceId?: string, archive = false) {
  const st = useApp.getState();
  const secs = Math.max(0, st.settings.undoSendSeconds ?? 5);
  let canceled = false;
  const reopen = () => { if (!useApp.getState().composer) useApp.getState().openComposer({ mode, draftId }); };
  const go = async () => {
    if (canceled) return;
    try {
      const res = await api.send(mail);
      if (res.ok) {
        useApp.getState().toast(tNow('editor.sent'), 'success');
        draftAttachments.delete(draftId);
        await api.remove('drafts', draftId).catch(() => {});
        void rememberContacts([...mail.to, ...(mail.cc ?? []), ...(mail.bcc ?? [])]);
        useApp.getState().refresh();
        if (replySourceId) {
          await fileSentReply(replySourceId, archive);
        }
        void refreshSentFolder(mail.accountId).finally(() => useApp.getState().refresh());
      } else {
        useApp.getState().toast(sendErrorText(res.errorCode, res.errorDetail), 'error');
        reopen();
      }
    } catch (e) {
      useApp.getState().toast(sendErrorText('unknown', String(e)), 'error');
      reopen();
    }
  };
  if (secs > 0) {
    st.toast(tNow('editor.sendingIn', { s: secs }), 'info', {
      label: tNow('common.undo'),
      run: () => { canceled = true; useApp.getState().toast(tNow('editor.sendCanceled')); reopen(); },
    });
    setTimeout(() => { void go(); }, secs * 1000);
  } else void go();
}

const RE_PREFIX = /^\s*((re|res|aw|sv)\s*:\s*)+/i;
const FWD_PREFIX = /^\s*((fwd?|enc|rv|tr|wg)\s*:\s*)+/i;

function textToHtml(s: string): string {
  if (/<\/?(p|h[1-6]|ul|ol|li|strong|em|br|a|table|div)\b/i.test(s)) {
    const body = s.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? s;
    return sanitize(body.replace(/^```(html)?|```$/g, ''));
  }
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return s.trim().split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li><p>${esc(l.replace(/^\s*[-*•]\s+/, ''))}</p></li>`).join('')}</ul>`;
    if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) return `<ol>${lines.map((l) => `<li><p>${esc(l.replace(/^\s*\d+[.)]\s+/, ''))}</p></li>`).join('')}</ol>`;
    return `<p>${lines.map(esc).join('<br>')}</p>`;
  }).join('');
}

/** Faixa do conteúdo do usuário (antes da assinatura/citação). */
function userRange(editor: Editor): { from: number; to: number } {
  let end = editor.state.doc.content.size;
  editor.state.doc.forEach((node, offset) => {
    if ((node.type.name === 'signature' || node.type.name === 'quoted') && offset < end) end = offset;
  });
  return { from: 0, to: end };
}

const keyOf = new WeakMap<object, number>();
let keySeq = 0;

/** Caminhos `file://` que o WebKit do Linux entrega no lugar dos arquivos ao arrastar do gerenciador. */
function droppedPaths(dt: DataTransfer | null | undefined): string[] {
  if (!dt) return [];
  const raw = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
  return raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith('file://'));
}
function hasDroppedFiles(dt: DataTransfer | null | undefined) {
  return !!dt && (dt.files.length > 0 || droppedPaths(dt).length > 0);
}
async function filesFromPaths(paths: string[]): Promise<File[]> {
  const out: File[] = [];
  for (const p of paths) {
    try {
      const f = await api.readDroppedFile(p);
      const bin = atob(f.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      out.push(new File([bytes], f.name, { type: f.mime }));
    } catch (e) {
      const name = decodeURIComponent(p.split('/').pop() ?? p);
      useApp.getState().toast(tNow('editor.dropReadFail', { x: `${name} (${e instanceof Error ? e.message : String(e)})` }), 'error');
    }
  }
  return out;
}

export default function Composer() {
  const init = useApp((s) => s.composer);
  if (!init) return null;
  if (!keyOf.has(init)) keyOf.set(init, ++keySeq);
  return <ComposerInner key={keyOf.get(init)} init={init} />;
}

const TemplateBuilder = lazy(() => import('../templates/Builder').then((module) => ({ default: module.Builder })));

type Dialog =
  | { kind: 'link' } | { kind: 'button' } | { kind: 'poll' } | { kind: 'meeting' } | { kind: 'emoji' } | { kind: 'template' }
  | { kind: 'iconBank' } | { kind: 'record'; media: 'audio' | 'video' } | { kind: 'youtube'; url?: string } | { kind: 'embed' } | { kind: 'chart'; data: TableData }
  | { kind: 'templateDesign'; design: EmailDesign; name: string; getPos: () => number | undefined }
  | { kind: 'saveTemplate' } | { kind: 'imgAlt'; value: string } | { kind: 'imgLink'; value: string }
  | { kind: 'aiWrite' } | { kind: 'aiTemplate' } | { kind: 'schedule'; initial?: Date } | { kind: 'scheduled' } | { kind: 'close' } | { kind: 'noSubject'; schedule?: Date; archive: boolean } | null;

function ComposerInner({ init }: { init: ComposerInit }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const archiveDefault = useApp((s) => s.settings.replySendDefault === 'archive');
  const accounts = useApp((s) => s.accounts);
  const settings = useApp((s) => s.settings);
  const close = useApp((s) => s.closeComposer);
  const toast = useApp((s) => s.toast);

  const draftId = useRef(init.draftId ?? `d-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`).current;
  const [accountId, setAccountId] = useState<string | undefined>(init.source?.accountId ?? init.accountId ?? settings.defaultAccountId ?? accounts[0]?.id);
  const [to, setTo] = useState<Recipient[]>([]);
  const [cc, setCc] = useState<Recipient[]>([]);
  const [bcc, setBcc] = useState<Recipient[]>([]);
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [subject, setSubject] = useState('');
  const [attachments, setAttachments] = useState<LocalAttachment[]>(() => draftAttachments.get(draftId) ?? []);
  const [win, setWin] = useState<'normal' | 'min' | 'max'>('normal');
  const [tab, setTab] = useState<'edit' | 'desktop' | 'mobile' | 'text'>('edit');
  const [sigs, setSigs] = useState<Signature[]>([]);
  const [dialog, setDialog] = useState<Dialog>(init.scheduleAt ? { kind: 'schedule', initial: new Date(init.scheduleAt) } : null);
  const [ai, setAi] = useState<(AiResultState & { scope: 'selection' | 'doc'; from: number; to: number }) | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<Recipient[]>([]);
  const [ready, setReady] = useState(false);
  const [imgAsk, setImgAsk] = useState<File[] | null>(null);
  const [previewAtt, setPreviewAtt] = useState<LocalAttachment | null>(null);
  const cw = useComposerWindow(init.mode !== 'new');
  const routeFilesRef = useRef<(files: File[]) => void>(() => {});
  const sectionRef = useRef<HTMLElement>(null);
  // No modo "na mesma tela", mostra o editor inteiro no topo do leitor ao abrir.
  useEffect(() => {
    if (!cw.inline || win !== 'normal') return;
    const id = setTimeout(() => sectionRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120);
    return () => clearTimeout(id);
  }, [cw.inline, win]);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingFwd, setLoadingFwd] = useState(false);
  const [mode, setMode] = useState(init.mode);
  const refs = useRef<{ inReplyTo?: string; references?: string[]; sourceId?: string }>({});
  const dirty = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const actionRef = useRef<(a: SlashAction, e: Editor) => void>(() => {});
  const templatesRef = useRef<EmailTemplate[]>([]);
  const insertTemplateRef = useRef<(e: Editor, tpl: EmailTemplate, range: Range) => void>(() => {});
  const suggestionsRef = useRef<Recipient[]>([]);
  suggestionsRef.current = suggestions;
  const account = accounts.find((a) => a.id === accountId);

  // Celular: ao escrever, De/Para/Assunto recolhem numa linha de resumo e a área de texto ganha a tela
  const [compactFields, setCompactFields] = useState(false);
  const [phraseDraft, setPhraseDraft] = useState<string | null>(null);
  const editor = useEditor({
    onFocus: () => { if (window.matchMedia('(max-width: 640px)').matches) setCompactFields(true); },
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } } }),
      EmailImage.configure({ allowBase64: true }),
      TaskList, TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: () => translate(useApp.getState().lang, 'editor.placeholder') }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: true }),
      TextStyle, Color, FontFamily, FontSize,
      Table.configure({ resizable: true, cellMinWidth: 48 }), TableRow, StyledHeader, StyledCell,
      Callout, Columns, Column, EmailButton, Poll, Meeting, RawHtml, SignatureBlock, SignatureNode, Quoted, MediaCard, YouTubeCard, EmbedCard,
      SlashCommand, MentionCommand, WritingSuggestions.configure({ language: () => useApp.getState().lang }),
    ],
    content: '',
    onUpdate: () => markDirty(),
    editorProps: {
      attributes: { class: 'cmp-prose', spellcheck: 'true', autocorrect: 'on', autocapitalize: 'sentences' },
      handleDrop: (_view, event) => {
        const dt = (event as DragEvent).dataTransfer;
        const files = Array.from(dt?.files ?? []);
        const paths = files.length ? [] : droppedPaths(dt);
        if (!files.length && !paths.length) return false;
        event.preventDefault();
        event.stopPropagation();
        setDragOver(false);
        if (files.length) routeFilesRef.current(files);
        else void filesFromPaths(paths).then((fs) => { if (fs.length) routeFilesRef.current(fs); });
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.length) {
          event.preventDefault();
          routeFilesRef.current(files);
          return true;
        }
        // Arquivo copiado no gerenciador de arquivos chega como caminho file://
        const pasted = droppedPaths(event.clipboardData);
        if (pasted.length) {
          event.preventDefault();
          void filesFromPaths(pasted).then((fs) => { if (fs.length) routeFilesRef.current(fs); });
          return true;
        }
        // Link do YouTube colado sozinho vira cartão de vídeo
        const text = event.clipboardData?.getData('text/plain')?.trim() ?? '';
        if (text && !/\s/.test(text) && youtubeId(text)) {
          event.preventDefault();
          void insertYouTubeRef.current({ url: text, id: youtubeId(text)!, title: '', poster: '' }, true);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        contextmenu: (view, event) => {
          const target = event.target as HTMLElement;
          if (event.shiftKey || !target.closest('td, th')) return false;
          const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
          const ed = editorRef.current;
          if (!ed) return false;
          // mantém a seleção de várias células (para mesclar); senão posiciona o cursor na célula clicada
          const multi = ed.state.selection instanceof CellSelection;
          if (pos && !multi) ed.chain().focus().setTextSelection(pos.pos).run();
          tableMenuRef.current(event);
          return true;
        },
      },
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;
  useEffect(() => {
    if (!editor) return;
    const edit = (event: Event) => {
      const { editor: source, design, name, getPos } = (event as CustomEvent<{ editor: Editor; design: string; name: string; getPos: () => number | undefined }>).detail;
      if (source !== editor) return;
      try {
        const data: EmailDesign = JSON.parse(design);
        if (Array.isArray(data.rows) && data.settings) setDialog({ kind: 'templateDesign', design: data, name, getPos });
      } catch { /* modelo sem estrutura editável */ }
    };
    window.addEventListener('gcp-edit-template-design', edit);
    return () => window.removeEventListener('gcp-edit-template-design', edit);
  }, [editor]);
  const ctx = useContextMenu();
  const replaceImageInput = useRef<HTMLInputElement>(null);
  const tableMenuRef = useRef<(e: MouseEvent) => void>(() => {});
  const insertYouTubeRef = useRef<(y: { url: string; id: string; title: string; poster: string }, pasted?: boolean) => Promise<void>>(async () => {});
  // fonte, tamanho e entrelinha padrão das Configurações (a fonte da web é carregada aqui também)
  const cstyle = useComposerStyle();
  const [rindex, setRindex] = useState<RecipientIndex | null>(null);

  // ---------- rascunho
  const hasContent = useCallback(() => {
    const text = editorRef.current?.getText().trim() ?? '';
    return !!(to.length || cc.length || bcc.length || subject.trim() || text || attachments.length);
  }, [to, cc, bcc, subject, attachments]);

  const stateRef = useRef({ to, cc, bcc, subject, accountId, attachments, mode });
  stateRef.current = { to, cc, bcc, subject, accountId, attachments, mode };

  const saveDraft = useCallback(async (force = false) => {
    const e = editorRef.current;
    if (!e) return;
    const s = stateRef.current;
    if (!force && !dirty.current) return;
    const empty = !(s.to.length || s.cc.length || s.bcc.length || s.subject.trim() || e.getText().trim() || s.attachments.length);
    if (empty && !force) return;
    draftAttachments.set(draftId, s.attachments);
    const draft: Draft = {
      id: draftId, accountId: s.accountId, to: addrStr(s.to), cc: addrStr(s.cc), bcc: addrStr(s.bcc), subject: s.subject, html: e.getHTML(), attachments: s.attachments,
      mode: s.mode, sourceId: refs.current.sourceId, updatedAt: new Date().toISOString(), inReplyTo: refs.current.inReplyTo, references: refs.current.references,
    };
    try { await api.put('drafts', draft); dirty.current = false; setSavedAt(new Date()); } catch { /* tenta de novo depois */ }
  }, [draftId]);

  const markDirty = useCallback(() => {
    if (!readyRef.current) return;
    dirty.current = true;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void saveDraft(); }, 3000);
  }, [saveDraft]);
  const readyRef = useRef(false);
  readyRef.current = ready;
  useEffect(() => { markDirty(); }, [to, cc, bcc, subject, accountId, attachments, markDirty]);
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  // ---------- sugestões de destinatários: contatos + todos os endereços vistos, por frequência e recência
  useEffect(() => {
    let alive = true;
    void loadRecipientIndex().then((idx) => { if (!alive) return; setRindex(idx); setSuggestions(idx.all); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const toQuick = useMemo(() => (rindex ? rindex.recentFor(accountId, 8) : []), [rindex, accountId]);
  const ccQuick = useMemo(() => (rindex && to.length ? rindex.coFor(to.map((r) => r.email), 6) : []), [rindex, to]);

  // ---------- integração com os menus "/" e "@"
  useEffect(() => {
    const actions = buildSlashItems((a, e) => actionRef.current(a, e));
    let active = true;
    const loadTemplates = () => void api.list<EmailTemplate>('templates').then((templates) => {
      if (active) templatesRef.current = templates.sort((a, b) => a.name.localeCompare(b.name));
    }).catch(() => {});
    setSlashSource(() => [
      ...templateSlashItems(templatesRef.current, (...args) => insertTemplateRef.current(...args)),
      ...phraseSlashItems(useWriting.getState().phrases, (ed, text, id, range) => {
        const html = text.split('\n').map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;') || '<br>'}</p>`).join('');
        ed.chain().focus().deleteRange(range).insertContent(text.includes('\n') ? html : text).run();
        const p = useWriting.getState().phrases.find((x) => x.id === id);
        if (p) void useWriting.getState().savePhrase({ ...p, uses: p.uses + 1, lastUsedAt: new Date().toISOString() });
      }),
      ...actions,
    ]);
    void useWriting.getState().load();
    loadTemplates();
    window.addEventListener('gcp-templates-changed', loadTemplates);
    setMentionSource(() => suggestionsRef.current.map((r) => ({ name: r.name ?? '', email: r.email })));
    setMentionHandler((m) => setTo((cur) => (cur.some((r) => r.email.toLowerCase() === m.email.toLowerCase()) ? cur : [...cur, { name: m.name, email: m.email }])));
    return () => { active = false; window.removeEventListener('gcp-templates-changed', loadTemplates); };
  }, []);

  // ---------- inicialização
  useEffect(() => {
    if (!editor) return;
    let alive = true;
    (async () => {
      const sigList = await loadSignatures();
      if (!alive) return;
      setSigs(sigList);
      if (init.draftId) {
        const d = await api.get<Draft>('drafts', init.draftId).catch(() => null);
        if (d) {
          if (d.accountId) setAccountId(d.accountId);
          setTo(tokenize(d.to ?? '')); setCc(tokenize(d.cc ?? '')); setBcc(tokenize(d.bcc ?? ''));
          if (d.cc) setShowCc(true);
          if (d.bcc) setShowBcc(true);
          setSubject(d.subject ?? '');
          setAttachments(d.attachments ?? draftAttachments.get(draftId) ?? []);
          setMode(d.mode ?? init.mode);
          refs.current = { inReplyTo: d.inReplyTo as string | undefined, references: d.references as string[] | undefined, sourceId: d.sourceId };
          editor.commands.setContent(d.html || '<p></p>');
        }
      } else {
        const src = init.source;
        const acc = src?.accountId ?? init.accountId ?? settings.defaultAccountId ?? accounts[0]?.id;
        let rTo: Recipient[] = init.to ? tokenize(init.to) : [];
        let rCc: Recipient[] = init.cc ? tokenize(init.cc) : [];
        const rBcc: Recipient[] = init.bcc ? tokenize(init.bcc) : [];
        let subj = init.subject ?? '';
        if (init.html && !init.editableHtml && /<html|<body|<table/i.test(init.html)) {
          // modelo completo (ex.: campanha): preservado como bloco HTML, com opção de editar como texto
          editor.commands.setContent('<p></p>');
          editor.commands.insertContentAt(0, { type: 'rawHtml', attrs: { html: init.html } });
        } else editor.commands.setContent(init.html ? sanitize(init.html) : '<p></p>');
        if (src) {
          if (init.mode === 'reply' || init.mode === 'replyAll') {
            // Destinatários da resposta, como no Gmail: respeita o "Responder para" (Reply-To) de formulários,
            // listas e sistemas; numa mensagem enviada por você, responde a quem ela foi enviada.
            const hdr = (k: string) => Object.entries(src.headers ?? {}).find(([h]) => h.toLowerCase() === k)?.[1] ?? '';
            const replyTo = tokenize(hdr('reply-to').replace(/\s+/g, ' ')).filter((r) => !r.invalid)
              .map((r) => ({ email: r.email, name: r.name && !/=\?/.test(r.name) ? r.name : (r.email.toLowerCase() === src.from?.email?.toLowerCase() ? src.from.name : undefined) }));
            const fromAddr = src.from?.email ? [{ name: src.from.name, email: src.from.email }] : [];
            // Só o endereço que vai responder é "você": as outras contas sincronizadas podem ser de colegas do
            // setor e entram normalmente nos destinatários. Mensagem enviada de um alias (pasta Enviados) também conta.
            const self = new Set<string>();
            const accEmail = accounts.find((a) => a.id === acc)?.email;
            if (accEmail) self.add(accEmail.toLowerCase());
            if (src.folder && /sent|enviad/i.test(src.folder) && src.from?.email) self.add(src.from.email.toLowerCase());
            const isSelf = (e: string) => self.has(e.toLowerCase());
            const fromSelf = !!src.from?.email && isSelf(src.from.email);
            const plain = (l: { name?: string; email: string }[] = []) => l.filter((x) => x.email).map((x) => ({ name: x.name, email: x.email }));
            const others = (l: { name?: string; email: string }[] = []) => plain(l).filter((x) => !isSelf(x.email));
            const uniq = (l: Recipient[], skip: Recipient[] = []) => {
              const seen = new Set(skip.map((x) => x.email.toLowerCase()));
              return l.filter((x) => { const k = x.email.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
            };
            // mensagem sua: responde a quem ela foi enviada (se foi só para você mesmo, volta para você)
            const primary = fromSelf ? (others(src.to).length ? others(src.to) : plain(src.to)) : (replyTo.length ? replyTo : fromAddr);
            if (init.mode === 'reply') rTo = uniq(primary.length ? primary : fromAddr);
            else {
              rTo = uniq([...primary, ...others(src.to)]);
              if (!rTo.length) rTo = uniq([...fromAddr, ...plain(src.to)]);
              rCc = uniq(others(src.cc), rTo);
            }
          }
          const base = src.subject || '';
          if (init.mode === 'forward') subj = FWD_PREFIX.test(base) ? base : `${t('editor.prefix.fwd')} ${base}`;
          else subj = RE_PREFIX.test(base) ? base : `${t('editor.prefix.re')} ${base}`;
          if (init.mode !== 'forward') {
            refs.current.inReplyTo = src.messageId;
            refs.current.references = [...(src.references ?? []), ...(src.messageId ? [src.messageId] : [])];
          }
          refs.current.sourceId = src.id;
          editor.commands.insertContentAt(editor.state.doc.content.size, quotedNode(src, init.mode, lang));
          if (init.mode === 'forward' && src.attachments?.some((a) => !a.inline)) void loadForwardAttachments(src);
        }
        if (init.templateId) {
          const tpl = await api.get<EmailTemplate>('templates', init.templateId).catch(() => null);
          if (tpl) insertTemplate(editor, tpl, true);
        }
        setAccountId(acc);
        setTo(rTo);
        setCc(rCc);
        if (rCc.length) setShowCc(true);
        setBcc(rBcc);
        if (rBcc.length) setShowBcc(true);
        setSubject(subj);
        applySignature(editor, signatureFor(sigList, acc));
      }
      setReady(true);
      setTimeout(() => {
        if (init.mode === 'forward' || (!init.draftId && !init.to && !init.bcc && init.mode === 'new')) document.querySelector<HTMLInputElement>('.composer .rcpt-input')?.focus();
        else editor.commands.focus('start');
      }, 60);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  const loadForwardAttachments = async (src: MessageFull) => {
    setLoadingFwd(true);
    const out: LocalAttachment[] = [];
    for (const a of src.attachments.filter((x) => !x.inline)) {
      try { out.push({ id: `fa-${a.index}`, filename: a.filename, mime: a.mime, data: await api.attachmentData(src.id, a.index), size: a.size }); } catch { /* ignora anexo ilegível */ }
    }
    setAttachments((cur) => [...cur, ...out]);
    setLoadingFwd(false);
  };

  // ---------- troca de conta → troca assinatura
  const changeAccount = (id: string) => {
    setAccountId(id);
    if (editor) applySignature(editor, signatureFor(sigs, id));
  };

  // ---------- anexos
  const addFiles = async (files: File[]) => {
    const out: LocalAttachment[] = [];
    for (const f of files) out.push({ id: `a-${Date.now().toString(36)}-${out.length}`, filename: f.name, mime: f.type || 'application/octet-stream', data: await fileToBase64(f), size: f.size });
    setAttachments((cur) => {
      const next = [...cur, ...out];
      const total = next.reduce((s, a) => s + a.size, 0);
      if (total > MAX_TOTAL) toast(t('editor.tooBig', { s: fmtSize(total) }), 'error');
      return next;
    });
  };
  const totalSize = attachments.reduce((s, a) => s + a.size, 0);

  // ---------- imagens: incorporar no corpo ou anexar (pergunta, com opção de lembrar)
  const insertInline = async (files: File[]) => {
    for (const f of files) {
      try {
        const src = await imageForEmail(f);
        const ed = editorRef.current;
        if (!ed) return;
        const sel = ed.state.selection as typeof ed.state.selection & { node?: unknown };
        // com uma imagem selecionada, insere depois dela (setImage substituiria a seleção)
        if (sel.node) ed.chain().focus().insertContentAt(sel.to, { type: 'image', attrs: { src, alt: f.name } }).run();
        else ed.chain().focus().setImage({ src, alt: f.name }).run();
      } catch { toast(t('sig.badImage'), 'error'); }
    }
  };
  const applyImageChoice = (files: File[], choice: ImageChoice) => {
    if (choice === 'inline') void insertInline(files); else void addFiles(files);
  };
  const handleImages = (files: File[]) => {
    if (!files.length) return;
    const pref = rememberedImageChoice();
    if (pref) {
      applyImageChoice(files, pref);
      toast(t(pref === 'inline' ? 'editor.img.appliedInline' : 'editor.img.appliedAttach'), 'info', { label: t('editor.img.askAgain'), run: () => setRememberedImageChoice(null) });
    } else setImgAsk(files);
  };
  /** Imagens perguntam (corpo ou anexo); os demais arquivos são sempre anexados. */
  const routeFiles = (files: File[]) => {
    const images = files.filter((f) => /^image\/(png|jpe?g|gif|webp|bmp)$/i.test(f.type));
    const others = files.filter((f) => !images.includes(f));
    if (others.length) void addFiles(others);
    handleImages(images);
  };
  routeFilesRef.current = routeFiles;
  // Arquivos soltos de fora da janela (o núcleo nativo entrega os caminhos) chegam a este editor
  useEffect(() => {
    const w = window as unknown as { __gcpComposerFiles?: (f: File[]) => void; __gcpPendingFiles?: File[] };
    w.__gcpComposerFiles = (f) => routeFilesRef.current(f);
    if (w.__gcpPendingFiles?.length) { const f = w.__gcpPendingFiles; w.__gcpPendingFiles = undefined; setTimeout(() => routeFilesRef.current(f), 300); }
    return () => { if (w.__gcpComposerFiles) w.__gcpComposerFiles = undefined; };
  }, []);

  // ---------- IA
  const aiFail = (e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    setAiBusy(false);
    if (msg.includes(translate(lang, 'ai.noProfile')) || msg === translate('pt', 'ai.noProfile')) {
      setAi(null);
      toast(translate(lang, 'ai.noProfile'), 'error', { label: t('editor.openSettings'), run: () => { setWin('min'); useApp.getState().go('settings'); } });
      return null;
    }
    return msg;
  };

  const callAi = (action: string, text: string) => {
    if (action.startsWith('tone:')) {
      const tone = { formal: 'formal', friendly: 'amigável', persuasive: 'persuasivo', neutral: 'neutro' }[action.slice(5)] ?? 'profissional';
      return aiRun('tone', text, { tone });
    }
    if (action.startsWith('translate:')) return aiRun('translate', text, { target: action.slice(10) });
    return aiRun(action as AiAction, text);
  };

  const runAdjust = (action: string, scope: 'selection' | 'doc', range: { from: number; to: number }, original: string) => {
    setAi({ original, result: null, action, label: t(aiActionLabelKey(action)), scope, ...range });
    callAi(action, original).then(
      (result) => setAi((cur) => (cur && cur.action === action ? { ...cur, result } : cur)),
      (e) => { const msg = aiFail(e); if (msg) setAi((cur) => (cur ? { ...cur, result: '', error: msg } : cur)); },
    );
  };

  const aiOnSelection = (action: string) => {
    if (!editor) return;
    if (action === 'workspace') { setDialog({ kind: 'aiWrite' }); return; }
    const { from, to: end, empty } = editor.state.selection;
    if (empty) {
      const r = userRange(editor);
      const text = editor.state.doc.textBetween(r.from, r.to, '\n\n').trim();
      if (!text) { toast(t('dlg.ai.empty')); return; }
      runAdjust(action, 'doc', r, text);
      return;
    }
    const text = editor.state.doc.textBetween(from, end, '\n\n').trim();
    if (!text) { toast(t('dlg.ai.selectFirst')); return; }
    runAdjust(action, 'selection', { from, to: end }, text);
  };

  useEffect(() => {
    if (!editor) return;
    const insert = (event: Event) => {
      const html = (event as CustomEvent<string>).detail;
      editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent(html).run();
      setWin('normal');
      setTab('edit');
    };
    window.addEventListener('gcp:assistant-insert', insert);
    return () => window.removeEventListener('gcp:assistant-insert', insert);
  }, [editor]);

  const applyAi = (how: 'replace' | 'insert') => {
    if (!editor || !ai?.result) return;
    const html = textToHtml(ai.result);
    if (how === 'replace') editor.chain().focus().insertContentAt({ from: ai.from, to: ai.to }, html).run();
    else editor.chain().focus().insertContentAt(ai.to, html).run();
    setAi(null);
  };

  const aiInsert = async (job: () => Promise<string>, wrap?: (html: string) => string) => {
    if (!editor) return;
    setAiBusy(true);
    try {
      const out = await job();
      const html = textToHtml(out);
      editor.chain().focus().insertContent(wrap ? wrap(html) : html).run();
    } catch (e) {
      const msg = aiFail(e);
      if (msg) toast(t('common.error', { e: msg }), 'error');
    } finally { setAiBusy(false); }
  };

  const suggestSubject = async () => {
    const text = editor?.getText().trim();
    if (!text) { toast(t('dlg.ai.empty')); return; }
    setAiBusy(true);
    try { setSubject((await aiRun('subject', text.slice(0, 4000))).replace(/^["'“]|["'”]$/g, '').split('\n')[0]); toast(t('ai.subjectDone'), 'success'); }
    catch (e) { const msg = aiFail(e); if (msg) toast(t('common.error', { e: msg }), 'error'); }
    finally { setAiBusy(false); }
  };

  // ---------- ações das ferramentas e do menu "/"
  const insertTemplate = (e: Editor, tpl: EmailTemplate, atStart = false, range?: Range) => {
    const raw = tpl.html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? tpl.html;
    const content = tpl.editorHtml ? sanitize(tpl.editorHtml)
      : tpl.kind === 'campaign' || /<table/i.test(raw) ? { type: 'rawHtml', attrs: { html: tpl.html, design: tpl.design ? JSON.stringify(tpl.design) : '', templateName: tpl.name } } : sanitize(raw);
    const inserted = atStart ? e.commands.insertContentAt(0, content)
      : range ? e.chain().focus().insertContentAt(range, content).run()
        : e.chain().focus().insertContent(content).run();
    if (inserted && tpl.subject && !atStart) setSubject((current) => current.trim() ? current : tpl.subject!);
  };
  insertTemplateRef.current = (e, tpl, range) => {
    insertTemplate(e, tpl, false, range);
  };

  const insertSignature = (e: Editor) => {
    const sig = signatureFor(sigs, accountId);
    if (!sig) { toast(t('editor.sigNone'), 'info', { label: t('editor.sigCreate'), run: () => { setWin('min'); useApp.getState().go('settings'); } }); return; }
    applySignature(e, sig);
  };

  const openChart = (e: Editor) => {
    const data = tableAtSelection(e);
    if (!data) { toast(t('tbl.selectFirst')); return; }
    setDialog({ kind: 'chart', data });
  };
  const openSaveTemplate = (e: Editor) => {
    if (!e.getText().trim() && !/<img|data-(poll|meeting|youtube|embed|media)/.test(e.getHTML())) { toast(t('tpl.empty')); return; }
    setDialog({ kind: 'saveTemplate' });
  };
  tableMenuRef.current = (event: MouseEvent) => {
    const e = editorRef.current;
    if (!e) return;
    ctx.open(event, tableContextItems(e, t, () => openChart(e)));
  };
  const insertYouTube = async (y: { url: string; id: string; title: string; poster: string }, pasted = false) => {
    const e = editorRef.current;
    if (!e) return;
    const poster = y.poster || (pasted ? await youtubePoster(y.id) : '');
    e.chain().focus().insertContent({ type: 'youtube', attrs: { data: JSON.stringify({ url: y.url, id: y.id, title: y.title, poster, cta: t('yt.cta') }) } }).run();
    if (pasted) toast(t('yt.pasted'), 'success');
  };
  insertYouTubeRef.current = insertYouTube;
  const insertRecording = async (r: Recording) => {
    const e = editorRef.current;
    if (!e) return;
    const data = await blobToBase64(r.blob);
    const att: LocalAttachment = { id: `rec-${Date.now().toString(36)}`, filename: r.filename, mime: r.mime, data, size: r.blob.size };
    setAttachments((cur) => [...cur, att]);
    const kind = r.mime.startsWith('video') ? 'video' : 'audio';
    e.chain().focus().insertContent({ type: 'mediaCard', attrs: { data: JSON.stringify({ kind, filename: r.filename, duration: fmtDuration(r.durationMs), poster: r.poster, wave: r.wave, label: t(kind === 'video' ? 'media.video' : 'media.audio'), hint: t('media.hint') }) } }).run();
    if (r.blob.size > MAX_TOTAL * 0.8) toast(t('rec.big'), 'info');
  };
  const saveAsTemplate = async (m: { name: string; description: string; category: string; icon: string; color: string }) => {
    const e = editorRef.current;
    if (!e) return;
    // salva sem assinatura nem citação (modelo reutilizável)
    const r = userRange(e);
    const slice = e.state.doc.cut(r.from, r.to);
    const tmp = document.createElement('div');
    const { DOMSerializer } = await import('@tiptap/pm/model');
    tmp.appendChild(DOMSerializer.fromSchema(e.schema).serializeFragment(slice.content));
    const built = buildEmail(tmp.innerHTML, { preview: true, base: baseStyle() });
    const body = built.html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? built.html;
    await api.put<EmailTemplate>('templates', { id: `tpl-${crypto.randomUUID()}`, kind: 'email', subject: subject.trim() || undefined, name: m.name, description: m.description, category: m.category, icon: m.icon, color: m.color, html: body, editorHtml: tmp.innerHTML, updatedAt: new Date().toISOString() });
    toast(t('tpl.saved', { n: m.name }), 'success', { label: t('nav.templates'), run: () => { setWin('min'); useApp.getState().go('templates'); } });
  };
  const baseStyle = () => ({ font: fontStack(cstyle), fontSize: cstyle.fontSize, lineHeight: cstyle.lineHeight, color: cstyle.color });

  const onTool = (a: ToolAction) => {
    if (!editor) return;
    switch (a) {
      case 'link': setDialog({ kind: 'link' }); break;
      case 'image': imageInput.current?.click(); break;
      case 'attach': fileInput.current?.click(); break;
      case 'emoji': case 'iconBank': setDialog({ kind: 'iconBank' }); break;
      case 'recordAudio': setDialog({ kind: 'record', media: 'audio' }); break;
      case 'recordVideo': setDialog({ kind: 'record', media: 'video' }); break;
      case 'youtube': setDialog({ kind: 'youtube' }); break;
      case 'embed': setDialog({ kind: 'embed' }); break;
      case 'chart': openChart(editor); break;
      case 'saveTemplate': openSaveTemplate(editor); break;
      case 'signature': insertSignature(editor); break;
      case 'template': setDialog({ kind: 'template' }); break;
      case 'divider': editor.chain().focus().setHorizontalRule().run(); break;
      case 'table': editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); break;
      case 'slash': {
        const { from } = editor.state.selection;
        const before = from > 1 ? editor.state.doc.textBetween(from - 1, from) : '';
        editor.chain().focus().insertContent(before && before !== ' ' ? ' /' : '/').run();
        break;
      }
    }
  };

  actionRef.current = (a: SlashAction, e: Editor) => {
    switch (a) {
      case 'image': imageInput.current?.click(); break;
      case 'attach': fileInput.current?.click(); break;
      case 'button': setDialog({ kind: 'button' }); break;
      case 'link': setDialog({ kind: 'link' }); break;
      case 'emoji': case 'iconBank': setDialog({ kind: 'iconBank' }); break;
      case 'recordAudio': setDialog({ kind: 'record', media: 'audio' }); break;
      case 'recordVideo': setDialog({ kind: 'record', media: 'video' }); break;
      case 'youtube': setDialog({ kind: 'youtube' }); break;
      case 'embed': setDialog({ kind: 'embed' }); break;
      case 'chart': openChart(e); break;
      case 'saveTemplate': openSaveTemplate(e); break;
      case 'signature': insertSignature(e); break;
      case 'template': setDialog({ kind: 'template' }); break;
      case 'poll': setDialog({ kind: 'poll' }); break;
      case 'meeting': setDialog({ kind: 'meeting' }); break;
      case 'aiWrite': setDialog({ kind: 'aiWrite' }); break;
      case 'aiTemplate': setDialog({ kind: 'aiTemplate' }); break;
      case 'aiContinue': {
        const before = e.state.doc.textBetween(0, e.state.selection.from, '\n\n').trim().slice(-3000);
        if (!before) { toast(t('dlg.ai.empty')); break; }
        void aiInsert(() => aiRun('custom', before, { prompt: 'Continue escrevendo o texto a seguir de forma natural, mantendo idioma e tom. Escreva de 1 a 2 parágrafos novos, sem repetir o que já existe.' }));
        break;
      }
      case 'aiSummarize': {
        const r = userRange(e);
        const text = e.state.doc.textBetween(r.from, r.to, '\n\n').trim() || htmlToText(e.getHTML());
        if (!text) { toast(t('dlg.ai.empty')); break; }
        void aiInsert(() => aiRun('summarize', text), (html) => `<div data-callout="info">${html}</div>`);
        break;
      }
      case 'aiTranslate': aiOnSelection(lang === 'en' ? 'translate:pt' : 'translate:en'); break;
      case 'aiTone': aiOnSelection('tone:formal'); break;
    }
  };

  // ---------- envio
  const buildMail = (): OutgoingMail | null => {
    if (!editor) return null;
    if (!account) { toast(t('editor.noAccount'), 'error'); return null; }
    const all = [...to, ...cc, ...bcc];
    if (all.some((r) => r.invalid)) { toast(t('editor.fixInvalid'), 'error'); return null; }
    if (!all.length) { toast(t('editor.needRecipient'), 'error'); return null; }
    const built = buildEmail(editor.getHTML(), { base: baseStyle() });
    return {
      accountId: account.id, to: toAddr(to), cc: toAddr(cc), bcc: toAddr(bcc), subject: subject.trim(),
      html: built.html, text: built.text,
      attachments: [...built.attachments, ...attachments.map(({ filename, mime, data }) => ({ filename, mime, data }))],
      inReplyTo: refs.current.inReplyTo, references: refs.current.references, saveToSent: true,
    };
  };

  const canArchive = mode === 'reply' || mode === 'replyAll';
  const send = async (at?: Date, skipSubjectCheck = false, archive = canArchive && archiveDefault) => {
    if (!subject.trim() && !skipSubjectCheck) {
      const all = [...to, ...cc, ...bcc];
      if (all.length && !all.some((r) => r.invalid)) { setDialog({ kind: 'noSubject', schedule: at, archive }); return; }
    }
    const mail = buildMail();
    if (!mail) return;
    clearTimeout(saveTimer.current);
    await saveDraft(true);
    if (at) {
      await scheduleMail(mail, at);
      await api.remove('drafts', draftId).catch(() => {});
      draftAttachments.delete(draftId);
      toast(t('editor.scheduledFor', { d: at.toLocaleString(locales[lang], { dateStyle: 'medium', timeStyle: 'short' }) }), 'success');
      useApp.getState().refresh();
      close();
      return;
    }
    close();
    if (editor) learnFromSent(ownEditorText(editor));
    dispatchSend(mail, draftId, mode, canArchive ? refs.current.sourceId : undefined, archive);
  };

  const presetDate = (kind: 'tomorrow8' | 'tomorrow13' | 'monday8') => {
    const d = new Date();
    if (kind === 'monday8') { const add = ((8 - d.getDay()) % 7) || 7; d.setDate(d.getDate() + add); d.setHours(8, 0, 0, 0); }
    else { d.setDate(d.getDate() + 1); d.setHours(kind === 'tomorrow8' ? 8 : 13, 0, 0, 0); }
    return d;
  };

  const requestClose = () => {
    if (hasContent()) setDialog({ kind: 'close' });
    else { void api.remove('drafts', draftId).catch(() => {}); close(); }
  };
  const discard = async () => {
    clearTimeout(saveTimer.current);
    draftAttachments.delete(draftId);
    await api.remove('drafts', draftId).catch(() => {});
    useApp.getState().refresh();
    close();
  };

  // ---------- teclado
  const onKeyDown = (e: React.KeyboardEvent) => {
    // a maioria das teclas é texto: sai antes de consultar o documento (digitação mais leve)
    if (!(e.ctrlKey || e.metaKey) && e.key !== 'Escape') return;
    if (document.querySelector('.modal-backdrop')) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void send(); }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i') { e.preventDefault(); aiOnSelection('rewrite'); }
    else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.slash-menu, .menu')) { e.preventDefault(); setWin('min'); }
  };

  const preview = useMemo(() => (tab !== 'edit' && editor ? buildEmail(editor.getHTML(), { preview: true, base: baseStyle() }) : null), [tab, editor, cstyle]); // eslint-disable-line react-hooks/exhaustive-deps

  const modeIcon = mode === 'reply' ? <Reply size={16} /> : mode === 'replyAll' ? <ReplyAll size={16} /> : mode === 'forward' ? <Forward size={16} /> : <PenLine size={16} />;
  const title = subject.trim() || t(`editor.mode.${mode}`);

  const accountItems: MenuItem[] = accounts.map((a) => ({ label: `${a.name ? `${a.name} · ` : ''}${a.email}`, icon: <ProviderIcon id={a.provider} size={18} />, checked: a.id === accountId, onClick: () => changeAccount(a.id) }));
  const setSendDefault = (archive: boolean) => useApp.getState().patchSettings({ replySendDefault: archive ? 'archive' : 'send' });
  const scheduleItems: MenuItem[] = [
    ...(canArchive ? [
      { label: t('editor.sendDefault'), icon: <Send size={15} />, checked: !archiveDefault, onClick: () => setSendDefault(false) },
      { label: t('editor.archiveDefault'), icon: <Archive size={15} />, checked: archiveDefault, onClick: () => setSendDefault(true) },
      { divider: true, label: '' },
    ] : []),
    { label: t('editor.tomorrow8'), icon: <Clock size={15} />, hint: presetDate('tomorrow8').toLocaleDateString(locales[lang], { day: '2-digit', month: 'short' }), onClick: () => void send(presetDate('tomorrow8')) },
    { label: t('editor.tomorrow13'), icon: <Clock size={15} />, hint: presetDate('tomorrow13').toLocaleDateString(locales[lang], { day: '2-digit', month: 'short' }), onClick: () => void send(presetDate('tomorrow13')) },
    { label: t('editor.monday8'), icon: <Clock size={15} />, hint: presetDate('monday8').toLocaleDateString(locales[lang], { day: '2-digit', month: 'short' }), onClick: () => void send(presetDate('monday8')) },
    { label: t('editor.pickDate'), icon: <CalendarClock size={15} />, onClick: () => setDialog({ kind: 'schedule' }) },
    { divider: true, label: '' },
    { label: t('editor.viewScheduled'), icon: <Mail size={15} />, onClick: () => setDialog({ kind: 'scheduled' }) },
  ];

  const linkInit = () => {
    if (!editor) return { url: '', text: '', hasText: false };
    const { from, to: end, empty } = editor.state.selection;
    return { url: editor.getAttributes('link').href ?? '', text: editor.state.doc.textBetween(from, end), hasText: !empty || editor.isActive('link') };
  };

  if (win === 'min') {
    return (
      <div className="composer is-min" onKeyDown={onKeyDown}>
        <button type="button" className="cmp-minbar" onClick={() => setWin('normal')} title={t('editor.restore')}>
          <span className="cmp-head-icon">{modeIcon}</span>
          <span className="cmp-min-title ellipsis">{title}</span>
          {!!to.length && <span className="cmp-min-to ellipsis">{to.map((r) => r.name || r.email).join(', ')}</span>}
          <ChevronUp size={16} />
        </button>
        <IconButton size="sm" label={t('editor.maximize')} icon={<Maximize2 size={15} />} onClick={() => setWin('max')} />
        <IconButton size="sm" label={t('editor.close')} icon={<X size={16} />} onClick={requestClose} />
        {dialog?.kind === 'close' && renderCloseDialog()}
      </div>
    );
  }

  function renderCloseDialog() {
    return (
      <Modal open onClose={() => setDialog(null)} title={t('editor.closeTitle')} subtitle={t('editor.closeText')} icon={<Mail size={20} />} width={460}
        footer={<>
          <Button variant="ghost" icon={<Trash2 size={15} />} onClick={() => { setDialog(null); void discard(); }}>{t('editor.discard')}</Button>
          <span className="grow" />
          <Button onClick={() => setDialog(null)}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={async () => { setDialog(null); await saveDraft(true); useApp.getState().refresh(); close(); }}>{t('editor.saveDraft')}</Button>
        </>}>
        <p className="muted" style={{ margin: 0 }}>{title}</p>
      </Modal>
    );
  }

  const inlineNow = cw.inline && win !== 'max';
  const floating = !inlineNow && win === 'normal' && !cw.mobile;
  const floatStyle: React.CSSProperties | undefined = floating ? { left: cw.rect.x, top: cw.rect.y, width: cw.rect.w, height: cw.rect.h } : undefined;
  const isReply = mode !== 'new';
  const layoutToggle = isReply && !cw.mobile ? (
    <IconButton size="sm" className="cmp-layout-btn"
      label={cw.layout === 'inline' ? t('editor.layout.window') : t('editor.layout.inline')}
      icon={cw.layout === 'inline' ? <AppWindow size={15} /> : <PanelTop size={15} />}
      onClick={() => { cw.setLayout(cw.layout === 'inline' ? 'window' : 'inline'); if (win === 'max') setWin('normal'); }} />
  ) : null;

  const sectionEl = (
      <section ref={sectionRef} className={`composer ${win === 'max' ? 'is-max' : ''} ${inlineNow ? 'is-inline' : ''} ${floating ? 'is-float' : ''} ${cw.moving ? 'is-moving' : ''} ${dragOver ? 'is-drag' : ''}`} role="dialog" aria-label={t(`editor.mode.${mode}`)} onKeyDown={onKeyDown}
        style={floatStyle}
        onDragOver={(e) => { const ty = e.dataTransfer.types; if (ty.includes('Files') || ty.includes('text/uri-list')) { e.preventDefault(); setDragOver(true); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }}
        onDrop={(e) => {
          setDragOver(false);
          if (!hasDroppedFiles(e.dataTransfer)) return;
          e.preventDefault();
          if (e.dataTransfer.files.length) routeFiles(Array.from(e.dataTransfer.files));
          else void filesFromPaths(droppedPaths(e.dataTransfer)).then((fs) => { if (fs.length) routeFiles(fs); });
        }}>
        {floating && EDGES.map((edge) => <span key={edge} className={`cmp-resize cmp-resize-${edge}`} onPointerDown={cw.onResizePointerDown(edge)} aria-hidden />)}
        <header className={`cmp-head ${floating ? 'is-draggable' : ''}`} onPointerDown={floating ? cw.onHeaderPointerDown : undefined} onDoubleClick={floating ? (e) => { if (!(e.target as HTMLElement).closest('button')) setWin('max'); } : undefined} title={floating ? t('editor.dragToMove') : undefined}>
          <span className="cmp-head-icon">{modeIcon}</span>
          <span className="cmp-head-title ellipsis">{title}</span>
          {savedAt && <span className="cmp-saved">{t('editor.savedDraft')}</span>}
          {layoutToggle}
          <IconButton size="sm" label={t('editor.minimize')} icon={<Minus size={16} />} onClick={() => setWin('min')} className="cmp-hide-mobile" />
          <IconButton size="sm" label={win === 'max' ? t('editor.restore') : t('editor.maximize')} icon={win === 'max' ? <Minimize2 size={15} /> : <Maximize2 size={15} />} onClick={() => setWin(win === 'max' ? 'normal' : 'max')} className="cmp-hide-mobile" />
          <IconButton size="sm" label={t('editor.close')} icon={<X size={17} />} onClick={requestClose} />
        </header>

        {compactFields && (
          <button type="button" className="cmp-fields-summary" onClick={() => setCompactFields(false)} aria-expanded={false}>
            <span className="ellipsis"><strong>{t('editor.to')}:</strong> {to.length ? to.map((r) => r.name || r.email).join(', ') : '—'}{subject ? <> · <strong>{subject}</strong></> : null}</span>
            <ChevronDown size={16} />
          </button>
        )}
        <div className={`cmp-fields ${compactFields ? 'is-compact' : ''}`}>
          <div className="cmp-row">
            <span className="cmp-label">{t('editor.from')}</span>
            {accounts.length ? (
              <Menu width={340} items={accountItems} trigger={(open) => (
                <button type="button" className="cmp-from" onClick={open}>
                  {account && <ProviderIcon id={account.provider} size={20} />}
                  <span className="ellipsis">{account ? `${account.name ? `${account.name} ` : ''}<${account.email}>` : '—'}</span>
                  <ChevronDown size={15} />
                </button>
              )} />
            ) : <span className="field-error">{t('editor.noAccount')}</span>}
          </div>
          <RecipientField label={t('editor.to')} value={to} onChange={setTo} suggestions={suggestions} quick={toQuick} quickAlways
            extra={<span className="cmp-ccbtns">
              {!showCc && <button type="button" onClick={() => setShowCc(true)}>{t('editor.cc')}</button>}
              {!showBcc && <button type="button" onClick={() => setShowBcc(true)}>{t('editor.bcc')}</button>}
            </span>} />
          {showCc && <RecipientField label={t('editor.cc')} value={cc} onChange={setCc} suggestions={suggestions} quick={ccQuick} />}
          {showBcc && <RecipientField label={t('editor.bcc')} value={bcc} onChange={setBcc} suggestions={suggestions} quick={ccQuick} />}
          <div className={`cmp-row cmp-subject-row ${subject.trim() ? '' : 'is-empty'}`}>
            <input className="cmp-subject" value={subject} onChange={(e) => setSubject(e.target.value)}
              placeholder={t('editor.subject')} aria-label={t('editor.subject')} />
            <IconButton size="sm" label={t('editor.suggestSubject')} icon={<Bot size={15} />} onClick={() => void suggestSubject()} className="cmp-ai-subject" />
          </div>
        </div>

        {editor && tab === 'edit' && <Toolbar editor={editor} onTool={onTool} onAi={aiOnSelection} />}
        {editor && tab === 'edit' && <TableBar editor={editor} onChart={() => openChart(editor)} />}

        <div className="cmp-body">
          <div className={`cmp-editor ${tab !== 'edit' ? 'is-hidden' : ''} ${cstyle.fontId ? 'has-font' : ''}`} style={styleVars(cstyle)}>
            {!ready && <div className="cmp-loading"><Spinner /></div>}
            <EditorContent editor={editor} />
            {editor && <SelectionBubble editor={editor} onTool={onTool} onAi={aiOnSelection} onSavePhrase={(text) => setPhraseDraft(text)} />}
            {phraseDraft !== null && <PhraseDialog initial={{ text: phraseDraft }} onClose={() => setPhraseDraft(null)} onSaved={() => { if (editor) { refreshWritingSuggestion(editor.view); setTimeout(() => editor.commands.focus(), 50); } }} />}
            {editor && <ImageBar editor={editor} onReplace={() => replaceImageInput.current?.click()}
              onAlt={() => setDialog({ kind: 'imgAlt', value: (editor.getAttributes('image').alt as string) ?? '' })}
              onLink={() => setDialog({ kind: 'imgLink', value: (editor.getAttributes('image').href as string) ?? '' })} />}
          </div>
          {tab !== 'edit' && preview && (
            <div className="cmp-preview">
              {tab === 'text' ? <pre className="cmp-plain">{preview.text}</pre> : (
                <div className={`cmp-frame-wrap ${tab}`}>
                  <iframe className="cmp-frame" title={t('editor.preview')} sandbox="allow-popups" srcDoc={preview.html} />
                </div>
              )}
            </div>
          )}
          {dragOver && <div className="cmp-drop"><Upload size={28} /><span>{t('editor.dropFiles')}</span></div>}
          {aiBusy && <div className="cmp-ai-busy"><Bot size={14} /> {t('ai.working')}</div>}
        </div>

        {(attachments.length > 0 || loadingFwd) && (
          <div className="cmp-attachments">
            {attachments.map((a) => (
              <span key={a.id} className="att-chip" title={`${a.filename} · ${t('editor.att.preview')}`}>
                <button type="button" className="att-open" onClick={() => setPreviewAtt(a)} aria-label={`${t('editor.att.preview')}: ${a.filename}`}>
                  <span className="att-icon">{mimeIcon(a.mime)}</span>
                  <span className="att-name ellipsis">{a.filename}</span>
                </button>
                <span className="att-size">{fmtSize(a.size)}</span>
                <button type="button" aria-label={t('common.delete')} onClick={() => setAttachments(attachments.filter((x) => x.id !== a.id))}><X size={13} /></button>
              </span>
            ))}
            {loadingFwd && <span className="att-chip is-loading"><Spinner size={14} /> {t('editor.loadingAttachments')}</span>}
            {totalSize > MAX_TOTAL && <span className="att-warn"><TriangleExclamationPoint size={14} /> {t('editor.tooBig', { s: fmtSize(totalSize) })}</span>}
          </div>
        )}

        <footer className="cmp-foot">
          <div className="cmp-send">
            <Button variant="primary" icon={canArchive && archiveDefault ? <Archive size={16} /> : <Send size={16} />}
              onClick={() => void send()} title={t('editor.sendHint')} disabled={!accounts.length}>
              {t(canArchive && archiveDefault ? 'editor.sendArchive' : 'editor.send')}
            </Button>
            <Menu width={280} items={scheduleItems} trigger={(open) => (
              <button type="button" className="btn btn-primary btn-md cmp-send-more" aria-label={t('editor.scheduleMenu')} title={t('editor.scheduleMenu')} onClick={open} disabled={!accounts.length}><ChevronDown size={16} /></button>
            )} />
          </div>
          {canArchive && <Button onClick={() => void send(undefined, false, !archiveDefault)}
            icon={archiveDefault ? <Send size={16} /> : <Archive size={16} />} disabled={!accounts.length}>
            {t(archiveDefault ? 'editor.send' : 'editor.sendArchive')}
          </Button>}
          <Segmented size="sm" value={tab} onChange={setTab} options={[
            { value: 'edit', label: '', icon: <PenLine size={15} />, title: t('editor.edit') },
            { value: 'desktop', label: '', icon: <Monitor size={15} />, title: `${t('editor.preview')} · ${t('editor.desktop')}` },
            { value: 'mobile', label: '', icon: <Smartphone size={15} />, title: `${t('editor.preview')} · ${t('editor.mobile')}` },
            { value: 'text', label: '', icon: <FileText size={15} />, title: t('editor.plainText') },
          ]} />
          <span className="cmp-tab-label">{tab === 'edit' ? '' : <><Eye size={13} /> {tab === 'text' ? t('editor.plainText') : `${t('editor.preview')} · ${t(tab === 'desktop' ? 'editor.desktop' : 'editor.mobile')}`}</>}</span>
          <span className="grow" />
          <button type="button" className={`cmp-attach-btn ${attachments.length ? 'has-files' : ''}`} title={t('editor.attachHint')} onClick={() => fileInput.current?.click()}>
            <Paperclip size={16} />
            <span>{t('editor.attachBtn')}</span>
            {attachments.length > 0 && <span className="cmp-attach-count">{attachments.length}</span>}
          </button>
          <IconButton label={t('editor.discard')} icon={<Trash2 size={17} />} onClick={() => void discard()} />
        </footer>

        <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          handleImages(files);
        }} />
        <input ref={replaceImageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f || !editor) return;
          try { editor.chain().focus().updateAttributes('image', { src: await imageForEmail(f), alt: f.name }).run(); } catch { toast(t('sig.badImage'), 'error'); }
        }} />
        <input ref={fileInput} type="file" multiple hidden onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; routeFiles(files); }} />
      </section>
  );

  return (
    <>
      {win === 'max' && <div className="cmp-scrim" onClick={() => setWin('normal')} />}
      {inlineNow && cw.slot ? createPortal(sectionEl, cw.slot) : sectionEl}
      {imgAsk && <ImageChoiceDialog files={imgAsk} onClose={() => setImgAsk(null)} onChoose={(c, remember) => { if (remember) setRememberedImageChoice(c); applyImageChoice(imgAsk, c); setImgAsk(null); }} />}
      {previewAtt && <FilePreview name={previewAtt.filename} mime={previewAtt.mime} dataBase64={previewAtt.data} onClose={() => setPreviewAtt(null)} />}
      <SlashMenu />
      <MentionMenu />

      {dialog?.kind === 'link' && editor && (
        <LinkDialog initial={linkInit()} onClose={() => setDialog(null)}
          onRemove={editor.isActive('link') ? () => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setDialog(null); } : undefined}
          onSubmit={(url, text) => {
            const { empty } = editor.state.selection;
            if (empty && !editor.isActive('link')) editor.chain().focus().insertContent({ type: 'text', text: text || url, marks: [{ type: 'link', attrs: { href: url } }] }).insertContent(' ').run();
            else editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
            setDialog(null);
          }} />
      )}
      {dialog?.kind === 'button' && editor && <ButtonDialog onClose={() => setDialog(null)} onSubmit={(b) => { editor.chain().focus().insertContent({ type: 'emailButton', attrs: b }).run(); setDialog(null); }} />}
      {dialog?.kind === 'poll' && editor && (
        <PollDialog email={account?.email ?? ''} onClose={() => setDialog(null)} onSubmit={(p) => {
          editor.chain().focus().insertContent({ type: 'poll', attrs: { data: JSON.stringify({ ...p, label: t('dlg.poll.answer') }) } }).run();
          setDialog(null);
        }} />
      )}
      {dialog?.kind === 'meeting' && editor && (
        <MeetingDialog onClose={() => setDialog(null)} onSubmit={async (m) => {
          editor.chain().focus().insertContent({ type: 'meeting', attrs: { data: JSON.stringify({ ...m, joinLabel: t('dlg.meeting.join'), locale: locales[lang] }) } }).run();
          setDialog(null);
          try {
            await api.put('events', { id: `ev-${Date.now().toString(36)}`, title: m.title, start: m.start, end: m.end, location: m.location || m.link, description: [m.notes, m.link].filter(Boolean).join('\n'), calendarId: 'local', reminders: [{ minutes: 15, channel: 'app' }], attendees: toAddr(to).map((a) => a.email) });
            toast(t('dlg.meeting.created'), 'success');
          } catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
        }} />
      )}
      {dialog?.kind === 'emoji' && editor && <EmojiDialog onClose={() => setDialog(null)} onPick={(em) => { editor.chain().focus().insertContent(em).run(); setDialog(null); }} />}
      {dialog?.kind === 'iconBank' && editor && (
        <IconBankDialog onClose={() => setDialog(null)} onPick={(p) => {
          if (p.kind === 'emoji') editor.chain().focus().insertContent(p.value).run();
          else if (p.dataUrl) editor.chain().focus().insertContent({ type: 'image', attrs: { src: p.dataUrl, alt: p.value, width: p.size ?? 48 } }).run();
          setDialog(null);
        }} />
      )}
      {dialog?.kind === 'record' && <RecordDialog kind={dialog.media} onClose={() => setDialog(null)} onDone={(r) => { setDialog(null); void insertRecording(r); }} />}
      {dialog?.kind === 'youtube' && <YouTubeDialog initialUrl={dialog.url} onClose={() => setDialog(null)} onInsert={(y) => { setDialog(null); void insertYouTube(y); }} />}
      {dialog?.kind === 'embed' && editor && (
        <EmbedDialog onClose={() => setDialog(null)}
          onEmbed={(em) => { editor.chain().focus().insertContent({ type: 'embed', attrs: { data: JSON.stringify({ ...em, cta: t('emb.open') }) } }).run(); setDialog(null); }}
          onCode={(code) => { editor.chain().focus().insertContent({ type: 'codeBlock', content: [{ type: 'text', text: code }] }).run(); setDialog(null); }} />
      )}
      {dialog?.kind === 'chart' && editor && (
        <ChartDialog data={dialog.data} onClose={() => setDialog(null)} onInsert={(png, title) => {
          const at = Math.min(dialog.data.end, editor.state.doc.content.size);
          editor.chain().focus().insertContentAt(at, { type: 'image', attrs: { src: png, alt: title || t('chart.title'), width: 600, align: 'center' } }).run();
          setDialog(null);
        }} />
      )}
      {dialog?.kind === 'saveTemplate' && <SaveTemplateDialog initialName={subject.trim()} onClose={() => setDialog(null)} onSave={(m) => { setDialog(null); void saveAsTemplate(m).catch((e) => toast(t('common.error', { e: String(e) }), 'error')); }} />}
      {(dialog?.kind === 'imgAlt' || dialog?.kind === 'imgLink') && editor && (
        <SmallInputDialog title={t(dialog.kind === 'imgAlt' ? 'img.alt' : 'img.link')} hint={dialog.kind === 'imgAlt' ? t('img.altHint') : undefined}
          icon={dialog.kind === 'imgAlt' ? <Type size={20} /> : <Link2 size={20} />} initial={dialog.value} placeholder={dialog.kind === 'imgLink' ? 'https://' : ''}
          onClose={() => setDialog(null)}
          onSubmit={(v) => {
            if (dialog.kind === 'imgAlt') editor.chain().focus().updateAttributes('image', { alt: v }).run();
            else editor.chain().focus().updateAttributes('image', { href: v && !/^(https?:|mailto:)/i.test(v) ? `https://${v}` : v }).run();
            setDialog(null);
          }} />
      )}
      {ctx.element}
      {dialog?.kind === 'templateDesign' && editor && createPortal(
        <div className="cmp-design-overlay">
          <Suspense fallback={<div className="boot"><Spinner /></div>}>
            <TemplateBuilder initial={dialog.design} name={dialog.name} saveLabel={t('tpl.useDesign')} onClose={() => setDialog(null)}
              onSave={(design, name, html) => {
                const pos = dialog.getPos();
                const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
                if (pos === undefined || node?.type.name !== 'rawHtml') return false;
                editor.commands.command(({ tr }) => {
                  tr.setNodeMarkup(pos, undefined, { ...node.attrs, html, design: JSON.stringify(design), templateName: name });
                  return true;
                });
                setDialog(null);
              }} />
          </Suspense>
        </div>, document.body,
      )}
      {dialog?.kind === 'template' && editor && <TemplateDialog onClose={() => setDialog(null)} onPick={(tpl) => { insertTemplate(editor, tpl); setDialog(null); }} />}
      {(dialog?.kind === 'aiWrite' || dialog?.kind === 'aiTemplate') && editor && (
        <AiWorkDialog draft={editor.getText({ blockSeparator: '\n', textSerializers: { rawHtml: ({ node }) => htmlToText(String(node.attrs.html ?? '')) } })} selected={editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, '\n')}
          source={init.source} onClose={() => setDialog(null)}
          onApply={(html, replace) => {
            const chain = editor.chain().focus();
            if (!replace) chain.setTextSelection(editor.state.selection.to);
            chain.insertContent(html).run();
            setDialog(null);
          }}
          onSchedule={(html, initial) => {
            if (html) editor.chain().focus().setTextSelection(editor.state.selection.to).insertContent(html).run();
            setDialog({ kind: 'schedule', initial });
          }} />
      )}
      {dialog?.kind === 'schedule' && <ScheduleDialog initial={dialog.initial} onClose={() => setDialog(null)} onSubmit={(d) => { setDialog(null); void send(d); }} />}
      {dialog?.kind === 'scheduled' && <ScheduledListDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'close' && renderCloseDialog()}
      {dialog?.kind === 'noSubject' && (
        <Modal open onClose={() => setDialog(null)} title={t('editor.emptySubject')} icon={<Mail size={20} />} width={420}
          footer={<><Button onClick={() => setDialog(null)}>{t('common.cancel')}</Button><Button variant="primary" icon={<Send size={15} />} onClick={() => { const at = dialog.schedule; setDialog(null); void send(at, true, dialog.archive); }}>{t('editor.sendAnyway')}</Button></>}>
          <span />
        </Modal>
      )}
      {ai && (
        <AiResultDialog state={ai} actions={AI_ACTIONS.map((a) => ({ value: a, label: t(aiActionLabelKey(a)) }))}
          onAction={(a) => runAdjust(a, ai.scope, { from: ai.from, to: ai.to }, ai.original)}
          onRetry={() => runAdjust(ai.action, ai.scope, { from: ai.from, to: ai.to }, ai.original)}
          onClose={() => setAi(null)} onReplace={() => applyAi('replace')} onInsert={() => applyAi('insert')} />
      )}
    </>
  );
}

function quotedNode(src: MessageFull, mode: ComposerInit['mode'], lang: 'pt' | 'en' | 'es') {
  const tl = (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
  const date = new Date(src.date).toLocaleString(locales[lang], { dateStyle: 'medium', timeStyle: 'short' });
  const body = src.html ? (src.html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? src.html) : `<p>${(src.text ?? src.snippet ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`;
  const who = src.from.name || src.from.email;
  const header = mode === 'forward'
    ? [tl('editor.forwardHeader'), `${tl('editor.fwdFrom')}: ${who} <${src.from.email}>`, `${tl('editor.fwdDate')}: ${date}`, `${tl('editor.fwdSubject')}: ${src.subject}`, `${tl('editor.fwdTo')}: ${src.to.map((a) => a.email).join(', ')}`].join('\n')
    : tl('editor.quoteHeader', { d: date, n: who, e: src.from.email });
  return { type: 'quoted', attrs: { kind: mode === 'forward' ? 'forward' : 'reply', header, html: body } };
}

// exportado para testes/integração
export { enc, dec };

function SmallInputDialog({ title, hint, icon, initial, placeholder, onClose, onSubmit }: { title: string; hint?: string; icon: React.ReactNode; initial: string; placeholder?: string; onClose: () => void; onSubmit: (v: string) => void }) {
  const t = useT();
  const [v, setV] = useState(initial);
  return (
    <Modal open onClose={onClose} title={title} icon={icon} width={460}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" onClick={() => onSubmit(v.trim())}>{t('common.apply')}</Button></>}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(v.trim()); }}>
        <Input value={v} autoFocus placeholder={placeholder} hint={hint} label={title} onChange={(e) => setV(e.target.value)} />
      </form>
    </Modal>
  );
}
