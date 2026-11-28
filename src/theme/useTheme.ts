import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import { THEMES, customTheme, resolveTheme } from './themes';

function systemDark() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function currentThemeBase(settings = useApp.getState().settings, dark = systemDark()) {
  const id = settings.theme === 'system' ? (dark ? settings.darkTheme : settings.lightTheme) : settings.theme;
  if (id === 'custom' && settings.custom) return customTheme(settings.custom);
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Aplica o tema atual como variáveis CSS em <html> e acompanha o tema do sistema. */
export function useThemeApplier() {
  const settings = useApp((s) => s.settings);
  const [dark, setDark] = useState(systemDark());
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = () => setDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    const base = currentThemeBase(settings, dark);
    const r = resolveTheme(base);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(r.vars)) root.style.setProperty(k, v);
    root.dataset.theme = base.id;
    root.dataset.mode = r.dark ? 'dark' : 'light';
    root.dataset.font = base.font ?? 'sans';
    root.dataset.density = settings.density;
  }, [settings, dark]);
}
