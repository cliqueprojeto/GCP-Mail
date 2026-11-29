// "Usar meu próprio aplicativo": o usuário cria o cliente OAuth no Google Cloud / Microsoft Entra e cola aqui.
// Assim Agenda, Tarefas e Contatos sincronizam sem precisar de uma nova versão do app.
import { useState } from 'react';
import { Check, ChevronDown, ExternalLink, KeyRound, Trash2 } from 'lucide-react';
import '../../../i18n/sync';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { api } from '../../../lib/api';
import { GoogleG, MicrosoftLogo } from '../../../lib/sync/BrandIcons';
import type { OAuthStatus } from '../../../lib/sync/useOAuth';
import { Button, Input } from '../../../ui';

const LINKS = {
  google: [
    ['oc.g.l1', 'https://console.cloud.google.com/projectcreate'],
    ['oc.g.l2', 'https://console.cloud.google.com/flows/enableapi?apiid=calendar-json.googleapis.com,tasks.googleapis.com,people.googleapis.com'],
    ['oc.g.l3', 'https://console.cloud.google.com/auth/branding'],
    ['oc.g.l4', 'https://console.cloud.google.com/auth/audience'],
    ['oc.g.l5', 'https://console.cloud.google.com/auth/clients/create'],
  ],
  microsoft: [
    ['oc.m.l1', 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/CreateApplicationBlade'],
  ],
} as const;

export function OAuthClientSetup({ status, onSaved }: { status: OAuthStatus | null; onSaved: () => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [open, setOpen] = useState(!status?.googleConfigured);
  const [p, setP] = useState<'google' | 'microsoft'>('google');
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const current = p === 'google' ? status?.googleCustom : status?.microsoftCustom;
  const save = async (clear = false) => {
    setBusy(true);
    try {
      await api.oauthSetClient(p, clear ? '' : id.trim(), clear ? null : (secret.trim() || null));
      setId(''); setSecret('');
      toast(clear ? t('oc.removed') : t('oc.saved'), 'success');
      onSaved();
    } catch (e) { toast(String(e instanceof Error ? e.message : e), 'error'); }
    finally { setBusy(false); }
  };
  const valid = p === 'google' ? /\.apps\.googleusercontent\.com$/.test(id.trim()) : /^[0-9a-f-]{36}$/i.test(id.trim());
  return (
    <div className={`oc ${open ? 'is-open' : ''}`}>
      <button type="button" className="oc-head" onClick={() => setOpen(!open)}>
        <KeyRound size={16} /><strong className="grow">{t('oc.title')}</strong>
        {(status?.googleCustom || status?.microsoftCustom) && <span className="badge badge-success">{t('oc.active')}</span>}
        <ChevronDown size={16} className="oc-chev" />
      </button>
      {open && (
        <div className="oc-body">
          <p className="muted">{t('oc.intro')}</p>
          <div className="segmented segmented-sm">
            <button type="button" className={p === 'google' ? 'is-active' : ''} onClick={() => setP('google')}><GoogleG size={14} /> Google</button>
            <button type="button" className={p === 'microsoft' ? 'is-active' : ''} onClick={() => setP('microsoft')}><MicrosoftLogo size={13} /> Microsoft</button>
          </div>
          <ol className="oc-steps">
            {(p === 'google' ? ['oc.g.s1', 'oc.g.s2', 'oc.g.s3', 'oc.g.s4', 'oc.g.s5', 'oc.g.s6'] : ['oc.m.s1', 'oc.m.s2', 'oc.m.s3', 'oc.m.s4']).map((k) => <li key={k}>{t(k)}</li>)}
          </ol>
          <div className="oc-links">
            {LINKS[p].map(([k, url]) => <Button key={k} size="sm" variant="ghost" icon={<ExternalLink size={14} />} onClick={() => void api.openUrl(url)}>{t(k)}</Button>)}
          </div>
          {current && <div className="oc-current"><Check size={15} /> <span className="ellipsis">{t('oc.using', { id: current })}</span><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} disabled={busy} onClick={() => void save(true)}>{t('oc.remove')}</Button></div>}
          <Input label={t('oc.clientId')} value={id} onChange={(e) => setId(e.target.value)} placeholder={p === 'google' ? '123456789-abc….apps.googleusercontent.com' : '00000000-0000-0000-0000-000000000000'} />
          {p === 'google' && <Input label={t('oc.secret')} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="GOCSPX-…" />}
          <div><Button variant="primary" icon={<Check size={16} />} disabled={!valid || busy} loading={busy} onClick={() => void save()}>{t('oc.save')}</Button></div>
        </div>
      )}
    </div>
  );
}
