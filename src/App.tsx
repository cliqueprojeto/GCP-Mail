import { lazy, Suspense, useEffect, useState } from 'react';
import { startNavHistory } from './lib/navHistory';
import { startEdgeSwipe } from './lib/edgeSwipe';
import { useApp } from './store/app';
import { bootstrap, syncAll } from './lib/bootstrap';
import { useThemeApplier } from './theme/useTheme';
import { Sidebar } from './shell/Sidebar';
import { Topbar } from './shell/Topbar';
import { Toasts } from './shell/Toasts';
import { LockScreen } from './shell/LockScreen';
import { Spinner } from './ui';
import { MailView } from './views/mail/MailView';
import { checkForUpdates } from './lib/updates';
import { api } from './lib/api';
const Onboarding = lazy(() => import('./views/onboarding/Onboarding').then((m) => ({ default: m.Onboarding })));
const ScheduledBox = lazy(() => import('./views/mail/ScheduledBox'));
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
  const mailbox = useApp((s) => s.mailbox);
  const locked = useApp((s) => s.locked);
  const onboarded = useApp((s) => s.settings.onboarded);
  const composer = useApp((s) => s.composer);
  const aiPanel = useApp((s) => s.settings.aiPanel);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { void bootstrap().then(() => { void checkForUpdates(false); }); }, []);
  // voltar/avançar: histórico do app (gesto/botão do Android, mouse) e gestos nas bordas no celular
  useEffect(() => { startNavHistory(); startEdgeSwipe(); }, []);

  // Arquivos soltos de fora (gerenciador de arquivos): nunca deixa o WebKit abrir o arquivo na janela.
  // O núcleo nativo intercepta o soltar e chama __gcpExternalDrop com os caminhos.
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer && [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'text/uri-list')) e.preventDefault(); };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    const w = window as unknown as { __gcpExternalDrop?: (paths: string[], x: number, y: number) => void; __gcpComposerFiles?: (f: File[]) => void; __gcpPendingFiles?: File[] };
    w.__gcpExternalDrop = (paths) => void (async () => {
      const files: File[] = [];
      for (const p of paths) {
        try {
          const f = await api.readDroppedFile(p);
          const bin = atob(f.data);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          files.push(new File([bytes], f.name, { type: f.mime }));
        } catch (e) { useApp.getState().toast(String(e instanceof Error ? e.message : e), 'error'); }
      }
      if (!files.length) return;
      if (w.__gcpComposerFiles) w.__gcpComposerFiles(files);
      else { w.__gcpPendingFiles = files; useApp.getState().openComposer({ mode: 'new' }); }
    })();
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); w.__gcpExternalDrop = undefined; };
  }, []);

  // Depois que a caixa de entrada aparece, baixa o editor e o modelo de escrita nos momentos livres:
  // o primeiro "Escrever" abre na hora, já com as sugestões prontas.
  useEffect(() => {
    if (!ready || !onboarded) return;
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const go = () => {
      void import('./views/compose/Composer').catch(() => {});
      void import('./lib/writing/store').then((m) => m.useWriting.getState().load()).catch(() => {});
    };
    const id = setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(go, { timeout: 4000 }) : go()), 2500);
    return () => clearTimeout(id);
  }, [ready, onboarded]);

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
  if (!onboarded) return <><Suspense fallback={<div className="boot"><Spinner size={28} /></div>}><Onboarding /></Suspense><Toasts /></>;

  return (
    <div className={`shell ${drawer ? 'drawer-open' : ''}`}>
      <Suspense fallback={null}><WebAppsDock onManage={() => useApp.getState().go('webapps')} /></Suspense>
      <Sidebar onNavigate={() => setDrawer(false)} />
      <div className="drawer-scrim" onClick={() => setDrawer(false)} />
      <main className="main">
        <Topbar onMenu={() => setDrawer(true)} />
        <div className="view">
          <Suspense fallback={<div className="boot"><Spinner /></div>}>
            {view === 'mail' && (mailbox.special === 'scheduled' ? <ScheduledBox /> : <MailView />)}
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
