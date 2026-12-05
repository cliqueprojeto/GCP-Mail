import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, AtSign, CheckCircle2, ChevronDown, ChevronUp, Circle, Download, ExternalLink, Eye, EyeOff, KeyRound,
  Loader2, Lock, Search, Server, ShieldCheck, Send as SendIcon, User, XCircle,
} from 'lucide-react';
import '../../i18n/accounts';
import { useT } from '../../i18n';
import { api } from '../../lib/api';
import { PRESETS, FEATURED } from '../../lib/presets';
import type { AccountConfig, ConnectionReport, ConnectionStep, ProviderPreset, Security } from '../../lib/types';
import { Button, Input, Select, Segmented } from '../../ui';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { reloadAccounts, syncAll } from '../../lib/bootstrap';
import { useApp } from '../../store/app';
import './accounts.css';
// [OAuth] login com Google/Microsoft
import '../../i18n/sync';
import { GoogleG, MicrosoftLogo } from '../../lib/sync/BrandIcons';
import { useOAuthStatus } from '../../lib/sync/useOAuth';
import { addOAuthMailAccount, signInWith } from '../settings/sections/Connections';
import { connectAll, isGoogleMailHost } from '../../lib/sync/connectAll';
import '../settings/sections/connections.css';

const STEP_ORDER: ConnectionStep['step'][] = ['dns', 'connect', 'tls', 'login', 'list', 'smtp'];

function fromPreset(p: ProviderPreset, email = '', name = ''): AccountConfig {
  const pop = p.incomingProtocol === 'pop3';
  return {
    name, email, username: email, provider: p.id,
    incomingProtocol: p.incomingProtocol,
    incoming: { ...(pop ? p.pop3! : p.imap!) },
    smtp: { ...p.smtp },
    auth: p.auth,
    color: p.color,
  };
}

/** Grade de provedores com ícones. */
export function ProviderGrid({ onPick }: { onPick: (p: ProviderPreset, email?: string) => void }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const [email, setEmail] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [presets, setPresets] = useState<ProviderPreset[]>(PRESETS);
  useEffect(() => { void api.providers().then((p) => p.length && setPresets(p)).catch(() => {}); }, []);
  const featured = FEATURED.map((id) => presets.find((p) => p.id === id)).filter(Boolean) as ProviderPreset[];
  const rest = presets.filter((p) => !FEATURED.includes(p.id));

  const detect = async () => {
    if (!/.+@.+\..+/.test(email)) return;
    setDetecting(true);
    try {
      const cfg = await api.autoconfig(email.trim());
      const p = presets.find((x) => x.id === cfg?.provider) ?? presets.find((x) => x.id === 'custom-imap')!;
      onPick(cfg ? { ...p, imap: cfg.incomingProtocol === 'imap' ? cfg.incoming : p.imap, pop3: cfg.incomingProtocol === 'pop3' ? cfg.incoming : p.pop3, smtp: cfg.smtp, incomingProtocol: cfg.incomingProtocol } : p, email.trim());
    } finally { setDetecting(false); }
  };

  const card = (p: ProviderPreset) => (
    <button key={p.id} type="button" className="provider-card" onClick={() => onPick(p)} style={{ ['--brand' as string]: p.color }}>
      <ProviderIcon id={p.id} size={40} />
      <span className="provider-card-text">
        <strong>{p.id === 'custom-imap' ? 'IMAP' : p.id === 'custom-pop3' ? 'POP3' : p.name}</strong>
        <small>{p.id === 'custom-imap' ? t('acc.imapDesc') : p.id === 'custom-pop3' ? t('acc.popDesc') : p.auth === 'app-password' ? t('acc.appPassword') : p.auth === 'oauth2' ? 'OAuth · Microsoft' : 'IMAP · SMTP'}</small>
      </span>
    </button>
  );

  return (
    <div className="provider-picker">
      <div className="provider-grid">{featured.map(card)}</div>
      {all && <div className="provider-grid provider-grid-more">{rest.map(card)}</div>}
      <button type="button" className="provider-more" onClick={() => setAll(!all)}>
        {all ? <ChevronUp size={16} /> : <ChevronDown size={16} />} {all ? t('acc.less') : `${t('acc.more')} (${rest.length})`}
      </button>
      <form className="provider-detect" onSubmit={(e) => { e.preventDefault(); void detect(); }}>
        <span className="field-label">{t('acc.emailDetect')}</span>
        <div className="row">
          <Input icon={<AtSign size={16} />} type="email" placeholder="voce@empresa.com.br" value={email} onChange={(e) => setEmail(e.target.value)} className="grow" />
          <Button type="submit" icon={<Search size={16} />} loading={detecting} disabled={!/.+@.+\..+/.test(email)}>{t('acc.detect')}</Button>
        </div>
      </form>
    </div>
  );
}

/** Formulário de conexão com teste em etapas e mensagens de erro acionáveis. */
export function AccountForm({ preset, initialEmail, onBack, onDone }: { preset: ProviderPreset; initialEmail?: string; onBack: () => void; onDone: () => void }) {
  const t = useT();
  const [cfg, setCfg] = useState<AccountConfig>(() => fromPreset(preset, initialEmail ?? ''));
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [advanced, setAdvanced] = useState(preset.id.startsWith('custom') || !cfg.incoming.host);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ConnectionReport | null>(null);
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const [gStatus, setGStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const oauth = cfg.auth === 'oauth2';
  const appPw = cfg.auth === 'app-password';
  // [OAuth] botão "Entrar com Google/Microsoft" quando o app tem cliente OAuth configurado
  const { status: oauthStatus } = useOAuthStatus();
  const oauthProvider: 'google' | 'microsoft' | null = preset.id === 'gmail' ? 'google' : preset.id === 'outlook' || preset.id === 'office365' ? 'microsoft' : null;
  const oauthReady = oauthProvider === 'microsoft' ? !!oauthStatus?.microsoftConfigured : oauthProvider === 'google' ? !!(oauthStatus?.googleConfigured && oauthStatus.googleMail) : false;
  const [oauthBusy, setOauthBusy] = useState(false);
  const oauthConnect = async () => {
    if (!oauthProvider) return;
    setOauthBusy(true);
    try {
      const id = await signInWith(oauthProvider, 'mail', t, cfg.email || undefined);
      if (id) { await addOAuthMailAccount(oauthProvider, id); setCfg((c) => ({ ...c, email: id.email })); setDone(true); }
    } catch (e) {
      setReport({ ok: false, steps: [], errorCode: 'unknown', errorDetail: e instanceof Error ? e.message : String(e) });
    } finally { setOauthBusy(false); }
  };
  const oauthButton = oauthReady && oauthProvider ? (
    <div className="oauth-cta">
      <button type="button" className={`cx-signin cx-${oauthProvider}`} disabled={oauthBusy} onClick={() => void oauthConnect()}>
        {oauthProvider === 'google' ? <GoogleG size={20} /> : <MicrosoftLogo size={18} />}
        <span>{oauthBusy ? t('sync.waiting') : t(oauthProvider === 'google' ? 'sync.google' : 'sync.microsoft')}</span>
      </button>
      {!oauth && <span className="oauth-or">{t('sync.or')}</span>}
    </div>
  ) : null;
  const help = preset.id === 'gmail' || preset.id === 'yahoo' || preset.id === 'icloud' ? t(`acc.help.${preset.id}`) : t('acc.help.generic');

  const set = (p: Partial<AccountConfig>) => { setCfg((c) => ({ ...c, ...p })); setReport(null); setFormError(''); };
  const setEmail = (email: string) => {
    const domain = email.split('@')[1] ?? '';
    const patch: Partial<AccountConfig> = { email };
    if (!usernameTouched) patch.username = email;
    if (preset.id.startsWith('custom') && domain && (!cfg.incoming.host || cfg.incoming.host.endsWith(cfg.email.split('@')[1] ?? '\u0000'))) {
      patch.incoming = { ...cfg.incoming, host: `${cfg.incomingProtocol === 'pop3' ? 'pop' : 'imap'}.${domain}` };
      patch.smtp = { ...cfg.smtp, host: `smtp.${domain}` };
    }
    set(patch);
  };

  const switchProtocol = (proto: 'imap' | 'pop3') => {
    const p = proto === 'pop3' ? preset.pop3 : preset.imap;
    const host = cfg.incoming.host.replace(/^(imap|pop3?|pop)\./, proto === 'pop3' ? 'pop.' : 'imap.');
    set({ incomingProtocol: proto, incoming: p && p.host ? { ...p } : { host, port: proto === 'pop3' ? 995 : 993, security: 'tls' } });
  };

  const portFor = (sec: Security, kind: 'in' | 'smtp') => kind === 'smtp' ? (sec === 'tls' ? 465 : 587) : cfg.incomingProtocol === 'pop3' ? (sec === 'tls' ? 995 : 110) : (sec === 'tls' ? 993 : 143);

  const connect = async () => {
    const pw = appPw ? password.replace(/\s+/g, '') : password;
    if (!/.+@.+\..+/.test(cfg.email)) { setFormError(t('acc.invalidEmail')); return; }
    if (!pw) { setFormError(t('acc.required')); return; }
    if (!cfg.incoming.host || !cfg.smtp.host) { setFormError(t('acc.hostRequired')); setAdvanced(true); return; }
    setBusy(true); setReport(null); setFormError('');
    try {
      const final = { ...cfg, name: cfg.name || cfg.email.split('@')[0], username: cfg.username || cfg.email };
      const r = await api.testAccount(final, pw);
      setReport(r);
      if (r.ok) {
        const acc = await api.addAccount(final, pw);
        await reloadAccounts();
        setDone(true);
        void api.sync(acc.id).then(() => { useApp.getState().refresh(); void reloadAccounts(); }).catch(() => {});
      }
    } catch (e) {
      setReport({ ok: false, steps: [], errorCode: 'unknown', errorDetail: String(e) });
    } finally { setBusy(false); }
  };

  const stepsView = useMemo(() => {
    if (!busy && !report) return null;
    return (
      <ol className="conn-steps" aria-live="polite">
        {STEP_ORDER.map((s) => {
          const st = report?.steps.find((x) => x.step === s);
          const failedIdx = report && !report.ok ? report.steps.findIndex((x) => !x.ok) : -1;
          const idx = STEP_ORDER.indexOf(s);
          const state = st ? (st.ok ? 'ok' : 'fail') : busy ? 'run' : failedIdx >= 0 && idx > STEP_ORDER.indexOf(report!.steps[failedIdx].step) ? 'skip' : 'idle';
          return (
            <li key={s} className={`conn-step ${state}`}>
              {state === 'ok' ? <CheckCircle2 size={16} /> : state === 'fail' ? <XCircle size={16} /> : state === 'run' ? <Loader2 size={16} className="spin" /> : <Circle size={16} />}
              <span>{t(`acc.step.${s}`)}</span>
              {st?.detail && <small className="muted">{st.detail}</small>}
            </li>
          );
        })}
      </ol>
    );
  }, [busy, report, t]);

  const syncGoogle = async () => {
    setGStatus('busy');
    const id = await signInWith('google', 'api', t, cfg.email);
    if (!id) { setGStatus('idle'); return; }
    const r = await connectAll('google', id);
    if (r.errors.length) { useApp.getState().toast(r.errors[0], 'error'); setGStatus('idle'); } else setGStatus('done');
  };

  if (done) {
    return (
      <div className="acc-done">
        <span className="acc-done-icon"><CheckCircle2 size={34} /></span>
        <h2>{t('acc.connected')}</h2>
        <p className="muted">{t('acc.connectedText', { email: cfg.email })}</p>
        {isGoogleMailHost(cfg.incoming.host) && !!oauthStatus?.googleConfigured && (
          <div className="acc-gsync">
            <strong><GoogleG size={18} /> {t('acc.gSyncTitle')}</strong>
            {gStatus === 'done' ? <p className="muted">{t('acc.gSyncDone')}</p> : <>
              <p className="muted">{t('acc.gSyncText')}</p>
              <Button variant="secondary" loading={gStatus === 'busy'} onClick={() => void syncGoogle()}>{t('acc.gSyncBtn')}</Button>
            </>}
          </div>
        )}
        <div className="row">
          <Button variant="secondary" onClick={onBack}>{t('acc.addAnother')}</Button>
          <Button variant="primary" onClick={() => { void syncAll(true); onDone(); }}>{t('acc.openInbox')}</Button>
        </div>
      </div>
    );
  }

  return (
    <form className="acc-form" onSubmit={(e) => { e.preventDefault(); void connect(); }}>
      <div className="acc-form-head">
        <button type="button" className="icon-btn icon-btn-md" aria-label={t('common.back')} onClick={onBack}><ArrowLeft size={18} /></button>
        <ProviderIcon id={preset.id} size={44} />
        <div className="grow">
          <h2>{preset.id === 'custom-imap' ? 'IMAP + SMTP' : preset.id === 'custom-pop3' ? 'POP3 + SMTP' : preset.name}</h2>
          <p className="muted">{cfg.incomingProtocol.toUpperCase()} · {cfg.incoming.host || '—'} · SMTP {cfg.smtp.host || '—'}</p>
        </div>
      </div>

      {oauthButton}
      {oauth && !oauthReady && (
        <div className="notice notice-warning">
          <AlertTriangle size={18} />
          <div>
            <strong>{t('acc.outlook.title')}</strong>
            <p>{t('acc.outlook.text')}</p>
            <Button size="sm" variant="secondary" type="button" icon={<KeyRound size={15} />} onClick={() => set({ auth: 'password' })}>{t('acc.tryPassword')}</Button>
          </div>
        </div>
      )}

      {appPw && (
        <div className="notice notice-accent">
          <KeyRound size={18} />
          <div className="grow">
            <strong>{t('acc.help.title')}</strong>
            <ol className="help-steps">{help.split('|').map((line, i) => <li key={i}>{line.replace(/^\d\.\s*/, '')}</li>)}</ol>
            {preset.appPasswordUrl && <Button size="sm" variant="primary" type="button" icon={<ExternalLink size={15} />} onClick={() => void api.openUrl(preset.appPasswordUrl!)}>{t('acc.help.open')}</Button>}
          </div>
        </div>
      )}

      {!oauth && (
        <>
          <div className="grid-2">
            <Input label={t('acc.name')} icon={<User size={16} />} value={cfg.name} placeholder={t('ph.name')} onChange={(e) => set({ name: e.target.value })} autoComplete="name" />
            <Input label={t('acc.email')} icon={<AtSign size={16} />} type="email" value={cfg.email} placeholder="voce@exemplo.com" onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          <Input
            label={appPw ? t('acc.appPassword') : t('acc.password')}
            hint={appPw ? t('acc.appPasswordHint') : undefined}
            icon={<Lock size={16} />} type={showPw ? 'text' : 'password'} value={password}
            placeholder={appPw ? 'abcd efgh ijkl mnop' : '••••••••'}
            onChange={(e) => { setPassword(e.target.value); setReport(null); setFormError(''); }}
            autoComplete="current-password"
            right={<button type="button" className="icon-btn icon-btn-sm" aria-label={t('ph.showPassword')} onClick={() => setShowPw(!showPw)}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>}
          />

          <button type="button" className="acc-advanced-toggle" onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}>
            <Server size={16} /> {t('acc.advanced')} {advanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {advanced && (
            <div className="acc-advanced">
              <Segmented value={cfg.incomingProtocol} onChange={switchProtocol} options={[
                { value: 'imap', label: 'IMAP', icon: <Server size={15} />, title: t('acc.imapDesc') },
                { value: 'pop3', label: 'POP3', icon: <Download size={15} />, title: t('acc.popDesc') },
              ]} />
              <Input label={t('acc.username')} hint={t('acc.usernameHint')} value={cfg.username} onChange={(e) => { setUsernameTouched(true); set({ username: e.target.value }); }} />
              <div className="server-row">
                <span className="server-row-label"><Download size={15} /> {t('acc.incoming')} · {cfg.incomingProtocol.toUpperCase()}</span>
                <Input aria-label={t('acc.host')} placeholder={cfg.incomingProtocol === 'pop3' ? 'pop.exemplo.com' : 'imap.exemplo.com'} value={cfg.incoming.host} onChange={(e) => set({ incoming: { ...cfg.incoming, host: e.target.value.trim() } })} />
                <Input aria-label={t('acc.port')} type="number" value={cfg.incoming.port} onChange={(e) => set({ incoming: { ...cfg.incoming, port: Number(e.target.value) } })} className="port" />
                <Select value={cfg.incoming.security} onChange={(v) => set({ incoming: { ...cfg.incoming, security: v, port: portFor(v, 'in') } })} options={(['tls', 'starttls', 'none'] as Security[]).map((s) => ({ value: s, label: t(`acc.sec.${s}`) }))} />
              </div>
              <div className="server-row">
                <span className="server-row-label"><SendIcon size={15} /> {t('acc.outgoing')}</span>
                <Input aria-label={t('acc.host')} placeholder="smtp.exemplo.com" value={cfg.smtp.host} onChange={(e) => set({ smtp: { ...cfg.smtp, host: e.target.value.trim() } })} />
                <Input aria-label={t('acc.port')} type="number" value={cfg.smtp.port} onChange={(e) => set({ smtp: { ...cfg.smtp, port: Number(e.target.value) } })} className="port" />
                <Select value={cfg.smtp.security} onChange={(v) => set({ smtp: { ...cfg.smtp, security: v, port: portFor(v, 'smtp') } })} options={(['tls', 'starttls', 'none'] as Security[]).map((s) => ({ value: s, label: t(`acc.sec.${s}`) }))} />
              </div>
            </div>
          )}

          {stepsView}

          {report && !report.ok && (
            <div className="notice notice-danger" role="alert">
              <XCircle size={18} />
              <div className="grow">
                <strong>{t('acc.err.title')}</strong>
                <p>{t(`acc.err.${report.errorCode ?? 'unknown'}`)}</p>
                {report.errorCode === 'app-password-required' && preset.appPasswordUrl && (
                  <Button size="sm" variant="secondary" type="button" icon={<ExternalLink size={15} />} onClick={() => void api.openUrl(preset.appPasswordUrl!)}>{t('acc.help.open')}</Button>
                )}
                {report.errorDetail && <details className="err-details"><summary>{t('acc.err.details')}</summary><code>{report.errorDetail}</code></details>}
              </div>
            </div>
          )}
          {formError && <div className="field-error form-error" role="alert">{formError}</div>}

          <div className="acc-foot">
            <span className="acc-privacy"><ShieldCheck size={15} /> {t('acc.privacy')}</span>
            <Button variant="primary" size="lg" type="submit" loading={busy} icon={!busy ? <CheckCircle2 size={18} /> : undefined}>
              {busy ? t('acc.testing') : report && !report.ok ? t('common.retry') : t('acc.connect')}
            </Button>
          </div>
        </>
      )}
      {oauth && report && !report.ok && <div className="notice notice-danger" role="alert"><div className="grow"><strong>{t('acc.err.title')}</strong><p>{report.errorDetail}</p></div></div>}
      {oauth && <div className="acc-foot"><span />{oauthReady && <Button variant="ghost" type="button" icon={<KeyRound size={15} />} onClick={() => set({ auth: 'password' })}>{t('acc.tryPassword')}</Button>}<Button variant="secondary" type="button" onClick={onBack}>{t('common.back')}</Button></div>}
    </form>
  );
}
