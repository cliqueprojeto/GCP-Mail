import { lazy, Suspense, useEffect, useState } from 'react';
import { useApp } from './store/app';
import { bootstrap, syncAll } from './lib/bootstrap';
import { useThemeApplier } from './theme/useTheme';
import { Sidebar } from './shell/Sidebar';
import { Topbar } from './shell/Topbar';
import { Toasts } from './shell/Toasts';
import { LockScreen } from './shell/LockScreen';
import { Spinner } from './ui';
import { MailView } from './views/mail/MailView';
import { Onboarding } from './views/onboarding/Onboarding';
import { checkForUpdates } from './lib/updates';
const TaskListPicker = lazy(() => import('./views/tasks/TaskListPicker').then((m) => ({ default: m.TaskListPicker })));

const NeuroView = lazy(() => import('./views/neuro/NeuroView'));
const CalendarView = lazy(() => import('./views/calendar/CalendarView'));
const ContactsView = lazy(() => import('./views/contacts/ContactsView'));
const CampaignsView = lazy(() => import('./views/campaigns/CampaignsView'));
const TemplatesView = lazy(() => import('./views/templates/TemplatesView'));
const SettingsView = lazy(() => import('./views/settings/SettingsView'));
const SupportView = lazy(() => import('./views/support/SupportView'));
const AboutView = lazy(() => import('./views/support/AboutView'));
const Composer = lazy(() => import('./views/compose/Composer'));
const AssistantPanel = lazy(() => import('./shell/AssistantPanel'));
const WebAppsView = lazy(() => import('./views/webapps/WebAppsView'));
const WebAppsDock = lazy(() => import('./views/webapps/WebAppsView').then((m) => ({ default: m.WebAppsDock })));
const TasksView = lazy(() => import('./views/tasks/TasksView'));
const EventEditorHost = lazy(() => import('./views/calendar/EventEditor').then((m) => ({ default: m.EventEditorHost })));

export default function App() {
  useThemeApplier();
  const ready = useApp((s) => s.ready);
  const view = useApp((s) => s.view);
  const locked = useApp((s) => s.locked);
  const onboarded = useApp((s) => s.settings.onboarded);
  const composer = useApp((s) => s.composer);
  const aiPanel = useApp((s) => s.settings.aiPanel);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { void bootstrap().then(() => { void checkForUpdates(false); }); }, []);

  // Atalhos globais
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useApp.getState();
      const typing = (e.target as HTMLElement)?.closest('input, textarea, [contenteditable="true"]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); st.openComposer({ mode: 'new' }); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); st.go('mail'); setTimeout(() => document.getElementById('global-search')?.focus(), 30); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') { e.preventDefault(); void syncAll(); }
      else if (!typing && e.key === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) { st.openComposer({ mode: 'new' }); }
      else if (!typing && e.key === '/' ) { e.preventDefault(); document.getElementById('global-search')?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Sincronização periódica no modo navegador/demonstração é desnecessária; no app o núcleo agenda sozinho.
  if (!ready) return <div className="boot"><Spinner size={28} /></div>;
  if (locked) return <LockScreen />;
  if (!onboarded) return <><Onboarding /><Toasts /></>;

  return (
    <div className={`shell ${drawer ? 'drawer-open' : ''}`}>
      <Suspense fallback={null}><WebAppsDock onManage={() => useApp.getState().go('webapps')} /></Suspense>
      <Sidebar onNavigate={() => setDrawer(false)} />
      <div className="drawer-scrim" onClick={() => setDrawer(false)} />
      <main className="main">
        <Topbar onMenu={() => setDrawer(true)} />
        <div className="view">
          <Suspense fallback={<div className="boot"><Spinner /></div>}>
            {view === 'mail' && <MailView />}
            {view === 'neuro' && <NeuroView />}
            {view === 'calendar' && <CalendarView />}
            {view === 'contacts' && <ContactsView />}
            {view === 'campaigns' && <CampaignsView />}
            {view === 'templates' && <TemplatesView />}
            {view === 'webapps' && <WebAppsView />}
            {view === 'tasks' && <TasksView />}
            {view === 'settings' && <SettingsView />}
            {view === 'support' && <SupportView />}
            {view === 'about' && <AboutView />}
          </Suspense>
        </div>
      </main>
      {aiPanel && <Suspense fallback={null}><AssistantPanel /></Suspense>}
      {composer && <Suspense fallback={null}><Composer /></Suspense>}
      <Suspense fallback={null}><EventEditorHost /></Suspense>
      <Suspense fallback={null}><TaskListPicker /></Suspense>
      <Toasts />
    </div>
  );
}
