import { memo } from 'react';
import { Archive, Clock, MailOpen, Mail, Paperclip, Star, Trash2 } from 'lucide-react';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { formatListDate } from '../../lib/format';
import type { MessageSummary } from '../../lib/types';
import { Avatar } from '../../ui';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { LIcon } from '../../ui/LIcon';
import { mailKind } from '../../lib/mailIcons';
import { mailActions } from './actions';

export interface ListItem {
  head: MessageSummary; // mensagem mais recente
  members: MessageSummary[];
  unread: boolean;
  flagged: boolean;
  participants: string[];
}

export function groupThreads(list: MessageSummary[], enabled: boolean, myEmails: Set<string>): ListItem[] {
  if (!enabled) return list.map((m) => ({ head: m, members: [m], unread: !m.seen, flagged: m.flagged, participants: [m.from.name || m.from.email] }));
  const map = new Map<string, MessageSummary[]>();
  for (const m of list) {
    const k = `${m.accountId}|${m.threadId}`;
    const arr = map.get(k);
    if (arr) arr.push(m); else map.set(k, [m]);
  }
  const items: ListItem[] = [];
  for (const members of map.values()) {
    members.sort((a, b) => b.date.localeCompare(a.date));
    const names: string[] = [];
    for (const m of [...members].reverse()) {
      const n = myEmails.has(m.from.email.toLowerCase()) ? '__me__' : (m.from.name || m.from.email).split(' ')[0];
      if (!names.includes(n)) names.push(n);
    }
    items.push({ head: members[0], members, unread: members.some((m) => !m.seen), flagged: members.some((m) => m.flagged), participants: names });
  }
  return items.sort((a, b) => b.head.date.localeCompare(a.head.date));
}

const Row = memo(function Row({ item, active, checked, onOpen, onCheck, showAccount }: { item: ListItem; active: boolean; checked: boolean; onOpen: () => void; onCheck: (v: boolean, shift: boolean) => void; showAccount: boolean }) {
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
    <div className={`mrow ${active ? 'is-active' : ''} ${item.unread ? 'is-unread' : ''} ${checked ? 'is-checked' : ''}`} onClick={onOpen} role="option" aria-selected={active} tabIndex={-1}>
      <div className="mrow-lead" onClick={(e) => { e.stopPropagation(); onCheck(!checked, e.shiftKey); }}>
        <span className="mrow-avatar"><Avatar name={m.from.name} email={m.from.email} size={38} /></span>
        <span className="mrow-check"><input type="checkbox" checked={checked} readOnly aria-label="Selecionar" /></span>
        <span className="mrow-kind" style={{ ['--kind' as string]: kind.color }} title={kind.kind}><LIcon name={kind.icon} size={11} /></span>
      </div>
      <div className="mrow-main">
        <div className="mrow-top">
          {item.unread && <span className="unread-icon" title={t('mail.unread')} aria-label={t('mail.unread')}><Mail size={12} strokeWidth={2.4} /></span>}
          <span className="mrow-from ellipsis">{people || m.from.email}</span>
          {item.members.length > 1 && <span className="mrow-count">{item.members.length}</span>}
          {acc && <span className="mrow-acc" title={acc.email}><ProviderIcon id={acc.provider} size={14} /></span>}
          <span className="mrow-date">{formatListDate(m.date, lang)}</span>
        </div>
        <div className="mrow-subject ellipsis">{m.subject || t('mail.noSubject')}</div>
        <div className="mrow-bottom">
          <span className="mrow-snippet ellipsis">{m.snippet}</span>
          {msgTags.slice(0, 2).map((tag) => <span key={tag!.id} className="chip chip-xs" style={{ ['--chip' as string]: tag!.color }}>{tag!.name}</span>)}
          {item.members.some((x) => x.hasAttachments) && <Paperclip size={14} className="muted" />}
          {m.snoozedUntil && new Date(m.snoozedUntil) > new Date() && <Clock size={14} className="accent-text" />}
        </div>
      </div>
      <div className="mrow-hover" onClick={(e) => e.stopPropagation()}>
        <button aria-label={t('mail.archive')} title={t('mail.archive')} onClick={() => void mailActions.archive(item.members)}><Archive size={16} /></button>
        <button aria-label={t('mail.delete')} title={t('mail.delete')} onClick={() => void mailActions.trash(item.members)}><Trash2 size={16} /></button>
        <button aria-label={item.unread ? t('mail.markRead') : t('mail.markUnread')} title={item.unread ? t('mail.markRead') : t('mail.markUnread')} onClick={() => void mailActions.read(item.members, item.unread)}>{item.unread ? <MailOpen size={16} /> : <Mail size={16} />}</button>
      </div>
      <button className={`mrow-star ${item.flagged ? 'on' : ''}`} aria-label={item.flagged ? t('mail.unstar') : t('mail.star')} onClick={(e) => { e.stopPropagation(); void mailActions.star([m], !item.flagged); }}>
        <Star size={16} fill={item.flagged ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
});

export function MessageList({ items, selectedId, checked, onOpen, onCheck, showAccount }: { items: ListItem[]; selectedId: string | null; checked: Set<string>; onOpen: (m: MessageSummary) => void; onCheck: (item: ListItem, v: boolean, shift: boolean) => void; showAccount: boolean }) {
  return (
    <div className="mlist" role="listbox">
      {items.map((it) => (
        <Row key={it.head.id} item={it} active={it.members.some((m) => m.id === selectedId)} checked={checked.has(it.head.id)} onOpen={() => onOpen(it.head)} onCheck={(v, shift) => onCheck(it, v, shift)} showAccount={showAccount} />
      ))}
    </div>
  );
}
