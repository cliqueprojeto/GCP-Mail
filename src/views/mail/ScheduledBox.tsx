// Caixa "Envios Agendados": tudo o que vai sair sozinho, com enviar agora, reagendar, editar e cancelar.
import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CalendarX, Check, ChevronDown, Pencil, Send, Trash2, Users } from 'lucide-react';
import '../../i18n/editor';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { cancelScheduled, listScheduled, runDue, type ScheduledItem } from '../../lib/scheduler';
import { Badge, Button, Empty, IconButton, Modal, Spinner } from '../../ui';
import { DateTimeField, isoToLocal } from '../../ui/DateTimeField';

export const scheduledCount = async () => (await listScheduled().catch(() => [])).filter((i) => i.status === 'pending' || i.status === 'failed').length;

export default function ScheduledBox() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const refresh = useApp((s) => s.refreshTick);
  const toast = useApp((s) => s.toast);
  const [items, setItems] = useState<ScheduledItem[] | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [resched, setResched] = useState<ScheduledItem | null>(null);
  const [when, setWhen] = useState('');
  const load = () => listScheduled().then(setItems).catch(() => setItems([]));
  useEffect(() => { void load(); const id = setInterval(() => void load(), 15_000); return () => clearInterval(id); }, [refresh]);

  const pending = useMemo(() => (items ?? []).filter((i) => i.status !== 'sent'), [items]);
  const done = useMemo(() => (items ?? []).filter((i) => i.status === 'sent').reverse(), [items]);
  const fmt = (iso: string) => new Date(iso).toLocaleString(locales[lang], { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dayKey = (iso: string) => new Date(iso).toLocaleDateString(locales[lang], { weekday: 'long', day: '2-digit', month: 'long' });
  const acc = (id: string) => accounts.find((a) => a.id === id);

  const sendNow = async (i: ScheduledItem) => {
    await api.put('scheduled', { ...i, status: 'pending', sendAt: new Date().toISOString(), error: undefined });
    await runDue();
    void load();
  };
  const edit = async (i: ScheduledItem) => {
    await cancelScheduled(i.id);
    useApp.getState().openComposer({ mode: 'new', accountId: i.mail.accountId, to: i.mail.to.map((a) => a.email).join(', '), cc: i.mail.cc?.map((a) => a.email).join(', '), bcc: i.mail.bcc?.map((a) => a.email).join(', '), subject: i.mail.subject, html: i.mail.html });
    toast(t('sched.editing'), 'info');
    void load();
  };
  const saveResched = async () => {
    if (!resched || !when) return;
    const at = new Date(when);
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now()) { toast(t('editor.mustBeFuture'), 'error'); return; }
    await api.put('scheduled', { ...resched, status: 'pending', sendAt: at.toISOString(), error: undefined });
    setResched(null);
    toast(t('editor.scheduledFor', { d: fmt(at.toISOString()) }), 'success');
    void load();
  };

  let lastDay = '';
  return (
    <div className="schbox">
      <header className="schbox-head">
        <span className="schbox-icon"><CalendarClock size={22} /></span>
        <div className="grow">
          <h1>{t('nav.scheduled')}</h1>
          <p className="muted">{t('sched.subtitle')}</p>
        </div>
      </header>
      {!items ? <div className="boot"><Spinner /></div> : !pending.length ? (
        <Empty icon={<CalendarClock size={28} />} title={t('editor.scheduledEmpty')} text={t('sched.emptyHint')} />
      ) : (
        <div className="schbox-list">
          {pending.map((i) => {
            const day = dayKey(i.sendAt);
            const head = day !== lastDay ? <div key={`d-${i.id}`} className="schbox-day">{day}</div> : null;
            lastDay = day;
            const a = acc(i.mail.accountId);
            return [head, (
              <div key={i.id} className={`schbox-item is-${i.status}`}>
                <div className="schbox-time"><strong>{new Date(i.sendAt).toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' })}</strong><small>{new Date(i.sendAt).toLocaleDateString(locales[lang], { day: '2-digit', month: 'short' })}</small></div>
                <div className="schbox-main">
                  <div className="schbox-subject ellipsis">{i.mail.subject || t('editor.noSubject')}</div>
                  <div className="schbox-meta ellipsis"><Users size={13} /> {i.mail.to.map((x) => x.name || x.email).join(', ')}{a ? ` · ${a.email}` : ''}{i.mail.attachments?.length ? ` · 📎 ${i.mail.attachments.length}` : ''}</div>
                  {i.error && <div className="field-error">{i.error}</div>}
                </div>
                {i.status !== 'pending' && <Badge tone={i.status === 'failed' ? 'danger' : 'warning'}>{t(`editor.status.${i.status}`)}</Badge>}
                {i.status !== 'sending' && (
                  <div className="schbox-actions">
                    <Button size="sm" variant="primary" icon={<Send size={14} />} onClick={() => void sendNow(i)}>{t('sched.sendNow')}</Button>
                    <IconButton size="sm" label={t('sched.reschedule')} icon={<CalendarClock size={16} />} onClick={() => { setResched(i); setWhen(isoToLocal(i.sendAt)); }} />
                    <IconButton size="sm" label={t('sched.edit')} icon={<Pencil size={16} />} onClick={() => void edit(i)} />
                    <IconButton size="sm" label={t('editor.cancelSchedule')} icon={<CalendarX size={16} />} onClick={async () => { await cancelScheduled(i.id); toast(t('sched.canceled'), 'info'); void load(); }} />
                  </div>
                )}
              </div>
            )];
          })}
        </div>
      )}
      {done.length > 0 && (
        <div className="schbox-done">
          <button type="button" className="schbox-done-head" onClick={() => setShowDone(!showDone)}>
            <Check size={15} /> {t('sched.sentHistory', { n: done.length })} <ChevronDown size={15} style={{ transform: showDone ? 'rotate(180deg)' : undefined }} />
          </button>
          {showDone && done.map((i) => (
            <div key={i.id} className="schbox-item is-sent">
              <div className="schbox-time"><strong>{new Date(i.sentAt ?? i.sendAt).toLocaleTimeString(locales[lang], { hour: '2-digit', minute: '2-digit' })}</strong><small>{new Date(i.sentAt ?? i.sendAt).toLocaleDateString(locales[lang], { day: '2-digit', month: 'short' })}</small></div>
              <div className="schbox-main"><div className="schbox-subject ellipsis">{i.mail.subject || t('editor.noSubject')}</div><div className="schbox-meta ellipsis">{i.mail.to.map((x) => x.email).join(', ')}</div></div>
              <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={16} />} onClick={async () => { await cancelScheduled(i.id); void load(); }} />
            </div>
          ))}
        </div>
      )}
      {resched && (
        <Modal open onClose={() => setResched(null)} title={t('sched.reschedule')} icon={<CalendarClock size={20} />} width={440}
          footer={<><Button onClick={() => setResched(null)}>{t('common.cancel')}</Button><Button variant="primary" icon={<Check size={16} />} onClick={() => void saveResched()}>{t('common.save')}</Button></>}>
          <DateTimeField label={t('editor.scheduleAt')} value={when} onChange={setWhen} min={new Date().toISOString()} />
        </Modal>
      )}
    </div>
  );
}
