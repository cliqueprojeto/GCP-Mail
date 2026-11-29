import { useEffect, useState, type ReactNode } from 'react';
import {
  Archive, CalendarDays, ChevronDown, ChevronRight, Clock, Eye, EyeOff, ExternalLink, FileText, Heart, Inbox, Info, Layers, Megaphone,
  PanelLeftClose, PanelLeftOpen, PenSquare, Pencil, Plus, Send, Settings as SettingsIcon, ShieldAlert, Star, Trash2, Users,
  Folder as FolderIcon, LayoutGrid, AppWindow, ListChecks,
} from 'lucide-react';
import { useApp, type Mailbox, type View } from '../store/app';
import { useT } from '../i18n';
import { api } from '../lib/api';
import type { Folder, FolderRole, Space, Tag } from '../lib/types';
import { ProviderIcon } from '../ui/ProviderIcon';
import { LIcon } from '../ui/LIcon';
import { NeuroIcon } from '../ui/NeuroIcon';
import { Logo } from './Logo';
import { SpaceDialog, TagDialog } from './dialogs';
import { AccountDialog } from '../views/onboarding/AccountDialog';
import { useAccountLabel } from '../lib/accountLabel';
import { APP_VERSION } from '../lib/updates';

function useCounts(scopeIds: string[] | undefined) {
  const tick = useApp((s) => s.refreshTick);
  const accounts = useApp((s) => s.accounts);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const key = scopeIds?.join(',') ?? 'all';
  useEffect(() => {
    let alive = true;
    (async () => {
      const next: Record<string, number> = {};
      next.inbox = await api.count({ accountIds: scopeIds, folderRole: 'inbox', unread: true }).catch(() => 0);
      next.snoozed = await api.count({ accountIds: scopeIds, folderRole: 'all', snoozed: true }).catch(() => 0);
      const drafts = await api.list<{ id: string; accountId?: string }>('drafts').catch(() => []);
      next.drafts = scopeIds ? drafts.filter((d) => !d.accountId || scopeIds.includes(d.accountId)).length : drafts.length;
      next.spam = await api.count({ accountIds: scopeIds, folderRole: 'spam', unread: true }).catch(() => 0);
      for (const a of accounts) next[`acc:${a.id}`] = await api.count({ accountIds: [a.id], folderRole: 'inbox', unread: true }).catch(() => 0);
      if (alive) setCounts(next);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, accounts, key]);
  return counts;
}

/** Seletor global de contas: isola caixa de entrada, enviados, rascunhos, adiados etc. na conta escolhida. */
function AccountSwitcher({ collapsed, counts, onAdd }: { collapsed: boolean; counts: Record<string, number>; onAdd: () => void }) {
  const t = useT();
  const s = useApp();
  const label = useAccountLabel();
  const active = s.settings.activeAccountId ?? null;
  const pick = (id: string | null) => {
    s.patchSettings({ activeAccountId: id, defaultAccountId: id ?? s.settings.defaultAccountId });
    const mb = s.mailbox;
    s.setMailbox({ ...mb, scope: id ? 'account' : 'all', id: id ?? undefined, folder: undefined }, true);
  };
  return (
    <div className={`acc-switch ${collapsed ? 'is-collapsed' : ''}`} role="tablist" aria-label={t('nav.accounts')}>
      <button role="tab" aria-selected={!active} className={`acc-chip ${!active ? 'is-active' : ''}`} onClick={() => pick(null)} title={t('nav.unified')}>
        <span className="acc-chip-icon all"><LayoutGrid size={15} /></span>
        {!collapsed && <span className="acc-chip-label">{t('nav.unifiedShort')}</span>}
      </button>
      {s.accounts.map((a) => (
        <button key={a.id} role="tab" aria-selected={active === a.id} className={`acc-chip ${active === a.id ? 'is-active' : ''}`} onClick={() => pick(a.id)} title={label(a)}>
          <span className="acc-chip-icon" style={{ ['--acc' as string]: a.color ?? '#5e3feb' }}>
            <ProviderIcon id={a.provider} size={18} />
            {!!counts[`acc:${a.id}`] && <i className="acc-chip-dot" />}
          </span>
          {!collapsed && <span className="acc-chip-label">{label(a).split('@')[0]}</span>}
        </button>
      ))}
      <button className="acc-chip acc-chip-add" onClick={onAdd} title={t('nav.addAccount')} aria-label={t('nav.addAccount')}><span className="acc-chip-icon all"><Plus size={15} /></span></button>
    </div>
  );
}

export function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const t = useT();
  const s = useApp();
  const label = useAccountLabel();
  const [wide, setWide] = useState(() => window.innerWidth > 900);
  useEffect(() => { const on = () => setWide(window.innerWidth > 900); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  const collapsed = s.settings.sidebarCollapsed && wide;
  const active = s.settings.activeAccountId ?? null;
  const scopeIds = active ? [active] : undefined;
  const counts = useCounts(scopeIds);
  const [openAcc, setOpenAcc] = useState<Record<string, boolean>>({});
  const [folders, setFolders] = useState<Record<string, Folder[]>>({});
  const [tagDialog, setTagDialog] = useState<Tag | null | undefined>(undefined);
  const [spaceDialog, setSpaceDialog] = useState<Space | null | undefined>(undefined);
  const [accountDialog, setAccountDialog] = useState(false);
  const mb = s.mailbox;
  const inMail = s.view === 'mail';

  const scopeOf = (): Partial<Mailbox> => (active ? { scope: 'account', id: active } : { scope: 'all', id: undefined });
  const goMailbox = (m: Partial<Mailbox>) => { s.setMailbox({ category: m.role === 'inbox' && !m.special && !m.tag && !m.folder ? 'principal' : undefined, ...scopeOf(), ...m }, true); onNavigate(); };
  const goView = (v: View) => { s.go(v); onNavigate(); };
  const isBox = (role: FolderRole, special?: Mailbox['special']) => inMail && (mb.scope === 'all' || mb.scope === 'account') && mb.role === role && mb.special === special && !mb.tag && !mb.folder;

  const toggleAccount = async (id: string) => {
    const open = !openAcc[id];
    setOpenAcc({ ...openAcc, [id]: open });
    if (open && !folders[id]) setFolders({ ...folders, [id]: await api.folders(id).catch(() => []) });
  };

  const boxes: { role: FolderRole; special?: Mailbox['special']; label: string; icon: ReactNode; count?: number }[] = [
    { role: 'inbox', label: t('nav.inbox'), icon: <Inbox size={18} />, count: counts.inbox },
    { role: 'flagged', special: 'starred', label: t('nav.starred'), icon: <Star size={18} /> },
    { role: 'all', special: 'snoozed', label: t('nav.snoozed'), icon: <Clock size={18} />, count: counts.snoozed },
    { role: 'sent', label: t('nav.sent'), icon: <Send size={18} /> },
    { role: 'drafts', label: t('nav.drafts'), icon: <FileText size={18} />, count: counts.drafts },
    { role: 'archive', label: t('nav.archive'), icon: <Archive size={18} /> },
    { role: 'spam', label: t('nav.spam'), icon: <ShieldAlert size={18} />, count: counts.spam },
    { role: 'trash', label: t('nav.trash'), icon: <Trash2 size={18} /> },
  ];

  const tools: { view: View; label: string; icon: ReactNode }[] = [
    { view: 'neuro', label: t('nav.neuro'), icon: <NeuroIcon size={19} /> },
    { view: 'calendar', label: t('nav.calendar'), icon: <CalendarDays size={18} /> },
    { view: 'tasks' as View, label: t('nav.tasks'), icon: <ListChecks size={18} /> },
    { view: 'contacts', label: t('nav.contacts'), icon: <Users size={18} /> },
    { view: 'campaigns', label: t('nav.campaigns'), icon: <Megaphone size={18} /> },
    { view: 'templates', label: t('nav.templates'), icon: <Layers size={18} /> },
    { view: 'webapps' as View, label: t('nav.webapps'), icon: <AppWindow size={18} /> },
  ];

  const item = (key: string, isActive: boolean, icon: ReactNode, text: string, onClick: () => void, count?: number, extra?: ReactNode, className = '') => (
    <div key={key} className={`sb-item-wrap ${className}`}>
      <button className={`sb-item ${isActive ? 'is-active' : ''}`} onClick={onClick} title={collapsed ? text : undefined}>
        <span className="sb-icon">{icon}{collapsed && !!count && <i className="sb-icon-dot" />}</span>
        {!collapsed && <span className="sb-label">{text}</span>}
        {!collapsed && !!count && <span className="sb-count">{count}</span>}
      </button>
      {!collapsed && extra}
    </div>
  );

  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="sb-brand">
        <Logo size={collapsed ? 34 : 38} />
        {!collapsed && (
          <div className="sb-brand-text">
            <strong>GCP-Mail</strong>
            <span>{t('app.tagline')}</span>
          </div>
        )}
        <button className="icon-btn icon-btn-sm sb-collapse" aria-label={collapsed ? t('nav.expand') : t('nav.collapse')} title={collapsed ? t('nav.expand') : t('nav.collapse')} onClick={() => s.patchSettings({ sidebarCollapsed: !collapsed })}>
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
        <button className="icon-btn icon-btn-sm sb-close" aria-label={t('common.close')} onClick={onNavigate}><PanelLeftClose size={16} /></button>
      </div>

      {s.accounts.length > 0 && <AccountSwitcher collapsed={collapsed} counts={counts} onAdd={() => setAccountDialog(true)} />}

      <button className="btn btn-primary btn-md btn-block sb-compose" title={collapsed ? t('nav.compose') : undefined} onClick={() => { s.openComposer({ mode: 'new', accountId: active ?? undefined }); onNavigate(); }}>
        <PenSquare size={17} />{!collapsed && <><span>{t('nav.compose')}</span><kbd className="sb-kbd">C</kbd></>}
      </button>

      <nav className="sb-scroll">
        <div className="sb-group">
          {boxes.map((b) => item(b.label, isBox(b.role, b.special), b.icon, b.label, () => goMailbox({ role: b.role, special: b.special }), b.count))}
        </div>

        {!collapsed && (
          <div className="sb-section">
            <span>{t('nav.accounts')}</span>
            <span className="row" style={{ gap: 2 }}>
              <button className="sb-section-add" aria-label={s.settings.hideAccountNames ? t('nav.showNames') : t('nav.hideNames')} title={s.settings.hideAccountNames ? t('nav.showNames') : t('nav.hideNames')} onClick={() => s.patchSettings({ hideAccountNames: !s.settings.hideAccountNames })}>
                {s.settings.hideAccountNames ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button className="sb-section-add" aria-label={t('nav.addAccount')} title={t('nav.addAccount')} onClick={() => setAccountDialog(true)}><Plus size={14} /></button>
            </span>
          </div>
        )}
        {collapsed && <div className="sb-divider" />}
        {s.accounts.map((a) => {
          const isActive = inMail && mb.scope === 'account' && mb.id === a.id && !mb.folder && mb.role === 'inbox';
          if (collapsed) return item(a.id, isActive, <ProviderIcon id={a.provider} size={20} />, label(a), () => { s.patchSettings({ activeAccountId: a.id }); goMailbox({ scope: 'account', id: a.id, role: 'inbox' }); }, counts[`acc:${a.id}`]);
          return (
            <div key={a.id}>
              <div className={`sb-item sb-account ${isActive ? 'is-active' : ''}`}>
                <button className="sb-caret" aria-label={t('nav.folders')} onClick={() => void toggleAccount(a.id)}>{openAcc[a.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
                <button className="sb-account-main" onClick={() => { s.patchSettings({ activeAccountId: a.id }); goMailbox({ scope: 'account', id: a.id, role: 'inbox' }); }} title={label(a)}>
                  <ProviderIcon id={a.provider} size={20} />
                  <span className="sb-label">{label(a)}</span>
                  {s.syncing[a.id] ? <span className="sb-sync" /> : a.status === 'error' ? <span className="sb-dot-error" title={a.lastError} /> : !!counts[`acc:${a.id}`] && <span className="sb-count">{counts[`acc:${a.id}`]}</span>}
                </button>
              </div>
              {openAcc[a.id] && (
                <div className="sb-folders">
                  {(folders[a.id] ?? []).map((f) => (
                    <button key={f.path} className={`sb-item sb-folder ${inMail && mb.id === a.id && mb.folder === f.path ? 'is-active' : ''}`} onClick={() => goMailbox({ scope: 'account', id: a.id, role: f.role, folder: f.path })}>
                      <span className="sb-icon"><FolderIcon size={15} /></span>
                      <span className="sb-label">{f.name}</span>
                      {!!f.unread && <span className="sb-count">{f.unread}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {!collapsed && (
          <>
            <div className="sb-section">
              <span>{t('nav.spaces')}</span>
              <button className="sb-section-add" aria-label={t('nav.addSpace')} title={t('nav.addSpace')} onClick={() => setSpaceDialog(null)}><Plus size={14} /></button>
            </div>
            {s.spaces.map((sp) => item(sp.id, inMail && mb.scope === 'space' && mb.id === sp.id, <span style={{ color: sp.color, display: 'grid' }}><LIcon name={sp.icon} size={18} /></span>, sp.name, () => goMailbox({ scope: 'space', id: sp.id, role: 'inbox' }), undefined,
              <button className="sb-edit" aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setSpaceDialog(sp)}><Pencil size={13} /></button>))}

            <div className="sb-section">
              <span>{t('nav.tags')}</span>
              <button className="sb-section-add" aria-label={t('nav.addTag')} title={t('nav.addTag')} onClick={() => setTagDialog(null)}><Plus size={14} /></button>
            </div>
            {s.tags.map((tag) => item(tag.id, inMail && mb.tag === tag.id, <span style={{ color: tag.color, display: 'grid' }}><LIcon name={tag.icon ?? 'tag'} size={17} /></span>, tag.name, () => goMailbox({ role: 'all', tag: tag.id }), undefined,
              <button className="sb-edit" aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setTagDialog(tag)}><Pencil size={13} /></button>))}
          </>
        )}

        <div className="sb-divider" />
        {tools.map((x) => item(x.view, s.view === x.view, x.icon, x.label, () => goView(x.view)))}
        <div className="sb-divider" />
        {item('settings', s.view === 'settings', <SettingsIcon size={18} />, t('nav.settings'), () => goView('settings'))}
        {item('support', s.view === 'support', <Heart size={18} />, t('nav.support'), () => goView('support'), undefined, undefined, 'sb-support')}
        {item('about', s.view === 'about', <Info size={18} />, t('nav.about'), () => goView('about'))}
      </nav>

      {!collapsed && (
        <div className="sb-foot">
          <span className="sb-version">{t('app.version', { v: APP_VERSION })}</span>
          <a className="sb-credit" href="https://gestaoculturalpro.com.br" target="_blank" rel="noreferrer" onClick={(e) => { e.preventDefault(); void api.openUrl('https://gestaoculturalpro.com.br'); }}>
            <span>{t('app.developedBy')} <strong>Bruno Albertini</strong></span>
            <strong className="sb-credit-org">Gestão Cultural Pro <ExternalLink size={12} /></strong>
          </a>
        </div>
      )}

      {tagDialog !== undefined && <TagDialog tag={tagDialog} onClose={() => setTagDialog(undefined)} />}
      {spaceDialog !== undefined && <SpaceDialog space={spaceDialog} onClose={() => setSpaceDialog(undefined)} />}
      {accountDialog && <AccountDialog onClose={() => setAccountDialog(false)} />}
    </aside>
  );
}
