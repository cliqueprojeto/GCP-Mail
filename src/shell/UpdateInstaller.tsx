// Botão "Atualizar agora": baixa o instalador certo, confere o SHA-256, instala e reinicia.
import { useEffect, useState } from 'react';
import { Download, ExternalLink, RefreshCw, RotateCcw } from 'lucide-react';
import '../i18n/settings';
import { useT } from '../i18n';
import { api } from '../lib/api';
import { androidInstall, assetForKind, bestAsset, canSelfUpdate, exitApp, installKind, installUpdate, restartApp, type InstallKind, type ReleaseInfo } from '../lib/updates';
import { Button } from '../ui';

const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;

export function UpdateInstaller({ info, platform }: { info: ReleaseInfo; platform: string }) {
  const t = useT();
  const [kind, setKind] = useState<InstallKind | null>(null);
  const [stage, setStage] = useState<'idle' | 'download' | 'install' | 'done' | 'error' | 'apk' | 'apkSent'>('idle');
  const [apk, setApk] = useState('');
  const [apkNote, setApkNote] = useState('');
  const [prog, setProg] = useState({ done: 0, total: 0 });
  const [err, setErr] = useState('');
  useEffect(() => { void installKind().then(setKind); }, []);
  if (!kind) return null;
  const asset = assetForKind(info, kind) ?? bestAsset(info, platform);
  const auto = canSelfUpdate(kind) && !!assetForKind(info, kind);
  const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  const run = async () => {
    if (!asset) return;
    setStage('download'); setErr(''); setProg({ done: 0, total: asset.size });
    try {
      const next = await installUpdate(asset, (done, total, st) => { setProg({ done, total }); if (st === 'installing') setStage('install'); });
      if (next === 'exit') { await exitApp(); return; }
      if (next.startsWith('android-ready:')) { setApk(next.slice('android-ready:'.length)); setStage('apk'); return; }
      setStage('done');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setStage('error');
    }
  };

  // Android: o sistema instala por cima (mesma assinatura) e o app reabre já atualizado
  const installApk = () => {
    const r = androidInstall(apk);
    if (r === 'ok') { setStage('apkSent'); setApkNote(''); }
    else if (r === 'permission') setApkNote(t('upd.apkPermission'));
    else { setApkNote(r === 'unavailable' ? t('upd.apkUnavailable') : r); }
  };

  return (
    <div className="upd">
      {asset && <div className="upd-file"><Download size={14} /> <span className="ellipsis">{asset.name}</span><small>{mb(asset.size)}</small></div>}
      {(stage === 'download' || stage === 'install') && (
        <div className="upd-progress">
          <div className="upd-bar"><span style={{ width: `${stage === 'install' ? 100 : pct}%` }} className={stage === 'install' ? 'is-indeterminate' : ''} /></div>
          <small>{stage === 'install' ? t('upd.installing') : t('upd.downloading', { p: pct, d: mb(prog.done), t: mb(prog.total || asset?.size || 0) })}</small>
        </div>
      )}
      {stage === 'done' && <div className="upd-ok">{t('upd.done')}</div>}
      {(stage === 'apk' || stage === 'apkSent') && (
        <div className="upd-progress">
          <div className="upd-bar"><span style={{ width: '100%' }} /></div>
          <small className="upd-ok">{t('upd.apkReady', { d: mb(prog.total || asset?.size || 0) })}</small>
        </div>
      )}
      {stage === 'apkSent' && <small className="muted">{t('upd.apkSent')}</small>}
      {apkNote && <div className="field-error" role="status">{apkNote}</div>}
      {stage === 'error' && <div className="field-error">{err}</div>}
      <div className="row wrap">
        {stage === 'apk' || stage === 'apkSent' ? (
          <Button variant="primary" icon={<Download size={16} />} onClick={installApk}>{stage === 'apkSent' ? t('upd.apkAgain') : t('upd.apkInstall')}</Button>
        ) : stage === 'done' ? (
          <Button variant="primary" icon={<RotateCcw size={16} />} onClick={() => void restartApp()}>{t('upd.restart')}</Button>
        ) : auto ? (
          <Button variant="primary" icon={<RefreshCw size={16} className={stage === 'download' || stage === 'install' ? 'spin' : ''} />} disabled={stage === 'download' || stage === 'install'} onClick={() => void run()}>
            {stage === 'error' ? t('upd.retry') : t('upd.now')}
          </Button>
        ) : null}
        {asset && stage !== 'done' && stage !== 'apk' && stage !== 'apkSent' && (
          <Button variant={auto ? 'ghost' : 'primary'} icon={<ExternalLink size={16} />} onClick={() => void api.openUrl(asset.url)}>{t('upd.manual')}</Button>
        )}
      </div>
      {auto && stage === 'idle' && kind !== 'windows' && kind !== 'appimage' && kind !== 'android' && <small className="muted">{t('upd.passwordHint')}</small>}
    </div>
  );
}
