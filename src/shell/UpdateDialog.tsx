import { useEffect, useState } from 'react';
import { CloudDownload, Download, ExternalLink } from 'lucide-react';
import '../i18n/settings';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { api } from '../lib/api';
import { APP_VERSION, RELEASES_URL, bestAsset, fetchLatest, type ReleaseInfo } from '../lib/updates';
import { Button, Modal, Spinner } from '../ui';
import { Markdown } from '../ui/Markdown';

export function UpdateDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const s = useApp();
  const [info, setInfo] = useState<ReleaseInfo | null>(null);
  const [platform, setPlatform] = useState('linux');
  useEffect(() => {
    void fetchLatest().then(setInfo).catch(() => {});
    void api.appInfo().then((i) => setPlatform(i.platform)).catch(() => {});
  }, []);
  const asset = info ? bestAsset(info, platform) : undefined;
  return (
    <Modal open onClose={onClose} width={620} icon={<CloudDownload size={20} />} title={t('set.updates.available', { v: s.updateAvailable?.version ?? info?.version ?? '' })} subtitle={t('set.updates.installed', { v: APP_VERSION })}
      footer={<>
        <Button variant="ghost" onClick={() => { s.patchSettings({ skippedVersion: s.updateAvailable?.version }); useApp.setState({ updateAvailable: null }); onClose(); }}>{t('set.updates.skip')}</Button>
        <Button icon={<ExternalLink size={16} />} onClick={() => void api.openUrl(info?.url ?? RELEASES_URL)}>{t('set.updates.github')}</Button>
        <Button variant="primary" icon={<Download size={16} />} disabled={!asset} onClick={() => asset && void api.openUrl(asset.url)}>{t('set.updates.download')}</Button>
      </>}>
      {!info ? <Spinner /> : (
        <div className="col">
          {asset && <div className="badge badge-accent">{asset.name}</div>}
          <div className="release-notes"><Markdown text={info.notes || s.updateAvailable?.notes || ''} /></div>
        </div>
      )}
    </Modal>
  );
}
