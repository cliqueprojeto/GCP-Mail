import { useEffect, useState } from 'react';
import { CloudDownload, DatabaseBackup, Download, ExternalLink, Fingerprint, KeyRound, Lock, RefreshCw, Upload } from 'lucide-react';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { api, isTauri } from '../../../lib/api';
import { APP_VERSION, RELEASES_URL, bestAsset, checkForUpdates, compareVersions, type ReleaseInfo } from '../../../lib/updates';
import { shortDateTime } from '../../../lib/format';
import { Button, Card, Input, Select } from '../../../ui';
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
    try { await api.backupExport(path, pw || null); toast(t('set.backup.done', { p: path }), 'success'); }
    catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setBusy(null); }
  };
  const doImport = async () => {
    if (!isTauri) { toast(t('set.backup.desktopOnly')); return; }
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ multiple: false, filters: [{ name: 'GCP-Mail backup', extensions: ['gcpbak', 'zip'] }] });
    if (!path || Array.isArray(path)) return;
    setBusy('import');
    try { await api.backupImport(path, pw || null); toast(t('set.backup.restored'), 'success'); setTimeout(() => location.reload(), 1200); }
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
            {asset && <div><Button variant="primary" icon={<Download size={16} />} onClick={() => void api.openUrl(asset.url)}>{t('set.updates.download')}</Button></div>}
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
