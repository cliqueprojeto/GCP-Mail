import { useEffect, useRef } from 'react';
import { LayoutGrid } from 'lucide-react';
import '../../i18n/webapps';
import { useT } from '../../i18n';
import { useContextMenu } from '../../ui/ContextMenu';
import { appById, closeAllWebApps, closeWebApp, collapseWebApp, useWebApps } from './store';
import { WebAppIcon } from './WebAppIcon';
import { WebAppPanel } from './WebAppPanel';
import { useReorder } from '../../ui/useReorder';
import './webapps.css';

/**
 * Barra fina com WebApps fixados (estilo Opera). Renderiza nada quando desativada nas preferências.
 * `side` define a borda; `onManage` abre a tela de WebApps.
 */
export function WebAppsDock({ onManage }: { onManage?: () => void }) {
  const t = useT();
  const { cfg, loaded, load, panel, running } = useWebApps();
  const ctx = useContextMenu();
  useEffect(() => { void load(); }, [load]);
  // Ctrl+Shift+E: recolhe o painel aberto ou reabre o último usado
  const last = useRef<string | null>(null);
  useEffect(() => { if (panel) last.current = panel; }, [panel]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'e')) return;
      e.preventDefault();
      const st = useWebApps.getState();
      if (st.panel) collapseWebApp();
      else if (last.current) st.setPanel(last.current);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  // Ações compartilhadas com a tela de WebApps (import tardio evita ciclo)
  const ro = useReorder(cfg.pinned, (pinned) => void useWebApps.getState().save({ pinned }), 'dock');
  if (!loaded) return null;
  if (!cfg.showDock) return <WebAppPanel />;
  const apps = ro.order.map((id) => appById(cfg, id)).filter((a): a is NonNullable<typeof a> => !!a);
  return (
    <>
    <nav className={`wa-dock wa-dock-${cfg.dockSide}`} aria-label={t('wa.title')}>
      {apps.map((a) => (
        <button key={a.id} {...ro.itemProps(a.id)} className={`wa-dock-btn ${ro.dragging === a.id ? 'is-dragging' : ''} ${panel === a.id ? 'is-active' : ''} ${panel !== a.id && running.includes(a.id) ? 'is-running' : ''}`} title={panel !== a.id && running.includes(a.id) ? `${a.name} · ${t('wa.running')}` : a.name} aria-label={a.name} aria-pressed={panel === a.id}
          onClick={() => void import('./store').then((m) => m.activateWebApp(a))}
          onAuxClick={(e) => { if (e.button === 1 && running.includes(a.id)) { e.preventDefault(); closeWebApp(a.id); } }}
          onContextMenu={(e) => ctx.open(e, dockItems(a))}>
          <WebAppIcon app={a} size={30} />
        </button>
      ))}
      <span className="grow" />
      {onManage && <button className="wa-dock-btn wa-dock-manage" title={t('wa.manage')} aria-label={t('wa.manage')} onClick={onManage}><LayoutGrid size={18} /></button>}
      {ctx.element}
    </nav>
    <WebAppPanel />
    </>
  );

  function dockItems(a: NonNullable<ReturnType<typeof appById>>) {
    const pinned = cfg.pinned;
    const i = pinned.indexOf(a.id);
    const save = useWebApps.getState().save;
    const move = (d: number) => { const l = [...pinned]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; void save({ pinned: l }); };
    const isOpen = panel === a.id;
    const isRunning = running.includes(a.id);
    return [
      isOpen
        ? { label: t('wa.collapse'), onClick: () => collapseWebApp() }
        : { label: isRunning ? t('wa.expand') : t('wa.openPanel'), onClick: () => useWebApps.getState().setPanel(a.id) },
      ...(isRunning ? [{ label: t('wa.unload'), onClick: () => closeWebApp(a.id) }] : []),
      ...(running.length > 1 || (running.length === 1 && !isRunning) ? [{ label: t('wa.closeAll'), danger: true, onClick: () => closeAllWebApps() }] : []),
      { divider: true },
      { label: t('wa.openWindow'), onClick: () => void import('./store').then((m) => m.openWebApp(a)) },
      { label: t('wa.openBrowser'), onClick: () => void import('./store').then((m) => m.openInBrowser(a)) },
      { divider: true },
      { label: t('wa.moveUp'), disabled: i <= 0, onClick: () => move(-1) },
      { label: t('wa.moveDown'), disabled: i >= pinned.length - 1, onClick: () => move(1) },
      { label: t('wa.unpin'), danger: true, onClick: () => void save({ pinned: pinned.filter((x) => x !== a.id) }) },
      ...(onManage ? [{ divider: true }, { label: t('wa.manage'), onClick: onManage }] : []),
    ];
  }
}
