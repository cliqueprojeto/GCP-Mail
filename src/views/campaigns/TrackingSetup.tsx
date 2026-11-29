// Assistente de rastreamento: Comunitário (sem configurar) · Meu servidor grátis (Cloudflare) · Desligado.
import { useEffect, useState } from 'react';
import {
  CheckCircle2, ChevronDown, Cloud, ExternalLink, Eye, Info, Loader2, MousePointerClick, UserMinus, PowerOff, Radar, Rocket, ShieldCheck, UserPlus, Users, XCircle,
} from 'lucide-react';
import { Badge, Button, Input, Modal, Select } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import {
  CLOUDFLARE_SIGNUP_URL, COMMUNITY_TRACKING_URL, DEPLOY_BUTTON_URL, ensureReady, isValidServerUrl, loadTracking, normalizeUrl, saveTracking,
  serverOf, testServer, type TrackingMode, type TrackingSettings,
} from '../../lib/tracking';
import type { MarketingSettings } from './model';

export function useTrackingStatus(dep: unknown) {
  const [st, setSt] = useState<{ on: boolean; mode: TrackingMode }>({ on: false, mode: 'off' });
  useEffect(() => { void loadTracking().then((s) => setSt({ on: !!serverOf(s), mode: s.mode })); }, [dep]);
  return st;
}

type Health = 'idle' | 'testing' | 'ok' | 'fail';

export function TrackingSetup({ settings, onClose, onSaved }: { settings: MarketingSettings; onClose: () => void; onSaved: (s: MarketingSettings) => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [trk, setTrk] = useState<TrackingSettings | null>(null);
  const [mode, setMode] = useState<TrackingMode>('off');
  const [url, setUrl] = useState('');
  const [rate, setRate] = useState(String(settings.ratePerMinute));
  const [health, setHealth] = useState<Health>('idle');
  const [saving, setSaving] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const communityReady = !!COMMUNITY_TRACKING_URL;

  useEffect(() => {
    void loadTracking().then((s) => {
      setTrk(s);
      setMode(s.mode === 'community' && !communityReady ? 'off' : s.mode);
      setUrl(s.customUrl ?? '');
      const base = serverOf(s);
      if (base) { setHealth('testing'); void testServer(base).then((ok) => setHealth(ok ? 'ok' : 'fail')).catch(() => setHealth('fail')); }
    });
  }, [communityReady]);

  const test = async (target = mode === 'community' ? COMMUNITY_TRACKING_URL : url) => {
    if (!target || !isValidServerUrl(target)) { setHealth('fail'); return false; }
    setHealth('testing');
    const ok = await testServer(normalizeUrl(target)).catch(() => false);
    setHealth(ok ? 'ok' : 'fail');
    return ok;
  };

  const save = async () => {
    if (!trk) return;
    setSaving(true);
    try {
      const mk: MarketingSettings = { ...settings, ratePerMinute: Number(rate) };
      await api.put('settings', mk);
      onSaved(mk);
      await saveTracking({ ...trk, mode, customUrl: url.trim() ? normalizeUrl(url) : undefined });
      if (mode !== 'off') {
        if (!(await test())) { toast(t('mk.trk.testFail'), 'error'); return; }
        await ensureReady();
        toast(t('mk.trk.connected'), 'success');
      } else toast(t('mk.saved'), 'success');
      onClose();
    } catch (e) {
      toast(t('mk.trackingFail', { e: String(e instanceof Error ? e.message : e) }), 'error');
    } finally { setSaving(false); }
  };

  const chip = health === 'ok' ? <Badge tone="success"><CheckCircle2 size={12} /> {t('mk.trk.statusOk')}</Badge>
    : health === 'fail' ? <Badge tone="danger"><XCircle size={12} /> {t('mk.trk.statusFail')}</Badge>
      : health === 'testing' ? <Badge tone="accent"><Loader2 size={12} className="spin" /> {t('mk.trk.statusTesting')}</Badge>
        : mode === 'off' ? <Badge><PowerOff size={12} /> {t('mk.trk.off')}</Badge> : <Badge>{t('mk.trk.statusIdle')}</Badge>;

  const option = (id: TrackingMode, icon: React.ReactNode, title: string, desc: string, extra?: React.ReactNode, disabled?: boolean) => (
    <label className={`trk-option ${mode === id ? 'is-active' : ''} ${disabled ? 'is-disabled' : ''}`}>
      <input type="radio" name="trk-mode" checked={mode === id} disabled={disabled} onChange={() => { setMode(id); setHealth('idle'); if (id === 'community') void test(COMMUNITY_TRACKING_URL); }} />
      <span className="trk-option-icon">{icon}</span>
      <span className="trk-option-text"><strong>{title} {extra}</strong><small>{desc}</small></span>
    </label>
  );

  return (
    <Modal open onClose={onClose} title={t('mk.tracking')} subtitle={t('mk.trk.subtitle')} icon={<Radar size={20} />} width={680}
      footer={<><span className="trk-foot-status">{chip}</span><Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" loading={saving} disabled={!trk || (mode === 'custom' && !isValidServerUrl(url))} onClick={() => void save()}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <div className="trk-measures">
          <span><Eye size={16} /><strong>{t('mk.opens')}</strong> {t('mk.trk.mOpens')}</span>
          <span><MousePointerClick size={16} /><strong>{t('mk.clicks')}</strong> {t('mk.trk.mClicks')}</span>
          <span><UserMinus size={16} /><strong>{t('mk.kpi.unsubs')}</strong> {t('mk.trk.mUnsub')}</span>
        </div>

        <div className="trk-options" role="radiogroup">
          {option('community', <Users size={20} />, t('mk.trk.community'), communityReady ? t('mk.trk.communityDesc') : t('mk.trk.communitySoon'),
            communityReady ? <Badge tone="accent">{t('mk.trk.recommended')}</Badge> : <Badge>{t('mk.trk.soon')}</Badge>, !communityReady)}
          {option('custom', <Cloud size={20} />, t('mk.trk.custom'), t('mk.trk.customDesc'), <Badge tone="success">{t('mk.trk.free')}</Badge>)}
          {mode === 'custom' && (
            <ol className="trk-steps">
              <li>
                <span>{t('mk.trk.step1')}</span>
                <Button size="sm" icon={<UserPlus size={15} />} iconRight={<ExternalLink size={13} />} onClick={() => void api.openUrl(CLOUDFLARE_SIGNUP_URL)}>{t('mk.trk.step1Btn')}</Button>
              </li>
              <li>
                <span>{t('mk.trk.step2')}</span>
                <Button size="sm" variant="primary" icon={<Rocket size={15} />} iconRight={<ExternalLink size={13} />} onClick={() => void api.openUrl(DEPLOY_BUTTON_URL)}>{t('mk.trk.step2Btn')}</Button>
              </li>
              <li><span>{t('mk.trk.step3')}</span></li>
              <li className="trk-step-url">
                <span>{t('mk.trk.step4')}</span>
                <Input value={url} onChange={(e) => { setUrl(e.target.value); setHealth('idle'); }} placeholder="https://gcp-mail-tracking.seu-nome.workers.dev"
                  error={url && !isValidServerUrl(url) ? t('mk.httpsOnly') : undefined}
                  right={<Button size="sm" variant="ghost" loading={health === 'testing'} disabled={!isValidServerUrl(url)} onClick={() => void test(url)}>{t('mk.test')}</Button>} />
              </li>
            </ol>
          )}
          {option('off', <PowerOff size={20} />, t('mk.trk.offTitle'), t('mk.trk.offDesc'))}
        </div>

        <div className="mk-note info"><ShieldCheck size={16} /><span>{t('mk.trk.privacy')}</span></div>

        <button type="button" className="trk-how" onClick={() => setHowOpen(!howOpen)} aria-expanded={howOpen}><Info size={15} /> {t('mk.trk.howTitle')} <ChevronDown size={15} className={howOpen ? 'rot' : ''} /></button>
        {howOpen && (
          <ul className="trk-how-list">
            <li>{t('mk.trk.how1')}</li>
            <li>{t('mk.trk.how2')}</li>
            <li>{t('mk.trk.how3')}</li>
            <li>{t('mk.trk.how4')}</li>
          </ul>
        )}

        <Select label={t('mk.defaultRate')} value={rate} onChange={setRate} options={[5, 10, 20, 30, 60].map((n) => ({ value: String(n), label: t('mk.perMinute', { n }) }))} />
      </div>
    </Modal>
  );
}
