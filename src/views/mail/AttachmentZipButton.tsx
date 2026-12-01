import { useState } from 'react';
import { FileArchive } from 'lucide-react';
import { Button, IconButton, Spinner } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/mail';
import { useApp } from '../../store/app';

export function AttachmentZipButton({ ids, compact }: { ids: string[]; compact?: boolean }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const label = t('mail.zip');
  const icon = busy ? <Spinner size={16} /> : <FileArchive size={16} />;
  const download = async () => {
    setBusy(true);
    try {
      const { downloadAttachmentsZip } = await import('../../lib/attachmentsZip');
      const count = await downloadAttachmentsZip(ids);
      if (count === 0) toast(t('mail.zipEmpty'), 'info');
      if (count) toast(t('mail.zipSaved', { n: count }), 'success');
    } catch (e) {
      toast(t('common.error', { e: String(e) }), 'error');
    } finally {
      setBusy(false);
    }
  };

  return compact
    ? <IconButton size="sm" label={label} icon={icon} disabled={busy} onClick={() => void download()} />
    : <Button size="sm" icon={icon} disabled={busy} onClick={() => void download()}>{label}</Button>;
}
