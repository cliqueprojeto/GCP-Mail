import { useEffect, useState } from 'react';
import { Fingerprint, Lock, Unlock } from 'lucide-react';
import '../i18n/settings';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { api, isTauri } from '../lib/api';
import { Button, Input } from '../ui';
import { Logo } from './Logo';

export function LockScreen() {
  const t = useT();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState(false);

  useEffect(() => {
    if (!isTauri) return;
    void (async () => {
      try {
        const os = await import('@tauri-apps/plugin-os');
        if (os.platform() !== 'android' && os.platform() !== 'ios') return;
        // Plugin de biometria (somente mobile). Importado por nome para não pesar no desktop.
        const mod: any = await import('@tauri-apps/plugin-biometric').catch(() => null);
        const st = await mod?.checkStatus?.();
        if (st?.isAvailable) { setBio(true); void unlockBio(mod); }
      } catch { /* sem biometria */ }
    })();
  }, []);

  const unlockBio = async (mod?: any) => {
    try {
      const m = mod ?? await import('@tauri-apps/plugin-biometric');
      await m.authenticate('GCP-Mail', { allowDeviceCredential: true });
      useApp.setState({ locked: false });
    } catch { /* cancelado */ }
  };

  const submit = async () => {
    setBusy(true); setErr('');
    const ok = await api.lockVerify(pw).catch(() => false);
    setBusy(false);
    if (ok) useApp.setState({ locked: false }); else { setErr(t('lock.wrong')); setPw(''); }
  };

  return (
    <div className="lock">
      <form className="lock-card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Logo size={72} />
        <h1><Lock size={18} /> {t('lock.title')}</h1>
        <Input type="password" autoFocus placeholder={t('lock.password')} value={pw} onChange={(e) => setPw(e.target.value)} error={err || undefined} />
        <Button variant="primary" size="lg" block type="submit" loading={busy} icon={<Unlock size={18} />}>{t('lock.unlock')}</Button>
        {bio && <Button variant="secondary" block type="button" icon={<Fingerprint size={18} />} onClick={() => void unlockBio()}>{t('lock.biometric')}</Button>}
      </form>
    </div>
  );
}
