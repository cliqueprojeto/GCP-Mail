import { useApp } from '../store/app';
import type { Account } from './types';

/** Rótulo da conta respeitando o modo privacidade (oculta e-mail e nome). */
export function accountLabel(a: Account | undefined, accounts = useApp.getState().accounts, hide = useApp.getState().settings.hideAccountNames): string {
  if (!a) return '';
  if (!hide) return a.email;
  const i = accounts.findIndex((x) => x.id === a.id);
  return `Conta ${i + 1}`;
}

export function useAccountLabel() {
  const accounts = useApp((s) => s.accounts);
  const hide = useApp((s) => s.settings.hideAccountNames);
  return (a: Account | undefined) => accountLabel(a, accounts, hide);
}

/** Mascara qualquer e-mail das próprias contas em textos visíveis quando a privacidade está ativa. */
export function maskOwn(text: string): string {
  const { accounts, settings } = useApp.getState();
  if (!settings.hideAccountNames) return text;
  let out = text;
  accounts.forEach((a, i) => { out = out.split(a.email).join(`Conta ${i + 1}`); });
  return out;
}
