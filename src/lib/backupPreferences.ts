import { api } from './api';

const keys = [
  'gcp-composer-img-choice', 'gcp-composer-mode', 'gcp-composer-rect', 'gcp-rcpt-sugg',
  'gcp-emoji-tone', 'gcp-invite-preset', 'gcp-task-last-list', 'gcp-tasks-sort', 'gcp-tasks-default', 'gcp-tasks-mode',
  'gcp-neuro-left', 'gcp-neuro-right', 'gcp-builder-preview', 'gcp-builder-left', 'gcp-builder-right', 'gcp-builder-left-c', 'gcp-builder-right-c',
] as const;

interface BackupPreferences {
  id: 'backupPreferences';
  values: Partial<Record<typeof keys[number], string>>;
}

export async function saveBackupPreferences() {
  const values: BackupPreferences['values'] = {};
  for (const key of keys) {
    const value = localStorage.getItem(key);
    if (value !== null) values[key] = value;
  }
  const previous = await api.get<BackupPreferences>('settings', 'backupPreferences');
  if (JSON.stringify(previous?.values) !== JSON.stringify(values)) {
    await api.put<BackupPreferences>('settings', { id: 'backupPreferences', values });
  }
}

export async function restoreBackupPreferences() {
  const prefs = await api.get<BackupPreferences>('settings', 'backupPreferences');
  if (!prefs) return;
  for (const key of keys) {
    const value = prefs.values?.[key];
    if (typeof value === 'string' && localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }
}
