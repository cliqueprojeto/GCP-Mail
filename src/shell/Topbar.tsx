import { useState } from 'react';
import { Bell, Bot, ChevronDown, Download, Heart, Menu as MenuIcon, Moon, RefreshCw, Sun } from 'lucide-react';
import { useApp } from '../store/app';
import { useT, type Lang } from '../i18n';
import { IconButton, Menu } from '../ui';
import { syncAccountNow, syncAll } from '../lib/bootstrap';
import { currentThemeBase } from '../theme/useTheme';
import { isDark } from '../theme/color';
import { UpdateDialog } from './UpdateDialog';
import { ProviderIcon } from '../ui/ProviderIcon';
import { useAccountLabel } from '../lib/accountLabel';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const t = useT();
  const s = useApp();
  const label = useAccountLabel();
  const [updateOpen, setUpdateOpen] = useState(false);
  const activeId = s.settings.activeAccountId ?? null;
  const activeAcc = activeId ? s.accounts.find((a) => a.id === activeId) : null;
  const syncing = activeAcc ? Boolean(s.syncing[activeAcc.id]) : Object.values(s.syncing).some(Boolean);
  const dark = isDark(currentThemeBase(s.settings).bg);
  const toggleTheme = () => {
    const st = s.settings;
    // alterna entre os temas claro/escuro preferidos
    s.patchSettings({ theme: dark ? st.lightTheme : st.darkTheme });
  };
  const langs: Lang[] = ['pt', 'en', 'es'];
  const primarySync = () => {
    if (activeAcc) void syncAccountNow(activeAcc.id);
    else void syncAll();
  };
  return (
    <header className="topbar">
      <IconButton className="topbar-menu" label="Menu" icon={<MenuIcon size={20} />} onClick={onMenu} />
      <div className="topbar-slot" id="topbar-slot" />
      <div className="topbar-actions">
        {s.updateAvailable && (
          <button className="btn btn-primary btn-sm topbar-update" onClick={() => setUpdateOpen(true)}>
            <Download size={15} /><span>{t('top.update', { v: s.updateAvailable.version })}</span>
          </button>
        )}
        <div className="topbar-sync-group">
          <IconButton
            label={activeAcc ? `${t('top.syncOne')} (${label(activeAcc)})` : t('top.syncAll')}
            icon={<RefreshCw size={18} className={syncing ? 'spin' : ''} />}
            onClick={primarySync}
            className="bordered"
          />
          {s.accounts.length > 1 && (
            <Menu
              align="right"
              width={290}
              trigger={(open) => (
                <button type="button" className="topbar-sync-caret" aria-label={t('top.syncAccount')} title={t('top.syncAccount')} onClick={open}>
                  <ChevronDown size={14} />
                </button>
              )}
              items={[
                { label: t('top.syncAll'), icon: <RefreshCw size={15} />, onClick: () => void syncAll() },
                { divider: true, label: '' },
                ...s.accounts.map((a) => ({
                  label: label(a),
                  icon: s.syncing[a.id] ? <RefreshCw size={15} className="spin" /> : <ProviderIcon id={a.provider} size={16} />,
                  hint: '⚡',
                  onClick: () => void syncAccountNow(a.id),
                })),
              ]}
            />
          )}
        </div>
        <button className={`btn btn-sm topbar-assistant ${s.settings.aiPanel ? 'btn-soft' : 'btn-secondary'}`} onClick={() => s.patchSettings({ aiPanel: !s.settings.aiPanel })}>
          <Bot size={16} /><span>{t('top.assistant')}</span>
        </button>
        <div className="lang-switch" role="group" aria-label="Idioma">
          {langs.map((l) => (
            <button key={l} className={s.lang === l ? 'is-active' : ''} onClick={() => s.setLang(l)}>{l.toUpperCase()}</button>
          ))}
        </div>
        <IconButton label={t('top.theme')} icon={dark ? <Sun size={18} /> : <Moon size={18} />} onClick={toggleTheme} className="bordered" />
        <Menu align="right" width={280} trigger={(open) => <IconButton label={t('top.notifications')} icon={<Bell size={18} />} onClick={open} className="bordered" />}
          items={[{ label: t('top.noNotifications'), icon: <Bell size={15} /> }]} />
        <IconButton label={t('top.support')} icon={<Heart size={18} />} onClick={() => s.go('support')} className="bordered topbar-heart" />
      </div>
      {updateOpen && <UpdateDialog onClose={() => setUpdateOpen(false)} />}
    </header>
  );
}
