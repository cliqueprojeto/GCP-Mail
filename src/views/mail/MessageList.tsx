import { distinctThreadMessages, groupConversationCopies } from './threadMessages';
import { memo } from 'react';
import { Archive, CalendarPlus, FolderInput, Clock, Forward, ListChecks, MailOpen, Mail, MessagesSquare, Paperclip, Reply, ReplyAll, ShieldAlert, Star, Trash2, Users } from 'lucide-react';
import { useContextMenu, type ContextItem } from '../../ui/ContextMenu';
import { NeuroIcon } from '../../ui/NeuroIcon';
import { api } from '../../lib/api';
import { snoozePresets } from '../../lib/format';
import { categoryLabel } from './menus';
import { FileTypeIcon } from '../../ui/FileTypeIcon';
import { kindOfFile } from './AttachmentFilters';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { formatListDate, isGmailSnooze, sortDate } from '../../lib/format';
import type { MessageSummary } from '../../lib/types';
import { Avatar } from '../../ui';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { LIcon } from '../../ui/LIcon';
import { mailKind } from '../../lib/mailIcons';
import { openMoveDialog } from './MoveFolder';
import { mailActions } from './actions';

export interface ListItem {
  head: MessageSummary; // mensagem mais recente
  members: MessageSummary[];
  unique: MessageSummary[];
  unread: boolean;
  flagged: boolean;
  participants: string[];
}

export function groupThreads(list: MessageSummary[], enabled: boolean, myEmails: Set<string>): ListItem[] {
  if (!enabled) return list.map((m) => ({ head: m, members: [m], unique: [m], unread: !m.seen, flagged: m.flagged, participants: [m.from.name || m.from.email] }));
  const items: ListItem[] = [];
  for (const members of groupConversationCopies(list)) {
    members.sort((a, b) => sortDate(b).localeCompare(sortDate(a)));
    const unique = distinctThreadMessages(members);
    const names: string[] = [];
    for (const m of [...unique].reverse()) {
      const n = myEmails.has(m.from.email.toLowerCase()) ? '__me__' : (m.from.name || m.from.email).split(' ')[0];
      if (!names.includes(n)) names.push(n);
    }
    items.push({ head: unique[0], members, unique, unread: members.some((m) => !m.seen), flagged: members.some((m) => m.flagged), participants: names });
  }
  return items.sort((a, b) => sortDate(b.head).localeCompare(sortDate(a.head)));
}

const Row = memo(function Row({ item, active, checked, onOpen, onCheck, showAccount, onContext }: { item: ListItem; active: boolean; checked: boolean; onOpen: () => void; onCheck: (v: boolean, shift: boolean) => void; showAccount: boolean; onContext: (e: React.MouseEvent) => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const tags = useApp((s) => s.tags);
  const accounts = useApp((s) => s.accounts);
  const m = item.head;
  const kind = mailKind(m);
  const acc = showAccount ? accounts.find((a) => a.id === m.accountId) : undefined;
  const people = item.participants.map((p) => (p === '__me__' ? t('mail.me') : p)).join(', ');
  const msgTags = m.tags.map((id) => tags.find((x) => x.id === id)).filter(Boolean);
  return (
    <div className={`mrow ${item.unique.length > 1 ? 'is-thread' : ''} ${active ? 'is-active' : ''} ${item.unread ? 'is-unread' : ''} ${checked ? 'is-checked' : ''}`} onClick={onOpen} onContextMenu={onContext} role="option" aria-selected={active} tabIndex={-1}>
      <div className="mrow-lead" onClick={(e) => { e.stopPropagation(); onCheck(!checked, e.shiftKey); }}>
        <span className="mrow-avatar"><Avatar name={m.from.name} email={m.from.email} size={38} /></span>
        <span className="mrow-check"><input type="checkbox" checked={checked} readOnly aria-label="Selecionar" /></span>
        <span className="mrow-kind" style={{ ['--kind' as string]: kind.color }} title={kind.kind}><LIcon name={kind.icon} size={11} /></span>
      </div>
      <div className="mrow-main">
        <div className="mrow-top">
          {item.unread && <span className="unread-icon" title={t('mail.unread')} aria-label={t('mail.unread')}><Mail size={12} strokeWidth={2.4} /></span>}
          <span className="mrow-from ellipsis">{people || m.from.email}</span>
          {item.unique.length > 1 && (() => {
            const unread = item.unique.filter((x) => !x.seen).length;
            return <span className={`mrow-count ${unread ? 'has-new' : ''}`} title={t('mail.inThread', { n: item.unique.length })}><MessagesSquare size={12} strokeWidth={2.4} />{item.unique.length}{unread > 0 && unread < item.unique.length ? <em>· {unread}</em> : null}</span>;
          })()}
          {acc && <span className="mrow-acc" title={acc.email}><ProviderIcon id={acc.provider} size={14} /></span>}
          {m.resurfacedAt
            ? <span className="mrow-date mrow-back" title={t('snooze.returned')}><Clock size={11} strokeWidth={2.6} />{formatListDate(m.resurfacedAt, lang)}</span>
            : <span className="mrow-date">{formatListDate(m.date, lang)}</span>}
        </div>
        <div className="mrow-subject ellipsis">{m.subject || t('mail.noSubject')}</div>
        <div className="mrow-bottom">
          <span className="mrow-snippet ellipsis">{m.snippet}</span>
          {msgTags.slice(0, 2).map((tag) => <span key={tag!.id} className="chip chip-xs" style={{ ['--chip' as string]: tag!.color }}>{tag!.name}</span>)}
          {item.members.some((x) => x.hasAttachments) && <Paperclip size={14} className="muted" />}
          {m.snoozedUntil && new Date(m.snoozedUntil) > new Date() && <span title={isGmailSnooze(m.snoozedUntil) ? t('snooze.gmail') : t('mail.snoozedUntil', { d: formatListDate(m.snoozedUntil, lang) })} style={{ display: 'inline-flex' }}><Clock size={14} className="accent-text" /></span>}
        </div>
        {(m.attachmentNames?.length ?? 0) > 0 && m.attachmentNames![0] !== 'anexo' && (
          <div className="mrow-files">
            {m.attachmentNames!.slice(0, 3).map((n, k) => <span key={k} className="mrow-file" title={n}><FileTypeIcon kind={kindOfFile(n)} size={16} /><span>{n}</span></span>)}
            {m.attachmentNames!.length > 3 && <span className="mrow-file">+{m.attachmentNames!.length - 3}</span>}
          </div>
        )}
      </div>
      <div className="mrow-hover" onClick={(e) => e.stopPropagation()}>
        <button aria-label={t('mail.archive')} title={t('mail.archive')} onClick={() => void mailActions.archive(item.members)}><Archive size={16} /></button>
        <button aria-label={t('mail.delete')} title={t('mail.delete')} onClick={() => void mailActions.trash(item.members)}><Trash2 size={16} /></button>
        <button aria-label={item.unread ? t('mail.markRead') : t('mail.markUnread')} title={item.unread ? t('mail.markRead') : t('mail.markUnread')} onClick={() => void mailActions.read(item.members, item.unread)}>{item.unread ? <MailOpen size={16} /> : <Mail size={16} />}</button>
      </div>
      <button className={`mrow-star ${item.flagged ? 'on' : ''}`} aria-label={item.flagged ? t('mail.unstar') : t('mail.star')} onClick={(e) => { e.stopPropagation(); void mailActions.star(item.members, !item.flagged); }}>
        <Star size={16} fill={item.flagged ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
});

export function MessageList({ items, selectedId, checked, onOpen, onCheck, showAccount }: { items: ListItem[]; selectedId: string | null; checked: Set<string>; onOpen: (m: MessageSummary) => void; onCheck: (item: ListItem, v: boolean, shift: boolean) => void; showAccount: boolean }) {
  const ctx = useContextMenu();
  const t = useT();
  const openMenu = (e: React.MouseEvent, it: ListItem) => {
    const st = useApp.getState();
    // Ação em lote quando a linha faz parte da seleção marcada
    const targets = checked.has(it.head.id) ? items.filter((x) => checked.has(x.head.id)) : [it];
    const msgs = targets.flatMap((x) => x.members);
    const heads = targets.map((x) => x.head);
    const one = targets.length === 1;
    const reply = (mode: 'reply' | 'replyAll' | 'forward') => void api.message(it.head.id).then((full) => st.openComposer({ mode, source: full }));
    const presets = snoozePresets(st.lang).slice(0, 4);
    const items2: ContextItem[] = [
      ...(one ? [
        { label: t('common.open'), icon: <MailOpen size={15} />, shortcut: 'Enter', onClick: () => onOpen(it.head) },
        { label: t('mail.reply'), icon: <Reply size={15} />, shortcut: 'R', onClick: () => reply('reply') },
        { label: t('mail.replyAll'), icon: <ReplyAll size={15} />, onClick: () => reply('replyAll') },
        { label: t('mail.forward'), icon: <Forward size={15} />, onClick: () => reply('forward') },
        { divider: true },
      ] : []),
      targets.some((x) => x.unread)
        ? { label: t('mail.markRead'), icon: <MailOpen size={15} />, onClick: () => void mailActions.read(msgs, true) }
        : { label: t('mail.markUnread'), icon: <Mail size={15} />, shortcut: 'U', onClick: () => void mailActions.read(msgs, false) },
      targets.every((x) => x.flagged)
        ? { label: t('mail.unstar'), icon: <Star size={15} />, onClick: () => void mailActions.star(heads, false) }
        : { label: t('mail.star'), icon: <Star size={15} />, shortcut: 'S', onClick: () => void mailActions.star(heads, true) },
      { label: t('mail.archive'), icon: <Archive size={15} />, shortcut: 'E', onClick: () => void mailActions.archive(msgs) },
      { label: t('move.action'), icon: <FolderInput size={15} />, shortcut: 'V', onClick: () => openMoveDialog(msgs) },
      { label: t('mail.spam'), icon: <ShieldAlert size={15} />, onClick: () => void mailActions.spam(msgs) },
      { label: t('mail.delete'), icon: <Trash2 size={15} />, shortcut: '#', danger: true, onClick: () => void mailActions.trash(msgs) },
      { divider: true },
      ...presets.map((p) => ({ label: `${t('mail.snooze')}: ${p.label}`, icon: <Clock size={15} />, onClick: () => void mailActions.snooze(heads, p.date) })),
      { divider: true },
      ...st.tags.map((tag) => {
        const has = heads.every((m) => m.tags.includes(tag.id));
        return { label: `${has ? '✓ ' : ''}${tag.name}`, icon: <span style={{ color: tag.color, display: 'grid' }}><LIcon name={tag.icon ?? 'tag'} size={15} /></span>, onClick: () => void mailActions.tag(heads, tag.id, !has) };
      }),
      { divider: true },
      ...st.categories.filter((c) => c.enabled).map((c) => ({ label: `${t('mail.category')}: ${categoryLabel(c.id, c.name, c.builtin, st.lang)}`, icon: <LIcon name={c.icon} size={15} />, onClick: () => void mailActions.category(heads, c.id) })),
      { divider: true },
      { label: t('mail.toNeuro'), icon: <NeuroIcon size={15} />, onClick: () => mailActions.neuro(msgs) },
      { label: t('mail.createTask'), icon: <ListChecks size={15} />, onClick: () => void import('../tasks/TaskListPicker').then((m) => m.askTaskList(heads as never)) },
      ...(one ? [
        { label: t('mail.createEvent'), icon: <CalendarPlus size={15} />, onClick: () => void api.message(it.head.id).then((full) => import('../../lib/reminders').then((m) => m.createEventFromMessage(full))) },
        { label: `${t('nav.contacts')}: ${it.head.from.email}`, icon: <Users size={15} />, onClick: () => st.openComposer({ mode: 'new', to: it.head.from.email }) },
      ] : []),
    ];
    ctx.open(e, items2);
  };
  return (
    <div className="mlist" role="listbox">
      {items.map((it) => (
        <Row key={it.head.id} item={it} active={it.members.some((m) => m.id === selectedId)} checked={checked.has(it.head.id)} onOpen={() => onOpen(it.head)} onCheck={(v, shift) => onCheck(it, v, shift)} showAccount={showAccount} onContext={(e) => openMenu(e, it)} />
      ))}
      {ctx.element}
    </div>
  );
}
