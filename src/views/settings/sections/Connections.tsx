import { useEffect, useState } from 'react';
import { CalendarDays, Link2, ListChecks, LogOut, Mail, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import '../../../i18n/sync';
import '../../../i18n/accounts';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { api } from '../../../lib/api';
import { shortDateTime } from '../../../lib/format';
import { GoogleG, MicrosoftLogo } from '../../../lib/sync/BrandIcons';
import { useOAuthStatus } from '../../../lib/sync/useOAuth';
import { getConfig, saveConfig, syncNow, type SyncAccount, type SyncConfig } from '../../../lib/sync/engine';
import type { Provider } from '../../../lib/sync/mapping';
import { Button, Card, Toggle } from '../../../ui';
import { PRESETS } from '../../../lib/presets';
import { reloadAccounts } from '../../../lib/bootstrap';
import './connections.css';
import { OAuthClientSetup } from './OAuthClientSetup';
import { connectAll } from '../../../lib/sync/connectAll';

/** Entra com Google/Microsoft; trata "não configurado" com mensagem amigável. */
export async function signInWith(provider: Provider, purpose: 'mail' | 'api', t: (k: string, v?: Record<string, string | number>) => string, loginHint?: string) {
  try {
    return await api.oauthSignIn(provider, purpose, loginHint);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    useApp.getState().toast(msg.includes('oauth-not-configured') ? t('sync.notConfigured', { p: provider === 'google' ? 'Google' : 'Microsoft' }) : t('sync.signInFailed', { e: msg }), 'error');
    return null;
  }
}

/** Cria a conta de e-mail Outlook/Microsoft 365 (ou Gmail, se habilitado) usando o login OAuth. */
export async function addOAuthMailAccount(provider: Provider, id: { email: string; name: string }) {
  const preset = PRESETS.find((p) => p.id === (provider === 'google' ? 'gmail' : /@(outlook|hotmail|live|msn)\./i.test(id.email) ? 'outlook' : 'office365'))!;
  const config = { name: id.name || id.email.split('@')[0], email: id.email, username: id.email, provider: preset.id, incomingProtocol: 'imap' as const, incoming: { ...preset.imap! }, smtp: { ...preset.smtp }, auth: 'oauth2' as const, color: preset.color };
  const identity = `${provider}:${id.email.toLowerCase()}`;
  const report = await api.testAccount(config, identity);
  if (!report.ok) throw new Error(report.errorDetail || report.errorCode || 'erro');
  const acc = await api.addAccount(config, identity);
  await reloadAccounts();
  void api.sync(acc.id).then(() => useApp.getState().refresh()).catch(() => {});
  return acc;
}

export function ConnectionsSection() {
  const t = useT();
  const s = useApp();
  const { status, reload } = useOAuthStatus();
  const [cfg, setCfg] = useState<SyncConfig | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { void getConfig().then(setCfg); }, []);

  const update = async (next: SyncConfig) => { setCfg(next); await saveConfig(next); };
  const patchAcc = (a: SyncAccount, p: Partial<SyncAccount>) => cfg && update({ ...cfg, accounts: cfg.accounts.map((x) => (x === a ? { ...x, ...p } : x)) });

  const connect = async (provider: Provider) => {
    setBusy(provider);
    const id = await signInWith(provider, 'api', t);
    setBusy(null);
    if (!id || !cfg) return;
    setBusy('sync');
    const r = await connectAll(provider, id);
    setBusy(null);
    setCfg(await getConfig());
    await reload();
    if (r.errors.length) s.toast(r.errors[0], 'error');
    else s.toast(t('sync.done', { e: r.events, t: r.tasks, c: r.contacts }), 'success');
  };

  const runSync = async () => {
    setBusy('sync');
    const r = await syncNow().catch((e) => ({ events: 0, tasks: 0, contacts: 0, errors: [String(e)] }));
    setBusy(null);
    setCfg(await getConfig());
    if (r.errors.length) s.toast(r.errors[0], 'error');
    else s.toast(t('sync.done', { e: r.events, t: r.tasks, c: r.contacts }), 'success');
  };

  const disconnect = async (a: SyncAccount) => {
    await api.oauthSignOut(a.provider, a.email).catch(() => {});
    if (cfg) await update({ ...cfg, accounts: cfg.accounts.filter((x) => x !== a) });
    await reload();
    s.toast(t('sync.disconnected'), 'success');
  };

  const addMail = async (a: SyncAccount) => {
    setBusy(`mail:${a.email}`);
    try {
      // Microsoft: o token de e-mail (IMAP/SMTP) exige consentimento próprio.
      const id = a.provider === 'microsoft' ? await signInWith('microsoft', 'mail', t, a.email) : { email: a.email, name: a.name ?? '' };
      if (id) { await addOAuthMailAccount(a.provider, id); patchAcc(a, { mail: true }); }
    } catch (e) { s.toast(t('common.error', { e: String(e instanceof Error ? e.message : e) }), 'error'); }
    finally { setBusy(null); }
  };

  const configured = (p: Provider) => (p === 'google' ? status?.googleConfigured : status?.microsoftConfigured);

  return (
    <Card icon={<Link2 size={20} />} title={t('sync.title')} subtitle={t('sync.subtitle')}
      actions={cfg?.accounts.length ? <Button icon={<RefreshCw size={16} className={busy === 'sync' ? 'spin' : ''} />} disabled={busy === 'sync'} onClick={() => void runSync()}>{t('sync.now')}</Button> : undefined}>
      <div className="cx-buttons">
        <button className="cx-signin cx-google" disabled={!!busy} onClick={() => void connect('google')}><GoogleG size={20} /><span>{t('sync.google')}</span></button>
        <button className="cx-signin cx-microsoft" disabled={!!busy} onClick={() => void connect('microsoft')}><MicrosoftLogo size={18} /><span>{t('sync.microsoft')}</span></button>
      </div>
      {busy === 'google' || busy === 'microsoft' ? <p className="cx-wait"><RefreshCw size={15} className="spin" /> {t('sync.waiting')}</p> : null}
      {status && (!status.googleConfigured || !status.microsoftConfigured) && (
        <p className="muted cx-note">
          {!status.googleConfigured && <>{t('sync.notConfigured', { p: 'Google' })} </>}
          {!status.microsoftConfigured && <>{t('sync.notConfigured', { p: 'Microsoft' })} </>}
          {t('sync.notConfiguredDev')}
        </p>
      )}
      <OAuthClientSetup status={status} onSaved={() => void reload()} />

      <div className="list-cards cx-list">
        {cfg?.accounts.map((a) => (
          <div key={`${a.provider}:${a.email}`} className="cx-acc">
            <div className="cx-acc-head">
              <span className="cx-acc-logo">{a.provider === 'google' ? <GoogleG size={22} /> : <MicrosoftLogo size={20} />}</span>
              <div className="list-card-main">
                <strong>{a.name ? `${a.name} · ` : ''}{a.email}</strong>
                <small className="cx-ok"><ShieldCheck size={13} /> {t('sync.connected')}{!configured(a.provider) ? ' · ⚠' : ''}</small>
              </div>
              <Button size="sm" variant="ghost" icon={<LogOut size={15} />} onClick={() => void disconnect(a)}>{t('sync.disconnect')}</Button>
            </div>
            <div className="cx-toggles">
              <Toggle checked={a.calendar} onChange={(v) => void patchAcc(a, { calendar: v })} label={<span className="row"><CalendarDays size={15} /> {t('sync.calendar')}</span>} />
              <Toggle checked={a.tasks} onChange={(v) => void patchAcc(a, { tasks: v })} label={<span className="row"><ListChecks size={15} /> {t('sync.tasks')}</span>} />
              <Toggle checked={a.contacts} onChange={(v) => void patchAcc(a, { contacts: v })} label={<span className="row"><Users size={15} /> {t('sync.contacts')}</span>} />
              <div className="toggle-row">
                <span className="toggle-text"><span className="toggle-label row"><Mail size={15} /> {t('sync.mail')}</span>
                  {a.provider === 'google' && !status?.googleMail && <span className="toggle-desc">{t('sync.mailHintGoogle')}</span>}</span>
                {a.mail || s.accounts.some((x) => x.email.toLowerCase() === a.email.toLowerCase())
                  ? <span className="badge badge-success">{t('sync.connected')}</span>
                  : (a.provider === 'microsoft' || status?.googleMail) && <Button size="sm" loading={busy === `mail:${a.email}`} onClick={() => void addMail(a)}>{t('sync.addMail')}</Button>}
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="muted cx-note">{t('sync.auto')}{cfg?.lastSync ? ` ${t('sync.last', { d: shortDateTime(new Date(cfg.lastSync), s.lang) })}` : ''}</p>
      <p className="muted cx-note"><ShieldCheck size={13} /> {t('sync.privacy')}</p>
    </Card>
  );
}
