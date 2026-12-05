import { useState } from 'react';
import { FolderKanban, Tag as TagIcon, Trash2 } from 'lucide-react';
import '../i18n/mail';
import { useT } from '../i18n';
import { api } from '../lib/api';
import { reloadSpaces, reloadTags } from '../lib/bootstrap';
import type { Space, Tag } from '../lib/types';
import { useApp } from '../store/app';
import { Button, Input, Modal } from '../ui';
import { ICON_CHOICES, LIcon } from '../ui/LIcon';
import { ProviderIcon } from '../ui/ProviderIcon';

const COLORS = ['#5e3feb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#d97706', '#16a34a', '#0d9488', '#0891b2', '#2563eb', '#475569', '#a16207'];

export function IconColorPicker({ icon, color, onIcon, onColor }: { icon: string; color: string; onIcon: (v: string) => void; onColor: (v: string) => void }) {
  const t = useT();
  return (
    <div className="icp">
      <div className="icp-colors">
        {COLORS.map((c) => <button key={c} type="button" className={`icp-color ${c === color ? 'is-active' : ''}`} style={{ background: c }} onClick={() => onColor(c)} aria-label={c} />)}
        <input type="color" value={color} onChange={(e) => onColor(e.target.value)} aria-label={t('ph.customColor')} />
      </div>
      <div className="icp-icons">
        {ICON_CHOICES.map((n) => (
          <button key={n} type="button" className={`icp-icon ${n === icon ? 'is-active' : ''}`} onClick={() => onIcon(n)} aria-label={n} title={n} style={n === icon ? { color } : undefined}>
            <LIcon name={n} size={17} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function TagDialog({ tag, onClose, onCreated }: { tag: Tag | null; onClose: () => void; onCreated?: (id: string) => void }) {
  const t = useT();
  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState(tag?.color ?? '#5e3feb');
  const [icon, setIcon] = useState(tag?.icon ?? 'tag');
  const save = async () => {
    if (!name.trim()) return;
    const doc: Tag = { id: tag?.id ?? `tag-${Date.now().toString(36)}`, name: name.trim(), color, icon };
    await api.put('tags', doc);
    await reloadTags();
    if (!tag) onCreated?.(doc.id);
    onClose();
  };
  const remove = async () => {
    if (!tag) return;
    await api.remove('tags', tag.id);
    await reloadTags();
    useApp.getState().refresh();
    onClose();
  };
  return (
    <Modal open onClose={onClose} width={480} icon={<TagIcon size={20} />} title={tag ? tag.name : t('tags.new')}
      footer={<>{tag && <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => void remove()} className="mr-auto danger-text">{t('common.delete')}</Button>}<Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" onClick={() => void save()} disabled={!name.trim()}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && void save()} icon={<span style={{ color, display: 'grid' }}><LIcon name={icon} size={16} /></span>} />
        <IconColorPicker icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
      </div>
    </Modal>
  );
}

export function SpaceDialog({ space, onClose }: { space: Space | null; onClose: () => void }) {
  const t = useT();
  const accounts = useApp((s) => s.accounts);
  const [name, setName] = useState(space?.name ?? '');
  const [color, setColor] = useState(space?.color ?? '#5e3feb');
  const [icon, setIcon] = useState(space?.icon ?? 'briefcase');
  const [ids, setIds] = useState<string[]>(space?.accountIds ?? []);
  const save = async () => {
    if (!name.trim()) return;
    await api.put('spaces', { id: space?.id ?? `space-${Date.now().toString(36)}`, name: name.trim(), color, icon, accountIds: ids } as Space);
    await reloadSpaces();
    onClose();
  };
  const remove = async () => { if (space) { await api.remove('spaces', space.id); await reloadSpaces(); onClose(); } };
  return (
    <Modal open onClose={onClose} width={560} icon={<FolderKanban size={20} />} title={space ? space.name : t('space.new')} subtitle={t('space.desc')}
      footer={<>{space && <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => void remove()} className="mr-auto danger-text">{t('common.delete')}</Button>}<Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" onClick={() => void save()} disabled={!name.trim()}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder={t('ph.example')} />
        <div className="field">
          <span className="field-label">{t('space.accounts')}</span>
          <div className="space-accounts">
            {accounts.map((a) => (
              <label key={a.id} className={`space-account ${ids.includes(a.id) ? 'is-active' : ''}`}>
                <input type="checkbox" checked={ids.includes(a.id)} onChange={(e) => setIds(e.target.checked ? [...ids, a.id] : ids.filter((x) => x !== a.id))} />
                <ProviderIcon id={a.provider} size={22} />
                <span className="ellipsis">{a.email}</span>
              </label>
            ))}
          </div>
        </div>
        <IconColorPicker icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
      </div>
    </Modal>
  );
}
