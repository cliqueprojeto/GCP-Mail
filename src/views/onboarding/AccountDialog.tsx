import { useState } from 'react';
import { MailPlus } from 'lucide-react';
import { useT } from '../../i18n';
import type { ProviderPreset } from '../../lib/types';
import { Modal } from '../../ui';
import { AccountForm, ProviderGrid } from './AccountForm';

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [picked, setPicked] = useState<{ p: ProviderPreset; email?: string } | null>(null);
  return (
    <Modal open onClose={onClose} width={760} icon={<MailPlus size={20} />} title={t('acc.chooseTitle')} subtitle={!picked ? t('acc.chooseSubtitle') : undefined}>
      {picked
        ? <AccountForm key={picked.p.id} preset={picked.p} initialEmail={picked.email} onBack={() => setPicked(null)} onDone={onClose} />
        : <ProviderGrid onPick={(p, email) => setPicked({ p, email })} />}
    </Modal>
  );
}
