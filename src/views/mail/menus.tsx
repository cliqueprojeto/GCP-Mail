import { useState } from 'react';
import { CalendarClock, Check, Clock, Plus, Tag as TagIcon } from 'lucide-react';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { snoozePresets, shortDateTime } from '../../lib/format';
import type { MessageSummary } from '../../lib/types';
import { Button, IconButton, Input, Menu, Modal } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { mailActions } from './actions';
import { DateTimeField } from '../../ui/DateTimeField';

export function SnoozeButton({ msgs, size = 'md' }: { msgs: MessageSummary[]; size?: 'sm' | 'md' }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [custom, setCustom] = useState(false);
  const [value, setValue] = useState(() => {
    const d = new Date(Date.now() + 86400_000); d.setHours(9, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const snoozed = msgs.some((m) => m.snoozedUntil && new Date(m.snoozedUntil) > new Date());
  return (
    <>
      <Menu align="right" width={290} trigger={(open) => <IconButton size={size} label={t('mail.snooze')} icon={<Clock size={size === 'sm' ? 16 : 18} />} onClick={(e) => { e.stopPropagation(); open(); }} />}
        items={[
          ...snoozePresets(lang).map((p) => ({ label: p.label, hint: shortDateTime(p.date, lang), icon: <Clock size={15} />, onClick: () => void mailActions.snooze(msgs, p.date) })),
          { divider: true, label: '' },
          { label: t('snooze.custom'), icon: <CalendarClock size={15} />, onClick: () => setCustom(true) },
          ...(snoozed ? [{ label: t('mail.unsnooze'), icon: <Clock size={15} />, onClick: () => void mailActions.snooze(msgs, null) }] : []),
        ]} />
      <Modal open={custom} onClose={() => setCustom(false)} title={t('snooze.title')} icon={<CalendarClock size={20} />} width={420}
        footer={<><Button onClick={() => setCustom(false)}>{t('common.cancel')}</Button><Button variant="primary" onClick={() => { void mailActions.snooze(msgs, new Date(value)); setCustom(false); }}>{t('mail.snooze')}</Button></>}>
        <DateTimeField value={value} onChange={setValue} min={new Date().toISOString().slice(0, 16)} ariaLabel={t('snooze.title')} />
      </Modal>
    </>
  );
}

export function TagButton({ msgs, size = 'md' }: { msgs: MessageSummary[]; size?: 'sm' | 'md' }) {
  const t = useT();
  const tags = useApp((s) => s.tags);
  const [newOpen, setNewOpen] = useState(false);
  return (
    <>
      <Menu align="right" width={240} trigger={(open) => <IconButton size={size} label={t('mail.tags')} icon={<TagIcon size={size === 'sm' ? 16 : 18} />} onClick={(e) => { e.stopPropagation(); open(); }} />}
        items={[
          ...tags.map((tag) => {
            const has = msgs.every((m) => m.tags.includes(tag.id));
            return { label: tag.name, icon: <span style={{ color: tag.color, display: 'grid' }}><LIcon name={tag.icon ?? 'tag'} size={15} /></span>, checked: has, onClick: () => void mailActions.tag(msgs, tag.id, !has) };
          }),
          { divider: true, label: '' },
          { label: t('tags.new'), icon: <Plus size={15} />, onClick: () => setNewOpen(true) },
        ]} />
      {newOpen && <NewTagInline msgs={msgs} onClose={() => setNewOpen(false)} />}
    </>
  );
}

function NewTagInline({ msgs, onClose }: { msgs: MessageSummary[]; onClose: () => void }) {
  // Reaproveita o diálogo de marcadores do shell e aplica o novo marcador às mensagens.
  const [Dialog, setDialog] = useState<null | typeof import('../../shell/dialogs').TagDialog>(null);
  if (!Dialog) { void import('../../shell/dialogs').then((m) => setDialog(() => m.TagDialog)); return null; }
  return <Dialog tag={null} onClose={onClose} onCreated={(id) => void mailActions.tag(msgs, id, true)} />;
}

export function CategoryMenuItems(msgs: MessageSummary[]) {
  const { categories, lang } = useApp.getState();
  return categories.filter((c) => c.enabled).map((c) => ({
    label: c.builtin ? (lang === 'pt' ? c.name : translateCat(c.id, lang) ?? c.name) : c.name,
    icon: <LIcon name={c.icon} size={15} />,
    checked: msgs.every((m) => m.category === c.id),
    onClick: () => void mailActions.category(msgs, c.id),
  }));
}

function translateCat(id: string, lang: string) {
  const map: Record<string, Record<string, string>> = {
    en: { principal: 'Primary', promocoes: 'Promotions', atualizacoes: 'Updates', social: 'Social', foruns: 'Forums' },
    es: { principal: 'Principal', promocoes: 'Promociones', atualizacoes: 'Actualizaciones', social: 'Social', foruns: 'Foros' },
  };
  return map[lang]?.[id];
}

export function categoryLabel(id: string, name: string, builtin: boolean | undefined, lang: string) {
  return builtin && lang !== 'pt' ? translateCat(id, lang) ?? name : name;
}

export { Check };
