// Detalhes de uma conta (passar o mouse no computador, segurar o dedo no celular) e o aviso de erro de
// sincronização com o motivo no idioma do app.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { AlertTriangle, CheckCircle2, RefreshCw, Server, Send, X } from 'lucide-react';
import '../i18n/accounts';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import type { Account } from '../lib/types';
import { shortDateTime } from '../lib/format';
import { ProviderIcon } from '../ui/ProviderIcon';

const KNOWN = ['dns', 'timeout', 'refused', 'tls', 'auth-failed', 'app-password-required', 'oauth-required'];
const errKey = (code?: string | null) => (code && KNOWN.includes(code) ? code : 'unknown');

/** Aviso de falha na sincronização: título, motivo, o que fazer e "tentar de novo". */
export function SyncErrorNotice({ account, onRetry, compact }: { account: Account; onRetry?: () => void; compact?: boolean }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const busy = useApp((s) => !!s.syncing[account.id]);
  const k = errKey(account.lastError);
  return (
    <div className={`sync-err ${compact ? 'is-compact' : ''}`} role="status">
      <AlertTriangle size={compact ? 15 : 17} className="sync-err-icon" />
      <div className="sync-err-text">
        <strong>{t(`sync.err.${k}.title`)}</strong>
        <span>{t(`sync.err.${k}.hint`)}</span>
        {account.lastSync && <small>{t('sync.err.lastOk', { d: shortDateTime(new Date(account.lastSync), lang) })}</small>}
      </div>
      {onRetry && (
        <button className="sync-err-btn" onClick={(e) => { e.stopPropagation(); onRetry(); }} disabled={busy}>
          <RefreshCw size={14} className={busy ? 'spin' : ''} />{t('sync.err.retry')}
        </button>
      )}
    </div>
  );
}

/** Texto curto do erro (dicas de ferramenta). */
export function syncErrorTitle(t: (k: string, v?: Record<string, string | number>) => string, code?: string | null) {
  return t(`sync.err.${errKey(code)}.title`);
}

// ---------- cartão de detalhes ----------
interface CardState { id: string | null; rect: DOMRect | null; sheet: boolean; show: (id: string, rect: DOMRect, sheet: boolean) => void; hide: () => void }
const useCard = create<CardState>((set) => ({
  id: null, rect: null, sheet: false,
  show: (id, rect, sheet) => set({ id, rect, sheet }),
  hide: () => set({ id: null, rect: null }),
}));

let suppressClickUntil = 0;
let hoverTimer: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Props para um elemento que representa uma conta: no computador, parar o mouse em cima por um instante
 * mostra o cartão; no toque, segurar o dedo (meio segundo) mostra o cartão sem abrir a conta.
 */
export function accountHoverProps(accountId: string) {
  return {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.currentTarget;
      clearTimeout(hideTimer);
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => useCard.getState().show(accountId, el.getBoundingClientRect(), false), 550);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hoverTimer);
      hideTimer = setTimeout(() => { if (!useCard.getState().sheet) useCard.getState().hide(); }, 180);
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') { clearTimeout(hoverTimer); return; }
      const el = e.currentTarget;
      const sx = e.clientX, sy = e.clientY;
      const timer = setTimeout(() => {
        suppressClickUntil = Date.now() + 700;
        try { navigator.vibrate?.(15); } catch { /* sem vibração */ }
        useCard.getState().show(accountId, el.getBoundingClientRect(), true);
      }, 500);
      const cancel = () => { clearTimeout(timer); window.removeEventListener('pointerup', cancel); window.removeEventListener('pointercancel', cancel); window.removeEventListener('pointermove', move); };
      const move = (ev: PointerEvent) => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) cancel(); };
      window.addEventListener('pointerup', cancel);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('pointermove', move);
    },
    onClickCapture: (e: React.MouseEvent) => { if (Date.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); } },
    onContextMenu: (e: React.MouseEvent) => { if (Date.now() < suppressClickUntil + 300 || (e.nativeEvent as PointerEvent).pointerType === 'touch') e.preventDefault(); },
  };
}

/** Renderizado uma vez (na barra lateral): mostra o cartão da conta escolhida. */
export function AccountCardHost() {
  const t = useT();
  const { id, rect, sheet, hide } = useCard();
  const acc = useApp((s) => s.accounts.find((a) => a.id === id));
  const index = useApp((s) => s.accounts.findIndex((a) => a.id === id));
  const lang = useApp((s) => s.lang);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, hide]);
  if (!id || !acc || !rect) return null;
  const sync = async () => {
    const { syncAccounts } = await import('../lib/bootstrap');
    void syncAccounts([acc.id]);
  };
  const W = 320;
  const style: React.CSSProperties = sheet ? {} : {
    top: Math.min(Math.max(8, rect.top), window.innerHeight - 330),
    left: rect.right + 10 + W > window.innerWidth ? Math.max(8, rect.left - W - 10) : rect.right + 10,
    width: W,
  };
  const sec = (s: string) => ({ tls: 'SSL/TLS', starttls: 'STARTTLS', none: t('accinfo.noSec') } as Record<string, string>)[s] ?? s;
  const card = (
    <div ref={ref} className={`acc-card ${sheet ? 'is-sheet' : ''}`} style={style} role="dialog" aria-label={acc.email}
      onPointerEnter={() => clearTimeout(hideTimer)} onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !sheet) hide(); }}>
      <div className="acc-card-head">
        <ProviderIcon id={acc.provider} size={34} />
        <div className="acc-card-title">
          <strong className="ellipsis">{acc.name || acc.email.split('@')[0]}</strong>
          <span className="ellipsis">{acc.email}</span>
        </div>
        {sheet && <button className="icon-btn" onClick={hide} aria-label={t('common.close')}><X size={16} /></button>}
      </div>
      {acc.status === 'error'
        ? <SyncErrorNotice account={acc} onRetry={() => void sync()} compact />
        : <div className="acc-card-ok"><CheckCircle2 size={14} />{acc.lastSync ? t('set.acc.lastSync', { d: shortDateTime(new Date(acc.lastSync), lang) }) : t('set.acc.never')}</div>}
      <dl className="acc-card-grid">
        <dt><Server size={13} />{acc.incomingProtocol.toUpperCase()}</dt><dd className="ellipsis">{acc.incoming.host}:{acc.incoming.port} · {sec(acc.incoming.security)}</dd>
        <dt><Send size={13} />SMTP</dt><dd className="ellipsis">{acc.smtp.host}:{acc.smtp.port} · {sec(acc.smtp.security)}</dd>
        <dt>{t('accinfo.login')}</dt><dd>{acc.auth === 'oauth2' ? t('accinfo.oauth') : acc.auth === 'app-password' ? t('accinfo.appPw') : t('accinfo.password')}</dd>
        {acc.username && acc.username !== acc.email && <><dt>{t('accinfo.user')}</dt><dd className="ellipsis">{acc.username}</dd></>}
        {index >= 0 && index < 9 && <><dt>{t('accinfo.shortcut')}</dt><dd><kbd className="kbd">Alt+{index + 1}</kbd></dd></>}
      </dl>
    </div>
  );
  return createPortal(sheet ? <div className="acc-card-backdrop" onClick={(e) => { if (e.target === e.currentTarget) hide(); }}>{card}</div> : card, document.body);
}
