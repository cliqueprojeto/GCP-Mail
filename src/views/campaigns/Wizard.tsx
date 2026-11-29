// Assistente de campanha em 5 etapas.
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, Flag, LayoutTemplate, Mail, Palette, Rocket, Send, Split, Target, Users, XCircle,
} from 'lucide-react';
import { Badge, Button, Input, Select, Textarea, Toggle } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { currentLocale } from '../campaigns/locale';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { Contact, EmailTemplate, Segment } from '../../lib/types';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { LIcon } from '../../ui/LIcon';
import { allBlocks, cloneDesign } from '../../lib/blocks/model';
import { applyMerge, renderEmail } from '../../lib/blocks/render';
import { PRESETS } from '../../lib/blocks/presets';
import { Builder, TestSendModal } from '../templates/Builder';
import { Thumb, templateDesign } from '../templates/TemplatesView';
import { resolveAudience, type Campaign } from './model';
import { DevicePreview } from './preview/DevicePreview';
import { runCampaign, saveCampaign } from './sender';

const STEPS = [
  { key: 'goal', icon: <Flag size={16} /> },
  { key: 'audience', icon: <Users size={16} /> },
  { key: 'sender', icon: <Mail size={16} /> },
  { key: 'content', icon: <Palette size={16} /> },
  { key: 'review', icon: <Rocket size={16} /> },
] as const;

export function Wizard({ initial, onClose }: { initial: Campaign; onClose: () => void }) {
  const t = useT();
  const accounts = useApp((s) => s.accounts);
  const toast = useApp((s) => s.toast);
  const [c, setC] = useState<Campaign>(initial);
  const [step, setStep] = useState(0);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [building, setBuilding] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [when, setWhen] = useState<'now' | 'later'>(c.scheduledAt ? 'later' : 'now');
  const [busy, setBusy] = useState(false);
  const [ab, setAb] = useState(!!c.subjectB);
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    void (async () => {
      setContacts(await api.list<Contact>('contacts'));
      setSegments(await api.list<Segment>('segments'));
      setTemplates(await api.list<EmailTemplate>('templates'));
    })();
  }, []);
  useEffect(() => { if (!c.accountId && accounts[0]) setC((x) => ({ ...x, accountId: accounts[0].id })); }, [accounts, c.accountId]);

  const patch = (p: Partial<Campaign>) => setC((x) => ({ ...x, ...p }));
  const audience = useMemo(() => resolveAudience(c, contacts, segments), [c, contacts, segments]);
  const allTags = useMemo(() => [...new Set(contacts.flatMap((x) => x.tags))].sort(), [contacts]);
  const html = useMemo(() => renderEmail({ ...c.design, settings: { ...c.design.settings, preheader: c.preheader || c.design.settings.preheader } }), [c.design, c.preheader]);
  const account = accounts.find((a) => a.id === c.accountId);

  // Cada item tem um nível: 'ok', 'warn' (recomendado) ou 'bad' (obrigatório, impede o envio).
  const checks = useMemo(() => {
    const blocks = allBlocks(c.design);
    const imgs = blocks.filter((b) => b.type === 'image' || b.type === 'logo') as { alt: string }[];
    const subj = c.subject.trim();
    type Check = { level: 'ok' | 'warn' | 'bad'; required: boolean; label: string };
    const req = (ok: boolean, label: string): Check => ({ level: ok ? 'ok' : 'bad', required: true, label });
    const rec = (ok: boolean, label: string): Check => ({ level: ok ? 'ok' : 'warn', required: false, label });
    return [
      req(!!c.name.trim(), t('mk.check.name')),
      req(audience.length > 0, t('mk.check.audience', { n: audience.length })),
      req(!!account, t('mk.check.sender')),
      subj.length === 0 || subj.length > 70
        ? req(false, t('mk.check.subject', { n: c.subject.length }))
        : subj.length > 50 ? { level: 'warn', required: false, label: t('pv.subjectLong', { n: subj.length }) } as Check : req(true, t('mk.check.subject', { n: c.subject.length })),
      req(html.includes('{{unsubscribe}}') || /unsubscribe|descadastr/i.test(html), t('mk.check.unsubscribe')),
      rec(imgs.every((i) => i.alt?.trim()), t('mk.check.alt')),
      rec(!!(c.preheader || c.design.settings.preheader), t('mk.check.preheader')),
      req(blocks.length > 0, t('mk.check.content')),
    ];
  }, [c, audience.length, account, html, t]);
  const blocking = checks.filter((x) => x.level === 'bad');
  const okCount = checks.filter((x) => x.level === 'ok').length;

  const persist = async (extra: Partial<Campaign> = {}) => {
    const doc = await saveCampaign({ ...c, ...extra, html, subjectB: ab ? c.subjectB : undefined });
    setC(doc);
    return doc;
  };

  const launch = async () => {
    setBusy(true);
    try {
      if (when === 'later') {
        if (!c.scheduledAt || new Date(c.scheduledAt).getTime() < Date.now()) { toast(t('mk.pickFuture'), 'error'); return; }
        await persist({ status: 'scheduled' });
        toast(t('mk.scheduledOk', { when: new Date(c.scheduledAt).toLocaleString(currentLocale()) }), 'success');
      } else {
        const doc = await persist({ status: 'sending', scheduledAt: undefined });
        void runCampaign(doc.id);
        toast(t('mk.sendingStarted'), 'success');
      }
      onClose();
    } finally { setBusy(false); }
  };

  if (building) {
    return <Builder initial={c.design} name={c.name} saveLabel={t('mk.useDesign')} onClose={() => setBuilding(false)}
      onSave={(design, name) => { patch({ design, name: c.name || name }); setBuilding(false); }} />;
  }

  const stepBody = () => {
    switch (STEPS[step].key) {
      case 'goal': return (
        <div className="mk-step">
          <Input label={t('mk.campaignName')} value={c.name} onChange={(e) => patch({ name: e.target.value })} placeholder={t('mk.campaignNamePh')} autoFocus />
          <Textarea label={t('mk.goal')} value={c.goal ?? ''} onChange={(e) => patch({ goal: e.target.value })} placeholder={t('mk.goalPh')} rows={3} />
          <div className="mk-goal-chips">
            {['mk.goal.event', 'mk.goal.edital', 'mk.goal.news', 'mk.goal.sales', 'mk.goal.thanks'].map((k) => (
              <button key={k} type="button" className="chip" onClick={() => patch({ goal: t(k) })}><Target size={12} /> {t(k)}</button>
            ))}
          </div>
        </div>
      );
      case 'audience': return (
        <div className="mk-step">
          <div className="mk-audience-count"><Users size={20} /> <strong>{audience.length}</strong> {t('mk.recipients')}<span className="muted">· {t('mk.audienceNote')}</span></div>
          <div className="mk-prop-label">{t('mk.segments')}</div>
          {segments.length === 0 && <p className="muted">{t('mk.noSegments')}</p>}
          <div className="mk-seg-grid">
            {segments.map((s) => {
              const on = c.segmentIds.includes(s.id);
              const n = resolveAudience({ segmentIds: [s.id], tagFilters: [], extraEmails: '' }, contacts, segments).length;
              return (
                <button key={s.id} type="button" className={`mk-seg ${on ? 'is-active' : ''}`} onClick={() => patch({ segmentIds: on ? c.segmentIds.filter((x) => x !== s.id) : [...c.segmentIds, s.id] })}>
                  <span className="mk-seg-icon" style={{ color: s.color }}><LIcon name={s.icon ?? 'users'} size={18} /></span>
                  <span className="grow ellipsis">{s.name}</span>
                  <Badge>{n}</Badge>
                  {on && <Check size={16} className="accent-text" />}
                </button>
              );
            })}
          </div>
          <div className="mk-prop-label">{t('mk.tags')}</div>
          <div className="mk-goal-chips">
            {allTags.map((tag) => {
              const on = c.tagFilters.includes(tag);
              return <button key={tag} type="button" className={`mk-cat ${on ? 'is-active' : ''}`} onClick={() => patch({ tagFilters: on ? c.tagFilters.filter((x) => x !== tag) : [...c.tagFilters, tag] })}>#{tag}</button>;
            })}
            <input className="input mk-tag-input" value={tagInput} placeholder={t('mk.addTagPh')} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && tagInput.trim()) { patch({ tagFilters: [...new Set([...c.tagFilters, tagInput.trim().toLowerCase()])] }); setTagInput(''); } }} />
          </div>
          <Textarea label={t('mk.extraEmails')} hint={t('mk.extraEmailsHint')} value={c.extraEmails ?? ''} onChange={(e) => patch({ extraEmails: e.target.value })} rows={3} placeholder="Ana Lima <ana@exemplo.com>, joao@exemplo.com" />
        </div>
      );
      case 'sender': return (
        <div className="mk-step">
          {accounts.length === 0 ? <p className="muted">{t('mk.noAccounts')}</p> : (
            <div className="mk-seg-grid">
              {accounts.map((a) => (
                <button key={a.id} type="button" className={`mk-seg ${c.accountId === a.id ? 'is-active' : ''}`} onClick={() => patch({ accountId: a.id })}>
                  <ProviderIcon id={a.provider} size={26} />
                  <span className="grow" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><strong className="ellipsis">{a.name}</strong><span className="muted ellipsis" style={{ fontSize: 12 }}>{a.email}</span></span>
                  {c.accountId === a.id && <Check size={16} className="accent-text" />}
                </button>
              ))}
            </div>
          )}
          {account?.provider === 'gmail' && <p className="mk-note"><AlertTriangle size={15} /> {t('mk.gmailLimit')}</p>}
          <Input label={t('mk.subject')} value={c.subject} onChange={(e) => patch({ subject: e.target.value })} placeholder={t('mk.subjectPh')} hint={`${c.subject.length}/70 · ${t('mk.subjectHint')}`} />
          <Input label={t('mk.preheader')} value={c.preheader} onChange={(e) => patch({ preheader: e.target.value })} placeholder={t('mk.preheaderHint')} />
          <Toggle checked={ab} onChange={setAb} label={<span className="row"><Split size={15} /> {t('mk.abTest')}</span>} description={t('mk.abTestHint')} />
          {ab && (
            <div className="mk-ab">
              <Input label={t('mk.subjectB')} value={c.subjectB ?? ''} onChange={(e) => patch({ subjectB: e.target.value })} />
              <Select label={t('mk.abSplit')} value={String(c.abSplit ?? 50)} onChange={(v) => patch({ abSplit: Number(v) })} options={[10, 20, 30, 50].map((n) => ({ value: String(n), label: `${n}% B · ${100 - n}% A` }))} />
            </div>
          )}
          <Select label={t('mk.rate')} value={String(c.ratePerMinute ?? 20)} onChange={(v) => patch({ ratePerMinute: Number(v) })} options={[5, 10, 20, 30, 60].map((n) => ({ value: String(n), label: t('mk.perMinute', { n }) }))} />
        </div>
      );
      case 'content': return (
        <div className="mk-step mk-content-step">
          <div className="mk-content-preview">
            <Thumb html={html} height={420} />
            <Button variant="primary" icon={<Palette size={16} />} onClick={() => setBuilding(true)}>{t('mk.openBuilder')}</Button>
          </div>
          <div className="mk-content-pick">
            <div className="mk-prop-label">{t('mk.startFrom')}</div>
            <div className="mk-pick-grid">
              {[...templates.map((tp) => ({ id: tp.id, name: tp.name, design: () => templateDesign(tp) })), ...PRESETS].map((p) => (
                <button key={p.id} type="button" className="mk-pick" onClick={() => { if (allBlocks(c.design).length === 0 || confirm(t('mk.replaceDesign'))) patch({ design: cloneDesign(p.design()) }); }}>
                  <LayoutTemplate size={15} /> <span className="ellipsis">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
      case 'review': return (
        <div className="mk-step mk-review">
          <div className="mk-review-grid">
            <div className="mk-review-side">
              <div className={`mk-check-summary ${blocking.length ? 'bad' : 'ok'}`}>
                {blocking.length ? <XCircle size={17} /> : <CheckCircle2 size={17} />}
                <span>{t('pv.summary', { ok: okCount, n: checks.length })}</span>
              </div>
              <ul className="mk-checks">
                {checks.map((x) => (
                  <li key={x.label} className={x.level}>
                    {x.level === 'ok' ? <CheckCircle2 size={17} /> : x.level === 'warn' ? <AlertTriangle size={17} /> : <XCircle size={17} />}
                    <span className="grow">{x.label}</span>
                    {x.level !== 'ok' && <span className={`mk-check-tag ${x.level}`}>{x.required ? t('pv.required') : t('pv.recommended')}</span>}
                  </li>
                ))}
              </ul>
              <Button icon={<Send size={15} />} onClick={() => setTestOpen(true)}>{t('mk.testSend')}</Button>
              <div className="mk-when">
                <div className="segmented">
                  <button type="button" className={when === 'now' ? 'is-active' : ''} onClick={() => setWhen('now')}><Send size={14} /> {t('mk.sendNow')}</button>
                  <button type="button" className={when === 'later' ? 'is-active' : ''} onClick={() => setWhen('later')}><CalendarClock size={14} /> {t('mk.schedule')}</button>
                </div>
                {when === 'later' && <input type="datetime-local" className="input" value={c.scheduledAt ? toLocalInput(c.scheduledAt) : ''} onChange={(e) => patch({ scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : undefined })} />}
                <p className="muted mk-small">{t('mk.appOpenNote', { min: Math.ceil(audience.length / Math.max(1, c.ratePerMinute ?? 20)) })}</p>
              </div>
            </div>
            <div className="mk-inbox-preview">
              <div className="mk-prop-label">{t('pv.previewTitle')}</div>
              <DevicePreview
                html={applyMerge(html, { nome: 'Ana Lima', primeiro_nome: 'Ana', email: 'ana@exemplo.com', empresa: 'Exemplo Cultural', unsubscribe: '#' })}
                fromName={account?.name || account?.email || '—'}
                fromEmail={account?.email ?? ''}
                subject={c.subject ? applyMerge(c.subject, { nome: 'Ana Lima', primeiro_nome: 'Ana', email: 'ana@exemplo.com' }) : ''}
                preheader={c.preheader || c.design.settings.preheader || ''}
              />
            </div>
          </div>
        </div>
      );
    }
  };

  return (
    <div className="mk-page mk-wizard">
      <div className="mk-wizard-head">
        <Button variant="ghost" icon={<ArrowLeft size={16} />} onClick={async () => { await persist(); onClose(); }}>{t('mk.saveDraftBack')}</Button>
        <h1 className="mk-h1 ellipsis">{c.name || t('mk.newCampaign')}</h1>
      </div>
      <ol className="mk-stepper">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <button type="button" className={`${i === step ? 'is-current' : ''} ${i < step ? 'is-done' : ''}`} onClick={() => setStep(i)}>
              <span className="mk-step-dot">{i < step ? <Check size={14} /> : s.icon}</span>
              <span className="mk-step-label">{t(`mk.step.${s.key}`)}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mk-step-card">
        <h2 className="mk-step-title">{t(`mk.step.${STEPS[step].key}`)}</h2>
        <p className="muted mk-step-sub">{t(`mk.step.${STEPS[step].key}.sub`)}</p>
        {stepBody()}
      </div>
      <div className="mk-wizard-foot">
        <Button disabled={step === 0} icon={<ArrowLeft size={16} />} onClick={() => setStep(step - 1)}>{t('common.back')}</Button>
        <div className="grow" />
        {step < STEPS.length - 1
          ? <Button variant="primary" iconRight={<ArrowRight size={16} />} onClick={() => { void persist(); setStep(step + 1); }}>{t('common.continue')}</Button>
          : <Button variant="primary" icon={when === 'now' ? <Rocket size={16} /> : <CalendarClock size={16} />} loading={busy} disabled={blocking.length > 0} onClick={() => void launch()}>
            {when === 'now' ? t('mk.sendTo', { n: audience.length }) : t('mk.schedule')}
          </Button>}
      </div>
      {testOpen && <TestSendModal design={{ ...c.design, settings: { ...c.design.settings, preheader: c.preheader || c.design.settings.preheader } }} name={c.subject || c.name} onClose={() => setTestOpen(false)} />}
    </div>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
