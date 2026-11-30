import { useEffect, useMemo, useState } from 'react';
import { RecipientField, tokenize, type Recipient } from '../compose/RecipientField';
import { loadRecipientIndex } from '../compose/recipientIndex';
import { createPortal } from 'react-dom';
import { AlarmClock, Bell, CalendarDays, Copy, ExternalLink, LayoutTemplate, Lock, Mail, MapPin, Monitor, Plus, Repeat, RotateCcw, Smartphone, Trash2, Users, Video, X } from 'lucide-react';
import '../../i18n/calendar';
import './calendar.css';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { parseAddressList } from '../../lib/contacts';
import { exportIcs, freqOf, newUid, normalizeRecurrence, rruleFor, truncateRecurrence, type CalEvent, type EventReminder } from '../../lib/ics';
import { Button, Input, Modal, Segmented, Select, Textarea, Toggle } from '../../ui';
import { useCal, type EditorPrefill } from './calStore';
import { addDays, fromYmdHm, hm, ymd } from './dates';
import { utf8ToBase64 } from './fileio';
import { INVITE_ACCENTS, INVITE_PRESETS, detectVideoProvider, inviteDesign, newJitsiLink, renderInviteHtml, renderInviteText, videoIconDataUrl, type InvitePreset } from './invite';
import { EmailFrame } from '../campaigns/preview/EmailFrame';
import { inlineDataImages } from '../../lib/blocks/attachments';
import { Builder } from '../templates/Builder';
import { TimeInput } from '../../ui/DateTimeField';

const COLORS = ['', '#5e3feb', '#2563eb', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#6b7280'];
const REMINDER_PRESETS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];

type DeleteScope = 'one' | 'future' | 'series';

type Freq = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

function buildDraft(p: EditorPrefill): CalEvent {
  const now = new Date();
  const start = p.start ? new Date(p.start) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
  const end = p.end ? new Date(p.end) : new Date(start.getTime() + 3600_000);
  return {
    id: p.id ?? `local:${newUid()}`,
    calendarId: p.calendarId ?? 'local',
    title: p.title ?? '',
    start: start.toISOString(),
    end: end.toISOString(),
    allDay: p.allDay ?? false,
    location: p.location,
    url: p.url,
    description: p.description,
    attendees: p.attendees ?? [],
    reminders: p.reminders ?? [{ minutes: 10, channel: 'app' }],
    rrule: p.rrule,
    exdates: p.exdates,
    uid: p.uid ?? newUid(),
    readOnly: p.readOnly,
    color: p.color,
    remoteId: p.remoteId,
    etag: p.etag,
    timeZone: p.timeZone,
  };
}

export function EventEditor({ prefill, onClose }: { prefill: EditorPrefill; onClose: () => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const toast = useApp((s) => s.toast);
  const { calendars, events, saveEvent, deleteEvent } = useCal();
  const existing = prefill.id ? events.find((e) => e.id === prefill.id) : undefined;
  const isNew = !existing;
  const [ev, setEv] = useState<CalEvent>(() => buildDraft(existing ?? prefill));
  const start = new Date(ev.start);
  const endRaw = new Date(ev.end);
  const endShown = ev.allDay ? addDays(endRaw, -1) : endRaw; // fim exclusivo em eventos de dia inteiro
  const [freq, setFreq] = useState<Freq>(freqOf(ev.rrule));
  const [interval, setInterval] = useState(() => Number(ev.rrule?.match(/INTERVAL=(\d+)/)?.[1] ?? 1));
  const [attendeesText, setAttendeesText] = useState(ev.attendees.join(', '));
  // Participantes com sugestões inteligentes (contatos + histórico de e-mails)
  const [attSuggest, setAttSuggest] = useState<Recipient[]>([]);
  useEffect(() => { void loadRecipientIndex().then((idx) => setAttSuggest(idx.all)).catch(() => {}); }, []);
  const [sendInvite, setSendInvite] = useState(false);
  const [fromAccount, setFromAccount] = useState(useApp.getState().settings.defaultAccountId ?? accounts[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteScope, setDeleteScope] = useState<DeleteScope>('series');
  const [invPreset, setInvPreset] = useState<InvitePreset>(() => (localStorage.getItem('gcp-invite-preset') as InvitePreset) || 'modern');
  const [invAccent, setInvAccent] = useState<string>('');
  const [invDevice, setInvDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [customHtml, setCustomHtml] = useState<string | null>(null);
  const [designer, setDesigner] = useState(false);
  const [error, setError] = useState('');
  const readOnly = !!ev.readOnly;
  const existingCalendar = calendars.find((calendar) => calendar.id === existing?.calendarId);
  const writable = existingCalendar?.remote ? [existingCalendar] : calendars.filter((c) => c.kind === 'local');

  useEffect(() => { setError(''); }, [ev.start, ev.end, ev.rrule, freq, interval]);

  const set = (p: Partial<CalEvent>) => setEv((e) => ({ ...e, ...p }));
  const setStart = (date: string, time: string) => {
    const s = ev.allDay ? fromYmdHm(date) : fromYmdHm(date, time);
    const dur = endRaw.getTime() - start.getTime();
    set({ start: s.toISOString(), end: new Date(s.getTime() + Math.max(dur, ev.allDay ? 86_400_000 : 0)).toISOString() });
  };
  const setEnd = (date: string, time: string) => {
    const e = ev.allDay ? addDays(fromYmdHm(date), 1) : fromYmdHm(date, time);
    set({ end: e.toISOString() });
  };
  const toggleAllDay = (v: boolean) => {
    if (v) {
      const s = fromYmdHm(ymd(start));
      const e = addDays(fromYmdHm(ymd(endShown)), 1);
      set({ allDay: true, start: s.toISOString(), end: e.toISOString() });
    } else {
      const s = fromYmdHm(ymd(start), '09:00');
      set({ allDay: false, start: s.toISOString(), end: new Date(s.getTime() + 3600_000).toISOString() });
    }
  };

  const reminderLabel = (m: number) => {
    if (m === 0) return t('rem.now');
    if (m % 10080 === 0) return `${m / 10080} ${lang === 'en' ? 'week(s)' : 'sem.'}`;
    if (m % 1440 === 0) return `${m / 1440} ${lang === 'en' ? 'day(s)' : lang === 'es' ? 'día(s)' : 'dia(s)'}`;
    if (m % 60 === 0) return `${m / 60} h`;
    return `${m} min`;
  };

  const evColorOf = (e: CalEvent) => e.color || calendars.find((c) => c.id === e.calendarId)?.color || '#5e3feb';
  const save = async () => {
    if (new Date(ev.end).getTime() < new Date(ev.start).getTime()) { setError(t('ev.invalidRange')); return; }
    const attendees = parseAddressList(attendeesText).map((a) => a.email);
    let rrule: string | undefined;
    try {
      rrule = freq === 'custom' ? normalizeRecurrence(ev.rrule ?? '') : rruleFor(freq, interval);
    } catch { setError(t('ev.invalidRecurrence')); return; }
    const final: CalEvent = { ...ev, title: ev.title.trim() || t('ev.titlePh'), attendees, rrule, exdates: rrule ? ev.exdates : undefined };
    setSaving(true);
    try {
      await saveEvent(final);
      toast(t('ev.saved'), 'success');
      if (sendInvite && attendees.length && fromAccount) {
        const acc = accounts.find((a) => a.id === fromAccount);
        const ics = exportIcs([final], { method: 'REQUEST', organizer: acc?.email });
        const opts = { preset: invPreset, accent: invAccent || evColorOf(final), lang, organizer: { name: acc?.name, email: acc?.email ?? '' } };
        // Convite desenhado: imagens (ícone do serviço de vídeo, logos) viram anexos inline (cid:).
        const inlined = await inlineDataImages(customHtml ?? renderInviteHtml(final, opts));
        const html = inlined.html;
        const text = renderInviteText(final, opts);
        const res = await api.send({
          accountId: fromAccount,
          to: attendees.map((email) => ({ email })),
          subject: t('ev.inviteSubject', { t: final.title }),
          html, text,
          attachments: [...inlined.attachments, { filename: 'invite.ics', mime: 'text/calendar; method=REQUEST', data: utf8ToBase64(ics) }],
        });
        if (res.ok) toast(t('ev.inviteSent', { n: attendees.length }), 'success');
        else toast(t('ev.inviteFailed', { e: res.errorDetail ?? res.errorCode ?? '' }), 'error');
      }
      onClose();
    } catch (e) {
      toast(t('common.error', { e: String(e) }), 'error');
    } finally { setSaving(false); }
  };

  const occurrence = existing?.rrule && prefill.occurrenceStart;
  const remove = async () => {
    if (!existing || saving) return;
    setSaving(true);
    try {
      if (occurrence && deleteScope === 'one') {
        await saveEvent({ ...existing, exdates: [...new Set([...(existing.exdates ?? []), occurrence])] });
      } else if (occurrence && deleteScope === 'future' && new Date(occurrence) > new Date(existing.start)) {
        const exdates = existing.exdates?.filter((date) => new Date(date) < new Date(occurrence));
        await saveEvent({ ...existing, rrule: truncateRecurrence(existing, occurrence), exdates });
      } else {
        await deleteEvent(existing.id);
      }
      toast(t('ev.deleted'));
      onClose();
    } catch (e) {
      toast(t('common.error', { e: String(e) }), 'error');
    } finally { setSaving(false); }
  };

  const duplicate = () => {
    setEv({ ...ev, id: `local:${newUid()}`, uid: newUid(), calendarId: readOnly ? 'local' : ev.calendarId, remoteId: undefined, etag: undefined, readOnly: false, title: ev.title });
    useCal.setState({ editor: { ...prefill, id: undefined } });
  };

  const cal = calendars.find((c) => c.id === ev.calendarId);
  const evColor = ev.color || cal?.color || '#5e3feb';
  const provider = detectVideoProvider(ev.url);
  const inviteAccount = accounts.find((a) => a.id === fromAccount);
  const inviteHtml = useMemo(() => {
    if (!sendInvite) return '';
    if (customHtml) return customHtml;
    const draft: CalEvent = { ...ev, title: ev.title.trim() || t('ev.titlePh'), attendees: parseAddressList(attendeesText).map((a) => a.email) };
    return renderInviteHtml(draft, { preset: invPreset, accent: invAccent || evColor, lang, organizer: { name: inviteAccount?.name, email: inviteAccount?.email ?? '' } });
  }, [sendInvite, customHtml, ev, attendeesText, invPreset, invAccent, evColor, lang, inviteAccount, t]);

  const freqOptions = useMemo(() => {
    const o: { value: Freq; label: string }[] = (['none', 'daily', 'weekly', 'monthly', 'yearly'] as Freq[]).map((f) => ({ value: f, label: t(`ev.r.${f}`) }));
    if (freq === 'custom') o.push({ value: 'custom', label: t('ev.r.custom') });
    return o;
  }, [freq, t]);

  if (deleting) {
    return (
      <Modal open onClose={() => { if (!saving) setDeleting(false); }} width={440}
        title={t(existing?.rrule ? 'ev.deleteRecurring' : 'ev.deleteConfirm')} icon={<Trash2 size={20} />}
        footer={<><Button disabled={saving} onClick={() => setDeleting(false)}>{t('common.cancel')}</Button>
          <Button variant="primary" loading={saving} onClick={() => void remove()}>{t('common.delete')}</Button></>}>
        {occurrence && <Select label={t('ev.deleteScope')} value={deleteScope} onChange={setDeleteScope} options={[
          { value: 'one', label: t('ev.deleteOne') },
          { value: 'future', label: t('ev.deleteFuture') },
          { value: 'series', label: t('ev.deleteSeries') },
        ]} />}
      </Modal>
    );
  }

  if (readOnly) {
    return (
      <Modal open onClose={onClose} width={520} title={ev.title} subtitle={cal?.name} icon={<CalendarDays size={20} />}
        footer={<><Button icon={<Copy size={15} />} onClick={duplicate}>{t('ev.duplicate')}</Button><Button variant="primary" onClick={onClose}>{t('common.close')}</Button></>}>
        <div className="ev-view" style={{ ['--ev' as string]: evColor }}>
          <p className="ev-view-when"><CalendarDays size={16} />{ev.allDay ? start.toLocaleDateString(locales[lang], { dateStyle: 'full' }) : `${start.toLocaleString(locales[lang], { dateStyle: 'full', timeStyle: 'short' })} – ${endRaw.toLocaleTimeString(locales[lang], { timeStyle: 'short' })}`}</p>
          {ev.rrule && <p><Repeat size={16} />{t(`ev.r.${freqOf(ev.rrule)}`)}</p>}
          {ev.location && <p><MapPin size={16} />{ev.location}</p>}
          {ev.url && <p>{provider ? <img src={videoIconDataUrl(provider.id)} width={16} height={16} alt="" className="ev-vp-icon" /> : <Video size={16} />}<a href={ev.url} onClick={(e) => { e.preventDefault(); void api.openUrl(ev.url!); }}>{t('ev.join')} <ExternalLink size={12} /></a></p>}
          {!!ev.attendees.length && <p><Users size={16} />{ev.attendees.join(', ')}</p>}
          {ev.description && <div className="ev-view-desc">{ev.description}</div>}
          <p className="ev-view-note"><Lock size={14} />{t('ev.readOnlyNote')}</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} width={640} className="ev-editor-modal" title={isNew ? t('ev.new') : t(existing?.rrule ? 'ev.editSeries' : 'ev.edit')} icon={<CalendarDays size={20} />}
      subtitle={prefill.sourceMessageId ? t('ev.fromMessage') : undefined}
      footer={<>
        {!isNew && <Button variant="ghost" icon={<Trash2 size={15} />} onClick={() => { setDeleteScope(occurrence ? 'one' : 'series'); setDeleting(true); }} disabled={saving} className="ev-delete">{t('common.delete')}</Button>}
        {!isNew && <Button variant="ghost" icon={<Copy size={15} />} onClick={duplicate}>{t('ev.duplicate')}</Button>}
        <span className="grow" />
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" loading={saving} onClick={() => void save()}>{t('common.save')}</Button>
      </>}>
      <div className="ev-form">
        <input className="ev-title-input" autoFocus placeholder={t('ev.titlePh')} value={ev.title} onChange={(e) => set({ title: e.target.value })} aria-label={t('ev.title')} style={{ ['--ev' as string]: evColor }} />

        <div className="ev-row">
          <Toggle checked={ev.allDay} onChange={toggleAllDay} label={t('ev.allDay')} />
        </div>
        <div className="ev-grid2">
          <div className="field">
            <label className="field-label">{t('ev.start')}</label>
            <div className="row">
              <input className="input" type="date" value={ymd(start)} onChange={(e) => e.target.value && setStart(e.target.value, hm(start))} />
              {!ev.allDay && <TimeInput className="input ev-time" value={hm(start)} onChange={(v) => setStart(ymd(start), v)} />}
            </div>
          </div>
          <div className="field">
            <label className="field-label">{t('ev.end')}</label>
            <div className="row">
              <input className="input" type="date" value={ymd(endShown)} onChange={(e) => e.target.value && setEnd(e.target.value, hm(endShown))} />
              {!ev.allDay && <TimeInput className="input ev-time" value={hm(endShown)} onChange={(v) => setEnd(ymd(endShown), v)} />}
            </div>
          </div>
        </div>
        {error && <div className="field-error">{error}</div>}

        <div className="ev-grid2">
          <Select label={t('ev.repeat')} value={freq} onChange={setFreq} options={freqOptions} />
          {freq !== 'none' && freq !== 'custom' && (
            <Input label={t('ev.interval')} type="number" min={1} max={99} value={interval} onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))} />
          )}
        </div>

        {freq === 'custom' && <Input label={t('ev.recurrenceRule')} value={ev.rrule ?? ''} onChange={(e) => set({ rrule: e.target.value })} />}

        <div className="ev-grid2">
          <Input label={t('ev.location')} icon={<MapPin size={16} />} placeholder={t('ev.locationPh')} value={ev.location ?? ''} onChange={(e) => set({ location: e.target.value || undefined })} />
          <div className="field">
            <Input label={t('ev.url')} icon={provider ? <img src={videoIconDataUrl(provider.id)} width={18} height={18} alt="" className="ev-vp-icon" /> : <Video size={16} />}
              placeholder="https://meet…" value={ev.url ?? ''} onChange={(e) => set({ url: e.target.value || undefined })}
              hint={provider ? t('ev.providerDetected', { p: provider.name }) : undefined} />
            {!ev.url && (
              <button type="button" className="ev-jitsi" onClick={() => set({ url: newJitsiLink() })} title={t('ev.jitsiHint')}>
                <img src={videoIconDataUrl('jitsi')} width={16} height={16} alt="" /> {t('ev.jitsi')}
              </button>
            )}
          </div>
        </div>

        <Textarea label={t('ev.description')} rows={3} value={ev.description ?? ''} onChange={(e) => set({ description: e.target.value || undefined })} />

        <div className="ev-attendees"><RecipientField label={t('ev.attendees')} value={tokenize(attendeesText)} onChange={(v) => setAttendeesText(v.map((r) => (r.name ? `${r.name} <${r.email}>` : r.email)).join(', '))} suggestions={attSuggest} /></div>
        {!!parseAddressList(attendeesText).length && accounts.length > 0 && (
          <div className="ev-invite">
            <Toggle checked={sendInvite} onChange={setSendInvite} label={<span className="row"><Mail size={15} />{t('ev.sendInvite')}</span>} />
            {sendInvite && (
              <>
                <Select label={t('ev.inviteFrom')} value={fromAccount} onChange={setFromAccount} options={accounts.map((a) => ({ value: a.id, label: a.email }))} />
                {customHtml ? (
                  <div className="ev-inv-custom">
                    <LayoutTemplate size={16} />
                    <div className="grow"><strong>{t('inv.custom')}</strong><p className="muted">{t('inv.customHint')}</p></div>
                    <Button size="sm" icon={<RotateCcw size={14} />} onClick={() => setCustomHtml(null)}>{t('inv.resetLayout')}</Button>
                  </div>
                ) : (
                  <>
                    <div className="field">
                      <span className="field-label">{t('inv.layout')}</span>
                      <div className="ev-inv-presets" role="radiogroup">
                        {INVITE_PRESETS.map((p) => (
                          <button key={p} type="button" role="radio" aria-checked={invPreset === p} className={`ev-inv-preset p-${p} ${invPreset === p ? 'is-on' : ''}`}
                            onClick={() => { setInvPreset(p); try { localStorage.setItem('gcp-invite-preset', p); } catch { /* ignora */ } }}>
                            <span className="ev-inv-swatch" style={{ ['--acc' as string]: invAccent || evColor }}><i /><i /><i /></span>
                            {t(`inv.preset.${p}`)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span className="field-label">{t('inv.accent')}</span>
                      <div className="ev-colors">
                        {INVITE_ACCENTS.map((c) => (
                          <button key={c} type="button" className={`ev-color ${(invAccent || evColor) === c ? 'is-on' : ''}`} style={{ ['--sw' as string]: c }} aria-label={c} onClick={() => setInvAccent(c)} />
                        ))}
                        <input type="color" value={invAccent || evColor} onChange={(e) => setInvAccent(e.target.value)} aria-label={t('inv.accent')} />
                      </div>
                    </div>
                  </>
                )}
                <div className="ev-inv-preview-head">
                  <span className="field-label">{t('inv.preview')}</span>
                  <Segmented size="sm" value={invDevice} onChange={setInvDevice} options={[{ value: 'desktop', label: t('inv.desktop'), icon: <Monitor size={13} /> }, { value: 'mobile', label: t('inv.mobile'), icon: <Smartphone size={13} /> }]} />
                </div>
                <div className={`ev-inv-preview ${invDevice}`}>
                  <EmailFrame html={inviteHtml} width={invDevice === 'mobile' ? 375 : 640} title={t('inv.preview')} />
                </div>
                <Button size="sm" variant="secondary" icon={<LayoutTemplate size={15} />} onClick={() => setDesigner(true)}>{t('inv.designer')}</Button>
              </>
            )}
          </div>
        )}

        <div className="ev-grid2">
          <Select label={t('ev.calendar')} value={ev.calendarId} onChange={(v) => set({ calendarId: v })} options={writable.map((c) => ({ value: c.id, label: c.name }))} />
          <div className="field">
            <span className="field-label">{t('ev.color')}</span>
            <div className="ev-colors" role="radiogroup">
              {COLORS.map((c) => (
                <button key={c || 'def'} type="button" role="radio" aria-checked={(ev.color ?? '') === c} title={c || t('ev.colorDefault')}
                  className={`ev-color ${(ev.color ?? '') === c ? 'is-on' : ''} ${c ? '' : 'is-default'}`} style={{ ['--sw' as string]: c || cal?.color || '#5e3feb' }}
                  onClick={() => set({ color: c || undefined })} />
              ))}
            </div>
          </div>
        </div>

        <div className="field">
          <span className="field-label"><AlarmClock size={14} /> {t('ev.reminders')}</span>
          <div className="ev-reminders">
            {ev.reminders.map((r, i) => (
              <div key={i} className="ev-reminder">
                <span className="ev-reminder-icon">{r.channel === 'email' ? <Mail size={15} /> : <Bell size={15} />}</span>
                <Select value={String(r.minutes)} onChange={(v) => set({ reminders: ev.reminders.map((x, j) => (j === i ? { ...x, minutes: Number(v) } : x)) })}
                  options={[...new Set([...REMINDER_PRESETS, r.minutes])].sort((a, b) => a - b).map((m) => ({ value: String(m), label: m === 0 ? t('rem.now') : `${reminderLabel(m)} ${t('ev.before')}` }))} />
                <Select value={r.channel} onChange={(v) => set({ reminders: ev.reminders.map((x, j) => (j === i ? { ...x, channel: v as EventReminder['channel'] } : x)) })}
                  options={[{ value: 'app', label: t('ev.ch.app') }, { value: 'email', label: t('ev.ch.email') }]} />
                <button type="button" className="icon-btn icon-btn-sm" aria-label={t('common.delete')} onClick={() => set({ reminders: ev.reminders.filter((_, j) => j !== i) })}><X size={15} /></button>
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => set({ reminders: [...ev.reminders, { minutes: 30, channel: 'app' }] })}>{t('ev.addReminder')}</Button>
          </div>
        </div>
      </div>
      {designer && createPortal(
        <div className="ev-designer-overlay">
          <Builder initial={inviteDesign({ ...ev, title: ev.title.trim() || t('ev.titlePh'), attendees: parseAddressList(attendeesText).map((a) => a.email) }, { preset: invPreset, accent: invAccent || evColor, lang, organizer: { name: inviteAccount?.name, email: inviteAccount?.email ?? '' } })} name={ev.title || t('inv.kicker')} saveLabel={t('inv.useLayout')}
            onSave={(_design, _name, html) => { setCustomHtml(html); setDesigner(false); }}
            onClose={() => setDesigner(false)} />
        </div>,
        document.body,
      )}
    </Modal>
  );
}

/** Ponto único de montagem do editor de eventos (montado em App). */
let hostSeq = 0;
export function EventEditorHost() {
  // Vários hosts podem estar montados (App e Calendário): só o primeiro renderiza o editor.
  const [me] = useState(() => ++hostSeq);
  const hosts = useCal((s) => s.hosts);
  useEffect(() => {
    useCal.setState((s) => ({ hosts: [...s.hosts, me] }));
    return () => useCal.setState((s) => ({ hosts: s.hosts.filter((h) => h !== me) }));
  }, [me]);
  const editor = useCal((s) => s.editor);
  const loaded = useCal((s) => s.loaded);
  const close = useCal((s) => s.closeEditor);
  useEffect(() => { if (editor && !loaded) void useCal.getState().load(); }, [editor, loaded]);
  if (!editor || !loaded || hosts[0] !== me) return null;
  return <EventEditor key={editor.id ?? 'new'} prefill={editor} onClose={close} />;
}
