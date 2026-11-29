import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AtSign, CalendarRange, FileSearch, HardDrive, Inbox, MailOpen, Paperclip, RotateCcw, Search, Send, SlidersHorizontal, Star, Text, TextSearch, Trash2, Archive, ShieldAlert, UserRound, X,
} from 'lucide-react';
import { useT } from '../../i18n';
import { Button, Input, IconButton } from '../../ui';
import { EmailInput } from '../../ui/EmailInput';
import type { MessageQuery } from '../../lib/types';

export interface AdvancedCriteria {
  from: string;
  to: string;
  subject: string;
  words: string;
  exclude: string;
  sizeOp: 'larger' | 'smaller';
  size: string;
  sizeUnit: 'KB' | 'MB';
  dateFrom: string; // yyyy-mm-dd
  dateTo: string;
  scope: 'all' | 'inbox' | 'sent' | 'archive' | 'spam' | 'trash';
  attachment: boolean;
  unread: boolean;
  starred: boolean;
}

export const EMPTY_CRITERIA: AdvancedCriteria = { from: '', to: '', subject: '', words: '', exclude: '', sizeOp: 'larger', size: '', sizeUnit: 'MB', dateFrom: '', dateTo: '', scope: 'all', attachment: false, unread: false, starred: false };

/** Converte os critérios em texto de busca + campos estruturados da consulta. */
export function criteriaToQuery(c: AdvancedCriteria): { text: string; patch: Partial<MessageQuery>; folderRole?: MessageQuery['folderRole'] } {
  const parts: string[] = [];
  const q = (k: string, v: string) => v.trim() && parts.push(`${k}:${v.trim().replace(/\s+/g, '')}`);
  q('from', c.from); q('to', c.to);
  if (c.subject.trim()) parts.push(...c.subject.trim().split(/\s+/).map((w) => `subject:${w}`));
  if (c.words.trim()) parts.push(c.words.trim());
  const patch: Partial<MessageQuery> = {};
  if (c.exclude.trim()) patch.exclude = c.exclude.trim();
  if (c.size.trim() && Number(c.size) > 0) {
    const bytes = Number(c.size) * (c.sizeUnit === 'MB' ? 1024 * 1024 : 1024);
    if (c.sizeOp === 'larger') patch.largerThan = bytes; else patch.smallerThan = bytes;
  }
  if (c.dateFrom) patch.after = new Date(`${c.dateFrom}T00:00:00`).toISOString();
  if (c.dateTo) patch.before = new Date(`${c.dateTo}T23:59:59`).toISOString();
  if (c.attachment) patch.hasAttachments = true;
  if (c.unread) patch.unread = true;
  if (c.starred) patch.starred = true;
  const folderRole: MessageQuery['folderRole'] = c.scope === 'all' ? 'all' : c.scope;
  return { text: parts.join(' '), patch, folderRole };
}

export function criteriaActive(c: AdvancedCriteria) {
  return JSON.stringify(c) !== JSON.stringify(EMPTY_CRITERIA);
}

const ymd = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Painel de pesquisa avançada (estilo Gmail, com sugestões de contatos), ancorado na caixa de busca. */
export function AdvancedSearch({ anchor, value, initialWords, onApply, onClose }: { anchor: HTMLElement | null; value: AdvancedCriteria; initialWords?: string; onApply: (c: AdvancedCriteria) => void; onClose: () => void }) {
  const t = useT();
  const [c, setC] = useState<AdvancedCriteria>(() => (criteriaActive(value) ? value : { ...value, words: initialWords ?? '' }));
  const ref = useRef<HTMLFormElement>(null);
  const rect = anchor?.getBoundingClientRect();
  useEffect(() => {
    const close = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (!ref.current?.contains(el) && !anchor?.contains(el) && !el.closest('.email-sugg')) onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', key); };
  }, [anchor, onClose]);
  const set = (p: Partial<AdvancedCriteria>) => setC({ ...c, ...p });
  const width = Math.min(640, window.innerWidth - 16);
  const left = Math.max(8, Math.min(rect?.left ?? 8, window.innerWidth - width - 8));
  const top = (rect?.bottom ?? 60) + 6;
  const now = new Date();
  const ranges: [string, () => Partial<AdvancedCriteria>][] = [
    [t('adv.today'), () => ({ dateFrom: ymd(now), dateTo: ymd(now) })],
    [t('adv.last7'), () => ({ dateFrom: ymd(new Date(Date.now() - 6 * 86400_000)), dateTo: '' })],
    [t('adv.last30'), () => ({ dateFrom: ymd(new Date(Date.now() - 29 * 86400_000)), dateTo: '' })],
    [t('adv.thisMonth'), () => ({ dateFrom: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), dateTo: '' })],
    [t('adv.thisYear'), () => ({ dateFrom: `${now.getFullYear()}-01-01`, dateTo: '' })],
    [t('adv.lastYear'), () => ({ dateFrom: `${now.getFullYear() - 1}-01-01`, dateTo: `${now.getFullYear() - 1}-12-31` })],
  ];
  const scopes: [AdvancedCriteria['scope'], React.ReactNode][] = [
    ['all', <Inbox size={14} />], ['inbox', <Inbox size={14} />], ['sent', <Send size={14} />], ['archive', <Archive size={14} />], ['spam', <ShieldAlert size={14} />], ['trash', <Trash2 size={14} />],
  ];
  return createPortal(
    <form ref={ref} className="adv-search" style={{ top, left, width, maxHeight: `calc(100vh - ${top + 12}px)` }} onSubmit={(e) => { e.preventDefault(); onApply(c); }}>
      <header className="adv-head">
        <span className="adv-head-icon"><SlidersHorizontal size={17} /></span>
        <div className="grow"><strong>{t('adv.title')}</strong><small>{t('adv.subtitle')}</small></div>
        <IconButton size="sm" label={t('common.close')} icon={<X size={16} />} onClick={onClose} />
      </header>

      <div className="adv-body">
        <div className="adv-grid">
          <EmailInput label={t('adv.from')} icon={<UserRound size={15} />} value={c.from} onChange={(v) => set({ from: v })} placeholder={t('adv.fromPh')} autoFocus />
          <EmailInput label={t('adv.to')} icon={<AtSign size={15} />} value={c.to} onChange={(v) => set({ to: v })} placeholder={t('adv.toPh')} />
        </div>
        <Input label={t('adv.subject')} icon={<Text size={15} />} value={c.subject} onChange={(e) => set({ subject: e.target.value })} />
        <div className="adv-grid">
          <Input label={t('adv.words')} icon={<TextSearch size={15} />} value={c.words} onChange={(e) => set({ words: e.target.value })} />
          <Input label={t('adv.exclude')} icon={<FileSearch size={15} />} value={c.exclude} onChange={(e) => set({ exclude: e.target.value })} placeholder={t('adv.excludePh')} />
        </div>

        <div className="adv-section"><CalendarRange size={15} /> {t('adv.period')}</div>
        <div className="adv-chips">
          {ranges.map(([label, fn]) => {
            const r = fn();
            const on = r.dateFrom === c.dateFrom && (r.dateTo ?? '') === c.dateTo;
            return <button key={label} type="button" className={`adv-chip ${on ? 'on' : ''}`} onClick={() => set(on ? { dateFrom: '', dateTo: '' } : r)}>{label}</button>;
          })}
        </div>
        <div className="adv-grid">
          <Input label={t('adv.dateFrom')} type="date" value={c.dateFrom} onChange={(e) => set({ dateFrom: e.target.value })} />
          <Input label={t('adv.dateTo')} type="date" value={c.dateTo} onChange={(e) => set({ dateTo: e.target.value })} />
        </div>

        <div className="adv-section"><HardDrive size={15} /> {t('adv.size')}</div>
        <div className="adv-size">
          <div className="segmented segmented-sm">
            {(['larger', 'smaller'] as const).map((k) => <button key={k} type="button" className={c.sizeOp === k ? 'is-active' : ''} onClick={() => set({ sizeOp: k })}>{t(`adv.${k}`)}</button>)}
          </div>
          <input className="input adv-size-n" type="number" min={0} value={c.size} onChange={(e) => set({ size: e.target.value })} placeholder="0" />
          <div className="segmented segmented-sm">
            {(['KB', 'MB'] as const).map((k) => <button key={k} type="button" className={c.sizeUnit === k ? 'is-active' : ''} onClick={() => set({ sizeUnit: k })}>{k}</button>)}
          </div>
          {['1', '5', '10', '25'].map((n) => <button key={n} type="button" className={`adv-chip ${c.size === n && c.sizeUnit === 'MB' ? 'on' : ''}`} onClick={() => set({ size: n, sizeUnit: 'MB', sizeOp: 'larger' })}>&gt; {n} MB</button>)}
        </div>

        <div className="adv-section"><Inbox size={15} /> {t('adv.searchIn')}</div>
        <div className="adv-chips">
          {scopes.map(([k, icon]) => <button key={k} type="button" className={`adv-chip ${c.scope === k ? 'on' : ''}`} onClick={() => set({ scope: k })}>{icon}{t(`adv.s.${k}`)}</button>)}
        </div>
        <div className="adv-chips">
          <button type="button" className={`adv-chip ${c.attachment ? 'on' : ''}`} onClick={() => set({ attachment: !c.attachment })}><Paperclip size={14} />{t('adv.hasAttachment')}</button>
          <button type="button" className={`adv-chip ${c.unread ? 'on' : ''}`} onClick={() => set({ unread: !c.unread })}><MailOpen size={14} />{t('adv.s.unread')}</button>
          <button type="button" className={`adv-chip ${c.starred ? 'on' : ''}`} onClick={() => set({ starred: !c.starred })}><Star size={14} />{t('adv.s.starred')}</button>
        </div>
      </div>

      <footer className="adv-foot">
        <Button type="button" variant="ghost" icon={<RotateCcw size={15} />} onClick={() => setC(EMPTY_CRITERIA)}>{t('adv.clear')}</Button>
        <span className="grow" />
        <Button type="button" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" icon={<Search size={15} />}>{t('common.search')}</Button>
      </footer>
    </form>,
    document.body,
  );
}

export { SlidersHorizontal };
