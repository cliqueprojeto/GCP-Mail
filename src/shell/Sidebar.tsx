import { useEffect, useRef, useState, type ReactNode, lazy, Suspense } from 'react';
import { usePopupDismiss } from '../ui';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  Archive, CalendarDays, ChevronDown, ChevronRight, Clock, Eye, EyeOff, ExternalLink, FileText, Heart, Inbox, Info, Layers, Megaphone,
  PanelLeftClose, PanelLeftOpen, PenSquare, Pencil, Plus, Send, Settings as SettingsIcon, ShieldAlert, Star, Trash2, Users,
  Folder as FolderIcon, LayoutGrid, ListChecks, ChevronsUpDown, Check, Paperclip, FolderOpen, RefreshCw,
} from 'lucide-react';
import { useApp, type Mailbox, type View } from '../store/app';
import { useT } from '../i18n';
import { api } from '../lib/api';
import { syncAccountNow } from '../lib/bootstrap';
import type { Folder, FolderRole, Space, Tag } from '../lib/types';
import { folderLabel, isSystemFolder } from '../views/mail/folderNames';
import { AccountCardHost, accountHoverProps, syncErrorTitle } from './AccountInfo';
import { ProviderIcon } from '../ui/ProviderIcon';
import { LIcon } from '../ui/LIcon';
import { NeuroIcon } from '../ui/NeuroIcon';
import { Logo } from './Logo';
import { SpaceDialog, TagDialog } from './dialogs';
import { useAccountLabel } from '../lib/accountLabel';
import { APP_VERSION } from '../lib/updates';
const AccountDialog = lazy(() => import('../views/onboarding/AccountDialog').then((m) => ({ default: m.AccountDialog })));

/** Paleta para pastas do servidor: cada pasta recebe uma cor estável (pelo nome). */
const FOLDER_COLORS = ['#e11d48', '#ea580c', '#d97706', '#16a34a', '#0d9488', '#0891b2', '#2563eb', '#7c3aed', '#c026d3', '#db2777', '#65a30d', '#4f46e5'];
function folderColor(key: string) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FOLDER_COLORS[h % FOLDER_COLORS.length];
}

function useCounts(scopeIds: string[] | undefined) {
  const tick = useApp((s) => s.refreshTick);
  const accounts = useApp((s) => s.accounts);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const key = scopeIds?.join(',') ?? 'all';
  const tagsKey = useApp((s) => s.tags.map((t) => t.id).join(','));
  useEffect(() => {
    let alive = true;
    (async () => {
      const next: Record<string, number> = {};
      const c = (q: Parameters<typeof api.count>[0]) => api.count({ accountIds: scopeIds, ...q }).catch(() => 0);
      // tudo em paralelo: a barra lateral mostra os números de uma vez
      const [inbox, snoozed, spam, starred, sent, archive, attachments, trash, drafts, sch, accN, tagN] = await Promise.all([
        c({ folderRole: 'inbox', unread: true }),
        c({ folderRole: 'all', snoozed: true }),
        c({ folderRole: 'spam', unread: true }),
        // totais (não só não lidos) para saber o que há dentro sem abrir
        c({ folderRole: 'all', starred: true }),
        c({ folderRole: 'sent' }),
        c({ folderRole: 'archive' }),
        c({ folderRole: 'all', hasAttachments: true }),
        c({ folderRole: 'trash' }),
        api.list<{ id: string; accountId?: string }>('drafts').catch(() => []),
        api.list<{ id: string; status: string; mail: { accountId: string } }>('scheduled').catch(() => []),
        Promise.all(accounts.map((a) => api.count({ accountIds: [a.id], folderRole: 'inbox', unread: true }).catch(() => 0))),
        Promise.all(useApp.getState().tags.map((tg) => c({ folderRole: 'all', tag: tg.id }))),
      ]);
      Object.assign(next, { inbox, snoozed, spam, starred, sent, archive, attachments, trash });
      next.drafts = scopeIds ? drafts.filter((d) => !d.accountId || scopeIds.includes(d.accountId)).length : drafts.length;
      next.scheduled = sch.filter((x) => (x.status === 'pending' || x.status === 'failed') && (!scopeIds || scopeIds.includes(x.mail.accountId))).length;
      accounts.forEach((a, k) => { next[`acc:${a.id}`] = accN[k]; });
      useApp.getState().tags.forEach((tg, k) => { next[`tag:${tg.id}`] = tagN[k]; });
      // Evita redesenhar (e piscar) quando nada mudou
      if (alive) setCounts((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, accounts, key, tagsKey]);
  return counts;
}

/**
 * Seletor global de contas: um botão com a conta atual (abre a lista completa com busca e contadores)
 * e uma fileira compacta de ícones para alternar com um clique. Isola Entrada, Enviados, Rascunhos, Adiados etc.
 */
function AccountSwitcher({ collapsed, counts, onAdd }: { collapsed: boolean; counts: Record<string, number>; onAdd: () => void }) {
  const t = useT();
  const s = useApp();
  const label = useAccountLabel();
  const active = s.settings.activeAccountId ?? null;
  const current = s.accounts.find((a) => a.id === active);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const btnRef = useRef<HTMLButtonElement>(null);
  const pick = (id: string | null) => {
    s.patchSettings({ activeAccountId: id, defaultAccountId: id ?? s.settings.defaultAccountId });
    s.setMailbox({ ...s.mailbox, scope: id ? 'account' : 'all', id: id ?? undefined, folder: undefined }, true);
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.acc-pop, .acc-current')) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('keydown', key); };
  }, [open]);
  usePopupDismiss(open, () => setOpen(false));
  const totalUnread = s.accounts.reduce((n, a) => n + (counts[`acc:${a.id}`] ?? 0), 0);
  const filtered = s.accounts.filter((a) => !q || label(a).toLowerCase().includes(q.toLowerCase()) || (a.name ?? '').toLowerCase().includes(q.toLowerCase()));
  const rect = btnRef.current?.getBoundingClientRect();

  if (collapsed) {
    return (
      <div className="acc-rail">
        <button className={`acc-rail-btn ${!active ? 'is-active' : ''}`} title={t('nav.unified')} onClick={() => pick(null)}><LayoutGrid size={16} /></button>
        {s.accounts.map((a) => (
          <button key={a.id} className={`acc-rail-btn ${active === a.id ? 'is-active' : ''}`} onClick={() => pick(a.id)} {...accountHoverProps(a.id)}>
            <ProviderIcon id={a.provider} size={20} />{!!counts[`acc:${a.id}`] && <i className="acc-dot" />}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="acc-switch2">
      <button ref={btnRef} className="acc-current" onClick={() => setOpen(!open)} aria-expanded={open} title={t('nav.switchAccount')}>
        <span className="acc-current-icon">{current ? <ProviderIcon id={current.provider} size={22} /> : <LayoutGrid size={17} />}</span>
        <span className="acc-current-text">
          <strong className="ellipsis">{current ? (current.name && !s.settings.hideAccountNames ? current.name : label(current).split('@')[0]) : t('nav.unified')}</strong>
          <small className="ellipsis">{current ? label(current) : t('nav.accountsCount', { n: s.accounts.length })}</small>
        </span>
        {!!(current ? counts[`acc:${current.id}`] : totalUnread) && <span className="sb-count">{current ? counts[`acc:${current.id}`] : totalUnread}</span>}
        <ChevronsUpDown size={15} className="acc-current-caret" />
      </button>
      {s.accounts.length > 1 && s.settings.showAccountStrip !== false && (
        <div className="acc-strip" role="tablist" aria-label={t('nav.accounts')}>
          <button role="tab" aria-selected={!active} className={`acc-strip-btn ${!active ? 'is-active' : ''}`} title={t('nav.unified')} onClick={() => pick(null)}><LayoutGrid size={15} /></button>
          {s.accounts.map((a, i) => (s.settings.stripHidden ?? []).includes(a.id) ? null : (
            <button key={a.id} role="tab" aria-selected={active === a.id} aria-label={`${label(a)}${i < 9 ? ` · Alt+${i + 1}` : ''}`} className={`acc-strip-btn ${active === a.id ? 'is-active' : ''}`} onClick={() => pick(a.id)} style={{ ['--acc' as string]: a.color ?? '#5e3feb' }} {...accountHoverProps(a.id)}>
              <ProviderIcon id={a.provider} size={18} />
              {!!counts[`acc:${a.id}`] && <i className="acc-dot" />}
            </button>
          ))}
        </div>
      )}
      {open && rect && createPortal(
        <div className="acc-pop" style={{ top: rect.bottom + 6, left: rect.left, width: Math.max(rect.width, 280) }}>
          {s.accounts.length > 4 && <input className="input acc-pop-search" autoFocus placeholder={t('nav.searchAccounts')} value={q} onChange={(e) => setQ(e.target.value)} />}
          <button className={`acc-pop-item ${!active ? 'is-active' : ''}`} onClick={() => pick(null)}>
            <span className="acc-pop-icon"><LayoutGrid size={16} /></span>
            <span className="grow"><strong>{t('nav.unified')}</strong><small>{t('nav.accountsCount', { n: s.accounts.length })}</small></span>
            {!!totalUnread && <span className="sb-count">{totalUnread}</span>}
            {!active && <Check size={15} />}
          </button>
          <div className="acc-pop-sep" />
          {filtered.map((a, i) => (
            <button key={a.id} className={`acc-pop-item ${active === a.id ? 'is-active' : ''}`} onClick={() => pick(a.id)} {...accountHoverProps(a.id)}>
              <span className="acc-pop-icon"><ProviderIcon id={a.provider} size={22} /></span>
              <span className="grow"><strong className="ellipsis">{a.name && !s.settings.hideAccountNames ? a.name : label(a).split('@')[0]}</strong><small className="ellipsis">{label(a)}</small></span>
              {!!counts[`acc:${a.id}`] && <span className="sb-count">{counts[`acc:${a.id}`]}</span>}
              {i < 9 && <kbd className="kbd">Alt+{i + 1}</kbd>}
              {active === a.id && <Check size={15} />}
            </button>
          ))}
          <div className="acc-pop-sep" />
          <button className="acc-pop-item" onClick={() => { setOpen(false); onAdd(); }}><span className="acc-pop-icon"><Plus size={16} /></span><span className="grow"><strong>{t('nav.addAccount')}</strong></span></button>
          <button className="acc-pop-item" onClick={() => s.patchSettings({ hideAccountNames: !s.settings.hideAccountNames })}><span className="acc-pop-icon">{s.settings.hideAccountNames ? <Eye size={16} /> : <EyeOff size={16} />}</span><span className="grow"><strong>{s.settings.hideAccountNames ? t('nav.showNames') : t('nav.hideNames')}</strong></span></button>
        </div>,
        document.body,
      )}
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
  // Pastas próprias do servidor (não as de sistema) como marcadores coloridos pela conta
  const [remote, setRemote] = useState<Record<string, Folder[]>>({});
  const scopeAccs = s.accounts.filter((a) => !active || a.id === active);
  useEffect(() => {
    let alive = true;
    void Promise.all(s.accounts.map(async (a) => [a.id, await api.folders(a.id).catch(() => [])] as const)).then((pairs) => { if (alive) setRemote(Object.fromEntries(pairs)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.accounts.length, s.refreshTick]);
  const hidden = new Set(s.settings.hiddenFolders ?? []);
  const remoteFolders = scopeAccs.flatMap((acc) => (remote[acc.id] ?? []).filter((f) => !hidden.has(`${acc.id}:${f.path}`) && f.role === 'other' && !isSystemFolder(f) && !/^\[(gmail|google mail)\]$/i.test(f.path) && !/^(notes|notas|outbox|caixa de saída|conversation history|histórico de conversa)$/i.test(f.name)).map((f) => ({ acc, f })));

  // Atalhos Alt+1..9 para alternar entre contas
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const n = Number(e.key);
      if (!n) return;
      const acc = useApp.getState().accounts[n - 1];
      if (!acc) return;
      e.preventDefault();
      useApp.getState().patchSettings({ activeAccountId: acc.id });
      useApp.getState().setMailbox({ ...useApp.getState().mailbox, scope: 'account', id: acc.id, folder: undefined }, true);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const scopeOf = (): Partial<Mailbox> => (active ? { scope: 'account', id: active } : { scope: 'all', id: undefined });
  const goMailbox = (m: Partial<Mailbox>) => { s.setMailbox({ category: m.role === 'inbox' && !m.special && !m.tag && !m.folder ? 'principal' : undefined, ...scopeOf(), ...m }, true); onNavigate(); };
  const goView = (v: View) => { s.go(v); onNavigate(); };
  const isBox = (role: FolderRole, special?: Mailbox['special']) => inMail && (mb.scope === 'all' || mb.scope === 'account') && mb.role === role && mb.special === special && !mb.tag && !mb.folder;

  const toggleAccount = async (id: string) => {
    const open = !openAcc[id];
    setOpenAcc({ ...openAcc, [id]: open });
    if (open && !folders[id]) setFolders({ ...folders, [id]: await api.folders(id).catch(() => []) });
  };

  const boxes: { role: FolderRole; special?: Mailbox['special']; label: string; icon: ReactNode; count?: number; total?: boolean }[] = [
    { role: 'inbox', label: t('nav.inbox'), icon: <Inbox size={18} />, count: counts.inbox },
    { role: 'flagged', special: 'starred', label: t('nav.starred'), icon: <Star size={18} />, count: counts.starred, total: true },
    { role: 'all', special: 'snoozed', label: t('nav.snoozed'), icon: <Clock size={18} />, count: counts.snoozed },
    { role: 'sent', special: 'scheduled', label: t('nav.scheduled'), icon: <CalendarClock size={18} />, count: counts.scheduled },
    { role: 'sent', label: t('nav.sent'), icon: <Send size={18} />, count: counts.sent, total: true },
    { role: 'drafts', label: t('nav.drafts'), icon: <FileText size={18} />, count: counts.drafts },
    { role: 'archive', label: t('nav.archive'), icon: <Archive size={18} />, count: counts.archive, total: true },
    { role: 'all', special: 'attachments', label: t('nav.attachments'), icon: <Paperclip size={18} />, count: counts.attachments, total: true },
    { role: 'spam', label: t('nav.spam'), icon: <ShieldAlert size={18} />, count: counts.spam },
    { role: 'trash', label: t('nav.trash'), icon: <Trash2 size={18} />, count: counts.trash, total: true },
  ];

  const tools: { view: View; label: string; icon: ReactNode }[] = [
    { view: 'neuro', label: t('nav.neuro'), icon: <NeuroIcon size={19} /> },
    { view: 'calendar', label: t('nav.calendar'), icon: <CalendarDays size={18} /> },
    { view: 'tasks' as View, label: t('nav.tasks'), icon: <ListChecks size={18} /> },
    { view: 'contacts', label: t('nav.contacts'), icon: <Users size={18} /> },
    { view: 'campaigns', label: t('nav.campaigns'), icon: <Megaphone size={18} /> },
    { view: 'templates', label: t('nav.templates'), icon: <Layers size={18} /> },
  ];

  const item = (key: string, isActive: boolean, icon: ReactNode, text: string, onClick: () => void, count?: number, extra?: ReactNode, className = '', total = false) => (
    <div key={key} className={`sb-item-wrap ${className}`}>
      <button className={`sb-item ${isActive ? 'is-active' : ''}`} onClick={onClick} title={collapsed ? text : undefined}>
        <span className="sb-icon">{icon}{collapsed && !!count && !total && <i className="sb-icon-dot" />}</span>
        {!collapsed && <span className="sb-label">{text}</span>}
        {!collapsed && !!count && <span className={`sb-count ${total ? 'muted-count' : ''}`} title={total ? t('nav.totalCount', { n: count }) : undefined}>{count > 9999 ? '9999+' : count}</span>}
      </button>
      {!collapsed && extra}
    </div>
  );

  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <AccountCardHost />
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
          {boxes.map((b) => item(b.label, isBox(b.role, b.special), b.icon, b.label, () => goMailbox({ role: b.role, special: b.special }), b.count, undefined, '', !!b.total))}
        </div>

        {/* Neuro Mails, Calendário, Tarefas, Contatos, Mail marketing e Modelos logo abaixo das caixas */}
        <div className="sb-divider" />
        <div className="sb-group">
          {tools.map((x) => item(x.view, s.view === x.view, x.icon, x.label, () => goView(x.view)))}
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
                <button className="sb-account-main" onClick={() => { s.patchSettings({ activeAccountId: a.id }); goMailbox({ scope: 'account', id: a.id, role: 'inbox' }); }} {...accountHoverProps(a.id)}>
                  <ProviderIcon id={a.provider} size={20} />
                  <span className="sb-label">{label(a)}</span>
                  {a.status === 'error' ? <span className="sb-dot-error" aria-label={syncErrorTitle(t, a.lastError)} /> : !!counts[`acc:${a.id}`] && <span className="sb-count">{counts[`acc:${a.id}`]}</span>}
                </button>
                <button
                  type="button"
                  className={`sb-acc-sync ${s.syncing[a.id] ? 'is-syncing' : ''}`}
                  aria-label={`${t('top.syncAccount')}: ${label(a)}`}
                  title={t('top.syncAccount')}
                  onClick={(e) => { e.stopPropagation(); void syncAccountNow(a.id); }}
                >
                  <RefreshCw size={13} className={s.syncing[a.id] ? 'spin' : ''} />
                </button>
              </div>
              {openAcc[a.id] && (
                <div className="sb-folders">
                  {(folders[a.id] ?? []).filter((f) => !hidden.has(`${a.id}:${f.path}`)).map((f) => (
                    <button key={f.path} className={`sb-item sb-folder ${inMail && mb.id === a.id && mb.folder === f.path ? 'is-active' : ''}`} onClick={() => goMailbox({ scope: 'account', id: a.id, role: f.role, folder: f.path })}>
                      <span className="sb-icon"><FolderIcon size={15} /></span>
                      <span className="sb-label">{folderLabel(f, s.lang)}</span>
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

            {remoteFolders.length > 0 && (
              <>
                <div className="sb-section"><span>{t('nav.serverFolders')}</span></div>
                {remoteFolders.map(({ acc, f }) => item(`${acc.id}:${f.path}`, inMail && mb.id === acc.id && mb.folder === f.path,
                  <span className="sb-folder-tag" style={{ ['--fc' as string]: folderColor(`${acc.id}:${f.path}`) }}><FolderOpen size={15} /></span>,
                  `${folderLabel({ ...f, name: f.path.replace(/^INBOX[./]/i, '').split(/[/.]/).join(' / ') }, s.lang)}${scopeAccs.length > 1 ? ` · ${label(acc).split('@')[0]}` : ''}`, () => goMailbox({ scope: 'account', id: acc.id, role: f.role, folder: f.path }), f.unread || undefined))}
              </>
            )}

            <div className="sb-section">
              <span>{t('nav.tags')}</span>
              <button className="sb-section-add" aria-label={t('nav.addTag')} title={t('nav.addTag')} onClick={() => setTagDialog(null)}><Plus size={14} /></button>
            </div>
            {s.tags.map((tag) => item(tag.id, inMail && mb.tag === tag.id, <span style={{ color: tag.color, display: 'grid' }}><LIcon name={tag.icon && tag.icon !== 'sparkles' ? tag.icon : 'tag'} size={17} /></span>, tag.name, () => goMailbox({ role: 'all', tag: tag.id }), counts[`tag:${tag.id}`],
              <button className="sb-edit" aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setTagDialog(tag)}><Pencil size={13} /></button>))}
          </>
        )}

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
      {accountDialog && <Suspense fallback={null}><AccountDialog onClose={() => setAccountDialog(false)} /></Suspense>}
    </aside>
  );
}
