import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow, ArrowDown, ArrowUp, Check, ExternalLink, Globe, ImageUp, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, ShieldCheck, Trash2, X, GripVertical,
} from 'lucide-react';
import '../../i18n/webapps';
import { useReorder } from '../../ui/useReorder';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { Button, IconButton, Input, Menu, Modal, Segmented, Toggle, type MenuItem } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { useContextMenu, type ContextItem } from '../../ui/ContextMenu';
import { CATEGORIES, CATALOG, domainOf, type WebApp } from './catalog';
import { activateWebApp, allApps, appById, openInBrowser, openWebApp, useWebApps } from './store';
import { WebAppIcon } from './WebAppIcon';
import './webapps.css';

export { openWebApp } from './store';
export { WebAppsDock } from './WebAppsDock';

const COLORS = ['#5e3feb', '#2563eb', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed', '#475569'];

export function useWebAppActions() {
  const t = useT();
  const { cfg, save } = useWebApps();
  const toast = useApp((s) => s.toast);
  const open = (a: WebApp) => void activateWebApp(a).catch((e) => toast(t('wa.openError', { e: String(e instanceof Error ? e.message : e) }), 'error'));
  const togglePin = (a: WebApp) => void save({ pinned: cfg.pinned.includes(a.id) ? cfg.pinned.filter((x) => x !== a.id) : [...cfg.pinned, a.id], enabled: cfg.enabled.includes(a.id) ? cfg.enabled : [...cfg.enabled, a.id] });
  const toggleEnabled = (a: WebApp) => {
    const on = cfg.enabled.includes(a.id);
    void save({ enabled: on ? cfg.enabled.filter((x) => x !== a.id) : [...cfg.enabled, a.id], pinned: on ? cfg.pinned.filter((x) => x !== a.id) : cfg.pinned });
  };
  const movePin = (a: WebApp, d: number) => {
    const list = [...cfg.pinned];
    const i = list.indexOf(a.id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    void save({ pinned: list });
  };
  const remove = (a: WebApp) => void save({ custom: cfg.custom.filter((x) => x.id !== a.id), enabled: cfg.enabled.filter((x) => x !== a.id), pinned: cfg.pinned.filter((x) => x !== a.id) });
  const items = (a: WebApp, onEdit?: (a: WebApp) => void): ContextItem[] => {
    const pinned = cfg.pinned.includes(a.id);
    const idx = cfg.pinned.indexOf(a.id);
    return [
      { label: t('wa.open'), icon: <AppWindow size={15} />, shortcut: 'Enter', onClick: () => open(a) },
      { label: t('wa.openWindow'), icon: <AppWindow size={15} />, onClick: () => void openWebApp(a) },
      { label: t('wa.openBrowser'), icon: <ExternalLink size={15} />, onClick: () => openInBrowser(a) },
      { divider: true },
      { label: pinned ? t('wa.unpin') : t('wa.pin'), icon: pinned ? <PinOff size={15} /> : <Pin size={15} />, onClick: () => togglePin(a) },
      ...(pinned ? [
        { label: t('wa.moveUp'), icon: <ArrowUp size={15} />, disabled: idx <= 0, onClick: () => movePin(a, -1) },
        { label: t('wa.moveDown'), icon: <ArrowDown size={15} />, disabled: idx >= cfg.pinned.length - 1, onClick: () => movePin(a, 1) },
      ] : []),
      ...(a.custom && onEdit ? [{ label: t('wa.edit'), icon: <Pencil size={15} />, onClick: () => onEdit(a) }] : []),
      { divider: true },
      a.custom
        ? { label: t('wa.remove'), icon: <Trash2 size={15} />, danger: true, onClick: () => remove(a) }
        : { label: t('wa.disable'), icon: <X size={15} />, danger: true, onClick: () => toggleEnabled(a) },
    ];
  };
  return { open, togglePin, toggleEnabled, movePin, remove, items };
}

export default function WebAppsView() {
  const t = useT();
  const { cfg, loaded, load, save } = useWebApps();
  const actions = useWebAppActions();
  const ctx = useContextMenu();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<WebApp | null>(null);
  useEffect(() => { void load(); }, [load]);

  const ro = useReorder(cfg.pinned, (pinned) => void save({ pinned }), 'grid');
  const mine = useMemo(() => {
    const enabled = allApps(cfg).filter((a) => cfg.enabled.includes(a.id) || a.custom);
    const order = (a: WebApp) => { const i = ro.order.indexOf(a.id); return i < 0 ? 1000 + enabled.indexOf(a) : i; };
    return enabled.sort((a, b) => order(a) - order(b));
  }, [cfg, ro.order]);
  const ql = q.trim().toLowerCase();
  const catalog = useMemo(() => allApps(cfg).filter((a) => !ql || a.name.toLowerCase().includes(ql) || domainOf(a.url).includes(ql) || t(`wa.cat.${a.category}`).toLowerCase().includes(ql)), [cfg, ql, t]);

  if (!loaded) return null;

  const card = (a: WebApp) => {
    const pinned = cfg.pinned.includes(a.id);
    return (
      <div key={a.id} {...ro.itemProps(a.id)} className={`wa-card ${pinned ? 'is-sortable' : ''} ${ro.dragging === a.id ? 'is-dragging' : ''}`} role="button" tabIndex={0} style={{ ['--wa' as string]: a.color }}
        onClick={() => actions.open(a)} onKeyDown={(e) => { if (e.key === 'Enter') actions.open(a); }}
        onContextMenu={(e) => ctx.open(e, actions.items(a, setEdit))}>
        <WebAppIcon app={a} size={44} />
        <span className="wa-card-name ellipsis">{a.name}</span>
        <span className="wa-card-domain ellipsis">{domainOf(a.url)}</span>
        {pinned && <span className="wa-pin" title={t('wa.pinned')}><Pin size={12} /></span>}
        <Menu align="right" width={250} trigger={(o) => (
          <button className="wa-more" aria-label={t('wa.manage')} onClick={(e) => { e.stopPropagation(); o(); }}><MoreHorizontal size={16} /></button>
        )} items={actions.items(a, setEdit).map((it): MenuItem => (it.divider ? { divider: true, label: '' } : { label: it.label ?? '', icon: it.icon, danger: it.danger, onClick: it.disabled ? undefined : it.onClick, hint: it.shortcut }))} />
      </div>
    );
  };

  return (
    <div className="wa">
      <header className="wa-head">
        <span className="wa-head-icon"><AppWindow size={22} /></span>
        <div className="grow">
          <h1>{t('wa.title')}</h1>
          <p className="muted">{t('wa.subtitle')}</p>
        </div>
        <Button variant="primary" className="wa-btn-new" icon={<Plus size={16} />} onClick={() => setEdit({ id: '', name: '', url: 'https://', category: 'custom', color: COLORS[0], custom: true })}>{t('wa.add')}</Button>
      </header>

      <div className="wa-dock-cfg">
        <Toggle checked={cfg.showDock} onChange={(v) => void save({ showDock: v })} label={t('wa.dock')} description={t('wa.dockDesc')} />
        {cfg.showDock && (
          <div className="row">
            <span className="field-label">{t('wa.side')}</span>
            <Segmented size="sm" value={cfg.dockSide} onChange={(v) => void save({ dockSide: v })} options={[{ value: 'left', label: t('wa.left') }, { value: 'right', label: t('wa.right') }]} />
          </div>
        )}
        {cfg.showDock && (
          <div className="row">
            <span className="field-label">{t('wa.openMode')}</span>
            <Segmented size="sm" value={cfg.openMode ?? 'panel'} onChange={(v) => void save({ openMode: v })} options={[{ value: 'panel', label: t('wa.mode.panel') }, { value: 'window', label: t('wa.mode.window') }]} />
          </div>
        )}
        {cfg.showDock && (
          <div className="row" title={t('wa.idleHint')}>
            <span className="field-label">{t('wa.idle')}</span>
            <Segmented size="sm" value={String(cfg.idleUnloadMin ?? 20)} onChange={(v) => void save({ idleUnloadMin: Number(v) })}
              options={[{ value: '10', label: '10 min' }, { value: '20', label: '20 min' }, { value: '60', label: '1 h' }, { value: '0', label: t('wa.idleNever') }]} />
          </div>
        )}
      </div>

      <section className="wa-section">
        <div className="wa-mine-head">
          <h2 className="section-label">{t('wa.mine')}</h2>
          <span className="muted wa-reorder-hint"><GripVertical size={13} /> {t('wa.reorderHint')}</span>
        </div>
        {mine.length ? <div className="wa-grid">{mine.map(card)}</div> : <p className="muted">{t('wa.empty')}</p>}
      </section>

      <section className="wa-section">
        <div className="wa-catalog-head">
          <h2 className="section-label">{t('wa.catalog')}</h2>
          <Input icon={<Search size={16} />} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('wa.search')} className="wa-search"
            right={q ? <button className="icon-btn icon-btn-sm" aria-label={t('common.close')} onClick={() => setQ('')}><X size={14} /></button> : undefined} />
        </div>
        {!catalog.length && <p className="muted">{t('wa.noResults')}</p>}
        {CATEGORIES.map((c) => {
          const list = catalog.filter((a) => a.category === c.id);
          if (!list.length) return null;
          return (
            <div key={c.id} className="wa-cat">
              <h3><LIcon name={c.icon} size={15} /> {t(`wa.cat.${c.id}`)}</h3>
              <div className="wa-list">
                {list.map((a) => {
                  const on = cfg.enabled.includes(a.id) || !!a.custom;
                  return (
                    <div key={a.id} className={`wa-row ${on ? 'is-on' : ''}`} onContextMenu={(e) => ctx.open(e, actions.items(a, setEdit))}>
                      <WebAppIcon app={a} size={32} />
                      <span className="wa-row-text"><strong className="ellipsis">{a.name}</strong><small className="ellipsis">{domainOf(a.url)}</small></span>
                      <IconButton size="sm" label={t('wa.open')} icon={<ExternalLink size={15} />} onClick={() => actions.open(a)} />
                      {!a.custom && (
                        <button type="button" role="switch" aria-checked={on} aria-label={on ? t('wa.disable') : t('wa.enable')} className={`toggle ${on ? 'on' : ''}`} onClick={() => actions.toggleEnabled(a)}><span className="toggle-knob" /></button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      <p className="wa-note"><ShieldCheck size={15} /> {t('wa.note')}</p>
      {ctx.element}
      {edit && <EditDialog app={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditDialog({ app, onClose }: { app: WebApp; onClose: () => void }) {
  const t = useT();
  const { cfg, save } = useWebApps();
  const toast = useApp((s) => s.toast);
  const [a, setA] = useState<WebApp>(app);
  const file = useRef<HTMLInputElement>(null);
  const valid = /^https:\/\/[^\s/]+\.[^\s]+/.test(a.url);
  const submit = async () => {
    if (!a.name.trim() || !valid) return;
    const id = a.id || `custom-${Date.now().toString(36)}`;
    const doc: WebApp = { ...a, id, name: a.name.trim(), url: a.url.trim(), custom: true, category: 'custom' };
    const custom = cfg.custom.some((x) => x.id === id) ? cfg.custom.map((x) => (x.id === id ? doc : x)) : [...cfg.custom, doc];
    await save({ custom, enabled: cfg.enabled.includes(id) ? cfg.enabled : [...cfg.enabled, id], pinned: cfg.pinned.includes(id) ? cfg.pinned : [...cfg.pinned, id] });
    toast(t('wa.saved'), 'success');
    onClose();
  };
  const upload = (f?: File) => {
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      const s = Math.min(128 / img.width, 128 / img.height);
      g.drawImage(img, (128 - img.width * s) / 2, (128 - img.height * s) / 2, img.width * s, img.height * s);
      setA((x) => ({ ...x, icon: c.toDataURL('image/png') }));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  };
  return (
    <Modal open onClose={onClose} width={520} icon={<Globe size={20} />} title={app.id ? app.name : t('wa.add')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Check size={16} />} disabled={!a.name.trim() || !valid} onClick={() => void submit()}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <div className="wa-edit-preview">
          <WebAppIcon key={`${a.url}|${a.icon ?? ''}`} app={a} size={56} />
          <div className="col" style={{ gap: 6 }}>
            <span className="field-label">{t('wa.icon')}</span>
            <div className="row wrap">
              <Button size="sm" icon={<ImageUp size={15} />} onClick={() => file.current?.click()}>{t('wa.iconUpload')}</Button>
              {a.icon && <Button size="sm" variant="ghost" onClick={() => setA({ ...a, icon: undefined })}>{t('wa.iconAuto')}</Button>}
            </div>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </div>
        </div>
        <Input label={t('wa.name')} value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} autoFocus placeholder="Canva" />
        <Input label={t('wa.url')} value={a.url} onChange={(e) => setA({ ...a, url: e.target.value })} placeholder="https://www.canva.com" error={a.url.length > 8 && !valid ? t('wa.urlInvalid') : undefined} />
        <div className="field">
          <span className="field-label">{t('wa.color')}</span>
          <div className="icp-colors">
            {COLORS.map((c) => <button key={c} type="button" className={`icp-color ${c === a.color ? 'is-active' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setA({ ...a, color: c })} />)}
            <input type="color" value={a.color} onChange={(e) => setA({ ...a, color: e.target.value })} aria-label={t('wa.color')} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

export { CATALOG, appById };
