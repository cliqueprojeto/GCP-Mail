// "Mover para pasta": escolhe uma pasta da conta (inclusive as criadas pelo usuário ou marcadores do Gmail)
// e move as mensagens no servidor de origem (IMAP MOVE), o que vale para todos os aparelhos e clientes.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { Archive, Folder as FolderIcon, FolderInput, Inbox, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { Folder, MessageSummary } from '../../lib/types';
import { Input, Modal, Spinner } from '../../ui';
import { folderLabel } from './folderNames';
import { refreshMail } from './actions';

const useMove = create<{ msgs: MessageSummary[] | null; open: (m: MessageSummary[]) => void; close: () => void }>((set) => ({
  msgs: null,
  open: (msgs) => set({ msgs }),
  close: () => set({ msgs: null }),
}));

export const openMoveDialog = (msgs: MessageSummary[]) => useMove.getState().open(msgs);

// pastas que não fazem sentido como destino de "mover"
const SKIP = new Set(['all', 'flagged', 'important', 'sent', 'drafts']);
const ICON: Record<string, ReactNode> = { inbox: <Inbox size={16} />, archive: <Archive size={16} />, spam: <ShieldAlert size={16} />, trash: <Trash2 size={16} /> };

export function MoveFolderHost() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const { msgs, close } = useMove();
  const [folders, setFolders] = useState<Folder[] | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const accIds = useMemo(() => [...new Set((msgs ?? []).map((m) => m.accountId))], [msgs]);
  useEffect(() => {
    setFolders(null); setQ('');
    if (accIds.length !== 1) return;
    void api.folders(accIds[0]).then(setFolders).catch(() => setFolders([]));
  }, [accIds]);
  if (!msgs) return null;
  const acc = accounts.find((a) => a.id === accIds[0]);
  const current = new Set(msgs.map((m) => m.folder));
  const list = (folders ?? [])
    .filter((f) => !SKIP.has(f.role) && !(current.size === 1 && current.has(f.path)))
    .filter((f) => !q || folderLabel(f, lang).toLowerCase().includes(q.toLowerCase()) || f.path.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.role === 'other' ? 1 : 0) - (b.role === 'other' ? 1 : 0) || folderLabel(a, lang).localeCompare(folderLabel(b, lang)));
  const move = async (f: Folder) => {
    setBusy(true);
    try {
      await api.move(msgs.map((m) => m.id), f.path);
      const sel = useApp.getState().selectedId;
      if (sel && msgs.some((m) => m.id === sel)) useApp.getState().select(null);
      useApp.getState().toast(t('move.done', { n: msgs.length, f: folderLabel(f, lang) }), 'success');
      refreshMail();
      close();
    } catch (e) { useApp.getState().toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={close} title={t('move.title')} icon={<FolderInput size={20} />} width={440}>
      {accIds.length !== 1 ? <p className="muted">{t('move.oneAccount')}</p> : (
        <div className="move-folder">
          <p className="muted move-sub">{t('move.sub', { n: msgs.length, a: acc?.email ?? '' })}</p>
          {(folders?.length ?? 0) > 8 && <Input autoFocus placeholder={t('move.search')} value={q} onChange={(e) => setQ(e.target.value)} icon={<Search size={15} />} />}
          {!folders ? <div className="row muted" style={{ padding: 12 }}><Spinner size={16} /> {t('common.loading')}</div> : (
            <div className="move-list" role="listbox">
              {list.map((f) => (
                <button key={f.path} type="button" className="move-item" disabled={busy} onClick={() => void move(f)}>
                  {ICON[f.role] ?? <FolderIcon size={16} />}<span className="grow ellipsis">{folderLabel(f, lang)}</span>
                  {f.role === 'other' && f.name !== f.path && <small className="muted ellipsis">{f.path}</small>}
                </button>
              ))}
              {!list.length && <p className="muted">{t('move.none')}</p>}
            </div>
          )}
          <small className="muted">{t('move.hint')}</small>
        </div>
      )}
    </Modal>
  );
}
