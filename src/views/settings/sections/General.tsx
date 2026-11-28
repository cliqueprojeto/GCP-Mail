import '../../../i18n/onboarding';
import type { ReactNode } from 'react';
import { Settings2 } from 'lucide-react';
import { useT, type Lang } from '../../../i18n';
import { useApp } from '../../../store/app';
import { Card, Segmented, Select, Toggle } from '../../../ui';

export function SetRow({ label, desc, children }: { label: ReactNode; desc?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-text"><span className="set-row-label">{label}</span>{desc && <span className="set-row-desc">{desc}</span>}</div>
      {children}
    </div>
  );
}

export function GeneralSection() {
  const t = useT();
  const s = useApp();
  const st = s.settings;
  return (
    <Card icon={<Settings2 size={20} />} title={t('set.general')} subtitle={t('set.general.sub')}>
      <div className="set-rows">
        <SetRow label={t('set.lang')}>
          <Segmented value={s.lang} onChange={(l: Lang) => s.setLang(l)} options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} />
        </SetRow>
        <SetRow label={t('set.density')}>
          <Segmented value={st.density} onChange={(v) => s.patchSettings({ density: v })} options={[{ value: 'comfortable', label: t('ob.org.comfortable') }, { value: 'compact', label: t('ob.org.compact') }]} />
        </SetRow>
        <Toggle checked={st.groupThreads} onChange={(v) => s.patchSettings({ groupThreads: v })} label={t('set.threads')} />
        <Toggle checked={st.showCategories} onChange={(v) => s.patchSettings({ showCategories: v })} label={t('set.categories')} />
        <Toggle checked={st.notifications} onChange={(v) => s.patchSettings({ notifications: v })} label={t('set.notifications')} />
        <SetRow label={t('set.remoteImages')}>
          <Select value={st.remoteImages} onChange={(v) => s.patchSettings({ remoteImages: v })} options={(['ask', 'always', 'never'] as const).map((v) => ({ value: v, label: t(`set.remote.${v}`) }))} />
        </SetRow>
        <SetRow label={t('set.undo')}>
          <Select value={String(st.undoSendSeconds)} onChange={(v) => s.patchSettings({ undoSendSeconds: Number(v) })} options={['0', '5', '10', '20', '30'].map((v) => ({ value: v, label: t('set.seconds', { n: v }) }))} />
        </SetRow>
        <SetRow label={t('set.syncEvery')}>
          <Select value={String(st.syncIntervalMinutes)} onChange={(v) => s.patchSettings({ syncIntervalMinutes: Number(v) })} options={['1', '2', '5', '10', '15', '30', '60'].map((v) => ({ value: v, label: t('set.minutes', { n: v }) }))} />
        </SetRow>
        {s.accounts.length > 0 && (
          <SetRow label={t('set.defaultAccount')}>
            <Select value={st.defaultAccountId ?? s.accounts[0].id} onChange={(v) => s.patchSettings({ defaultAccountId: v })} options={s.accounts.map((a) => ({ value: a.id, label: a.email }))} />
          </SetRow>
        )}
      </div>
    </Card>
  );
}
