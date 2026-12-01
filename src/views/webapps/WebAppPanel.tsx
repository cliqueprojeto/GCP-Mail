import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ChevronsLeft, ChevronsRight, Copy, Maximize2, Minimize2, ExternalLink, Globe, MoreVertical, PanelRightOpen, Pin, PinOff, RotateCw, SquareArrowOutUpRight, X,
} from 'lucide-react';
import '../../i18n/webapps';
import { useT } from '../../i18n';
import { isTauri } from '../../lib/api';
import { useApp } from '../../store/app';
import { Menu } from '../../ui';
import { appById, closeWebApp, collapseWebApp, openInBrowser, openWebApp, useWebApps } from './store';
import { WebAppIcon } from './WebAppIcon';

const MIN = 320;
/** Espaço que a área do e-mail sempre mantém ao lado do painel. */
const MIN_MAIN = 260;
const DEFAULT_W = 520;

async function invoke(cmd: string, args: Record<string, unknown>) {
  const core = await import('@tauri-apps/api/core');
  return core.invoke(cmd, args);
}

/** Largura máxima que cabe sem cobrir a barra de ícones nem espremer o e-mail. */
function fullWidth() {
  const dock = (document.querySelector('.wa-dock') as HTMLElement | null)?.offsetWidth ?? 0;
  const sidebar = document.querySelector('.sidebar') as HTMLElement | null;
  const sb = sidebar && getComputedStyle(sidebar).position !== 'fixed' ? sidebar.offsetWidth : 0;
  return Math.max(MIN, window.innerWidth - dock - sb);
}
function maxWidth() {
  return Math.max(MIN, fullWidth() - MIN_MAIN);
}

/** Pontos de encaixe: compacto, padrão, metade da área útil e máximo. */
function snapPoints() {
  const max = maxWidth();
  const dock = (document.querySelector('.wa-dock') as HTMLElement | null)?.offsetWidth ?? 0;
  const half = Math.round((window.innerWidth - dock) / 2);
  return { compact: Math.min(380, max), standard: Math.min(DEFAULT_W, max), half: Math.min(Math.max(MIN, half), max), max };
}

const hostOf = (u?: string) => { try { return new URL(u ?? '').host.replace(/^www\./, ''); } catch { return ''; } };

interface Progress { progress: number; loading: boolean; canBack: boolean; canForward: boolean; url?: string }

/**
 * Painel integrado (estilo Opera) encaixado ao lado da barra de WebApps. Só um painel fica expandido;
 * os demais seguem carregados em segundo plano até serem fechados. No app nativo o site é uma webview
 * posicionada exatamente sobre o corpo do painel; no navegador, um iframe (quando o site permite).
 */
export function WebAppPanel() {
  const t = useT();
  const { cfg, panel, setPanel, save } = useWebApps();
  const app = panel ? appById(cfg, panel) : undefined;
  const side = cfg.dockSide;
  const [width, setWidth] = useState(() => (panel && cfg.panelWidths?.[panel]) || DEFAULT_W);
  const [limit, setLimit] = useState(() => maxWidth());
  const [drag, setDrag] = useState<number | null>(null);
  const [prog, setProg] = useState<Record<string, Progress>>({});
  const body = useRef<HTMLDivElement>(null);
  const opened = useRef<Set<string>>(new Set());
  const [covered, setCovered] = useState(false);

  useEffect(() => { if (panel) setWidth(cfg.panelWidths?.[panel] || DEFAULT_W); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [panel]);

  // Limite responsivo: recalcula com a janela e com a barra lateral (recolhida/expandida)
  useEffect(() => {
    const on = () => setLimit(maxWidth());
    on();
    window.addEventListener('resize', on);
    const sb = document.querySelector('.sidebar');
    const ro = sb ? new ResizeObserver(on) : null;
    if (sb) ro!.observe(sb);
    return () => { window.removeEventListener('resize', on); ro?.disconnect(); };
  }, [panel]);
  const full = !!panel && (cfg.panelFull ?? []).includes(panel);
  const [fullW, setFullW] = useState(() => fullWidth());
  useEffect(() => { const on = () => setFullW(fullWidth()); on(); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, [panel, limit]);
  const shownWidth = full ? fullW : Math.max(MIN, Math.min(drag ?? width, limit));
  // Tela cheia: a área do e-mail some e o WebApp ocupa todo o espaço ao lado da barra
  useEffect(() => {
    document.body.classList.toggle('wa-is-full', full);
    return () => document.body.classList.remove('wa-is-full');
  }, [full]);

  // Progresso de carregamento vindo do núcleo
  useEffect(() => {
    if (!isTauri) return;
    let off: (() => void) | undefined;
    void import('@tauri-apps/api/event').then(({ listen }) => listen<Progress & { id: string }>('webapp-progress', (e) => {
      setProg((p) => ({ ...p, [e.payload.id]: e.payload }));
    })).then((u) => { off = u; });
    return () => off?.();
  }, []);

  useEffect(() => {
    if (!isTauri) return;
    if (!panel) void invoke('webapp_panel_hide_all', {}).catch(() => {});
  }, [panel]);

  // Webviews nativas ficam por cima da interface: esconde enquanto houver modal/menu aberto
  useEffect(() => {
    if (!isTauri || !panel) return;
    // Só esconde quando algo realmente fica por cima do painel (o editor ao lado não esconde o WhatsApp)
    const check = () => {
      if (document.querySelector('.modal-backdrop, .ctx-menu')) { setCovered(true); return; }
      const panel = document.querySelector('.wa-panel-body')?.getBoundingClientRect();
      if (!panel) { setCovered(false); return; }
      const over = [...document.querySelectorAll('.menu-floating, [role="dialog"]:not(.wa-panel)')].some((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > panel.left + 2 && r.left < panel.right - 2 && r.bottom > panel.top + 2 && r.top < panel.bottom - 2;
      });
      setCovered(over);
    };
    let raf = 0;
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(check); };
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    window.addEventListener('resize', schedule);
    check();
    return () => { mo.disconnect(); cancelAnimationFrame(raf); window.removeEventListener('resize', schedule); };
  }, [panel]);

  // Mantém a webview nativa sincronizada com o retângulo do corpo do painel
  useLayoutEffect(() => {
    if (!isTauri || !app || !body.current) return;
    const el = body.current;
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (useWebApps.getState().panel !== app.id) return;
        const r = el.getBoundingClientRect();
        const args = { id: app.id, url: app.url, x: r.left, y: r.top, w: r.width, h: r.height };
        if (covered) { void invoke('webapp_panel_action', { id: app.id, action: 'hide' }).catch(() => {}); return; }
        if (!opened.current.has(app.id)) {
          opened.current.add(app.id);
          void invoke('webapp_panel_open', args).catch(() => {
            opened.current.delete(app.id);
            if (useWebApps.getState().panel !== app.id) return;
            void openWebApp(app);
            setPanel(null);
          });
        }
        else void invoke('webapp_panel_open', args).catch(() => {});
      });
    };
    sync();
    // reposiciona depois que layout/animações assentarem (encaixe exato)
    const settle = window.setTimeout(sync, 260);
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    window.addEventListener('resize', sync);
    return () => { ro.disconnect(); window.clearTimeout(settle); window.removeEventListener('resize', sync); cancelAnimationFrame(frame); };
  }, [app, covered, setPanel]);

  if (!app) return null;

  const p = prog[app.id];
  const pinned = cfg.pinned.includes(app.id);
  const act = (action: string) => { if (isTauri) void invoke('webapp_panel_action', { id: app.id, action }).catch(() => {}); };
  const close = () => { opened.current.delete(app.id); closeWebApp(app.id); };
  const setFull = (on: boolean) => void save({ panelFull: on ? [...(cfg.panelFull ?? []).filter((x) => x !== app.id), app.id] : (cfg.panelFull ?? []).filter((x) => x !== app.id) });
  const setSize = (w: number) => { const v = Math.round(Math.max(MIN, Math.min(maxWidth(), w))); setWidth(v); void save({ panelWidths: { ...(cfg.panelWidths ?? {}), [app.id]: v }, panelFull: (cfg.panelFull ?? []).filter((x) => x !== app.id) }); };
  const sp = snapPoints();
  const sizes: [string, number][] = [[t('wa.size.compact'), sp.compact], [t('wa.size.standard'), sp.standard], [t('wa.size.half'), sp.half], [t('wa.size.max'), sp.max]];

  const startResize = (e: React.PointerEvent) => {
    const startX = e.clientX;
    if (full) setFull(false);
    const startW = Math.min(shownWidth, maxWidth());
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    document.body.classList.add('is-resizing');
    const pts = Object.values(snapPoints());
    let w = startW;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      w = Math.round(Math.max(MIN, Math.min(maxWidth(), side === 'right' ? startW - dx : startW + dx)));
      // encaixe magnético nos tamanhos padrão
      const near = pts.find((x) => Math.abs(x - w) <= 14);
      if (near) w = near;
      setDrag(w);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing');
      setDrag(null);
      setSize(w);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  return (
    <section className={`wa-panel wa-panel-${side}`} style={{ width: shownWidth }} role="dialog" aria-label={app.name}>
      <div className={`wa-panel-grip wa-panel-grip-${side}`} onPointerDown={startResize}
        onDoubleClick={() => (full ? setFull(false) : setSize(shownWidth >= sp.max - 4 ? sp.standard : sp.max))} title={t('wa.panelResize')} role="separator" aria-orientation="vertical" />
      {drag !== null && <div className="wa-panel-size">{drag}px</div>}
      <header className="wa-panel-head">
        <WebAppIcon app={app} size={24} />
        <div className="wa-panel-title grow">
          <strong className="ellipsis">{app.name}</strong>
          <small className="ellipsis">{hostOf(p?.url) || hostOf(app.url)}</small>
        </div>
        <div className="wa-panel-group">
          {isTauri && <button className="wa-panel-btn" disabled={p ? !p.canBack : false} onClick={() => act('back')} title={t('wa.back')} aria-label={t('wa.back')}><ArrowLeft size={16} /></button>}
          {isTauri && <button className="wa-panel-btn" disabled={p ? !p.canForward : true} onClick={() => act('forward')} title={t('wa.forward')} aria-label={t('wa.forward')}><ArrowRight size={16} /></button>}
          <button className={`wa-panel-btn ${p?.loading ? 'is-spinning' : ''}`} onClick={() => { if (isTauri) act('reload'); else { const f = body.current?.querySelector('iframe'); if (f) f.src = app.url; } }} title={t('wa.reload')} aria-label={t('wa.reload')}><RotateCw size={15} /></button>
        </div>
        <span className="wa-panel-sep" />
        <Menu align="right" width={230} trigger={(o) => <button className="wa-panel-btn" onClick={o} title={t('wa.size')} aria-label={t('wa.size')}><PanelRightOpen size={16} /></button>}
          items={[
            ...sizes.map(([label, w]) => ({ label, hint: `${w}px`, checked: !full && Math.abs(shownWidth - w) <= 2, onClick: () => setSize(w) })),
            { divider: true, label: '' },
            { label: t('wa.size.full'), checked: full, onClick: () => setFull(!full) },
          ]} />
        <Menu align="right" width={240} trigger={(o) => <button className="wa-panel-btn" onClick={o} title={t('mail.more')} aria-label={t('mail.more')}><MoreVertical size={16} /></button>}
          items={[
            { label: pinned ? t('wa.unpin') : t('wa.pin'), icon: pinned ? <PinOff size={15} /> : <Pin size={15} />, onClick: () => void save({ pinned: pinned ? cfg.pinned.filter((x) => x !== app.id) : [...cfg.pinned, app.id] }) },
            { label: t('wa.openWindow'), icon: <SquareArrowOutUpRight size={15} />, onClick: () => { close(); void openWebApp(app); } },
            { label: t('wa.openBrowser'), icon: <ExternalLink size={15} />, onClick: () => openInBrowser({ ...app, url: p?.url ?? app.url }) },
            { label: t('wa.copyLink'), icon: <Copy size={15} />, onClick: () => { void navigator.clipboard.writeText(p?.url ?? app.url); useApp.getState().toast(t('wa.linkCopied'), 'success'); } },
          ]} />
        <button className={`wa-panel-btn ${full ? 'is-on' : ''}`} onClick={() => setFull(!full)} title={full ? t('wa.size.exitFull') : t('wa.size.full')} aria-label={t('wa.size.full')}>{full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
        <button className="wa-panel-btn" onClick={collapseWebApp} title={`${t('wa.collapse')} · Ctrl+Shift+E`} aria-label={t('wa.collapse')}>{side === 'right' ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}</button>
        <button className="wa-panel-btn wa-panel-close" onClick={close} title={t('wa.unload')} aria-label={t('wa.unload')}><X size={17} /></button>
        {p?.loading && <span className="wa-panel-progress" style={{ width: `${Math.max(8, Math.round(p.progress * 100))}%` }} />}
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
        {isTauri && (covered || drag !== null) && <div className="wa-panel-covered"><WebAppIcon app={app} size={48} /></div>}
      </div>
    </section>
  );
}
