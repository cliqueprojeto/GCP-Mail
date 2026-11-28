// Mail marketing: painel, lista de campanhas, relatório e configurações de rastreamento.
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, BarChart3, CalendarClock, Copy, Eye, Inbox, Megaphone, MessageSquareReply, MoreHorizontal, MousePointerClick, Pause, Play,
  Plus, Radar, RefreshCw, RotateCcw, Send, Square, Trash2, UserMinus, Users, XCircle,
} from 'lucide-react';
import { Badge, Button, Empty, IconButton, Input, Menu, Modal, Select, Spinner } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { currentLocale } from '../campaigns/locale';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { PRESETS } from '../../lib/blocks/presets';
import { cloneDesign } from '../../lib/blocks/model';
import { Thumb } from '../templates/TemplatesView';
import { Wizard } from './Wizard';
import { takePendingCampaignTemplate } from './pending';
import { DEFAULT_MK, loadMarketingSettings, STATUS_TONE, type Campaign, type MarketingSettings, type Recipient } from './model';
import {
  cancelCampaign, countReplies, fetchTracking, listRecipients, markUnsubscribed, pauseCampaign, processUnsubscribes, resumeCampaign, runCampaign,
  saveCampaign, startCampaignScheduler, useSender,
} from './sender';
import { Bars, Donut } from './charts';
import '../templates/templates.css';
import './campaigns.css';

function newCampaign(name = '', design = PRESETS[0].design()): Campaign {
  return {
    id: `cmp-${Date.now().toString(36)}`, name, status: 'draft', accountId: useApp.getState().accounts[0]?.id ?? '', subject: '', preheader: '',
    segmentIds: [], tagFilters: [], design: cloneDesign(design), html: '', createdAt: new Date().toISOString(), ratePerMinute: 20,
    stats: { total: 0, sent: 0, failed: 0 },
  };
}

const pct = (a = 0, b = 0) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export default function CampaignsView() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const tick = useApp((s) => s.refreshTick);
  const jobs = useSender((s) => s.jobs);
  const [list, setList] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [mk, setMk] = useState<MarketingSettings>(DEFAULT_MK);
  const [unsubs, setUnsubs] = useState(0);

  const reload = async () => {
    const all = (await api.list<Campaign & { id: string }>('campaigns')) as Campaign[];
    setList(all.sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt)));
    setUnsubs((await api.list<{ id: string; unsubscribed?: boolean }>('contacts')).filter((c) => c.unsubscribed).length);
    setMk(await loadMarketingSettings());
    setLoading(false);
  };
  useEffect(() => {
    startCampaignScheduler();
    const p = takePendingCampaignTemplate();
    if (p) setEditing(newCampaign(p.name, p.design));
    void reload();
  }, []);
  useEffect(() => { void reload(); }, [tick]);
  // atualiza enquanto há envios em andamento
  const anyRunning = Object.values(jobs).some((j) => j.status === 'running');
  const jobSig = Object.entries(jobs).map(([k, j]) => `${k}:${j.status}`).join('|');
  useEffect(() => { if (jobSig) void reload(); }, [jobSig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!anyRunning) return; const i = setInterval(() => void reload(), 2500); return () => clearInterval(i); }, [anyRunning]);

  const kpi = useMemo(() => {
    const sent = list.reduce((s, c) => s + (c.stats?.sent ?? 0), 0);
    const opens = list.reduce((s, c) => s + (c.stats?.uniqueOpens ?? 0), 0);
    const clicks = list.reduce((s, c) => s + (c.stats?.uniqueClicks ?? 0), 0);
    return { campaigns: list.length, sent, openRate: pct(opens, sent), clickRate: pct(clicks, sent) };
  }, [list]);

  if (editing) return <Wizard initial={editing} onClose={() => { setEditing(null); void reload(); }} />;
  const current = report ? list.find((c) => c.id === report) : null;
  if (current) return <Report campaign={current} onBack={() => setReport(null)} onChanged={reload} onEdit={() => { setReport(null); setEditing(current); }} />;

  const statusLabel = (c: Campaign) => t(`mk.status.${c.status}`);

  return (
    <div className="mk-page">
      <div className="mk-page-head">
        <div>
          <h1 className="mk-h1"><Megaphone size={24} className="accent-text" /> {t('mk.campaigns')}</h1>
          <p className="muted">{t('mk.campaignsSub')}</p>
        </div>
        <div className="row wrap">
          <Button icon={<UserMinus size={16} />} onClick={async () => { const n = await processUnsubscribes(); toast(t('mk.unsubsProcessed', { n }), 'success'); void reload(); }}>{t('mk.processUnsubs')}</Button>
          <Button icon={<Radar size={16} />} onClick={() => setTrackingOpen(true)}>{t('mk.tracking')}</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing(newCampaign())}>{t('mk.newCampaign')}</Button>
        </div>
      </div>

      <div className="mk-kpis">
        <Kpi icon={<Megaphone size={18} />} label={t('mk.kpi.campaigns')} value={String(kpi.campaigns)} />
        <Kpi icon={<Send size={18} />} label={t('mk.kpi.sent')} value={kpi.sent.toLocaleString(currentLocale())} />
        <Kpi icon={<Eye size={18} />} label={t('mk.kpi.openRate')} value={mk.trackingBase ? `${kpi.openRate}%` : '—'} hint={mk.trackingBase ? undefined : t('mk.needsTracking')} />
        <Kpi icon={<MousePointerClick size={18} />} label={t('mk.kpi.clickRate')} value={mk.trackingBase ? `${kpi.clickRate}%` : '—'} hint={mk.trackingBase ? undefined : t('mk.needsTracking')} />
        <Kpi icon={<UserMinus size={18} />} label={t('mk.kpi.unsubs')} value={String(unsubs)} />
      </div>

      {loading ? <div className="mk-center-pad"><Spinner /></div> : list.length === 0 ? (
        <Empty icon={<Megaphone size={28} />} title={t('mk.emptyTitle')} text={t('mk.emptyText')}
          action={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing(newCampaign())}>{t('mk.newCampaign')}</Button>} />
      ) : (
        <div className="mk-campaign-list">
          {list.map((c) => {
            const job = jobs[c.id];
            const sentPct = pct(job?.sent ?? c.stats.sent, job?.total ?? c.stats.total);
            return (
              <article key={c.id} className="mk-campaign">
                <button type="button" className="mk-campaign-thumb" onClick={() => (c.status === 'draft' ? setEditing(c) : setReport(c.id))} aria-label={c.name}>
                  <Thumb html={c.html || ''} height={92} />
                </button>
                <div className="mk-campaign-main" onClick={() => (c.status === 'draft' ? setEditing(c) : setReport(c.id))}>
                  <div className="row wrap">
                    <strong className="ellipsis">{c.name || t('mk.untitled')}</strong>
                    <Badge tone={STATUS_TONE[c.status]}>{statusLabel(c)}</Badge>
                  </div>
                  <span className="muted ellipsis">{c.subject || t('mk.noSubject')}</span>
                  <span className="mk-meta">
                    {c.status === 'scheduled' && c.scheduledAt ? <><CalendarClock size={13} /> {new Date(c.scheduledAt).toLocaleString(currentLocale())}</>
                      : c.sentAt ? <><Send size={13} /> {new Date(c.sentAt).toLocaleString(currentLocale())}</> : <>{t('mk.createdAt', { d: new Date(c.createdAt).toLocaleDateString(currentLocale()) })}</>}
                  </span>
                  {(c.status === 'sending' || c.status === 'paused') && (
                    <div className="mk-progress"><div style={{ width: `${sentPct}%` }} /><span>{job?.sent ?? c.stats.sent}/{job?.total ?? c.stats.total}</span></div>
                  )}
                </div>
                <div className="mk-campaign-stats">
                  <Stat label={t('mk.kpi.sent')} value={c.stats.sent} />
                  <Stat label={t('mk.opens')} value={c.stats.uniqueOpens != null ? `${pct(c.stats.uniqueOpens, c.stats.sent)}%` : '—'} />
                  <Stat label={t('mk.clicks')} value={c.stats.uniqueClicks != null ? `${pct(c.stats.uniqueClicks, c.stats.sent)}%` : '—'} />
                </div>
                <div className="mk-campaign-actions">
                  {c.status === 'sending' && job?.status === 'running' && <IconButton label={t('mk.pause')} icon={<Pause size={17} />} onClick={() => pauseCampaign(c.id)} />}
                  {(c.status === 'paused' || (c.status === 'sending' && (!job || job.status === 'paused'))) && <IconButton label={t('mk.resume')} icon={<Play size={17} />} onClick={() => resumeCampaign(c.id)} />}
                  <Menu align="right" width={220} trigger={(open) => <IconButton label={t('mk.more')} icon={<MoreHorizontal size={18} />} onClick={open} />} items={[
                    { label: t('mk.report'), icon: <BarChart3 size={15} />, onClick: () => setReport(c.id) },
                    { label: t('common.edit'), icon: <Megaphone size={15} />, onClick: () => setEditing(c) },
                    { label: t('mk.duplicate'), icon: <Copy size={15} />, onClick: async () => { await saveCampaign({ ...c, id: `cmp-${Date.now().toString(36)}`, name: `${c.name} (${t('mk.copy')})`, status: 'draft', stats: { total: 0, sent: 0, failed: 0 }, sentAt: undefined, scheduledAt: undefined, createdAt: new Date().toISOString() }); void reload(); } },
                    ...(c.status === 'scheduled' ? [{ label: t('mk.unschedule'), icon: <XCircle size={15} />, onClick: async () => { await saveCampaign({ ...c, status: 'draft', scheduledAt: undefined }); void reload(); } }] : []),
                    { divider: true, label: '' },
                    { label: t('common.delete'), icon: <Trash2 size={15} />, danger: true, onClick: async () => { if (confirm(t('mk.confirmDelete', { name: c.name }))) { cancelCampaign(c.id); await api.remove('campaigns', c.id); for (const r of await listRecipients(c.id)) await api.remove('campaignRecipients', r.id); void reload(); } } },
                  ]} />
                </div>
              </article>
            );
          })}
        </div>
      )}
      {trackingOpen && <TrackingModal settings={mk} onClose={() => setTrackingOpen(false)} onSaved={(s) => setMk(s)} />}
    </div>
  );
}

function Kpi({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="mk-kpi">
      <span className="mk-kpi-icon">{icon}</span>
      <div><span className="mk-kpi-label">{label}</span><strong className="mk-kpi-value">{value}</strong>{hint && <span className="mk-kpi-hint">{hint}</span>}</div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="mk-stat"><strong>{value}</strong><span>{label}</span></div>;
}

function Report({ campaign: c, onBack, onChanged, onEdit }: { campaign: Campaign; onBack: () => void; onChanged: () => Promise<void> | void; onEdit: () => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const accounts = useApp((s) => s.accounts);
  const job = useSender((s) => s.jobs[c.id]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [replies, setReplies] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'sent' | 'failed' | 'pending'>('all');

  const load = async () => setRecipients(await listRecipients(c.id));
  useEffect(() => { void load(); void countReplies(c).then(setReplies); }, [c.id, c.stats.sent]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshStats = async () => {
    setRefreshing(true);
    try {
      const tr = await fetchTracking(c);
      const rep = await countReplies(c);
      setReplies(rep);
      let unsub = 0;
      if (tr?.unsubscribedTokens?.length) {
        const emails = recipients.filter((r) => tr.unsubscribedTokens!.includes(r.token)).map((r) => r.email);
        unsub = await markUnsubscribed(emails);
      }
      await saveCampaign({ ...c, stats: { ...c.stats, ...(tr ? { opens: tr.opens, uniqueOpens: tr.uniqueOpens, clicks: tr.clicks, uniqueClicks: tr.uniqueClicks, unsubscribes: tr.unsubscribes } : {}), replies: rep } });
      await onChanged();
      toast(tr ? t('mk.statsUpdated') : t('mk.statsNoTracking'), 'success');
      if (unsub) toast(t('mk.unsubsProcessed', { n: unsub }), 'info');
    } catch (e) { toast(String(e instanceof Error ? e.message : e), 'error'); }
    finally { setRefreshing(false); }
  };

  const s = c.stats;
  const sent = job?.sent ?? s.sent;
  const failed = job?.failed ?? s.failed;
  const total = job?.total ?? s.total;
  const pending = Math.max(0, total - sent - failed);
  const shown = recipients.filter((r) => filter === 'all' || r.status === filter);
  const acc = accounts.find((a) => a.id === c.accountId);

  return (
    <div className="mk-page">
      <div className="mk-page-head">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <IconButton label={t('common.back')} icon={<ArrowLeft size={18} />} onClick={onBack} />
          <div>
            <h1 className="mk-h1">{c.name} <Badge tone={STATUS_TONE[c.status]}>{t(`mk.status.${c.status}`)}</Badge></h1>
            <p className="muted">{c.subject} · {acc?.email ?? '—'}{c.sentAt ? ` · ${new Date(c.sentAt).toLocaleString(currentLocale())}` : ''}</p>
          </div>
        </div>
        <div className="row wrap">
          {job?.status === 'running' && <Button icon={<Pause size={16} />} onClick={() => pauseCampaign(c.id)}>{t('mk.pause')}</Button>}
          {(c.status === 'paused' || (c.status === 'sending' && (!job || job.status === 'paused'))) && <Button variant="primary" icon={<Play size={16} />} onClick={() => resumeCampaign(c.id)}>{t('mk.resume')}</Button>}
          {(c.status === 'sending' || c.status === 'paused') && <Button variant="ghost" icon={<Square size={15} />} onClick={() => { if (confirm(t('mk.confirmCancel'))) cancelCampaign(c.id); }}>{t('mk.cancelSend')}</Button>}
          {failed > 0 && c.status !== 'sending' && <Button icon={<RotateCcw size={16} />} onClick={async () => {
            for (const r of recipients.filter((x) => x.status === 'failed')) await api.put('campaignRecipients', { ...r, status: 'pending', error: undefined } as unknown as { id: string });
            await saveCampaign({ ...c, status: 'sending', stats: { ...c.stats, failed: 0 } }); void runCampaign(c.id); toast(t('mk.retrying'), 'info');
          }}>{t('mk.retryFailed')}</Button>}
          {c.status === 'draft' && <Button onClick={onEdit}>{t('common.edit')}</Button>}
          <Button icon={<RefreshCw size={16} className={refreshing ? 'spin' : ''} />} onClick={() => void refreshStats()}>{t('mk.refreshStats')}</Button>
        </div>
      </div>

      {(job ? job.status === 'running' || job.status === 'paused' : c.status === 'sending') && (
        <div className="mk-live">
          <div className="mk-progress big"><div style={{ width: `${pct(sent + failed, total)}%` }} /></div>
          <span>{job?.status === 'paused' ? t('mk.pausedAt') : t('mk.sendingTo', { email: job?.current ?? '…' })} · {sent + failed}/{total}</span>
        </div>
      )}

      <div className="mk-kpis">
        <Kpi icon={<Users size={18} />} label={t('mk.recipients')} value={String(total)} />
        <Kpi icon={<Send size={18} />} label={t('mk.kpi.sent')} value={String(sent)} />
        <Kpi icon={<Eye size={18} />} label={t('mk.opens')} value={s.uniqueOpens != null ? `${pct(s.uniqueOpens, sent)}%` : '—'} hint={s.uniqueOpens != null ? `${s.uniqueOpens} ${t('mk.unique')}` : t('mk.needsTracking')} />
        <Kpi icon={<MousePointerClick size={18} />} label={t('mk.clicks')} value={s.uniqueClicks != null ? `${pct(s.uniqueClicks, sent)}%` : '—'} hint={s.uniqueClicks != null ? `${s.uniqueClicks} ${t('mk.unique')}` : t('mk.needsTracking')} />
        <Kpi icon={<MessageSquareReply size={18} />} label={t('mk.replies')} value={replies == null ? '…' : String(replies)} />
      </div>

      <div className="mk-report-grid">
        <section className="card">
          <h3 className="card-title">{t('mk.delivery')}</h3>
          <Donut label={`${pct(sent, total)}%`} sub={t('mk.kpi.sent')} parts={[
            { value: sent, color: 'var(--success)', label: t('mk.kpi.sent') },
            { value: failed, color: 'var(--danger)', label: t('mk.failed') },
            { value: pending, color: 'var(--border-strong)', label: t('mk.pending') },
          ]} />
        </section>
        <section className="card">
          <h3 className="card-title">{t('mk.engagement')}</h3>
          <Bars max={Math.max(1, sent)} items={[
            { label: t('mk.opens'), value: s.uniqueOpens ?? 0, color: 'var(--accent)' },
            { label: t('mk.clicks'), value: s.uniqueClicks ?? 0, color: 'var(--success)' },
            { label: t('mk.replies'), value: replies ?? 0, color: 'var(--warning)' },
            { label: t('mk.kpi.unsubs'), value: s.unsubscribes ?? 0, color: 'var(--danger)' },
          ]} />
          <p className="muted mk-small">{t('mk.opensApprox')}</p>
        </section>
        <section className="card mk-report-preview">
          <h3 className="card-title">{t('mk.content')}</h3>
          <Thumb html={c.html} height={260} />
        </section>
      </div>

      <section className="card">
        <div className="row wrap" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <h3 className="card-title"><Inbox size={16} /> {t('mk.recipients')} ({recipients.length})</h3>
          <div className="segmented segmented-sm">
            {(['all', 'sent', 'failed', 'pending'] as const).map((f) => <button key={f} type="button" className={filter === f ? 'is-active' : ''} onClick={() => setFilter(f)}>{t(`mk.filter.${f}`)}</button>)}
          </div>
        </div>
        <div className="mk-table-wrap">
          <table className="mk-table">
            <thead><tr><th>{t('common.name')}</th><th>E-mail</th><th>{t('mk.variant')}</th><th>Status</th><th>{t('mk.when')}</th></tr></thead>
            <tbody>
              {shown.slice(0, 500).map((r) => (
                <tr key={r.id}>
                  <td>{r.name || '—'}</td>
                  <td className="mono">{r.email}</td>
                  <td>{c.subjectB ? r.variant : '—'}</td>
                  <td><Badge tone={r.status === 'sent' ? 'success' : r.status === 'failed' ? 'danger' : 'neutral'}>{t(`mk.filter.${r.status}`)}</Badge>{r.error && <span className="mk-err" title={r.error}> {r.error.slice(0, 60)}</span>}</td>
                  <td className="muted">{r.sentAt ? new Date(r.sentAt).toLocaleString(currentLocale()) : '—'}</td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 24 }}>{t('mk.noRecipients')}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function TrackingModal({ settings, onClose, onSaved }: { settings: MarketingSettings; onClose: () => void; onSaved: (s: MarketingSettings) => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [base, setBase] = useState(settings.trackingBase ?? '');
  const [rate, setRate] = useState(String(settings.ratePerMinute));
  const [testing, setTesting] = useState(false);
  const valid = !base || /^https:\/\/[^\s]+$/.test(base.trim());
  const save = async () => {
    const s: MarketingSettings = { ...settings, trackingBase: base.trim().replace(/\/+$/, '') || undefined, ratePerMinute: Number(rate) };
    await api.put('settings', s);
    onSaved(s);
    toast(t('mk.saved'), 'success');
    onClose();
  };
  const test = async () => {
    setTesting(true);
    try { await api.httpGet(`${base.trim().replace(/\/+$/, '')}/health`); toast(t('mk.trackingOk'), 'success'); }
    catch (e) { toast(t('mk.trackingFail', { e: String(e) }), 'error'); }
    finally { setTesting(false); }
  };
  return (
    <Modal open onClose={onClose} title={t('mk.tracking')} subtitle={t('mk.trackingSub')} icon={<Radar size={20} />} width={600}
      footer={<><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!valid} onClick={() => void save()}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <div className="mk-note info"><Radar size={16} /><span>{t('mk.trackingExplain')}</span></div>
        <Input label={t('mk.trackingBase')} value={base} onChange={(e) => setBase(e.target.value)} placeholder="https://rastreio.seudominio.workers.dev" error={valid ? undefined : t('mk.httpsOnly')}
          right={base ? <Button size="sm" variant="ghost" loading={testing} onClick={() => void test()}>{t('mk.test')}</Button> : undefined} />
        <Select label={t('mk.defaultRate')} value={rate} onChange={setRate} options={[5, 10, 20, 30, 60].map((n) => ({ value: String(n), label: t('mk.perMinute', { n }) }))} />
        <p className="muted mk-small">{t('mk.trackingDocs')}</p>
      </div>
    </Modal>
  );
}
