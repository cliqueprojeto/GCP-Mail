import { useEffect, useState } from 'react';
import { Copy, Mail, UserRoundPen } from 'lucide-react';
import { translate, useT } from '../../i18n';
import { api } from '../../lib/api';
import type { Address, MessageFull, MessageSummary } from '../../lib/types';
import { useApp } from '../../store/app';
import { IconButton, Modal, Spinner } from '../../ui';
import { ContactQuick } from '../contacts/ContactQuick';

export function MessageAddresses({ message, full, onClose }: { message: MessageSummary; full: MessageFull | null; onClose: () => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [loaded, setLoaded] = useState<MessageFull | null>(full);
  const [loading, setLoading] = useState(!full);
  const [edit, setEdit] = useState<Address | null>(null);
  useEffect(() => {
    if (full) { setLoaded(full); setLoading(false); return; }
    let alive = true;
    void api.message(message.id).then((mail) => { if (alive) setLoaded(mail); }, () => {
      if (alive) toast(translate(useApp.getState().lang, 'mail.addressLoadError'), 'error');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [full, message.id, toast]);

  const copy = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast(t('common.copied'), 'success');
    } catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
  };
  const m = loaded ?? message;
  const groups: [string, Address[]][] = [
    ['mail.fromLabel', [m.from]],
    ['mail.to', m.to],
    ['mail.cc', m.cc ?? []],
    ['mail.bccLabel', loaded?.bcc ?? []],
    ['mail.replyToLabel', loaded?.replyTo ?? []],
  ];

  if (edit) return <ContactQuick name={edit.name} email={edit.email} onClose={() => setEdit(null)} />;
  return (
    <Modal open onClose={onClose} width={560} title={t('mail.addressDetails')} icon={<Mail size={20} />}>
      <div className="message-addresses">
        {groups.map(([label, addresses]) => addresses.length > 0 && (
          <section key={label}>
            <strong>{t(label)}</strong>
            {addresses.map((address, i) => (
              <div className="message-address-row" key={`${address.email}-${i}`}>
                <button type="button" onClick={() => void copy(address.email)} title={t('mail.copyAddress')}>
                  {address.name && <strong>{address.name}</strong>}
                  <span>{address.email}</span>
                </button>
                <IconButton size="sm" icon={<Copy size={15} />} label={t('mail.copyAddress')} onClick={() => void copy(address.email)} />
                <IconButton size="sm" icon={<UserRoundPen size={15} />} label={t('mail.editAddress')} onClick={() => setEdit(address)} />
              </div>
            ))}
          </section>
        ))}
        {loading && <Spinner size={16} />}
      </div>
    </Modal>
  );
}
