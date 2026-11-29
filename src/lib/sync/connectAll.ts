// "Entrar com Google/Microsoft" em um clique: liga Agenda, Tarefas e Contatos, sincroniza na hora
// e, no Google, ativa também o backup diário no Google Drive (se ainda não houver um configurado).
import { getConfig, saveConfig, syncNow, type SyncAccount } from './engine';
import type { Provider } from './mapping';
import { loadDriveSettings, saveDriveSettings } from '../driveBackup';

export async function connectAll(provider: Provider, id: { email: string; name?: string }) {
  const cfg = await getConfig();
  const rest = cfg.accounts.filter((a) => !(a.provider === provider && a.email === id.email));
  const prev = cfg.accounts.find((a) => a.provider === provider && a.email === id.email);
  const acc: SyncAccount = { provider, email: id.email, name: id.name, calendar: true, tasks: true, contacts: true, mail: prev?.mail ?? false };
  await saveConfig({ ...cfg, accounts: [...rest, acc] });
  if (provider === 'google') {
    const d = await loadDriveSettings();
    if (!d.email) await saveDriveSettings({ ...d, email: id.email, auto: d.auto === 'off' ? 'daily' : d.auto, folderId: undefined });
  }
  return syncNow().catch((e) => ({ events: 0, tasks: 0, contacts: 0, errors: [String(e)] }));
}

/** Conta de e-mail do Google (Gmail ou Google Workspace, que usam o servidor imap.gmail.com). */
export const isGoogleMailHost = (host: string) => /(^|\.)gmail\.com$|googlemail\.com$/i.test(host.trim());
