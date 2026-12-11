import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  Bot, CloudDownload, Link2, DatabaseBackup, Filter, Inbox, KeyRound, Palette, PenLine, Settings2, ShieldCheck, Tags, Users, Keyboard,
} from 'lucide-react';
import '../../i18n/settings';
import '../../i18n/writing';
import { useT } from '../../i18n';
import { Card, Spinner } from '../../ui';
import { ThemePicker } from './ThemePicker';
import { GeneralSection } from './sections/General';
import { AccountsSection } from './sections/Accounts';
import { CategoriesSection, RulesSection, SidebarFoldersSection, TagsSection } from './sections/Organize';
import { AiSection } from './sections/Ai';
import { BackupSection, CloudSyncSection, DriveBackupSection, SecuritySection, UpdatesSection } from './sections/System';
import { ConnectionsSection } from './sections/Connections';
import './settings.css';

const DefaultFontSection = lazy(() => import('./sections/AppearanceFont').then((m) => ({ default: m.DefaultFontSection })));
const WritingSection = lazy(() => import('./sections/Writing').then((m) => ({ default: m.WritingSection })));
const SignaturesPanel = lazy(() => import('../compose/SignaturesPanel').then((m) => ({ default: m.SignaturesPanel })));

type Section = 'connections' | 'general' | 'appearance' | 'accounts' | 'signatures' | 'writing' | 'boxes' | 'rules' | 'tags' | 'ai' | 'backup' | 'security' | 'updates';

export default function SettingsView() {
  const t = useT();
  const [section, setSection] = useState<Section>(() => (sessionStorage.getItem('settings-section') as Section) || 'general');
  useEffect(() => { try { sessionStorage.setItem('settings-section', section); } catch { /* ignora */ } }, [section]);

  const nav: { id: Section; icon: ReactNode; label: string }[] = [
    { id: 'general', icon: <Settings2 size={18} />, label: t('set.general') },
    { id: 'appearance', icon: <Palette size={18} />, label: t('set.appearance') },
    { id: 'accounts', icon: <Users size={18} />, label: t('set.accounts') },
    { id: 'connections', icon: <Link2 size={18} />, label: t('set.connections') },
    { id: 'signatures', icon: <PenLine size={18} />, label: t('set.signatures') },
    { id: 'writing', icon: <Keyboard size={18} />, label: t('wr.nav') },
    { id: 'boxes', icon: <Inbox size={18} />, label: t('set.boxes') },
    { id: 'rules', icon: <Filter size={18} />, label: t('set.rules') },
    { id: 'tags', icon: <Tags size={18} />, label: t('set.tags') },
    { id: 'ai', icon: <Bot size={18} />, label: t('set.ai') },
    { id: 'backup', icon: <DatabaseBackup size={18} />, label: t('set.backup') },
    { id: 'security', icon: <KeyRound size={18} />, label: t('set.security') },
    { id: 'updates', icon: <CloudDownload size={18} />, label: t('set.updates') },
  ];
  const current = nav.find((n) => n.id === section)!;

  return (
    <div className="settings">
      <nav className="settings-nav">
        {nav.map((n) => (
          <button key={n.id} className={`settings-nav-item ${n.id === section ? 'is-active' : ''}`} onClick={() => setSection(n.id)}>
            {n.icon}<span>{n.label}</span>
          </button>
        ))}
      </nav>
      <div className="settings-body">
        {section === 'general' && <GeneralSection />}
        {section === 'appearance' && (
          <>
            <Card icon={<Palette size={20} />} title={t('theme.title')} subtitle={t('theme.subtitle')}><ThemePicker /></Card>
            <Suspense fallback={<Spinner />}><DefaultFontSection /></Suspense>
          </>
        )}
        {section === 'accounts' && <AccountsSection />}
        {section === 'connections' && <ConnectionsSection />}
        {section === 'signatures' && (
          <Suspense fallback={<Spinner />}><SignaturesPanel /></Suspense>
        )}
        {section === 'writing' && <Suspense fallback={<Spinner />}><WritingSection /></Suspense>}
        {section === 'boxes' && <><CategoriesSection /><SidebarFoldersSection /></>}
        {section === 'rules' && <RulesSection />}
        {section === 'tags' && <TagsSection />}
        {section === 'ai' && <AiSection />}
        {section === 'backup' && <><CloudSyncSection /><BackupSection /><DriveBackupSection /></>}
        {section === 'security' && <SecuritySection />}
        {section === 'updates' && <UpdatesSection />}
        <span className="sr-only">{current.label}</span>
      </div>
    </div>
  );
}

export { ShieldCheck };
