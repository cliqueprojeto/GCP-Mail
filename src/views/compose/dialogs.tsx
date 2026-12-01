import { useEffect, useState } from 'react';
import {
  CalendarClock, CalendarPlus, CalendarX, ChartBarBig, Copy, Layers, Link as LinkIcon, MousePointerClick, Plus, RotateCcw, Bot, Wand, Trash2, X,
} from 'lucide-react';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { EmailTemplate } from '../../lib/types';
import { Badge, Button, Empty, IconButton, Input, Modal, Select, Spinner, Textarea } from '../../ui';
import { buttonHtml } from '../../lib/emailHtml';
import { LIcon } from '../../ui/LIcon';
import { cancelScheduled, listScheduled, type ScheduledItem } from '../../lib/scheduler';
import { DateTimeField, TimeInput } from '../../ui/DateTimeField';

export function LinkDialog({ initial, onClose, onSubmit, onRemove }: { initial: { url: string; text: string; hasText: boolean }; onClose: () => void; onSubmit: (url: string, text: string) => void; onRemove?: () => void }) {
  const t = useT();
  const [url, setUrl] = useState(initial.url);
  const [text, setText] = useState(initial.text);
  const ok = url.trim().length > 0;
  const submit = () => { if (!ok) return; const u = /^(https?:|mailto:|tel:|#)/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`; onSubmit(u, text.trim()); };
  return (
    <Modal open onClose={onClose} title={t('dlg.link.title')} icon={<LinkIcon size={20} />} width={460}
      footer={<>{onRemove && <Button variant="ghost" onClick={onRemove}>{t('dlg.link.remove')}</Button>}<span className="grow" /><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!ok} onClick={submit}>{t('common.apply')}</Button></>}>
      <form className="col dlg-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Input label={t('dlg.link.url')} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" autoFocus />
        {!initial.hasText && <Input label={t('dlg.link.text')} value={text} onChange={(e) => setText(e.target.value)} />}
      </form>
    </Modal>
  );
}

const BTN_COLORS = ['#5e3feb', '#2563eb', '#0f9f6e', '#e8590c', '#db2777', '#111827'];

export function ButtonDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (b: { label: string; url: string; color: string }) => void }) {
  const t = useT();
  const [label, setLabel] = useState(t('dlg.button.labelDefault'));
  const [url, setUrl] = useState('https://');
  const [color, setColor] = useState(BTN_COLORS[0]);
  const ok = label.trim() && url.trim().length > 8;
  return (
    <Modal open onClose={onClose} title={t('dlg.button.title')} icon={<MousePointerClick size={20} />} width={480}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!ok} onClick={() => onSubmit({ label: label.trim(), url: url.trim(), color })}>{t('common.add')}</Button></>}>
      <div className="col dlg-form">
        <Input label={t('dlg.button.label')} value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
        <Input label="URL" value={url} onChange={(e) => setUrl(e.target.value)} />
        <div className="field">
          <span className="field-label">{t('dlg.button.color')}</span>
          <div className="row wrap">
            {BTN_COLORS.map((c) => <button key={c} type="button" className={`swatch ${c === color ? 'is-active' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setColor(c)} />)}
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={t('dlg.button.color')} />
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('dlg.button.preview')}</span>
          <div className="paper-preview" dangerouslySetInnerHTML={{ __html: buttonHtml(label || '…', '#', color) }} />
        </div>
      </div>
    </Modal>
  );
}

export function PollDialog({ email, onClose, onSubmit }: { email: string; onClose: () => void; onSubmit: (p: { question: string; options: string[]; email: string }) => void }) {
  const t = useT();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '', '']);
  const [to, setTo] = useState(email);
  const valid = question.trim() && options.filter((o) => o.trim()).length >= 2 && /.+@.+/.test(to);
  return (
    <Modal open onClose={onClose} title={t('dlg.poll.title')} subtitle={t('dlg.poll.sub')} icon={<ChartBarBig size={20} />} width={520}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!valid} onClick={() => onSubmit({ question: question.trim(), options: options.map((o) => o.trim()).filter(Boolean), email: to.trim() })}>{t('common.add')}</Button></>}>
      <div className="col dlg-form">
        <Input label={t('dlg.poll.question')} placeholder={t('dlg.poll.questionPh')} value={question} onChange={(e) => setQuestion(e.target.value)} autoFocus />
        {options.map((o, i) => (
          <div key={i} className="row">
            <Input className="grow" placeholder={t('dlg.poll.option', { n: i + 1 })} value={o} aria-label={t('dlg.poll.option', { n: i + 1 })} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
            {options.length > 2 && <IconButton label={t('common.delete')} icon={<X size={16} />} onClick={() => setOptions(options.filter((_, j) => j !== i))} />}
          </div>
        ))}
        {options.length < 8 && <Button variant="ghost" size="sm" icon={<Plus size={15} />} onClick={() => setOptions([...options, ''])}>{t('dlg.poll.addOption')}</Button>}
        <Input label={t('dlg.poll.replyTo')} value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
    </Modal>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function MeetingDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (m: { title: string; start: string; end: string; location: string; link: string; notes: string }) => void }) {
  const t = useT();
  const tomorrow = new Date(Date.now() + 86400000);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(localDate(tomorrow));
  const [time, setTime] = useState('10:00');
  const [duration, setDuration] = useState('60');
  const [location, setLocation] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const submit = () => {
    const start = new Date(`${date}T${time}:00`);
    const end = new Date(start.getTime() + Number(duration) * 60000);
    onSubmit({ title: title.trim() || t('dlg.meeting.namePh'), start: start.toISOString(), end: end.toISOString(), location: location.trim(), link: link.trim(), notes: notes.trim() });
  };
  return (
    <Modal open onClose={onClose} title={t('dlg.meeting.title')} subtitle={t('dlg.meeting.sub')} icon={<CalendarPlus size={20} />} width={540}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<CalendarPlus size={16} />} onClick={submit}>{t('common.add')}</Button></>}>
      <div className="col dlg-form">
        <Input label={t('dlg.meeting.name')} placeholder={t('dlg.meeting.namePh')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <div className="dlg-grid3">
          <Input label={t('dlg.meeting.date')} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="field"><span className="field-label">{t('dlg.meeting.time')}</span><TimeInput className="input" value={time} onChange={setTime} /></div>
          <Select label={t('dlg.meeting.duration')} value={duration} onChange={setDuration} options={['15', '30', '45', '60', '90', '120'].map((m) => ({ value: m, label: `${m} min` }))} />
        </div>
        <Input label={t('dlg.meeting.location')} value={location} onChange={(e) => setLocation(e.target.value)} />
        <Input label={t('dlg.meeting.link')} placeholder="https://meet…" value={link} onChange={(e) => setLink(e.target.value)} />
        <Textarea label={t('dlg.meeting.notes')} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
      </div>
    </Modal>
  );
}

const EMOJIS = '😀 😃 😄 😁 😊 🙂 😉 😍 🥰 😘 🤗 🤩 🥳 😎 🤓 🤔 🙌 👏 👍 👎 👋 🙏 💪 🤝 ✌️ 👌 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 ✨ ⭐ 🌟 🔥 🎉 🎊 🎁 🎈 🎭 🎨 🎬 🎵 🎶 🎤 🎸 🎹 📚 📖 ✍️ 📝 📌 📎 📅 📆 ⏰ ⌛ ✅ ☑️ ❌ ⚠️ ❗ ❓ 💡 📣 📢 💬 💌 📧 📨 📩 📤 📥 📊 📈 💰 💸 🧾 🏛️ 🏢 🏠 🌱 🌻 🌎 ☀️ 🌙 ☕ 🍕 🍰 🚀 ✈️ 🚗 🎯 🏆'.split(' ');

export function EmojiDialog({ onClose, onPick }: { onClose: () => void; onPick: (e: string) => void }) {
  const t = useT();
  return (
    <Modal open onClose={onClose} title={t('dlg.emoji.title')} width={440}>
      <div className="emoji-grid">
        {EMOJIS.map((e) => <button key={e} type="button" className="emoji-btn" onClick={() => onPick(e)}>{e}</button>)}
      </div>
    </Modal>
  );
}

export function TemplateDialog({ onClose, onPick }: { onClose: () => void; onPick: (tpl: EmailTemplate) => void }) {
  const t = useT();
  const [list, setList] = useState<EmailTemplate[] | null>(null);
  useEffect(() => { void api.list<EmailTemplate>('templates').then((l) => setList([...l].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')))).catch(() => setList([])); }, []);
  return (
    <Modal open onClose={onClose} title={t('dlg.template.title')} icon={<Layers size={20} />} width={620}>
      {!list ? <div className="boot"><Spinner /></div> : !list.length ? (
        <Empty icon={<Layers size={28} />} title={t('dlg.template.empty')} action={<Button variant="primary" onClick={() => { onClose(); useApp.getState().go('templates'); }}>{t('dlg.template.create')}</Button>} />
      ) : (
        <div className="tpl-grid">
          {list.map((tpl) => (
            <button key={tpl.id} type="button" className="tpl-card" onClick={() => onPick(tpl)}>
              <div className="tpl-thumb tpl-thumb-icon" style={{ ['--tpl' as string]: tpl.color || '#5e3feb' }}>{tpl.thumbnail ? <img src={tpl.thumbnail} alt="" /> : <LIcon name={tpl.icon || (tpl.kind === 'campaign' ? 'layout-template' : 'mail')} size={30} />}</div>
              <div className="tpl-meta"><strong className="ellipsis">{tpl.name}</strong>{tpl.description && <small className="ellipsis muted">{tpl.description}</small>}<Badge tone={tpl.kind === 'campaign' ? 'accent' : 'neutral'}>{t(`dlg.template.kind.${tpl.kind}`)}</Badge></div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

export function AiPromptDialog({ title, placeholder, onClose, onSubmit }: { title: string; placeholder: string; onClose: () => void; onSubmit: (prompt: string) => void }) {
  const t = useT();
  const [prompt, setPrompt] = useState('');
  return (
    <Modal open onClose={onClose} title={title} icon={<Wand size={20} />} width={520}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Wand size={16} />} disabled={!prompt.trim()} onClick={() => onSubmit(prompt.trim())}>{t('dlg.generate')}</Button></>}>
      <Textarea label={t('dlg.aiWrite.prompt')} placeholder={placeholder} value={prompt} rows={4} autoFocus onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && prompt.trim()) onSubmit(prompt.trim()); }} />
    </Modal>
  );
}

export interface AiResultState { original: string; result: string | null; error?: string; action: string; label: string }

export function AiResultDialog({ state, actions, onAction, onClose, onReplace, onInsert, onRetry }: {
  state: AiResultState;
  actions: { value: string; label: string }[];
  onAction: (a: string) => void;
  onClose: () => void;
  onReplace: () => void;
  onInsert: () => void;
  onRetry: () => void;
}) {
  const t = useT();
  return (
    <Modal open onClose={onClose} title={t('dlg.ai.title')} icon={<Bot size={20} />} width={760} className="ai-modal"
      footer={<>
        <Button variant="ghost" icon={<RotateCcw size={15} />} onClick={onRetry} disabled={state.result === null}>{t('dlg.ai.again')}</Button>
        <Button variant="ghost" icon={<Copy size={15} />} disabled={!state.result} onClick={() => { void navigator.clipboard?.writeText(state.result ?? ''); useApp.getState().toast(t('common.copied'), 'success'); }}>{t('common.copy')}</Button>
        <span className="grow" />
        <Button onClick={onClose}>{t('editor.discard')}</Button>
        <Button disabled={!state.result} onClick={onInsert}>{t('dlg.ai.insertBelow')}</Button>
        <Button variant="primary" disabled={!state.result} onClick={onReplace}>{t('dlg.ai.replace')}</Button>
      </>}>
      <div className="col">
        <Select label={t('dlg.ai.action')} value={state.action} onChange={onAction} options={actions} />
        <div className="ai-compare">
          <div className="ai-pane">
            <span className="section-label">{t('dlg.ai.original')}</span>
            <div className="ai-text ai-original">{state.original}</div>
          </div>
          <div className="ai-pane">
            <span className="section-label accent-text"><Bot size={12} /> {t('dlg.ai.result')}</span>
            <div className="ai-text ai-result">
              {state.error ? <span className="field-error">{state.error}</span> : state.result === null ? <span className="row muted"><Spinner size={16} /> {t('ai.working')}</span> : state.result}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function ScheduleDialog({ onClose, onSubmit, initial }: { onClose: () => void; onSubmit: (d: Date) => void; initial?: Date }) {
  const t = useT();
  const d = new Date(Date.now() + 3600000);
  d.setMinutes(0, 0, 0);
  const atInit = initial ?? d;
  const [value, setValue] = useState(`${localDate(atInit)}T${pad(atInit.getHours())}:${pad(atInit.getMinutes())}`);
  const at = new Date(value);
  const valid = !Number.isNaN(at.getTime()) && at.getTime() > Date.now();
  return (
    <Modal open onClose={onClose} title={t('editor.scheduleTitle')} subtitle={t('editor.scheduleSub')} icon={<CalendarClock size={20} />} width={460}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<CalendarClock size={16} />} disabled={!valid} onClick={() => onSubmit(at)}>{t('editor.schedule')}</Button></>}>
      <DateTimeField label={t('editor.scheduleAt')} value={value} onChange={setValue} error={valid ? undefined : t('editor.mustBeFuture')} />
    </Modal>
  );
}

export function ScheduledListDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [items, setItems] = useState<ScheduledItem[] | null>(null);
  const load = () => listScheduled().then(setItems).catch(() => setItems([]));
  useEffect(() => { void load(); }, []);
  const tone = (s: ScheduledItem['status']) => (s === 'sent' ? 'success' : s === 'failed' ? 'danger' : s === 'sending' ? 'warning' : 'accent');
  return (
    <Modal open onClose={onClose} title={t('editor.scheduledTitle')} icon={<CalendarClock size={20} />} width={600}>
      {!items ? <div className="boot"><Spinner /></div> : !items.length ? <Empty icon={<CalendarClock size={28} />} title={t('editor.scheduledEmpty')} /> : (
        <div className="sch-list">
          {items.map((i) => (
            <div key={i.id} className="sch-item">
              <span className="sch-icon"><CalendarClock size={18} /></span>
              <div className="grow">
                <div className="sch-subject ellipsis">{i.mail.subject || t('editor.noSubject')}</div>
                <div className="sch-meta ellipsis">{new Date(i.sendAt).toLocaleString(locales[lang], { dateStyle: 'medium', timeStyle: 'short' })} · {i.mail.to.map((a) => a.email).join(', ')}</div>
                {i.error && <div className="field-error">{i.error}</div>}
              </div>
              <Badge tone={tone(i.status)}>{t(`editor.status.${i.status}`)}</Badge>
              {i.status !== 'sending' && (
                <IconButton label={i.status === 'pending' ? t('editor.cancelSchedule') : t('common.delete')} icon={i.status === 'pending' ? <CalendarX size={17} /> : <Trash2 size={17} />}
                  onClick={async () => { await cancelScheduled(i.id); void load(); }} />
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
