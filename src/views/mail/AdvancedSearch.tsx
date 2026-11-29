import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, Search, X } from 'lucide-react';
import { useT } from '../../i18n';
import { Button, Input, Select } from '../../ui';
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
  within: '' | '1d' | '3d' | '1w' | '2w' | '1m' | '2m' | '6m' | '1y';
  date: string;
  scope: 'all' | 'inbox' | 'sent' | 'starred' | 'unread' | 'archive' | 'spam' | 'trash';
  attachment: boolean;
}

export const EMPTY_CRITERIA: AdvancedCriteria = { from: '', to: '', subject: '', words: '', exclude: '', sizeOp: 'larger', size: '', sizeUnit: 'MB', within: '', date: '', scope: 'all', attachment: false };

const DAYS: Record<string, number> = { '1d': 1, '3d': 3, '1w': 7, '2w': 14, '1m': 30, '2m': 61, '6m': 183, '1y': 365 };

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
  if (c.within && c.date) {
    const center = new Date(`${c.date}T12:00:00`);
    const d = DAYS[c.within] * 86400_000;
    patch.after = new Date(center.getTime() - d).toISOString();
    patch.before = new Date(center.getTime() + d).toISOString();
  } else if (c.within) {
    patch.after = new Date(Date.now() - DAYS[c.within] * 86400_000).toISOString();
  }
  if (c.attachment) patch.hasAttachments = true;
  let folderRole: MessageQuery['folderRole'] | undefined = 'all';
  if (c.scope === 'inbox' || c.scope === 'sent' || c.scope === 'archive' || c.scope === 'spam' || c.scope === 'trash') folderRole = c.scope;
  if (c.scope === 'starred') patch.starred = true;
  if (c.scope === 'unread') patch.unread = true;
  return { text: parts.join(' '), patch, folderRole };
}

export function criteriaActive(c: AdvancedCriteria) {
  return JSON.stringify(c) !== JSON.stringify(EMPTY_CRITERIA);
}

/** Painel de pesquisa avançada (estilo Gmail), ancorado na caixa de busca. */
export function AdvancedSearch({ anchor, value, onApply, onClose }: { anchor: HTMLElement | null; value: AdvancedCriteria; onApply: (c: AdvancedCriteria) => void; onClose: () => void }) {
  const t = useT();
  const [c, setC] = useState<AdvancedCriteria>(value);
  const ref = useRef<HTMLFormElement>(null);
  const rect = anchor?.getBoundingClientRect();
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', key); };
  }, [anchor, onClose]);
  const set = (p: Partial<AdvancedCriteria>) => setC({ ...c, ...p });
  const width = Math.min(620, window.innerWidth - 16);
  const left = Math.max(8, Math.min((rect?.left ?? 8), window.innerWidth - width - 8));
  return createPortal(
    <form ref={ref} className="adv-search" style={{ top: (rect?.bottom ?? 60) + 6, left, width }} onSubmit={(e) => { e.preventDefault(); onApply(c); }}>
      <div className="adv-row"><label>{t('adv.from')}</label><Input value={c.from} onChange={(e) => set({ from: e.target.value })} autoFocus /></div>
      <div className="adv-row"><label>{t('adv.to')}</label><Input value={c.to} onChange={(e) => set({ to: e.target.value })} /></div>
      <div className="adv-row"><label>{t('adv.subject')}</label><Input value={c.subject} onChange={(e) => set({ subject: e.target.value })} /></div>
      <div className="adv-row"><label>{t('adv.words')}</label><Input value={c.words} onChange={(e) => set({ words: e.target.value })} /></div>
      <div className="adv-row"><label>{t('adv.exclude')}</label><Input value={c.exclude} onChange={(e) => set({ exclude: e.target.value })} /></div>
      <div className="adv-row adv-3">
        <label>{t('adv.size')}</label>
        <Select value={c.sizeOp} onChange={(v) => set({ sizeOp: v })} options={[{ value: 'larger', label: t('adv.larger') }, { value: 'smaller', label: t('adv.smaller') }]} />
        <Input type="number" min={0} value={c.size} onChange={(e) => set({ size: e.target.value })} />
        <Select value={c.sizeUnit} onChange={(v) => set({ sizeUnit: v })} options={[{ value: 'MB', label: 'MB' }, { value: 'KB', label: 'KB' }]} />
      </div>
      <div className="adv-row adv-2">
        <label>{t('adv.dateWithin')}</label>
        <Select value={c.within} onChange={(v) => set({ within: v })} options={[{ value: '', label: t('adv.anyTime') }, ...(['1d', '3d', '1w', '2w', '1m', '2m', '6m', '1y'] as const).map((k) => ({ value: k, label: t(`adv.w.${k}`) }))]} />
        <Input type="date" value={c.date} onChange={(e) => set({ date: e.target.value })} title={t('adv.dateHint')} />
      </div>
      <div className="adv-row">
        <label>{t('adv.searchIn')}</label>
        <Select value={c.scope} onChange={(v) => set({ scope: v })} options={(['all', 'inbox', 'sent', 'starred', 'unread', 'archive', 'spam', 'trash'] as const).map((k) => ({ value: k, label: t(`adv.s.${k}`) }))} />
      </div>
      <label className="adv-check"><input type="checkbox" checked={c.attachment} onChange={(e) => set({ attachment: e.target.checked })} /> {t('adv.hasAttachment')}</label>
      <div className="adv-foot">
        <Button type="button" variant="ghost" icon={<X size={15} />} onClick={() => { setC(EMPTY_CRITERIA); onApply(EMPTY_CRITERIA); }}>{t('adv.clear')}</Button>
        <Button type="submit" variant="primary" icon={<Search size={15} />}>{t('common.search')}</Button>
      </div>
    </form>,
    document.body,
  );
}

export { SlidersHorizontal };
