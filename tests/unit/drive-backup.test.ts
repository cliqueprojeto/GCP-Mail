import { beforeEach, expect, it, vi } from 'vitest';
import { backupNow, type DriveBackupSettings } from '../../src/lib/driveBackup';

const mock = vi.hoisted(() => ({
  get: vi.fn(), put: vi.fn(), oauthFetch: vi.fn(), driveBackupUpload: vi.fn(),
}));
vi.mock('../../src/lib/api', () => ({ api: mock }));
vi.mock('../../src/lib/backupPreferences', () => ({ saveBackupPreferences: async () => {} }));

const primary = 'primary@example.invalid';
const mirror = 'mirror@example.invalid';
let settings: DriveBackupSettings;

beforeEach(() => {
  vi.clearAllMocks();
  settings = { id: 'driveBackup', email: primary, mirrors: [mirror], auto: 'daily', keep: 10 };
  mock.get.mockImplementation(async () => settings);
  mock.put.mockImplementation(async (_collection, value) => { settings = value; return value; });
  mock.oauthFetch.mockImplementation(async (_provider, email, _method, url) => ({
    status: 200, body: JSON.stringify(url.includes('fields=id,trashed')
      ? { id: 'folder-' + email }
      : { files: [{ id: 'folder-' + email }] }),
  }));
  mock.driveBackupUpload.mockResolvedValue('{"id":"backup"}');
});

it('requires encryption for mirrors and uploads to each selected Drive account', async () => {
  await expect(backupNow()).rejects.toThrow('drive-mirror-password');
  expect(mock.driveBackupUpload).not.toHaveBeenCalled();

  settings.usePassword = true;
  await backupNow();
  const name = mock.driveBackupUpload.mock.calls[0][2];
  expect(mock.driveBackupUpload.mock.calls).toEqual([
    [primary, 'folder-' + primary, name, '@vault'],
    [mirror, 'folder-' + mirror, name, '@vault'],
  ]);
  expect(settings.lastAt).toBeDefined();
});

it('reports a failed mirror without recording a successful scheduled backup', async () => {
  mock.driveBackupUpload.mockImplementation(async (email) => {
    if (email === mirror) throw new Error('failed');
    return '{"id":"backup"}';
  });
  await expect(backupNow('test-password')).rejects.toThrow(mirror);
  expect(settings.lastAt).toBeUndefined();
  expect(settings.lastTryAt).toBeDefined();
});
