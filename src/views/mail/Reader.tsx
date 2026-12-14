import { distinctThreadMessages } from './threadMessages';
import { useEffect, useState, useRef } from 'react';
import { ChevronsDownUp, ChevronsUpDown, FileDown, FolderInput, FileType2, MoreVertical, Printer, UserPlus } from 'lucide-react';
import { runExport } from '../../lib/exportMail';
import { NeuroIcon } from '../../ui/NeuroIcon';
import {
  Archive, ArrowLeft, Bot, CalendarPlus, ChevronDown, ChevronUp, Download, FileText, Forward, Inbox, ListChecks, MailOpen, MoreHorizontal,
  Paperclip, Reply, ReplyAll, ShieldAlert, BrainCircuit, Star, Tags, Trash2, Languages, MailX, Folders,
} from 'lucide-react';
import '../../i18n/tasks';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api, isTauri } from '../../lib/api';
import { aiRun, parseTags } from '../../lib/ai';
import { formatFullDate, formatSize } from '../../lib/format';
import type { MessageFull, MessageSummary, Tag } from '../../lib/types';
import { Avatar, Button, Empty, IconButton, Menu, Spinner } from '../../ui';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { LIcon } from '../../ui/LIcon';
import { MessageBody } from './MessageBody';
import { CategoryMenuItems, SnoozeButton, TagButton } from './menus';
import { openMoveDialog } from './MoveFolder';
import { mailActions } from './actions';
import { reloadTags } from '../../lib/bootstrap';
import { mailKind } from '../../lib/mailIcons';
import { accountLabel } from '../../lib/accountLabel';
import { FilePreview, canPreview } from '../../ui/FilePreview';
import { ContactQuick } from '../contacts/ContactQuick';
import { AttachmentZipButton } from './AttachmentZipButton';
import { MessageAddresses } from './MessageAddresses';
import { ListPlus } from 'lucide-react';

function TagChips({ ids }: { ids: string[] }) {
  const tags = useApp((s) => s.tags);
  return <>{ids.map((id) => tags.find((t) => t.id === id)).filter(Boolean).map((tag) => <span key={tag!.id} className="chip" style={{ ['--chip' as string]: tag!.color }}><LIcon name={tag!.icon ?? 'tag'} size={12} />{tag!.name}</span>)}</>;
}

function AttachmentList({ msg }: { msg: MessageFull }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const files = msg.attachments.filter((a) => !a.inline);
  const [pvPos, setPvPos] = useState<number | null>(null);
  const [pvData, setPvData] = useState<string | undefined>(undefined);
  const [pvLoading, setPvLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  // Cache em memória dos anexos já abertos nesta mensagem (troca instantânea no carrossel)
  const dataCache = useRef(new Map<number, string>());
  const reqSeq = useRef(0);
  // Caminhos temporários dos anexos, para arrastar como arquivo (gerenciador de arquivos ou outros apps)
  const paths = useRef(new Map<number, string>());
  const prepare = (index: number, filename: string) => {
    if (!isTauri || paths.current.has(index)) return;
    paths.current.set(index, '');
    void api.attachmentTemp(msg.id, index, filename).then((p) => paths.current.set(index, p)).catch(() => paths.current.delete(index));
  };
  useEffect(() => {
    paths.current = new Map();
    dataCache.current = new Map();
    setPvPos(null);
    setPvData(undefined);
    if (isTauri && files.length <= 6) files.forEach((a) => prepare(a.index, a.filename));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg.id]);

  const loadAttachmentData = async (att: { index: number; filename: string; mime: string }) => {
    const hit = dataCache.current.get(att.index);
    if (hit !== undefined) return hit;
    const data = await api.attachmentData(msg.id, att.index);
    dataCache.current.set(att.index, data);
    return data;
  };

  const openAt = async (pos: number) => {
    const att = files[pos];
    if (!att) return;
    if (files.length === 1 && !canPreview(att.filename, att.mime)) {
      void save(att.index, att.filename, att.mime);
      return;
    }
    const seq = ++reqSeq.current;
    setPvPos(pos);
    if (!canPreview(att.filename, att.mime)) {
      setPvData(undefined);
      setPvLoading(false);
      return;
    }
    const cached = dataCache.current.get(att.index);
    if (cached !== undefined) {
      setPvData(cached);
      setPvLoading(false);
    } else {
      setPvData(undefined);
      setPvLoading(true);
      try {
        const data = await loadAttachmentData(att);
        if (reqSeq.current === seq) setPvData(data);
      } catch (e) {
        if (reqSeq.current === seq) toast(t('common.error', { e: String(e) }), 'error');
      } finally {
        if (reqSeq.current === seq) setPvLoading(false);
      }
    }
    // Pré-carrega em segundo plano os anexos vizinhos (até 10 MB) para passar de um para o outro sem espera
    if (files.length > 1) {
      const neighbors = [files[(pos + 1) % files.length], files[(pos - 1 + files.length) % files.length]];
      for (const n of neighbors) {
        if (n && n.index !== att.index && canPreview(n.filename, n.mime) && (n.size ?? 0) <= 10 * 1024 * 1024 && !dataCache.current.has(n.index)) {
          void loadAttachmentData(n).catch(() => {});
        }
      }
    }
  };

  const dragStart = (e: React.DragEvent, a: { index: number; filename: string; mime: string }) => {
    const p = paths.current.get(a.index);
    if (!p) { prepare(a.index, a.filename); e.preventDefault(); toast(t('mail.dragPreparing'), 'info'); return; }
    const uri = `file://${p.split('/').map(encodeURIComponent).join('/')}`;
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/uri-list', uri);
    e.dataTransfer.setData('text/plain', p);
    e.dataTransfer.setData('application/x-gcp-attachment', JSON.stringify({ messageId: msg.id, index: a.index, name: a.filename, mime: a.mime }));
  };
  if (!files.length) return null;
  const save = async (index: number, filename: string, mime: string) => {
    try {
      if (isTauri) {
        const { save: dlg } = await import('@tauri-apps/plugin-dialog');
        const { filtersFor, needsPluginWrite, base64ToBytes, writePickedFile } = await import('../../lib/saveAs');
        const path = await dlg({ defaultPath: filename, filters: filtersFor(filename) });
        if (!path) return;
        // Android: grava onde a pessoa escolheu (qualquer pasta), pelo plugin de arquivos
        if (needsPluginWrite(path)) await writePickedFile(path, base64ToBytes(await api.attachmentData(msg.id, index)));
        else await api.saveAttachment(msg.id, index, path);
        toast(t('mail.saved'), 'success');
      } else {
        const b64 = await api.attachmentData(msg.id, index);
        const a = document.createElement('a');
        a.href = `data:${mime};base64,${b64}`;
        a.download = filename;
        a.click();
      }
    } catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
  };
  const current = pvPos !== null ? files[pvPos] : null;
  return (
    <div className={`attachments ${showAll ? 'show-all' : ''} ${listOpen ? '' : 'is-closed'}`}>
      <button type="button" className="attachments-head" onClick={() => setListOpen(!listOpen)} aria-expanded={listOpen}>
        <Paperclip size={15} /> {t('mail.attachments', { n: files.length })}
        {listOpen ? <ChevronUp size={15} className="attachments-chev" /> : <ChevronDown size={15} className="attachments-chev" />}
      </button>
      {listOpen && <div className="attachments-zip"><AttachmentZipButton ids={[msg.id]} /></div>}
      <div className="attachments-grid">
        {files.map((a, k) => (
          <button key={a.index} className={`attachment ${k >= 2 ? 'att-extra' : ''}`} draggable={isTauri} onPointerEnter={() => prepare(a.index, a.filename)} onDragStart={(e) => dragStart(e, a)}
            onClick={() => void openAt(k)} title={isTauri ? `${t('mail.preview')} · ${t('mail.dragHint')}` : t('mail.preview')}>
            <span className="attachment-icon"><FileText size={18} /></span>
            <span className="attachment-text"><strong className="ellipsis">{a.filename}</strong><small>{formatSize(a.size)}</small></span>
            <span role="button" tabIndex={0} className="attachment-dl" title={t('mail.save')} aria-label={t('mail.save')} onClick={(e) => { e.stopPropagation(); void save(a.index, a.filename, a.mime); }}><Download size={16} /></span>
          </button>
        ))}
      </div>
      {files.length > 2 && listOpen && (
        <button type="button" className="att-more" onClick={() => setShowAll(!showAll)}>
          {showAll ? <><ChevronUp size={15} /> {t('mail.showLess')}</> : <><ChevronDown size={15} /> {t('mail.showAllAtt', { n: files.length })}</>}
        </button>
      )}
      {current && pvPos !== null && (
        <FilePreview
          name={current.filename}
          mime={current.mime}
          dataBase64={pvData}
          loading={pvLoading}
          items={files.map((f) => ({ name: f.filename, mime: f.mime, size: f.size }))}
          currentIndex={pvPos}
          onNavigate={(next) => void openAt(next)}
          onClose={() => setPvPos(null)}
          onSave={() => void save(current.index, current.filename, current.mime)}
          extraFooter={files.length > 1 ? <AttachmentZipButton compact ids={[msg.id]} /> : undefined}
        />
      )}
    </div>
  );
}

function AiBox({ msg, onClose }: { msg: MessageFull; onClose: () => void }) {
  const t = useT();
  const s = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ kind: string; text: string } | null>(null);
  const input = `De: ${msg.from.name ?? ''} <${msg.from.email}>\nAssunto: ${msg.subject}\n\n${msg.text || msg.snippet}`.slice(0, 12000);
  const run = async (kind: 'summarize' | 'tasks' | 'tags' | 'reply' | 'translate' | 'classify') => {
    setBusy(kind); setResult(null);
    try {
      const target = s.lang === 'pt' ? 'en' : 'pt';
      const text = await aiRun(kind, input, kind === 'translate' ? { target: s.lang === 'pt' ? 'pt' : s.lang } : {});
      setResult({ kind, text });
      void target;
    } catch (e) { s.toast(String(e instanceof Error ? e.message : e), 'error', { label: t('nav.settings'), run: () => s.go('settings') }); }
    finally { setBusy(null); }
  };
  const applyTags = async () => {
    if (!result) return;
    const names = parseTags(result.text);
    const ids: string[] = [];
    for (const n of names) {
      let tag = s.tags.find((x) => x.name.toLowerCase() === n);
      if (!tag) { tag = { id: `tag-${Date.now().toString(36)}-${ids.length}`, name: n, color: '#5e3feb', icon: 'tag' } as Tag; await api.put('tags', tag); }
      ids.push(tag.id);
    }
    await api.updateLocal([msg.id], { addTags: ids });
    await reloadTags();
    s.refresh();
    onClose();
  };
  const applyCategory = async () => {
    if (!result) return;
    const c = result.text.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (s.categories.some((x) => x.id === c)) { await api.updateLocal([msg.id], { category: c }); s.refresh(); onClose(); }
  };
  const actions: [Parameters<typeof run>[0], string, React.ReactNode][] = [
    ['summarize', t('ai.summarize'), <BrainCircuit size={15} />],
    ['tasks', t('ai.tasks'), <ListChecks size={15} />],
    ['tags', t('ai.suggestTags'), <Tags size={15} />],
    ['reply', t('ai.smartReply'), <Reply size={15} />],
    ['translate', t('ai.translate'), <Languages size={15} />],
    ['classify', t('ai.classify'), <Folders size={15} />],
  ];
  return (
    <div className="ai-box">
      <div className="ai-box-actions">
        {actions.map(([k, label, icon]) => <Button key={k} size="sm" variant={result?.kind === k ? 'soft' : 'secondary'} icon={busy === k ? <Spinner size={14} /> : icon} onClick={() => void run(k)} disabled={!!busy}>{label}</Button>)}
      </div>
      {busy && <p className="muted ai-working"><Spinner size={14} /> {t('ai.working')}</p>}
      {result && (
        <div className="ai-result">
          <div className="section-label"><Bot size={13} /> {t('ai.result')}</div>
          <div className="ai-result-text">{result.text}</div>
          <div className="row wrap">
            {result.kind === 'tags' && <Button size="sm" variant="primary" onClick={() => void applyTags()}>{t('ai.applyTags')}</Button>}
            {result.kind === 'classify' && <Button size="sm" variant="primary" onClick={() => void applyCategory()}>{t('common.apply')}</Button>}
            {result.kind === 'reply' && <Button size="sm" variant="primary" icon={<Reply size={15} />} onClick={() => s.openComposer({ mode: 'reply', source: msg, html: result.text.split('\n').map((l) => `<p>${l}</p>`).join('') })}>{t('ai.useReply')}</Button>}
            <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(result.text)}>{t('common.copy')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ThreadItem({ m, expanded, onToggle, age, total }: { m: MessageSummary; expanded: boolean; onToggle: () => void; age: number; total: number }) {
  const t = useT();
  const [quick, setQuick] = useState(false);
  const [addresses, setAddresses] = useState(false);
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const [full, setFull] = useState<MessageFull | null>(null);
  useEffect(() => {
    if (!expanded || full) return;
    let alive = true;
    void api.message(m.id).then((f) => alive && setFull(f)).catch((e) => useApp.getState().toast(String(e), 'error'));
    return () => { alive = false; };
  }, [expanded, m.id, full]);
  const isMe = accounts.some((a) => a.email.toLowerCase() === m.from.email.toLowerCase());
  const [flagged, setFlagged] = useState(!!m.flagged);
  const respond = async (e: React.MouseEvent, mode: 'reply' | 'replyAll' | 'forward') => {
    e.stopPropagation();
    const src = full ?? await api.message(m.id).catch(() => null);
    if (src) useApp.getState().openComposer({ mode, source: src });
  };
  const getFull = async () => full ?? await api.message(m.id).catch(() => null);
  const respondTo = async (mode: 'reply' | 'replyAll' | 'forward') => { const src = await getFull(); if (src) useApp.getState().openComposer({ mode, source: src }); };
  const exportOne = async (kind: 'print' | 'pdf' | 'docx' | 'eml') => {
    const src = await getFull();
    if (!src) return;
    const acc = accounts.find((a) => a.id === src.accountId);
    await runExport(kind, [src], { title: src.subject, account: acc?.email });
  };
  const toggleStar = (e: React.MouseEvent) => { e.stopPropagation(); void mailActions.star([m], !flagged); setFlagged(!flagged); };
  // cor pela idade: 0 = mais recente (verde forte) … mais antigas cada vez mais neutras
  const strength = total > 1 ? Math.round(100 - (age / (total - 1)) * 85) : 100;
  return (
    <article className={`thread-item ${expanded ? 'is-open' : ''} ${age === 0 ? 'is-newest' : ''}`} style={{ ['--age' as string]: `${strength}%` }}>
      {quick && <ContactQuick name={m.from.name} email={m.from.email} onClose={() => setQuick(false)} />}
      {addresses && <MessageAddresses message={m} full={full} onClose={() => setAddresses(false)} />}
      <header className="thread-item-head" onClick={onToggle} role="button" tabIndex={0} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && onToggle()}>
        <Avatar name={m.from.name} email={m.from.email} size={38} />
        <div className="grow thread-item-meta">
          <div className="row">
            <strong className="ellipsis">{isMe ? `${m.from.name ?? m.from.email} (${t('mail.me')})` : m.from.name || m.from.email}</strong>
            {!isMe && <button className="contact-quick-btn" title={t('mail.saveContact')} aria-label={t('mail.saveContact')} onClick={(e) => { e.stopPropagation(); setQuick(true); }}><UserPlus size={14} /></button>}
            <button type="button" className="muted addr ellipsis thread-address-trigger" aria-label={t('mail.addressDetails')} onClick={(e) => { e.stopPropagation(); setAddresses(true); }}>&lt;{m.from.email}&gt;</button>
          </div>
          {expanded
            ? <button type="button" className="muted small thread-address-trigger thread-recipients" onClick={(e) => { e.stopPropagation(); setAddresses(true); }} aria-label={t('mail.addressDetails')}><span className="ellipsis">{t('mail.to')} {m.to.map((a) => a.name || a.email).join(', ')}{m.cc?.length ? ` · ${t('mail.cc')} ${m.cc.map((a) => a.name || a.email).join(', ')}` : ''}</span><ChevronDown size={14} /></button>
            : <div className="muted small ellipsis">{m.snippet}</div>}
        </div>
        <div className="thread-item-side">
          {age === 0 && total > 1 && <span className="thread-newest">{t('mail.newest')}</span>}
          {m.hasAttachments && <Paperclip size={14} className="muted" />}
          <time className="muted small">{formatFullDate(m.date, lang)}</time>
          <div className="thread-item-actions" onClick={(e) => e.stopPropagation()}>
            <IconButton size="sm" className={`ti-star ${flagged ? 'star-on' : ''}`} label={flagged ? t('mail.unstarMsg') : t('mail.starMsg')} icon={<Star size={16} fill={flagged ? 'currentColor' : 'none'} />} onClick={toggleStar} />
            <IconButton size="sm" className="ti-reply" label={t('mail.reply')} icon={<Reply size={16} />} onClick={(e) => void respond(e, 'reply')} />
            <IconButton size="sm" className="ti-replyall" label={t('mail.replyAll')} icon={<ReplyAll size={16} />} onClick={(e) => void respond(e, 'replyAll')} />
            <IconButton size="sm" className="ti-forward" label={t('mail.forward')} icon={<Forward size={16} />} onClick={(e) => void respond(e, 'forward')} />
            <Menu align="right" width={260} trigger={(o) => <IconButton size="sm" label={t('mail.more')} icon={<MoreVertical size={16} />} onClick={(e) => { e.stopPropagation(); o(); }} />}
              items={[
                { label: t('mail.reply'), icon: <Reply size={15} />, onClick: () => void respondTo('reply') },
                { label: t('mail.replyAll'), icon: <ReplyAll size={15} />, onClick: () => void respondTo('replyAll') },
                { label: t('mail.forward'), icon: <Forward size={15} />, onClick: () => void respondTo('forward') },
                { divider: true, label: '' },
                { label: t('exp.print'), icon: <Printer size={15} />, onClick: () => void exportOne('print') },
                { label: t('exp.pdf'), icon: <FileDown size={15} />, onClick: () => void exportOne('pdf') },
                { label: t('exp.docx'), icon: <FileType2 size={15} />, onClick: () => void exportOne('docx') },
                { label: t('exp.eml'), icon: <Download size={15} />, onClick: () => void exportOne('eml') },
              ]} />
          </div>
        </div>
      </header>
      {expanded && (
        <div className="thread-item-body">
          {!full ? <div className="row muted" style={{ padding: 20 }}><Spinner /> {t('common.loading')}</div> : (
            <>
              <MessageBody html={full.html} text={full.text} fromEmail={full.from.email} accountId={full.accountId} />
              <AttachmentList msg={full} />
            </>
          )}
        </div>
      )}
    </article>
  );
}

export function Reader({ onBack }: { onBack: () => void }) {
  const t = useT();
  const s = useApp();
  const id = s.selectedId;
  const [head, setHead] = useState<MessageFull | null>(null);
  const [thread, setThread] = useState<MessageSummary[]>([]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [aiOpen, setAiOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setHead(null); setThread([]); setAiOpen(false); setError('');
    (async () => {
      try {
        const m = await api.message(id);
        if (!alive) return;
        setHead(m);
        let list: MessageSummary[] = [m];
        if (s.settings.groupThreads) {
          const tl = await api.query({ threadId: m.threadId, accountIds: [m.accountId], limit: 100 }).catch(() => []);
          if (tl.length) {
            list = tl.some((copy) => copy.id === m.id) ? tl
              : [...tl, m].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
          }
        }
        if (!alive) return;
        setThread(list);
        const visible = distinctThreadMessages(list, id);
        const lastUnread = visible.filter((x) => !x.seen).map((x) => x.id);
        setOpen(Object.fromEntries([...lastUnread, visible[visible.length - 1].id, id].map((x) => [x, true])));
        const unseen = list.filter((x) => !x.seen).map((x) => x.id);
        if (unseen.length) setTimeout(() => { void api.setFlags(unseen, { seen: true }).then(() => useApp.getState().refresh()); }, 700);
      } catch (e) { if (alive) setError(String(e)); }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!id) return <Empty icon={<MailOpen size={28} />} title={t('mail.noSelection')} text={t('mail.noSelectionHint')} />;
  if (error) return <Empty icon={<MailX size={28} />} title={t('common.error', { e: '' })} text={error} />;
  if (!head) return <div className="boot"><Spinner size={24} /></div>;

  const acc = s.accounts.find((a) => a.id === head.accountId);
  const openReply = async (mode: 'reply' | 'replyAll' | 'forward') => {
    const last = msgs[msgs.length - 1];
    const full = last.id === head.id ? head : await api.message(last.id).catch(() => head);
    s.openComposer({ mode, source: full });
  };
  const kind = mailKind(head);
  const allCopies = thread.length ? thread : [head];
  const msgs = distinctThreadMessages(allCopies, head.id);
  const inArchive = head.archived || /archive|arquivo|all mail|todos/i.test(head.folder);
  const byNewest = [...msgs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((x) => x.id);
  const ageOf = (m: MessageSummary) => Math.max(0, byNewest.indexOf(m.id));
  const threadStarred = msgs.some((x) => x.flagged) || head.flagged;
  const exportThread = async (kind: 'print' | 'pdf' | 'docx') => {
    const fulls = (await Promise.all(msgs.map((x) => (x.id === head.id ? Promise.resolve(head) : api.message(x.id).catch(() => null))))).filter(Boolean) as MessageFull[];
    await runExport(kind, fulls, { title: head.subject, account: acc?.email });
  };
  const starThread = () => {
    const on = !threadStarred;
    void mailActions.star(allCopies, on);
    setThread(allCopies.map((x) => ({ ...x, flagged: on })));
    setHead({ ...head, flagged: on });
  };

  return (
    <div className="reader">
      <div className="reader-toolbar">
        <IconButton className="reader-back" label={t('mail.back')} icon={<ArrowLeft size={18} />} onClick={onBack} />
        {inArchive
          ? <IconButton label={t('mail.unarchive')} icon={<Inbox size={18} />} onClick={() => void mailActions.unarchive([head])} />
          : <IconButton label={t('mail.archive')} icon={<Archive size={18} />} onClick={() => void mailActions.archive([head])} />}
        <IconButton label={t('mail.delete')} icon={<Trash2 size={18} />} onClick={() => void mailActions.trash([head])} />
        <IconButton label={t('mail.spam')} icon={<ShieldAlert size={18} />} onClick={() => void mailActions.spam([head])} />
        <span className="toolbar-sep" />
        <IconButton label={t('mail.markUnread')} icon={<MailOpen size={18} />} onClick={() => { void mailActions.read([head], false); s.select(null); }} />
        <IconButton label={t('move.action')} icon={<FolderInput size={18} />} onClick={() => openMoveDialog(msgs)} />
        <SnoozeButton msgs={[head]} />
        <TagButton msgs={[head]} />
        <IconButton label={t('mail.toNeuro')} icon={<NeuroIcon size={18} />} onClick={() => mailActions.neuro(msgs)} />
        <TaskListMenu msg={head} />
        <span className="grow" />
        <Button size="sm" variant={aiOpen ? 'soft' : 'secondary'} icon={<BrainCircuit size={15} />} onClick={() => setAiOpen(!aiOpen)}>IA</Button>
        <Menu align="right" width={250} trigger={(o) => <IconButton label={t('mail.more')} icon={<MoreHorizontal size={18} />} onClick={o} />}
          items={[
            { label: t('mail.reply'), icon: <Reply size={15} />, onClick: () => s.openComposer({ mode: 'reply', source: head }) },
            { label: t('mail.replyAll'), icon: <ReplyAll size={15} />, onClick: () => s.openComposer({ mode: 'replyAll', source: head }) },
            { label: t('mail.forward'), icon: <Forward size={15} />, onClick: () => s.openComposer({ mode: 'forward', source: head }) },
            { divider: true, label: '' },
            { label: msgs.length > 1 ? t('exp.printAll') : t('exp.print'), icon: <Printer size={15} />, onClick: () => void exportThread('print') },
            { label: msgs.length > 1 ? t('exp.pdfAll') : t('exp.pdf'), icon: <FileDown size={15} />, onClick: () => void exportThread('pdf') },
            { label: msgs.length > 1 ? t('exp.docxAll') : t('exp.docx'), icon: <FileType2 size={15} />, onClick: () => void exportThread('docx') },
            { divider: true, label: '' },
            { label: t('mail.createTask'), icon: <ListChecks size={15} />, onClick: () => void import('../tasks/TaskListPicker').then((m) => m.askTaskList([head])) },
            { label: t('mail.createEvent'), icon: <CalendarPlus size={15} />, onClick: () => void import('../../lib/reminders').then((m) => m.createEventFromMessage(head)) },
            ...CategoryMenuItems([head]),
            ...(head.listUnsubscribe ? [{ divider: true, label: '' }, { label: t('mail.unsubscribe'), icon: <MailX size={15} />, onClick: () => void unsubscribe(head) }] : []),
          ]} />
      </div>

      <div className="reader-scroll">
        <div className="reader-head">
          <h1 className="reader-subject">{head.subject || t('mail.noSubject')}</h1>
          <div className="reader-details">
            <div className="reader-meta">
              <span className="kind-icon" style={{ ['--kind' as string]: kind.color }} title={kind.kind}><LIcon name={kind.icon} size={20} /></span>
              {acc && <span className="chip" style={{ ['--chip' as string]: acc.color ?? '#5e3feb' }}><ProviderIcon id={acc.provider} size={14} />{accountLabel(acc)}</span>}
              <TagChips ids={head.tags} />
              {msgs.length > 1 && <span className="badge">{t('mail.inThread', { n: msgs.length })}</span>}
            </div>
            <div className="reader-actions">
              {msgs.length > 1 && (() => {
                const allOpen = msgs.every((x) => open[x.id]);
                return <IconButton label={allOpen ? t('mail.collapseAll') : t('mail.expandAll')} icon={allOpen ? <ChevronsDownUp size={19} /> : <ChevronsUpDown size={19} />}
                  onClick={() => setOpen(allOpen ? { __all: true } : { __all: true, ...Object.fromEntries(msgs.map((x) => [x.id, true])) })} />;
              })()}
              <IconButton label={msgs.length > 1 ? t('exp.printAll') : t('exp.print')} icon={<Printer size={19} />} onClick={() => void exportThread('print')} />
              <Menu align="right" width={270} trigger={(o) => <IconButton label={t('exp.export')} icon={<FileDown size={19} />} onClick={o} />}
                items={[
                  { label: msgs.length > 1 ? t('exp.printAll') : t('exp.print'), icon: <Printer size={15} />, onClick: () => void exportThread('print') },
                  { label: msgs.length > 1 ? t('exp.pdfAll') : t('exp.pdf'), icon: <FileDown size={15} />, onClick: () => void exportThread('pdf') },
                  { label: msgs.length > 1 ? t('exp.docxAll') : t('exp.docx'), icon: <FileType2 size={15} />, onClick: () => void exportThread('docx') },
                  ...(msgs.length === 1 ? [{ label: t('exp.eml'), icon: <Download size={15} />, onClick: () => void runExport('eml', [head], { title: head.subject }) }] : []),
                ]} />
              <IconButton label={threadStarred ? (msgs.length > 1 ? t('mail.unstarThread') : t('mail.unstar')) : (msgs.length > 1 ? t('mail.starThread') : t('mail.star'))} icon={<Star size={19} fill={threadStarred ? 'currentColor' : 'none'} />} className={threadStarred ? 'star-on' : ''} onClick={starThread} />
            </div>
          </div>
        </div>
        <div className="reply-actions">
          <Button className="btn-reply" icon={<Reply size={16} />} onClick={() => void openReply('reply')}>{t('mail.reply')}</Button>
          <Button className="btn-replyall" icon={<ReplyAll size={16} />} onClick={() => void openReply('replyAll')} title={t('mail.replyAll')}><b className="lbl-long">{t('mail.replyAll')}</b><b className="lbl-short">{t('mail.replyAllShort')}</b></Button>
          <Button className="btn-forward" icon={<Forward size={16} />} onClick={() => void openReply('forward')}>{t('mail.forward')}</Button>
        </div>
        <div id="reader-compose-slot" />
        {aiOpen && <AiBox msg={head} onClose={() => setAiOpen(false)} />}
        {head.listUnsubscribe && (
          <div className="unsub-bar"><MailX size={15} /><span className="grow">{t('mail.unsubscribe')}?</span><Button size="sm" variant="ghost" onClick={() => void unsubscribe(head)}>{t('mail.unsubscribe')}</Button></div>
        )}
        <div className="thread">
          {msgs.length > 3 && !open.__all && (
            <button className="thread-collapsed" onClick={() => setOpen({ ...open, __all: true })}><ChevronDown size={15} /> {t('mail.inThread', { n: msgs.length })}</button>
          )}
          {msgs.map((m, i) => {
            const hidden = msgs.length > 3 && !open.__all && i > 0 && i < msgs.length - 2 && !open[m.id];
            if (hidden) return null;
            return <ThreadItem key={m.id} m={m} age={ageOf(m)} total={msgs.length} expanded={!!open[m.id]} onToggle={() => setOpen({ ...open, [m.id]: !open[m.id] })} />;
          })}
        </div>
      </div>
    </div>
  );
}

async function unsubscribe(m: MessageSummary) {
  const s = useApp.getState();
  const header = m.listUnsubscribe ?? '';
  const mailto = header.match(/<mailto:([^>]+)>/i)?.[1];
  const http = header.match(/<(https:[^>]+)>/i)?.[1];
  if (mailto) {
    const [addr, query] = mailto.split('?');
    const subject = new URLSearchParams(query ?? '').get('subject') ?? 'unsubscribe';
    const r = await api.send({ accountId: m.accountId, to: [{ email: decodeURIComponent(addr) }], subject, html: '<p>unsubscribe</p>', text: 'unsubscribe', saveToSent: false }).catch(() => null);
    if (r?.ok) { s.toast(s.lang === 'pt' ? 'Pedido de descadastro enviado.' : 'Unsubscribe request sent.', 'success'); return; }
  }
  if (http) void api.openUrl(http);
}

/** Botão "Adicionar às tarefas" com escolha da lista (estilo Gmail → Google Tarefas). */
function TaskListMenu({ msg }: { msg: MessageSummary }) {
  const t = useT();
  const [lists, setLists] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    void import('../tasks/store').then(async (m) => { await m.useTasks.getState().load(); setLists(m.useTasks.getState().lists.map((l) => ({ id: l.id, name: l.name }))); });
  }, []);
  const add = (listId?: string) => void import('../tasks/store').then((m) => m.createTaskFromMessage(msg, listId));
  return (
    <Menu align="right" width={240} trigger={(o) => <IconButton label={t('mail.createTask')} icon={<ListPlus size={18} />} onClick={o} />}
      items={[
        ...lists.map((l) => ({ label: l.name || t('tk.defaultList'), icon: <ListChecks size={15} />, onClick: () => add(l.id) })),
        { label: t('tk.pickNew'), icon: <ListPlus size={15} />, onClick: () => void import('../tasks/TaskListPicker').then((m) => m.askTaskList([msg])) },
        { divider: true, label: '' },
        { label: t('mail.openTasks'), icon: <ListChecks size={15} />, onClick: () => useApp.getState().go('tasks') },
      ]} />
  );
}
