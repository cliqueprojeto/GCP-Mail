import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Eye, EyeOff, GripVertical, KeyRound, MailPlus, RefreshCw, ShieldCheck, Trash2, Users } from 'lucide-react';
import '../../../i18n/accounts';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { api } from '../../../lib/api';
import { reloadAccounts } from '../../../lib/bootstrap';
import { shortDateTime } from '../../../lib/format';
import type { Account, AppInfo } from '../../../lib/types';
import { Button, Card, IconButton, Input, Modal, Toggle } from '../../../ui';
import { ProviderIcon } from '../../../ui/ProviderIcon';
import { AccountDialog } from '../../onboarding/AccountDialog';
import { SyncErrorNotice } from '../../../shell/AccountInfo';
import { useReorder } from '../../../ui/useReorder';

export function AccountsSection() {
  const t = useT();
  const s = useApp();
  const [adding, setAdding] = useState(false);
  const [pwFor, setPwFor] = useState<Account | null>(null);
  const [removeFor, setRemoveFor] = useState<Account | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => { void api.appInfo().then(setInfo).catch(() => {}); }, []);

  const sync = async (a: Account) => {
    useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: true } });
    const r = await api.sync(a.id).catch((e) => ({ ok: false, errorDetail: String(e) } as { ok: boolean; errorDetail?: string; errorCode?: string }));
    useApp.setState({ syncing: { ...useApp.getState().syncing, [a.id]: false } });
    await reloadAccounts();
    s.refresh();
    if (!r.ok) s.toast(t(`acc.err.${(r as { errorCode?: string }).errorCode ?? 'unknown'}`) + (r.errorDetail ? ` (${r.errorDetail})` : ''), 'error');
  };

  // Ordem personalizada (arrastar no computador; setas no celular)
  const commitOrder = async (ids: string[]) => {
    useApp.setState({ accounts: ids.map((id) => s.accounts.find((a) => a.id === id)!).filter(Boolean) });
    await api.reorderAccounts(ids).catch((e) => s.toast(String(e), 'error'));
    await reloadAccounts();
  };
  const ids = s.accounts.map((a) => a.id);
  const ro = useReorder(ids, (next) => void commitOrder(next), 'accounts');
  const move = (id: string, d: -1 | 1) => {
    const i = ids.indexOf(id); const j = i + d;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids]; [next[i], next[j]] = [next[j], next[i]];
    void commitOrder(next);
  };
  // no toque, só a alça arrasta (para a lista continuar rolando normalmente)
  const dragProps = (id: string) => {
    const p = ro.itemProps(id) as { onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void };
    return { ...p, onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType !== 'mouse' && !(e.target as HTMLElement).closest('.acc-order-grip')) return; p.onPointerDown?.(e); } };
  };
  const ordered = ro.order.map((id) => s.accounts.find((a) => a.id === id)).filter(Boolean) as Account[];

  return (
    <Card icon={<Users size={20} />} title={t('set.accounts')} subtitle={t('set.accounts.sub')} actions={<Button variant="primary" icon={<MailPlus size={16} />} onClick={() => setAdding(true)}>{t('nav.addAccount')}</Button>}>
      {s.accounts.length > 1 && (
        <>
          <Toggle checked={s.settings.showAccountStrip !== false} onChange={(v) => s.patchSettings({ showAccountStrip: v })} label={t('acc.strip.show')} description={t('acc.strip.showDesc')} />
          <p className="muted acc-order-hint">{t('acc.order.hint')}</p>
        </>
      )}
      <div className="list-cards acc-order-list">
        {ordered.map((a, i) => (
          <div key={a.id} className={`list-card acc-order-item ${ro.dragging === a.id ? 'is-dragging' : ''}`} {...dragProps(a.id)}>
            {s.accounts.length > 1 && (
              <div className="acc-order-ctl">
                <span className="acc-order-grip" aria-hidden><GripVertical size={16} /></span>
                <button className="acc-order-btn" disabled={i === 0} onPointerDown={(e) => e.stopPropagation()} onClick={() => move(a.id, -1)} aria-label={t('acc.order.up')} title={t('acc.order.up')}><ArrowUp size={14} /></button>
                <button className="acc-order-btn" disabled={i === ordered.length - 1} onPointerDown={(e) => e.stopPropagation()} onClick={() => move(a.id, 1)} aria-label={t('acc.order.down')} title={t('acc.order.down')}><ArrowDown size={14} /></button>
              </div>
            )}
            <ProviderIcon id={a.provider} size={40} />
            <div className="list-card-main">
              <strong>{a.name ? `${a.name} · ` : ''}{a.email}</strong>
              <small>{a.incomingProtocol.toUpperCase()} {a.incoming.host}:{a.incoming.port} · SMTP {a.smtp.host}:{a.smtp.port}</small>
              {a.status !== 'error' && <small className="row" style={{ gap: 5 }}><CheckCircle2 size={13} color="var(--success)" />{t('set.acc.lastSync', { d: a.lastSync ? shortDateTime(new Date(a.lastSync), s.lang) : t('set.acc.never') })}</small>}
            </div>
            <div className="list-card-actions" onPointerDown={(e) => e.stopPropagation()}>
              {s.accounts.length > 1 && s.settings.showAccountStrip !== false && (() => {
                const hidden = (s.settings.stripHidden ?? []).includes(a.id);
                return <IconButton size="sm" label={hidden ? t('acc.strip.unhide') : t('acc.strip.hide')} icon={hidden ? <EyeOff size={15} /> : <Eye size={15} />} className={hidden ? 'is-off' : ''}
                  onClick={() => { const cur = s.settings.stripHidden ?? []; s.patchSettings({ stripHidden: hidden ? cur.filter((x) => x !== a.id) : [...cur, a.id] }); }} />;
              })()}
              <Button size="sm" icon={<RefreshCw size={15} className={s.syncing[a.id] ? 'spin' : ''} />} onClick={() => void sync(a)}>{t('set.acc.syncNow')}</Button>
              <Button size="sm" icon={<KeyRound size={15} />} onClick={() => setPwFor(a)}>{t('set.acc.updatePw')}</Button>
              <IconButton size="sm" label={t('acc.remove')} icon={<Trash2 size={15} />} onClick={() => setRemoveFor(a)} />
            </div>
            {a.status === 'error' && <div className="acc-err-row" onPointerDown={(e) => e.stopPropagation()}><SyncErrorNotice account={a} onRetry={() => void sync(a)} /></div>}
          </div>
        ))}
      </div>
      {info && (
        <div className={`status-line ${info.secretBackend === 'file' ? 'warn' : 'ok'}`} style={{ marginTop: 14 }}>
          <ShieldCheck size={16} /> {t(`set.secret.${info.secretBackend ?? 'memory'}`)}
        </div>
      )}
      {adding && <AccountDialog onClose={() => setAdding(false)} />}
      {pwFor && <PasswordDialog account={pwFor} onClose={() => setPwFor(null)} />}
      <Modal open={!!removeFor} onClose={() => setRemoveFor(null)} title={t('acc.remove')} icon={<Trash2 size={20} />} width={440}
        footer={<><Button onClick={() => setRemoveFor(null)}>{t('common.cancel')}</Button><Button variant="danger" onClick={async () => { await api.removeAccount(removeFor!.id); await reloadAccounts(); s.refresh(); setRemoveFor(null); }}>{t('acc.remove')}</Button></>}>
        <p>{t('acc.removeConfirm', { email: removeFor?.email ?? '' })}</p>
      </Modal>
    </Card>
  );
}

function PasswordDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const t = useT();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    const clean = account.auth === 'app-password' ? pw.replace(/\s+/g, '') : pw;
    const r = await api.testAccount(account, clean).catch((e) => ({ ok: false, steps: [], errorCode: 'unknown', errorDetail: String(e) }));
    if (!r.ok) { setErr(t(`acc.err.${r.errorCode ?? 'unknown'}`)); setBusy(false); return; }
    await api.updateAccount({ ...account, status: 'ok', lastError: undefined }, clean);
    await reloadAccounts();
    useApp.getState().toast(t('set.acc.saved'), 'success');
    setBusy(false);
    onClose();
  };
  return (
    <Modal open onClose={onClose} icon={<KeyRound size={20} />} title={t('set.acc.updatePw')} subtitle={account.email} width={460}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" loading={busy} onClick={() => void save()} disabled={!pw}>{t('common.save')}</Button></>}>
      <Input type="password" label={t('set.acc.newPw')} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus error={err || undefined} />
    </Modal>
  );
}
