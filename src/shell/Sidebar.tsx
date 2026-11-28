import { useEffect, useState, type ReactNode } from "react";
import {
  Archive, CalendarDays, ChevronDown, ChevronRight, Clock, ExternalLink, FileText, Heart, Inbox, Info, Layers, Mails, Megaphone,
  Network, PanelLeftClose, PenSquare, Plus, Send, Settings as SettingsIcon, ShieldAlert, Star, Trash2, Users, Folder as FolderIcon,
} from 'lucide-react';
import { useApp, type Mailbox, type View } from '../store/app';
import { useT } from '../i18n';
import { api } from '../lib/api';
import type { Folder, FolderRole, Space, Tag } from '../lib/types';
import { ProviderIcon } from '../ui/ProviderIcon';
import { LIcon } from '../ui/LIcon';
import { Logo } from './Logo';
import { SpaceDialog, TagDialog } from './dialogs';
import { AccountDialog } from '../views/onboarding/AccountDialog';

const APP_VERSION = '1.0.0';

function useCounts() {
  const tick = useApp((s) => s.refreshTick);
  const accounts = useApp((s) => s.accounts);
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    let alive = true;
    (async () => {
      const next: Record<string, number> = {};
      next.inbox = await api.count({ folderRole: 'inbox', unread: true }).catch(() => 0);
      next.snoozed = await api.count({ folderRole: 'all', snoozed: true }).catch(() => 0);
      next.drafts = (await api.list('drafts').catch(() => [])).length;
      for (const a of accounts) next[`acc:${a.id}`] = await api.count({ accountIds: [a.id], folderRole: 'inbox', unread: true }).catch(() => 0);
      if (alive) setCounts(next);
    })();
    return () => { alive = false; };
  }, [tick, accounts]);
  return counts;
}

export function Sidebar({ onNavigate }: { onNavigate: () => void }) {
  const t = useT();
  const s = useApp();
  const counts = useCounts();
  const [openAcc, setOpenAcc] = useState<Record<string, boolean>>({});
  const [folders, setFolders] = useState<Record<string, Folder[]>>({});
  const [tagDialog, setTagDialog] = useState<Tag | null | undefined>(undefined);
  const [spaceDialog, setSpaceDialog] = useState<Space | null | undefined>(undefined);
  const [accountDialog, setAccountDialog] = useState(false);
  const mb = s.mailbox;
  const inMail = s.view === 'mail';

  const goMailbox = (m: Partial<Mailbox>) => { s.setMailbox({ category: m.role === 'inbox' && !m.special && !m.tag && !m.folder ? 'principal' : undefined, ...m }, true); onNavigate(); };
  const goView = (v: View) => { s.go(v); onNavigate(); };
  const isBox = (role: FolderRole, special?: Mailbox['special']) => inMail && mb.scope === 'all' && mb.role === role && mb.special === special && !mb.tag && !mb.folder;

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
    { role: 'spam', label: t('nav.spam'), icon: <ShieldAlert size={18} /> },
    { role: 'trash', label: t('nav.trash'), icon: <Trash2 size={18} /> },
  ];

  const tools: { view: View; label: string; icon: ReactNode }[] = [
    { view: 'neuro', label: t('nav.neuro'), icon: <Network size={18} /> },
    { view: 'calendar', label: t('nav.calendar'), icon: <CalendarDays size={18} /> },
    { view: 'contacts', label: t('nav.contacts'), icon: <Users size={18} /> },
    { view: 'campaigns', label: t('nav.campaigns'), icon: <Megaphone size={18} /> },
    { view: 'templates', label: t('nav.templates'), icon: <Layers size={18} /> },
  ];

  return (
    <aside className="sidebar">
      <div className="sb-brand">
        <Logo size={38} />
        <div className="sb-brand-text">
          <strong>GCP-Mail</strong>
          <span>{t('app.tagline')}</span>
        </div>
        <button className="icon-btn icon-btn-sm sb-close" aria-label={t('nav.collapse')} onClick={onNavigate}><PanelLeftClose size={16} /></button>
      </div>

      <button className="btn btn-primary btn-md btn-block sb-compose" onClick={() => { s.openComposer({ mode: 'new' }); onNavigate(); }}>
        <PenSquare size={17} /><span>{t('nav.compose')}</span><kbd className="sb-kbd">C</kbd>
      </button>

      <nav className="sb-scroll">
        <div className="sb-group">
          {boxes.map((b) => (
            <button key={b.label} className={`sb-item ${isBox(b.role, b.special) ? 'is-active' : ''}`} onClick={() => goMailbox({ scope: 'all', role: b.role, special: b.special })}>
              <span className="sb-icon">{b.icon}</span>
              <span className="sb-label">{b.label}</span>
              {!!b.count && <span className="sb-count">{b.count}</span>}
            </button>
          ))}
        </div>

        <div className="sb-section">
          <span>{t('nav.accounts')}</span>
          <button className="sb-section-add" aria-label={t('nav.addAccount')} title={t('nav.addAccount')} onClick={() => setAccountDialog(true)}><Plus size={14} /></button>
        </div>
        {s.accounts.map((a) => {
          const active = inMail && mb.scope === 'account' && mb.id === a.id;
          return (
            <div key={a.id}>
              <div className={`sb-item sb-account ${active && !mb.folder ? 'is-active' : ''}`}>
                <button className="sb-caret" aria-label="Pastas" onClick={() => void toggleAccount(a.id)}>{openAcc[a.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
                <button className="sb-account-main" onClick={() => goMailbox({ scope: 'account', id: a.id, role: 'inbox' })} title={a.email}>
                  <ProviderIcon id={a.provider} size={20} />
                  <span className="sb-label">{a.email}</span>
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
        {!s.accounts.length && <button className="sb-item" onClick={() => setAccountDialog(true)}><span className="sb-icon"><Plus size={18} /></span><span className="sb-label">{t('nav.addAccount')}</span></button>}

        <div className="sb-section">
          <span>{t('nav.spaces')}</span>
          <button className="sb-section-add" aria-label={t('nav.addSpace')} title={t('nav.addSpace')} onClick={() => setSpaceDialog(null)}><Plus size={14} /></button>
        </div>
        {s.spaces.map((sp) => (
          <button key={sp.id} className={`sb-item ${inMail && mb.scope === 'space' && mb.id === sp.id ? 'is-active' : ''}`} onClick={() => goMailbox({ scope: 'space', id: sp.id, role: 'inbox' })} onDoubleClick={() => setSpaceDialog(sp)}>
            <span className="sb-icon" style={{ color: sp.color }}><LIcon name={sp.icon} size={18} /></span>
            <span className="sb-label">{sp.name}</span>
            <span className="sb-count muted-count">{sp.accountIds.length}</span>
          </button>
        ))}

        <div className="sb-section">
          <span>{t('nav.tags')}</span>
          <button className="sb-section-add" aria-label={t('nav.addTag')} title={t('nav.addTag')} onClick={() => setTagDialog(null)}><Plus size={14} /></button>
        </div>
        {s.tags.map((tag) => (
          <button key={tag.id} className={`sb-item ${inMail && mb.tag === tag.id ? 'is-active' : ''}`} onClick={() => goMailbox({ scope: 'all', role: 'all', tag: tag.id })} onDoubleClick={() => setTagDialog(tag)}>
            <span className="sb-icon" style={{ color: tag.color }}><LIcon name={tag.icon ?? 'tag'} size={17} /></span>
            <span className="sb-label">{tag.name}</span>
          </button>
        ))}

        <div className="sb-divider" />
        {tools.map((x) => (
          <button key={x.view} className={`sb-item ${s.view === x.view ? 'is-active' : ''}`} onClick={() => goView(x.view)}>
            <span className="sb-icon">{x.icon}</span><span className="sb-label">{x.label}</span>
          </button>
        ))}
        <div className="sb-divider" />
        <button className={`sb-item ${s.view === 'settings' ? 'is-active' : ''}`} onClick={() => goView('settings')}><span className="sb-icon"><SettingsIcon size={18} /></span><span className="sb-label">{t('nav.settings')}</span></button>
        <button className={`sb-item sb-support ${s.view === 'support' ? 'is-active' : ''}`} onClick={() => goView('support')}><span className="sb-icon"><Heart size={18} /></span><span className="sb-label">{t('nav.support')}</span></button>
        <button className={`sb-item ${s.view === 'about' ? 'is-active' : ''}`} onClick={() => goView('about')}><span className="sb-icon"><Info size={18} /></span><span className="sb-label">{t('nav.about')}</span></button>
      </nav>

      <div className="sb-foot">
        <span className="sb-version"><Mails size={13} /> {t('app.version', { v: APP_VERSION })}</span>
        <a className="sb-credit" href="https://gestaoculturalpro.com.br" target="_blank" rel="noreferrer" onClick={(e) => { e.preventDefault(); void api.openUrl('https://gestaoculturalpro.com.br'); }}>
          <span>{t('app.developedBy')} <strong>Bruno Albertini</strong></span>
          <strong className="sb-credit-org">Gestão Cultural Pro <ExternalLink size={12} /></strong>
        </a>
      </div>

      {tagDialog !== undefined && <TagDialog tag={tagDialog} onClose={() => setTagDialog(undefined)} />}
      {spaceDialog !== undefined && <SpaceDialog space={spaceDialog} onClose={() => setSpaceDialog(undefined)} />}
      {accountDialog && <AccountDialog onClose={() => setAccountDialog(false)} />}
    </aside>
  );
}
