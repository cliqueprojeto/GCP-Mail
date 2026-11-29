import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Globe, Pin, PinOff, RotateCw, SquareArrowOutUpRight, X } from 'lucide-react';
import '../../i18n/webapps';
import { useT } from '../../i18n';
import { isTauri } from '../../lib/api';
import { appById, openInBrowser, openWebApp, useWebApps } from './store';
import { WebAppIcon } from './WebAppIcon';

const MIN = 320;
const MAX = 1100;

async function invoke(cmd: string, args: Record<string, unknown>) {
  const core = await import('@tauri-apps/api/core');
  return core.invoke(cmd, args);
}

/**
 * Painel integrado (estilo Opera) ao lado da barra de WebApps. No app nativo, o site é uma webview
 * filha posicionada exatamente sobre a área do painel; no navegador, um iframe (quando o site permite).
 */
export function WebAppPanel() {
  const t = useT();
  const { cfg, panel, setPanel, save } = useWebApps();
  const app = panel ? appById(cfg, panel) : undefined;
  const side = cfg.dockSide;
  const [width, setWidth] = useState(() => (panel && cfg.panelWidths?.[panel]) || 460);
  const body = useRef<HTMLDivElement>(null);
  const opened = useRef<Set<string>>(new Set());
  const [covered, setCovered] = useState(false);

  useEffect(() => { if (panel) setWidth(cfg.panelWidths?.[panel] || 460); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [panel]);

  // Esconde todos os painéis nativos quando fechar
  useEffect(() => {
    if (!isTauri) return;
    if (!panel) void invoke('webapp_panel_hide_all', {}).catch(() => {});
  }, [panel]);

  // Webviews nativas ficam por cima da interface: esconde enquanto houver modal/menu aberto
  useEffect(() => {
    if (!isTauri) return;
    const check = () => setCovered(!!document.querySelector('.modal-backdrop, .menu-floating, .ctx-menu, [role="dialog"]:not(.wa-panel)'));
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    check();
    return () => mo.disconnect();
  }, []);

  // Mantém a webview nativa sincronizada com o retângulo do corpo do painel
  useLayoutEffect(() => {
    if (!isTauri || !app || !body.current) return;
    const el = body.current;
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const args = { id: app.id, url: app.url, x: r.left, y: r.top, w: r.width, h: r.height };
        if (covered) { void invoke('webapp_panel_action', { id: app.id, action: 'hide' }).catch(() => {}); return; }
        if (!opened.current.has(app.id)) { opened.current.add(app.id); void invoke('webapp_panel_open', args).catch(() => { opened.current.delete(app.id); void openWebApp(app); setPanel(null); }); }
        else void invoke('webapp_panel_open', args).catch(() => {});
      });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener('resize', sync);
    return () => { ro.disconnect(); window.removeEventListener('resize', sync); cancelAnimationFrame(frame); };
  }, [app, covered, setPanel]);

  if (!app) return null;

  const pinned = cfg.pinned.includes(app.id);
  const act = (action: string) => { if (isTauri) void invoke('webapp_panel_action', { id: app.id, action }).catch(() => {}); };
  const close = () => { act('hide'); setPanel(null); };

  const startResize = (e: React.PointerEvent) => {
    const startX = e.clientX;
    const startW = width;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    document.body.classList.add('is-resizing');
    let w = startW;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      w = Math.round(Math.max(MIN, Math.min(MAX, side === 'right' ? startW - dx : startW + dx)));
      setWidth(w);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing');
      void save({ panelWidths: { ...(cfg.panelWidths ?? {}), [app.id]: w } });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  return (
    <section className={`wa-panel wa-panel-${side}`} style={{ width }} role="dialog" aria-label={app.name}>
      <div className={`wa-panel-grip wa-panel-grip-${side}`} onPointerDown={startResize} onDoubleClick={() => { setWidth(460); void save({ panelWidths: { ...(cfg.panelWidths ?? {}), [app.id]: 460 } }); }} title={t('wa.panelResize')} role="separator" aria-orientation="vertical" />
      <header className="wa-panel-head">
        <WebAppIcon app={app} size={24} />
        <strong className="grow ellipsis">{app.name}</strong>
        {isTauri && <button className="wa-panel-btn" onClick={() => act('back')} title={t('wa.back')} aria-label={t('wa.back')}><ArrowLeft size={16} /></button>}
        {isTauri && <button className="wa-panel-btn" onClick={() => act('forward')} title={t('wa.forward')} aria-label={t('wa.forward')}><ArrowRight size={16} /></button>}
        <button className="wa-panel-btn" onClick={() => { if (isTauri) act('reload'); else { const f = body.current?.querySelector('iframe'); if (f) f.src = app.url; } }} title={t('wa.reload')} aria-label={t('wa.reload')}><RotateCw size={16} /></button>
        <button className="wa-panel-btn" onClick={() => { close(); void openWebApp(app); }} title={t('wa.openWindow')} aria-label={t('wa.openWindow')}><SquareArrowOutUpRight size={16} /></button>
        <button className="wa-panel-btn" onClick={() => void save({ pinned: pinned ? cfg.pinned.filter((x) => x !== app.id) : [...cfg.pinned, app.id] })} title={pinned ? t('wa.unpin') : t('wa.pin')} aria-label={pinned ? t('wa.unpin') : t('wa.pin')}>{pinned ? <PinOff size={16} /> : <Pin size={16} />}</button>
        <button className="wa-panel-btn" onClick={close} title={t('common.close')} aria-label={t('common.close')}><X size={17} /></button>
      </header>
      <div className="wa-panel-body" ref={body}>
        {!isTauri && (
          <>
            <iframe key={app.id} src={app.url} title={app.name} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerPolicy="no-referrer" />
            <div className="wa-panel-fallback">
              <Globe size={20} />
              <span>{t('wa.iframeNote')}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => openInBrowser(app)}><ExternalLink size={14} /><span>{t('wa.openBrowser')}</span></button>
            </div>
          </>
        )}
        {isTauri && covered && <div className="wa-panel-covered"><WebAppIcon app={app} size={48} /></div>}
      </div>
    </section>
  );
}
