import { useApp } from '../../store/app';
import { locales } from '../../i18n';

/** Locale BCP 47 do idioma escolhido no app (para datas e números). */
export function useLocale() {
  return locales[useApp((s) => s.lang)];
}
export function currentLocale() {
  return locales[useApp.getState().lang];
}
