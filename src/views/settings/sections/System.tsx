import { useEffect, useState } from 'react';
import { CloudDownload, CloudUpload, DatabaseBackup, Download, ExternalLink, Fingerprint, HardDriveUpload, KeyRound, Lock, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { api, isTauri } from '../../../lib/api';
import { UpdateInstaller } from '../../../shell/UpdateInstaller';
import { APP_VERSION, RELEASES_URL, bestAsset, checkForUpdates, compareVersions, type ReleaseInfo } from '../../../lib/updates';
import { shortDateTime } from '../../../lib/format';
import { Button, Card, Input, Select, Toggle } from '../../../ui';
import { backupNow, deleteBackup, listBackups, loadDriveSettings, restoreBackup, saveDriveSettings, VAULT_PASSWORD, type DriveAuto, type DriveBackupSettings, type DriveFile } from '../../../lib/driveBackup';
import { restoreBackupPreferences, saveBackupPreferences } from '../../../lib/backupPreferences';
import { Markdown } from '../../../ui/Markdown';
import { SetRow } from './General';

export function BackupSection() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const doExport = async () => {
    if (!isTauri) { toast(t('set.backup.desktopOnly')); return; }
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: `gcp-mail-backup-${new Date().toISOString().slice(0, 10)}.gcpbak`, filters: [{ name: 'GCP-Mail backup', extensions: ['gcpbak', 'zip'] }] });
    if (!path) return;
    setBusy('export');
    try { await saveBackupPreferences(); await api.backupExport(path, pw || null); toast(t('set.backup.done', { p: path }), 'success'); }
    catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setBusy(null); }
  };
  const doImport = async () => {
    if (!isTauri) { toast(t('set.backup.desktopOnly')); return; }
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ multiple: false, filters: [{ name: 'GCP-Mail backup', extensions: ['gcpbak', 'zip'] }] });
    if (!path || Array.isArray(path)) return;
    setBusy('import');
    try { await api.backupImport(path, pw || null); await restoreBackupPreferences(); sessionStorage.setItem('gcp-sync-after-restore', '1'); toast(t('set.backup.restored'), 'success'); setTimeout(() => location.reload(), 1200); }
    catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setBusy(null); }
  };
  return (
    <Card icon={<DatabaseBackup size={20} />} title={t('set.backup')} subtitle={t('set.backup.sub')}>
      <div className="col" style={{ gap: 14 }}>
        <Input type="password" label={t('set.backup.password')} hint={t('set.backup.passwordHint')} value={pw} onChange={(e) => setPw(e.target.value)} icon={<KeyRound size={16} />} />
        <div className="row wrap">
          <Button variant="primary" icon={<Download size={16} />} loading={busy === 'export'} onClick={() => void doExport()}>{t('set.backup.export')}</Button>
          <Button icon={<Upload size={16} />} loading={busy === 'import'} onClick={() => void doImport()}>{t('set.backup.import')}</Button>
        </div>
      </div>
    </Card>
  );
}

const fmtSize = (b?: string) => { const n = Number(b || 0); return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`; };

export function DriveBackupSection() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const lang = useApp((s) => s.lang);
  const [s, setS] = useState<DriveBackupSettings | null>(null);
  const [ids, setIds] = useState<{ email: string; name: string }[]>([]);
  const [configured, setConfigured] = useState(false);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [restorePw, setRestorePw] = useState('');

  const errText = (e: unknown) => { const m = String(e instanceof Error ? e.message : e); return /drive-scope/.test(m) ? t('set.drive.scope') : m === 'drive-mirror-password' ? t('set.drive.mirrorPassword') : m === 'drive-backup-running' ? t('set.drive.running') : m; };
  const refresh = async (st?: DriveBackupSettings) => {
    const cur = st ?? s;
    if (!cur?.email) { setFiles([]); return; }
    try { setFiles(await listBackups(cur)); } catch (e) { toast(errText(e), 'error'); }
  };
  useEffect(() => {
    if (!isTauri) return;
    void (async () => {
      const [st, os] = await Promise.all([loadDriveSettings(), api.oauthStatus().catch(() => null)]);
      const g = (os?.identities ?? []).filter((i) => i.provider === 'google');
      setIds(g); setConfigured(!!os?.googleConfigured);
      const fixed = !st.email && g[0] ? await saveDriveSettings({ ...st, email: g[0].email }) : st;
      setS(fixed);
      void refresh(fixed);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isTauri) return <Card icon={<HardDriveUpload size={20} />} title={t('set.drive')} subtitle={t('set.drive.sub')}><p className="muted">{t('set.backup.desktopOnly')}</p></Card>;
  if (!s) return null;
  const patch = async (p: Partial<DriveBackupSettings>) => { const n = await saveDriveSettings({ ...s, ...p }); setS(n); return n; };

  const connect = async () => {
    setBusy('connect');
    try {
      const id = await api.oauthSignIn('google', 'api', s.email);
      setIds((l) => (l.some((x) => x.email === id.email) ? l : [...l, id]));
      const n = await patch({ email: id.email, folderId: id.email === s.email ? s.folderId : undefined });
      await refresh(n);
    } catch (e) { toast(errText(e), 'error'); }
    finally { setBusy(null); }
  };
  const doNow = async () => {
    setBusy('now');
    try {
      await backupNow(pw || null);
      setS(await loadDriveSettings());
      toast(t('set.drive.done'), 'success');
      await refresh(await loadDriveSettings());
    } catch (e) { toast(errText(e), 'error'); setS(await loadDriveSettings()); }
    finally { setBusy(null); }
  };
  const togglePw = async (on: boolean) => {
    if (on) {
      if (pw.length < 4) { toast(t('set.lock.mismatch'), 'error'); return; }
      await api.setSecret(VAULT_PASSWORD, pw);
    } else await api.deleteSecret(VAULT_PASSWORD).catch(() => {});
    await patch({ usePassword: on });
  };
  const doRestore = async (f: DriveFile) => {
    if (!confirm(t('set.drive.restoreAsk'))) return;
    setBusy(f.id);
    try { await restoreBackup(s, f.id, restorePw || pw || null); await restoreBackupPreferences(); sessionStorage.setItem('gcp-sync-after-restore', '1'); toast(t('set.backup.restored'), 'success'); setTimeout(() => location.reload(), 1200); }
    catch (e) { toast(errText(e), 'error'); }
    finally { setBusy(null); }
  };
  const doDelete = async (f: DriveFile) => {
    if (!confirm(`${t('set.drive.delete')}: ${f.name}?`)) return;
    try { await deleteBackup(s, f.id); await refresh(); } catch (e) { toast(errText(e), 'error'); }
  };

  return (
    <Card icon={<HardDriveUpload size={20} />} title={t('set.drive')} subtitle={t('set.drive.sub')}>
      <div className="col" style={{ gap: 14 }}>
        {!configured && !ids.length ? <p className="muted">{t('set.drive.notConfigured')}</p> : (
          <div className="row wrap" style={{ alignItems: 'flex-end' }}>
            {ids.length > 0 && <Select label={t('set.drive.account')} value={s.email ?? ''} onChange={(v) => void patch({ email: v, folderId: undefined }).then(refresh)} options={ids.map((i) => ({ value: i.email, label: i.name ? `${i.name} · ${i.email}` : i.email }))} />}
            <Button icon={<CloudUpload size={16} />} loading={busy === 'connect'} onClick={() => void connect()}>{t('set.drive.connect')}</Button>
          </div>
        )}
        {!s.email ? <p className="muted">{t('set.drive.noAccount')}</p> : (
          <>
            <div className="row wrap" style={{ alignItems: 'flex-end' }}>
              <Select<DriveAuto> label={t('set.drive.auto')} value={s.auto} onChange={(v) => void patch({ auto: v })} options={(['off', 'daily', 'weekly'] as const).map((v) => ({ value: v, label: t(`set.drive.${v}`) }))} />
              <Select label={t('set.drive.keep')} value={String(s.keep)} onChange={(v) => void patch({ keep: Number(v) })} options={['3', '5', '10', '20', '30'].map((v) => ({ value: v, label: v }))} />
            </div>
            <Input type="password" label={t('set.backup.password')} hint={t('set.drive.pwHint')} value={pw} onChange={(e) => setPw(e.target.value)} icon={<KeyRound size={16} />} />
            <Toggle checked={!!s.usePassword} onChange={(v) => void togglePw(v)} label={t('set.drive.usePw')} />
            {ids.filter((id) => id.email !== s.email).map((id) => (
              <Toggle key={id.email} checked={s.mirrors?.includes(id.email) ?? false}
                onChange={(enabled) => void patch({ mirrors: enabled ? [...new Set([...(s.mirrors ?? []), id.email])] : s.mirrors?.filter((email) => email !== id.email) })}
                label={t('set.drive.mirror', { email: id.email })} />
            ))}
            <div className="row wrap" style={{ alignItems: 'center' }}>
              <Button variant="primary" icon={<CloudUpload size={16} />} loading={busy === 'now'} onClick={() => void doNow()}>{t('set.drive.now')}</Button>
              <span className="muted">{s.lastAt ? t('set.drive.last', { d: shortDateTime(new Date(s.lastAt), lang) }) : t('set.drive.never')}</span>
            </div>
            {s.lastError && <p className="muted" style={{ color: 'var(--danger, #c0392b)' }}>{errText(s.lastError)}</p>}
            {files.length > 0 && (
              <div className="col" style={{ gap: 8 }}>
                <strong>{t('set.drive.list')}</strong>
                <Input type="password" label={t('set.drive.restorePw')} value={restorePw} onChange={(e) => setRestorePw(e.target.value)} icon={<KeyRound size={16} />} />
                {files.map((f) => (
                  <div key={f.id} className="row wrap" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span>{shortDateTime(new Date(f.createdTime), lang)} · {fmtSize(f.size)}{f.appProperties?.encrypted === '1' ? ` · ${t('set.drive.encrypted')}` : ''}</span>
                    <span className="row" style={{ gap: 6 }}>
                      <Button icon={<CloudDownload size={16} />} loading={busy === f.id} onClick={() => void doRestore(f)}>{t('set.drive.restore')}</Button>
                      <Button icon={<Trash2 size={16} />} onClick={() => void doDelete(f)}>{t('set.drive.delete')}</Button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

export function SecuritySection() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [enabled, setEnabled] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { void api.lockEnabled().then(setEnabled).catch(() => {}); }, []);
  const save = async () => {
    if (pw.length < 4 || pw !== pw2) { setErr(t('set.lock.mismatch')); return; }
    await api.lockSet(pw);
    setEnabled(true); setPw(''); setPw2(''); setErr('');
    toast(t('set.lock.saved'), 'success');
  };
  return (
    <Card icon={<KeyRound size={20} />} title={t('set.security')} subtitle={t('set.security.sub')}>
      <div className="col" style={{ gap: 14 }}>
        <div className={`status-line ${enabled ? 'ok' : ''}`}><Lock size={16} /> {t('set.lock.enable')}: <strong>{enabled ? t('common.yes') : t('common.no')}</strong></div>
        <div className="grid-2">
          <Input type="password" label={t('set.lock.new')} value={pw} onChange={(e) => setPw(e.target.value)} />
          <Input type="password" label={t('set.lock.confirm')} value={pw2} onChange={(e) => setPw2(e.target.value)} error={err || undefined} />
        </div>
        <div className="row wrap">
          <Button variant="primary" icon={<Lock size={16} />} onClick={() => void save()} disabled={!pw}>{t('common.save')}</Button>
          {enabled && <Button onClick={async () => { await api.lockSet(null); setEnabled(false); toast(t('set.lock.removed'), 'success'); }}>{t('set.lock.remove')}</Button>}
          {enabled && <Button variant="ghost" icon={<Lock size={16} />} onClick={() => useApp.setState({ locked: true })}>{t('set.lock.now')}</Button>}
        </div>
        <p className="muted row" style={{ fontSize: 13 }}><Fingerprint size={16} /> Android: {t('lock.biometric')}</p>
      </div>
    </Card>
  );
}

export function UpdatesSection() {
  const t = useT();
  const s = useApp();
  const [info, setInfo] = useState<ReleaseInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [platform, setPlatform] = useState('linux');
  useEffect(() => { void api.appInfo().then((i) => setPlatform(i.platform)).catch(() => {}); }, []);
  const check = async () => {
    setBusy(true); setErr('');
    try { setInfo(await checkForUpdates(true)); } catch { setErr(t('set.updates.failed')); }
    finally { setBusy(false); }
  };
  const newer = info && compareVersions(info.version, APP_VERSION) > 0;
  const asset = info ? bestAsset(info, platform) : undefined;
  return (
    <Card icon={<CloudDownload size={20} />} title={t('set.updates')} subtitle={t('set.updates.sub')}>
      <div className="col" style={{ gap: 14 }}>
        <div className="update-box">
          <strong>{t('set.updates.installed', { v: APP_VERSION })}</strong>
          <small>{newer ? t('set.updates.available', { v: info!.version }) : info ? t('set.updates.upToDate') : ''}{s.settings.lastUpdateCheck ? ` · ${t('set.updates.lastCheck', { d: shortDateTime(new Date(s.settings.lastUpdateCheck), s.lang) })}` : ''}</small>
        </div>
        <SetRow label={t('set.updates.freq')}>
          <Select value={s.settings.updateCheck} onChange={(v) => s.patchSettings({ updateCheck: v })} options={(['open', 'weekly', 'monthly', 'off'] as const).map((v) => ({ value: v, label: t(`set.updates.${v}`) }))} />
        </SetRow>
        {info && newer && (
          <div className="update-box">
            <strong>GCP-Mail {info.version}</strong>
            <div className="release-notes"><Markdown text={info.notes} /></div>
            <UpdateInstaller info={info} platform={platform} />
          </div>
        )}
        {err && <div className="field-error">{err}</div>}
        <div className="row wrap" style={{ justifyContent: 'space-between' }}>
          <Button icon={<RefreshCw size={16} className={busy ? 'spin' : ''} />} onClick={() => void check()} disabled={busy}>{t('set.updates.check')}</Button>
          <Button variant="ghost" icon={<ExternalLink size={16} />} onClick={() => void api.openUrl(RELEASES_URL)}>{t('set.updates.github')}</Button>
        </div>
      </div>
    </Card>
  );
}

/** Sincronização entre aparelhos (adiados, marcadores e categorias) pela conta Google. */
export function CloudSyncSection() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const toast = useApp((s) => s.toast);
  const [st, setSt] = useState<Awaited<ReturnType<typeof import('../../../lib/cloudSync').loadCloudSettings>> | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = async () => {
    const m = await import('../../../lib/cloudSync');
    setSt(await m.loadCloudSettings());
    setEmail(await m.cloudIdentity());
  };
  useEffect(() => { void reload(); }, []);
  if (!isTauri) return <Card icon={<RefreshCw size={20} />} title={t('set.cloud')} subtitle={t('set.cloud.sub')}><p className="muted">{t('set.backup.desktopOnly')}</p></Card>;
  const now = async () => {
    setBusy(true);
    try { const m = await import('../../../lib/cloudSync'); await m.cloudSyncNow(); await reload(); toast(t('set.cloud.done'), 'success'); }
    finally { setBusy(false); }
  };
  return (
    <Card icon={<RefreshCw size={20} />} title={t('set.cloud')} subtitle={t('set.cloud.sub')}>
      {!email ? <p className="muted">{t('set.cloud.noGoogle')}</p> : (
        <>
          <Toggle checked={st?.enabled !== false} label={t('set.cloud.on')} description={t('set.cloud.onDesc', { e: email })}
            onChange={async (v) => {
              const m = await import('../../../lib/cloudSync');
              try {
                if (v) { await api.put('settings', { id: 'cloudSync', enabled: true }); void m.cloudSyncNow().then(reload); }
                else { await m.disableCloudSync(); toast(t('set.cloud.wiped'), 'success'); }
              } catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
              await reload();
            }} />
          <SetRow label={t('set.cloud.status')} desc={st?.lastError ? t('set.cloud.error', { e: st.lastError }) : st?.lastAt ? t('set.cloud.last', { d: shortDateTime(new Date(st.lastAt), lang) }) : t('set.cloud.never')}>
            <Button size="sm" icon={<RefreshCw size={15} className={busy ? 'spin' : ''} />} onClick={() => void now()} disabled={st?.enabled === false}>{t('set.cloud.now')}</Button>
          </SetRow>
          <p className="muted" style={{ fontSize: 12.5 }}>{t('set.cloud.privacy')}</p>
        </>
      )}
    </Card>
  );
}
