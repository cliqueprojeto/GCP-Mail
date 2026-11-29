// Cartão rápido de contato (estilo Google Contatos) aberto a partir de um e-mail: salvar, editar e sincronizar.
import { useEffect, useState } from 'react';
import { Building2, Check, Mail, Phone, StickyNote, Tag as TagIcon, UserPlus, UserRoundPen, Users } from 'lucide-react';
import '../../i18n/contacts';
import { useT } from '../../i18n';
import { api } from '../../lib/api';
import type { Contact, Segment } from '../../lib/types';
import { useApp } from '../../store/app';
import { Avatar, Button, Input, Modal, Textarea } from '../../ui';

export function ContactQuick({ name, email, onClose }: { name?: string; email: string; onClose: () => void }) {
  const t = useT();
  const [existing, setExisting] = useState<Contact | null>(null);
  const [c, setC] = useState<Contact>({ id: `ct-${Date.now().toString(36)}`, name: name ?? '', email, tags: [], source: 'manual', createdAt: new Date().toISOString() });
  const [tagText, setTagText] = useState('');
  const [segments, setSegments] = useState<Segment[]>([]);
  const [segIds, setSegIds] = useState<string[]>([]);
  const [identities, setIdentities] = useState<{ provider: 'google' | 'microsoft'; email: string; name: string }[]>([]);
  const [targets, setTargets] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const all = await api.list<Contact>('contacts');
      const found = all.find((x) => x.email.toLowerCase() === email.toLowerCase());
      if (found) { setExisting(found); setC(found); }
      const segs = await api.list<Segment>('segments');
      setSegments(segs);
      if (found) setSegIds(segs.filter((s) => (s.contactIds ?? []).includes(found.id)).map((s) => s.id));
      const st = await api.oauthStatus().catch(() => null);
      setIdentities(st?.identities ?? []);
    })();
  }, [email]);

  const save = async () => {
    setBusy(true);
    const doc: Contact = { ...c, tags: [...new Set([...c.tags, ...tagText.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)])] };
    await api.put('contacts', doc);
    for (const sg of segments) {
      const has = (sg.contactIds ?? []).includes(doc.id);
      const want = segIds.includes(sg.id);
      if (has !== want) await api.put('segments', { ...sg, contactIds: want ? [...(sg.contactIds ?? []), doc.id] : (sg.contactIds ?? []).filter((x) => x !== doc.id) });
    }
    const tg = identities.filter((i) => targets.includes(`${i.provider}:${i.email}`)).map((i) => ({ provider: i.provider, email: i.email }));
    if (tg.length) await import('../../lib/sync/engine').then((m) => m.queueRemoteChange('contact', doc as unknown as Record<string, unknown> & { id: string }, tg)).catch(() => {});
    setBusy(false);
    useApp.getState().toast(existing ? t('cq.updated') : t('cq.saved'), 'success');
    onClose();
  };

  return (
    <Modal open onClose={onClose} width={520} icon={existing ? <UserRoundPen size={20} /> : <UserPlus size={20} />} title={existing ? t('cq.edit') : t('cq.save')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Check size={16} />} loading={busy} onClick={() => void save()}>{t('common.save')}</Button></>}>
      <div className="cq">
        <div className="cq-head">
          <Avatar name={c.name} email={c.email} size={56} />
          <div className="grow">
            <Input value={c.name} placeholder={t('common.name')} onChange={(e) => setC({ ...c, name: e.target.value })} autoFocus />
          </div>
        </div>
        <Input icon={<Mail size={16} />} value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} />
        <div className="grid-2">
          <Input icon={<Phone size={16} />} placeholder={t('cq.phone')} value={c.phone ?? ''} onChange={(e) => setC({ ...c, phone: e.target.value })} />
          <Input icon={<Building2 size={16} />} placeholder={t('cq.org')} value={c.org ?? ''} onChange={(e) => setC({ ...c, org: e.target.value })} />
        </div>
        <Input icon={<TagIcon size={16} />} placeholder={t('cq.tags')} value={tagText} onChange={(e) => setTagText(e.target.value)} hint={c.tags.length ? c.tags.join(', ') : undefined} />
        <Textarea placeholder={t('cq.notes')} value={c.notes ?? ''} onChange={(e) => setC({ ...c, notes: e.target.value })} rows={3} />
        {segments.length > 0 && (
          <div className="field">
            <span className="field-label"><Users size={14} /> {t('ct.tab.segments')}</span>
            <div className="row wrap">
              {segments.map((sg) => (
                <button key={sg.id} type="button" className={`ct-seg-btn ${segIds.includes(sg.id) ? 'is-on' : ''}`} style={{ ['--chip' as string]: sg.color }} onClick={() => setSegIds(segIds.includes(sg.id) ? segIds.filter((x) => x !== sg.id) : [...segIds, sg.id])}>
                  {segIds.includes(sg.id) ? '✓ ' : '+ '}{sg.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <span className="field-label"><StickyNote size={14} /> {t('cq.syncTo')}</span>
          {identities.length ? identities.map((i) => (
            <label key={`${i.provider}:${i.email}`} className="toggle-row" style={{ padding: '4px 0' }}>
              <span>{i.provider === 'google' ? 'Google' : 'Microsoft'} · {i.email}</span>
              <input type="checkbox" checked={targets.includes(`${i.provider}:${i.email}`)} onChange={(e) => setTargets(e.target.checked ? [...targets, `${i.provider}:${i.email}`] : targets.filter((x) => x !== `${i.provider}:${i.email}`))} />
            </label>
          )) : <span className="field-hint">{t('cq.syncHint')}</span>}
        </div>
      </div>
    </Modal>
  );
}
