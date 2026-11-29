// Prévia rápida (estilo Super + Espaço) para conferir se o e-mail selecionado é mesmo o certo.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { ChevronLeft, ChevronRight, ExternalLink, Paperclip, X } from 'lucide-react';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { MessageFull } from '../../lib/types';
import { mailKind } from '../../lib/mailIcons';
import { Button, IconButton, Spinner } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { MessageBody } from '../mail/MessageBody';

interface QL { ids: string[]; index: number; open: (ids: string[], index?: number) => void; close: () => void; move: (d: number) => void }

export const useQuickLook = create<QL>((set, get) => ({
  ids: [],
  index: 0,
  open: (ids, index = 0) => { if (ids.length) set({ ids, index: Math.max(0, Math.min(index, ids.length - 1)) }); },
  close: () => set({ ids: [], index: 0 }),
  move: (d) => { const { ids, index } = get(); if (ids.length) set({ index: (index + d + ids.length) % ids.length }); },
}));

export function QuickLook({ onOpenMail }: { onOpenMail: (id: string) => void }) {
  const t = useT();
  const { ids, index, close, move } = useQuickLook();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const [msg, setMsg] = useState<MessageFull | null>(null);
  const [err, setErr] = useState('');
  const id = ids[index];

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setMsg(null); setErr('');
    api.message(id).then((m) => alive && setMsg(m)).catch((e) => alive && setErr(String(e)));
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); move(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); onOpenMail(id); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [id, close, move, onOpenMail]);

  if (!id) return null;
  const acc = msg ? accounts.find((a) => a.id === msg.accountId) : undefined;
  const kind = msg ? mailKind(msg) : null;
  const fmt = new Intl.DateTimeFormat(locales[lang], { dateStyle: 'full', timeStyle: 'short' });
  const addrs = (list?: { name?: string; email: string }[]) => (list ?? []).map((a) => (a.name ? `${a.name} <${a.email}>` : a.email)).join(', ');

  return createPortal(
    <div className="ql-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      {ids.length > 1 && <button className="ql-nav ql-prev" aria-label={t('neuro.ql.prev')} onClick={() => move(-1)}><ChevronLeft size={26} /></button>}
      <div className="ql" role="dialog" aria-modal="true" aria-label={t('neuro.ql.title')} key={id}>
        <header className="ql-head">
          {kind && <span className="nm-kind" style={{ ['--kind' as string]: kind.color }}><LIcon name={kind.icon} size={18} /></span>}
          <div className="ql-titles">
            <h2 className="ellipsis">{msg?.subject || (msg ? t('mail.noSubject') : '…')}</h2>
            {msg && <span className="muted ql-count">{ids.length > 1 ? `${index + 1} / ${ids.length} · ` : ''}{fmt.format(new Date(msg.date))}</span>}
          </div>
          <Button size="sm" variant="primary" icon={<ExternalLink size={15} />} onClick={() => { close(); onOpenMail(id); }}>{t('neuro.open')}</Button>
          <IconButton label={t('common.close')} icon={<X size={18} />} onClick={close} />
        </header>
        {err ? <div className="ql-body"><p className="field-error">{err}</p></div> : !msg ? <div className="ql-body ql-loading"><Spinner size={24} /></div> : (
          <div className="ql-body">
            <dl className="ql-meta">
              <dt>{t('neuro.from')}</dt><dd>{addrs([msg.from])}</dd>
              <dt>{t('neuro.to')}</dt><dd>{addrs(msg.to) || '—'}</dd>
              {!!msg.cc?.length && <><dt>Cc</dt><dd>{addrs(msg.cc)}</dd></>}
              {acc && <><dt>{t('neuro.account')}</dt><dd className="ql-acc"><ProviderIcon id={acc.provider} size={15} /> {acc.email}</dd></>}
              {msg.attachments.some((a) => !a.inline) && <><dt><Paperclip size={13} /></dt><dd>{msg.attachments.filter((a) => !a.inline).map((a) => a.filename).join(', ')}</dd></>}
            </dl>
            <MessageBody html={msg.html} text={msg.text} fromEmail={msg.from.email} />
          </div>
        )}
        <footer className="ql-foot muted">{t('neuro.ql.hint')}</footer>
      </div>
      {ids.length > 1 && <button className="ql-nav ql-next" aria-label={t('neuro.ql.next')} onClick={() => move(1)}><ChevronRight size={26} /></button>}
    </div>,
    document.body,
  );
}
