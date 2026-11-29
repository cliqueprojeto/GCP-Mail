import { useState } from 'react';
import { NeuroIcon } from '../../ui/NeuroIcon';
import { ArrowLeft, ArrowRight, Bot, Check, Layers, Megaphone, Palette, Rows3, BrainCircuit, Users } from 'lucide-react';
import '../../i18n/onboarding';
import '../../i18n/accounts';
import { useT, type Lang } from '../../i18n';
import { useApp } from '../../store/app';
import type { ProviderPreset } from '../../lib/types';
import { Button, Segmented, Toggle } from '../../ui';
import { Logo } from '../../shell/Logo';
import { ThemePicker } from '../settings/ThemePicker';
import { AccountForm, ProviderGrid } from './AccountForm';
import { ProviderIcon } from '../../ui/ProviderIcon';
import './onboarding.css';

const STEPS = ['welcome', 'look', 'org', 'accounts'] as const;
type Step = typeof STEPS[number];

export function Onboarding() {
  const t = useT();
  const s = useApp();
  const [step, setStep] = useState<Step>('welcome');
  const [picked, setPicked] = useState<{ p: ProviderPreset; email?: string } | null>(null);
  const idx = STEPS.indexOf(step);
  const finish = () => s.patchSettings({ onboarded: true });
  const next = () => (idx < STEPS.length - 1 ? setStep(STEPS[idx + 1]) : finish());
  const prev = () => idx > 0 && setStep(STEPS[idx - 1]);
  const icons = [<BrainCircuit size={16} />, <Palette size={16} />, <Rows3 size={16} />, <Users size={16} />];

  return (
    <div className="ob">
      <div className="ob-card">
        <header className="ob-head">
          <div className="ob-brand"><Logo size={34} /><strong>GCP-Mail</strong></div>
          <nav className="ob-steps" aria-label="Etapas">
            {STEPS.map((st, i) => (
              <button key={st} className={`ob-step ${i === idx ? 'is-current' : ''} ${i < idx ? 'is-done' : ''}`} onClick={() => setStep(st)}>
                <span className="ob-step-dot">{i < idx ? <Check size={13} /> : icons[i]}</span>
                <span className="ob-step-label">{t(`ob.step.${st}`)}</span>
              </button>
            ))}
          </nav>
        </header>

        <div className="ob-body">
          {step === 'welcome' && (
            <div className="ob-welcome">
              <Logo size={96} />
              <h1>{t('ob.welcome.title')}</h1>
              <p className="muted">{t('ob.welcome.text')}</p>
              <ul className="ob-features">
                <li><span><Layers size={18} /></span>{t('ob.f.accounts')}</li>
                <li><span><NeuroIcon size={18} /></span>{t('ob.f.neuro')}</li>
                <li><span><Bot size={18} /></span>{t('ob.f.ai')}</li>
                <li><span><Megaphone size={18} /></span>{t('ob.f.marketing')}</li>
              </ul>
              <div className="ob-lang">
                <span className="field-label">{t('ob.language')}</span>
                <Segmented value={s.lang} onChange={(l: Lang) => s.setLang(l)} options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} />
              </div>
            </div>
          )}
          {step === 'look' && (
            <div>
              <h2 className="ob-title">{t('theme.title')}</h2>
              <p className="muted ob-sub">{t('theme.subtitle')}</p>
              <ThemePicker compact />
            </div>
          )}
          {step === 'org' && (
            <div className="ob-org">
              <h2 className="ob-title">{t('ob.org.title')}</h2>
              <Toggle checked={s.settings.groupThreads} onChange={(v) => s.patchSettings({ groupThreads: v })} label={t('ob.org.threads')} description={t('ob.org.threadsDesc')} />
              <Toggle checked={s.settings.showCategories} onChange={(v) => s.patchSettings({ showCategories: v })} label={t('ob.org.categories')} description={t('ob.org.categoriesDesc')} />
              <Toggle checked={s.settings.notifications} onChange={(v) => s.patchSettings({ notifications: v })} label={t('ob.org.notifications')} />
              <div className="toggle-row">
                <span className="toggle-label">{t('ob.org.density')}</span>
                <Segmented value={s.settings.density} onChange={(v) => s.patchSettings({ density: v })} options={[{ value: 'comfortable', label: t('ob.org.comfortable') }, { value: 'compact', label: t('ob.org.compact') }]} />
              </div>
            </div>
          )}
          {step === 'accounts' && (
            picked
              ? <AccountForm key={picked.p.id + (picked.email ?? '')} preset={picked.p} initialEmail={picked.email} onBack={() => setPicked(null)} onDone={finish} />
              : (
                <div>
                  <h2 className="ob-title">{t('acc.chooseTitle')}</h2>
                  <p className="muted ob-sub">{t('acc.chooseSubtitle')}</p>
                  {!!s.accounts.length && (
                    <div className="ob-connected">
                      <Check size={16} /> {t('ob.connectedCount', { n: s.accounts.length })}
                      {s.accounts.map((a) => <span key={a.id} className="chip"><ProviderIcon id={a.provider} size={14} /> {a.email}</span>)}
                    </div>
                  )}
                  <ProviderGrid onPick={(p, email) => setPicked({ p, email })} />
                </div>
              )
          )}
        </div>

        {!(step === 'accounts' && picked) && (
          <footer className="ob-foot">
            <Button variant="ghost" onClick={finish}>{t('ob.skip')}</Button>
            <div className="row">
              {idx > 0 && <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={prev}>{t('common.back')}</Button>}
              <Button variant="primary" iconRight={idx < STEPS.length - 1 ? <ArrowRight size={16} /> : <Check size={16} />} onClick={next}>
                {idx < STEPS.length - 1 ? t('common.continue') : t('ob.finish')}
              </Button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
