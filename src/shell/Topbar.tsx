import { useState } from 'react';
import { Bell, Bot, Download, Heart, Menu as MenuIcon, Moon, RefreshCw, Sun } from 'lucide-react';
import { useApp } from '../store/app';
import { useT, type Lang } from '../i18n';
import { IconButton, Menu } from '../ui';
import { syncAll } from '../lib/bootstrap';
import { currentThemeBase } from '../theme/useTheme';
import { isDark } from '../theme/color';
import { UpdateDialog } from './UpdateDialog';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const t = useT();
  const s = useApp();
  const [updateOpen, setUpdateOpen] = useState(false);
  const syncing = Object.values(s.syncing).some(Boolean);
  const dark = isDark(currentThemeBase(s.settings).bg);
  const toggleTheme = () => {
    const st = s.settings;
    // alterna entre os temas claro/escuro preferidos
    s.patchSettings({ theme: dark ? st.lightTheme : st.darkTheme });
  };
  const langs: Lang[] = ['pt', 'en', 'es'];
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
        <IconButton label={t('top.sync')} icon={<RefreshCw size={18} className={syncing ? 'spin' : ''} />} onClick={() => void syncAll()} className="bordered" />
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
