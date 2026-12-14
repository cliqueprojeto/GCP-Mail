import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { usePullToRefresh } from '../../lib/pullRefresh';
import { NeuroIcon } from '../../ui/NeuroIcon';
import {
  RefreshCw, FolderInput,
  Archive, CheckSquare, SlidersHorizontal, MailCheck, ArrowDownUp, PanelBottom, PanelRight, Square, Columns2, Clock, FileText, Inbox, Layers, MailOpen, MailPlus, Paperclip, Search, Server, Star, Trash2, X, Mail, FileDown, FileType2, Printer,
} from 'lucide-react';
import { syncAccounts } from '../../lib/bootstrap';
import { MoveFolderHost, openMoveDialog } from './MoveFolder';
import '../../i18n/mail';
import { useT } from '../../i18n';
import { useApp, type Mailbox } from '../../store/app';
import { api } from '../../lib/api';
import type { Draft, MessageFull, MessageQuery, MessageSummary } from '../../lib/types';
import { Button, Empty, IconButton, Menu, Spinner } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { formatListDate } from '../../lib/format';
import { accountLabel } from '../../lib/accountLabel';
import { AdvancedSearch, EMPTY_CRITERIA, criteriaActive, criteriaToQuery, type AdvancedCriteria } from './AdvancedSearch';
import { AttachmentFilters, extsFor } from './AttachmentFilters';
import { forWhiteText } from '../../theme/color';
import { MessageList, groupThreads, type ListItem } from './MessageList';
import { Reader } from './Reader';
import { AttachmentZipButton } from './AttachmentZipButton';
import { mailActions } from './actions';
import { CategoryMenuItems, SnoozeButton, TagButton, categoryLabel } from './menus';
import './mail.css';
const AccountDialog = lazy(() => import('../onboarding/AccountDialog').then((m) => ({ default: m.AccountDialog })));

const PAGE = 150;

function buildQuery(mb: Mailbox, accountsInScope: string[] | undefined, search: string, filters: Set<string>, showCategories: boolean, extra: { adv: AdvancedCriteria; attKinds: string[]; attName: string; sort: MessageQuery['sort'] }): MessageQuery {
  const q: MessageQuery = { limit: PAGE, accountIds: accountsInScope, sort: extra.sort };
  if (mb.special === 'starred') q.folderRole = 'flagged';
  else if (mb.special === 'snoozed') { q.folderRole = 'all'; q.snoozed = true; }
  else if (mb.special === 'attachments') { q.folderRole = 'all'; q.hasAttachments = true; }
  else q.folderRole = mb.role;
  if (mb.folder) q.folder = mb.folder;
  if (mb.tag) { q.tag = mb.tag; q.folderRole = 'all'; }
  const advOn = criteriaActive(extra.adv);
  if (mb.role === 'inbox' && !mb.folder && !mb.special && !mb.tag && showCategories && mb.category && !search && !advOn) q.category = mb.category;
  if (filters.has('unread')) q.unread = true;
  if (filters.has('starred')) q.starred = true;
  if (filters.has('attachments')) q.hasAttachments = true;
  if (mb.special === 'attachments') {
    if (extra.attKinds.length) q.attachmentExts = extsFor(extra.attKinds);
    if (extra.attName.trim()) q.attachmentName = extra.attName.trim();
  }
  const parts = [search.trim()];
  if (advOn) {
    const a = criteriaToQuery(extra.adv);
    parts.push(a.text);
    Object.assign(q, a.patch);
    if (!mb.folder && !mb.special && !mb.tag && a.folderRole) q.folderRole = a.folderRole;
  }
  const text = parts.filter(Boolean).join(' ');
  if (text) { q.text = text; if (!mb.folder && mb.role === 'inbox' && !mb.special && !advOn) q.folderRole = 'all'; }
  return q;
}

/** Comparação rasa sem alocar JSON: muito mais rápida ao atualizar listas com centenas de e-mails. */
export function sameMessageSummary(a: MessageSummary, b: MessageSummary): boolean {
  if (a === b) return true;
  if (
    a.id !== b.id ||
    a.seen !== b.seen ||
    a.flagged !== b.flagged ||
    a.answered !== b.answered ||
    a.archived !== b.archived ||
    a.category !== b.category ||
    a.folder !== b.folder ||
    a.subject !== b.subject ||
    a.snippet !== b.snippet ||
    a.date !== b.date ||
    a.snoozedUntil !== b.snoozedUntil ||
    a.resurfacedAt !== b.resurfacedAt ||
    a.hasAttachments !== b.hasAttachments ||
    a.tags.length !== b.tags.length
  ) return false;
  for (let i = 0; i < a.tags.length; i++) if (a.tags[i] !== b.tags[i]) return false;
  const an = a.attachmentNames ?? [];
  const bn = b.attachmentNames ?? [];
  if (an.length !== bn.length) return false;
  for (let i = 0; i < an.length; i++) if (an[i] !== bn[i]) return false;
  return true;
}

/** Mantém os mesmos objetos das mensagens que não mudaram (as linhas não são redesenhadas). */
export function reuseRows(prev: MessageSummary[], next: MessageSummary[]): MessageSummary[] {
  if (!prev.length) return next;
  const old = new Map(prev.map((m) => [m.id, m]));
  let same = prev.length === next.length;
  const out = next.map((m, i) => {
    const o = old.get(m.id);
    const keep = o && sameMessageSummary(o, m) ? o : m;
    if (same && keep !== prev[i]) same = false;
    return keep;
  });
  return same ? prev : out;
}

export function MailView() {
  const t = useT();
  const s = useApp();
  const mb = s.mailbox;
  const [list, setList] = useState<MessageSummary[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [limit, setLimit] = useState(PAGE);
  const [filters, setFilters] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [catCounts, setCatCounts] = useState<Record<string, number>>({});
  const [serverBusy, setServerBusy] = useState(false);
  const [addAccount, setAddAccount] = useState(false);
  const [searchText, setSearchText] = useState(s.search);
  const [adv, setAdv] = useState<AdvancedCriteria>(EMPTY_CRITERIA);
  const [advOpen, setAdvOpen] = useState(false);
  const [attKinds, setAttKinds] = useState<string[]>([]);
  const [attName, setAttName] = useState('');
  const [attNameDeb, setAttNameDeb] = useState('');
  const searchBoxRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = setTimeout(() => setAttNameDeb(attName), 250); return () => clearTimeout(h); }, [attName]);
  const lastChecked = useRef<number>(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  // Atualização automática silenciosa: sem indicador de carregamento e reaproveitando as linhas que não mudaram
  const tickRef = useRef(s.refreshTick);
  const accountsKey = s.accounts.map((a) => `${a.id}|${a.email}|${a.provider}`).join(',');

  const scopeIds = useMemo(() => {
    if (mb.scope === 'account' && mb.id) return [mb.id];
    if (mb.scope === 'space') return s.spaces.find((x) => x.id === mb.id)?.accountIds ?? [];
    if (mb.scope === 'provider') return s.accounts.filter((a) => a.provider === mb.id).map((a) => a.id);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mb.scope, mb.id, s.spaces, accountsKey]);

  // Debounce da busca
  useEffect(() => { const h = setTimeout(() => useApp.setState({ search: searchText }), 220); return () => clearTimeout(h); }, [searchText]);

  useEffect(() => {
    const syncSearch = () => setSearchText(useApp.getState().search);
    window.addEventListener('gcp:assistant-search', syncSearch);
    return () => window.removeEventListener('gcp:assistant-search', syncSearch);
  }, []);

  const isDrafts = mb.role === 'drafts' && !mb.folder;
  const showCats = s.settings.showCategories && mb.role === 'inbox' && !mb.folder && !mb.special && !mb.tag && !s.search && !criteriaActive(adv);

  const load = useCallback(async () => {
    const silent = tickRef.current !== s.refreshTick;
    tickRef.current = s.refreshTick;
    if (!silent) setLoading(true);
    try {
      if (isDrafts) {
        const d = await api.list<Draft>('drafts');
        setDrafts(d.filter((x) => !scopeIds || !x.accountId || scopeIds.includes(x.accountId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
        // Rascunhos do servidor (ex.: criados no Gmail web ou no celular)
        setList(await api.query({ accountIds: scopeIds, folderRole: 'drafts', limit, sort: s.settings.mailSort }).catch(() => []));
      } else {
        const q = buildQuery(mb, scopeIds, s.search, filters, s.settings.showCategories, { adv, attKinds, attName: attNameDeb, sort: s.settings.mailSort });
        q.limit = limit;
        const next = await api.query(q);
        setList((prev) => reuseRows(prev, next));
      }
    } catch (e) { s.toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mb, scopeIds, s.search, filters, limit, s.refreshTick, s.settings.showCategories, isDrafts, adv, attKinds, attNameDeb, s.settings.mailSort]);

  // Atualização instantânea da lista (favoritar, lido) antes da resposta do servidor
  useEffect(() => {
    const on = (e: Event) => {
      const { ids, patch } = (e as CustomEvent<{ ids: string[]; patch: Partial<MessageSummary> }>).detail;
      setList((l) => l.map((m) => (ids.includes(m.id) ? { ...m, ...patch } : m)));
    };
    window.addEventListener('gcp-msg-patch', on);
    return () => window.removeEventListener('gcp-msg-patch', on);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setChecked(new Set()); setLimit(PAGE); }, [mb, s.search]);

  // Contadores de não lidos por categoria (em paralelo)
  useEffect(() => {
    if (!showCats) return;
    let alive = true;
    (async () => {
      const enabled = s.categories.filter((x) => x.enabled);
      const vals = await Promise.all(enabled.map((c) => api.count({ accountIds: scopeIds, folderRole: 'inbox', category: c.id, unread: true }).catch(() => 0)));
      const next: Record<string, number> = {};
      enabled.forEach((c, i) => { next[c.id] = vals[i]; });
      if (alive) setCatCounts((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    })();
    return () => { alive = false; };
  }, [showCats, s.categories, scopeIds, s.refreshTick]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const myEmails = useMemo(() => new Set(s.accounts.map((a) => a.email.toLowerCase())), [accountsKey]);
  const items = useMemo(() => groupThreads(list, s.settings.groupThreads && !mb.special, myEmails), [list, s.settings.groupThreads, mb.special, myEmails]);
  const checkedMsgs = useMemo(() => items.filter((i) => checked.has(i.head.id)).flatMap((i) => i.members), [items, checked]);
  const selectedItem = items.find((i) => i.members.some((m) => m.id === s.selectedId));
  // A chave do leitor só muda quando o usuário abre outra conversa: a atualização automática da lista
  // (mensagem lida saindo do filtro, nova resposta chegando) não recria o leitor nem faz a tela piscar.
  const readerKeyRef = useRef<{ id: string | null; key: string }>({ id: null, key: 'none' });
  if (readerKeyRef.current.id !== s.selectedId) {
    const k = s.selectedId ? (selectedItem?.head.threadId ?? s.selectedId) : 'none';
    readerKeyRef.current = { id: s.selectedId, key: k };
  }
  const readerKey = readerKeyRef.current.key;

  // Puxar para atualizar: sincroniza só a(s) conta(s) da caixa aberta
  const ptrAccounts = scopeIds ?? s.accounts.map((a) => a.id);
  const ptrLabel = ptrAccounts.length === 1 ? (s.accounts.find((a) => a.id === ptrAccounts[0])?.email ?? '') : t('ptr.allAccounts', { n: ptrAccounts.length });
  const ptr = usePullToRefresh(async () => {
    const r = await syncAccounts(ptrAccounts);
    const n = r.reduce((acc, x) => acc + (x.newMessages || 0), 0);
    s.toast(n ? t('ptr.done', { n }) : t('ptr.upToDate'), 'success');
  });

  const onCheck = (item: ListItem, v: boolean, shift: boolean) => {
    const idx = items.indexOf(item);
    const next = new Set(checked);
    if (shift && lastChecked.current >= 0) {
      const [a, b] = [Math.min(idx, lastChecked.current), Math.max(idx, lastChecked.current)];
      for (let i = a; i <= b; i++) v ? next.add(items[i].head.id) : next.delete(items[i].head.id);
    } else v ? next.add(item.head.id) : next.delete(item.head.id);
    lastChecked.current = idx;
    setChecked(next);
  };

  // Atalhos estilo Gmail na lista
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, [contenteditable="true"]') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (useApp.getState().composer || document.querySelector('.modal-backdrop')) return;
      const idx = items.findIndex((i) => i.members.some((m) => m.id === useApp.getState().selectedId));
      const cur = idx >= 0 ? items[idx] : null;
      if (e.key === 'j' || e.key === 'ArrowDown') { const n = items[Math.min(items.length - 1, idx + 1)]; if (n) { s.select(n.head.id); e.preventDefault(); } }
      else if (e.key === 'k' || e.key === 'ArrowUp') { const n = items[Math.max(0, idx - 1)]; if (n) { s.select(n.head.id); e.preventDefault(); } }
      else if (!cur) return;
      else if (e.key === 'e') void mailActions.archive(cur.members);
      else if (e.key === 'v') openMoveDialog(cur.members);
      else if (e.key === '#' || e.key === 'Delete') void mailActions.trash(cur.members);
      else if (e.key === 's') void mailActions.star([cur.head], !cur.flagged);
      else if (e.key === 'u') { void mailActions.read(cur.members, false); s.select(null); }
      else if (e.key === 'r') void api.message(cur.head.id).then((full) => s.openComposer({ mode: 'reply', source: full }));
      else if (e.key === 'Escape') s.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items, s]);

  const title = (() => {
    if (mb.tag) return s.tags.find((x) => x.id === mb.tag)?.name ?? t('nav.tags');
    if (mb.special === 'starred') return t('nav.starred');
    if (mb.special === 'snoozed') return t('nav.snoozed');
    if (mb.special === 'attachments') return t('nav.attachments');
    if (mb.folder) return mb.folder.split('/').pop();
    const roleKey: Record<string, string> = { inbox: 'nav.inbox', sent: 'nav.sent', drafts: 'nav.drafts', archive: 'nav.archive', spam: 'nav.spam', trash: 'nav.trash', all: 'nav.all', flagged: 'nav.starred' };
    return t(roleKey[mb.role] ?? 'nav.inbox');
  })();
  const scopeLabel = mb.scope === 'account' ? accountLabel(s.accounts.find((a) => a.id === mb.id)) : mb.scope === 'space' ? s.spaces.find((x) => x.id === mb.id)?.name : t('nav.unified');

  const markAllRead = async () => {
    const q = buildQuery(mb, scopeIds, s.search, filters, s.settings.showCategories, { adv, attKinds, attName: attNameDeb, sort: s.settings.mailSort });
    setList((l) => l.map((m) => ({ ...m, seen: true })));
    try {
      const n = await api.markAllRead(q);
      s.toast(t('mail.markedRead', { n }), 'success');
    } catch (e) { s.toast(t('common.error', { e: String(e) }), 'error'); }
    s.refresh();
  };

  const toggleFilter = (f: string) => { const n = new Set(filters); n.has(f) ? n.delete(f) : n.add(f); setFilters(n); };

  // Mensagens mais antigas que as já baixadas: busca direto no servidor
  const [olderBusy, setOlderBusy] = useState(false);
  const olderRole = mb.folder ? null : (mb.role ?? 'inbox');
  const canFetchOlder = !mb.special && (!!mb.folder || ['inbox', 'sent', 'archive', 'spam', 'trash'].includes(olderRole ?? ''));
  const fetchOlder = async () => {
    setOlderBusy(true);
    try {
      const ids = scopeIds ?? s.accounts.map((a) => a.id);
      let n = 0;
      for (const id of ids) n += await api.fetchOlder(id, mb.folder ?? null, olderRole, 200).catch((e) => { s.toast(t('common.error', { e: String(e) }), 'error'); return 0; });
      s.refresh();
      if (n) { setLimit((l) => l + n); s.toast(t('mail.olderFetched', { n }), 'success'); }
      else s.toast(t('mail.noOlder'));
    } finally { setOlderBusy(false); }
  };

  /** Imprime/exporta os e-mails selecionados num documento só (ordem cronológica). */
  const exportSelected = async (kind: 'print' | 'pdf' | 'docx') => {
    const sorted = [...checkedMsgs].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const fulls = (await Promise.all(sorted.map((m) => api.message(m.id).catch(() => null)))).filter(Boolean) as MessageFull[];
    if (!fulls.length) return;
    const { runExport } = await import('../../lib/exportMail');
    const title = fulls.length === 1 ? fulls[0].subject : t('exp.selectionTitle', { n: fulls.length });
    await runExport(kind, fulls, { title });
  };

  const searchServer = async (term?: string) => {
    const query = (term ?? s.search ?? attNameDeb).trim();
    if (!query) return;
    setServerBusy(true);
    try {
      const ids = scopeIds ?? s.accounts.map((a) => a.id);
      const counts = await Promise.all(ids.map((id) => api.serverSearch(id, query).catch(() => 0)));
      const n = counts.reduce((a, b) => a + b, 0);
      s.refresh();
      s.toast(`${n} ✓`, 'success');
    } finally { setServerBusy(false); }
  };

  if (!s.accounts.length) {
    return (
      <>
        <Empty icon={<MailPlus size={30} />} title={t('mail.noAccounts.title')} text={t('mail.noAccounts.text')} action={<Button variant="primary" icon={<MailPlus size={17} />} onClick={() => setAddAccount(true)}>{t('nav.addAccount')}</Button>} />
        {addAccount && <Suspense fallback={null}><AccountDialog onClose={() => setAddAccount(false)} /></Suspense>}
      </>
    );
  }

  return (
    <div ref={rootRef} className={`mail pane-${s.settings.readingPane} ${s.selectedId ? 'has-selection' : ''} density-${s.settings.density}`}
      style={{ ['--list-w' as string]: `${s.settings.listWidth}px`, ['--list-h' as string]: `${s.settings.listHeight}px` }}>
      <section className="mail-list-pane">
        <div className="mail-head">
          <div className="mail-search" ref={searchBoxRef}>
            <Search size={17} className="mail-search-icon" />
            <input id="global-search" className="input" placeholder={t('nav.searchPlaceholder')} value={searchText} onChange={(e) => setSearchText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setSearchText(''); (e.target as HTMLInputElement).blur(); } else if (e.key === 'Enter' && searchText.trim() && !items.length && !serverBusy) { useApp.setState({ search: searchText }); void searchServer(searchText); } }} />
            {searchText && <button className="mail-search-clear" aria-label="Limpar" onClick={() => setSearchText('')}><X size={15} /></button>}
            <button className={`mail-search-adv ${criteriaActive(adv) ? 'on' : ''}`} aria-label={t('adv.title')} title={t('adv.title')} onClick={() => setAdvOpen(!advOpen)}><SlidersHorizontal size={16} /></button>
          </div>
          <div className="mail-title-row">
            <div className="grow">
              <h2 className="mail-title">{title}</h2>
              <span className="mail-scope muted">{scopeLabel}</span>
            </div>
            <div className="mail-filters">
              <button className={`filter-chip ${filters.has('unread') ? 'on' : ''}`} onClick={() => toggleFilter('unread')}><Mail size={14} />{t('mail.unreadOnly')}</button>
              <button className={`filter-chip ${filters.has('starred') ? 'on' : ''}`} onClick={() => toggleFilter('starred')}><Star size={14} />{t('mail.starredOnly')}</button>
              <button className={`filter-chip ${filters.has('attachments') ? 'on' : ''}`} onClick={() => toggleFilter('attachments')}><Paperclip size={14} /><span className="hide-sm">{t('mail.withAttachments')}</span></button>
              <button className={`filter-chip filter-chip-strong ${s.settings.groupThreads ? 'on' : ''}`} title={s.settings.groupThreads ? t('mail.ungroupHint') : t('mail.groupHint')} onClick={() => { const v = !s.settings.groupThreads; s.patchSettings({ groupThreads: v }); s.toast(v ? t('mail.groupedOn') : t('mail.groupedOff'), 'info'); }}>
                <Layers size={14} />{s.settings.groupThreads ? t('mail.grouped') : t('mail.ungrouped')}
              </button>
              <Menu align="right" width={250} trigger={(o) => <IconButton size="sm" label={t('mail.layout')} icon={s.settings.readingPane === 'bottom' ? <PanelBottom size={16} /> : s.settings.readingPane === 'off' ? <Square size={16} /> : <PanelRight size={16} />} onClick={o} />}
                items={[
                  { label: t('mail.paneRight'), icon: <PanelRight size={15} />, checked: s.settings.readingPane === 'right', onClick: () => s.patchSettings({ readingPane: 'right' }) },
                  { label: t('mail.paneBottom'), icon: <PanelBottom size={15} />, checked: s.settings.readingPane === 'bottom', onClick: () => s.patchSettings({ readingPane: 'bottom' }) },
                  { label: t('mail.paneOff'), icon: <Square size={15} />, checked: s.settings.readingPane === 'off', onClick: () => s.patchSettings({ readingPane: 'off' }) },
                  { divider: true, label: '' },
                  { label: t('mail.paneReset'), icon: <Columns2 size={15} />, onClick: () => s.patchSettings({ listWidth: 440, listHeight: 380 }) },
                ]} />
            </div>
          </div>
          {advOpen && <AdvancedSearch anchor={searchBoxRef.current} value={adv} initialWords={searchText} onApply={(c) => { setAdv(c); setAdvOpen(false); if (c.words.trim() && c.words.trim() === searchText.trim()) setSearchText(''); }} onClose={() => setAdvOpen(false)} />}
          {criteriaActive(adv) && (
            <div className="adv-active"><SlidersHorizontal size={14} /> {t('adv.active')} <button onClick={() => setAdvOpen(true)}>{t('common.edit')}</button><button onClick={() => setAdv(EMPTY_CRITERIA)}><X size={13} /></button></div>
          )}
          {mb.special === 'attachments' && <AttachmentFilters selected={attKinds} onChange={setAttKinds} name={attName} onName={setAttName} />}
          {showCats && (
            <div className="cat-btns" role="tablist">
              {s.categories.filter((c) => c.enabled).map((c) => (
                <button key={c.id} role="tab" aria-selected={mb.category === c.id} className={`cat-btn ${mb.category === c.id ? 'is-active' : ''}`} style={{ ['--cat' as string]: c.color, ['--cat-on' as string]: forWhiteText(c.color) }} onClick={() => s.setMailbox({ category: c.id })}>
                  <LIcon name={c.icon} size={16} />
                  <span>{categoryLabel(c.id, c.name, c.builtin, s.lang)}</span>
                  {!!catCounts[c.id] && <span className="cat-count">{catCounts[c.id]}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {checked.size > 0 && (
          <div className="bulk-bar">
            <button className="bulk-clear" onClick={() => setChecked(new Set())} aria-label={t('mail.clearSelection')} title={t('mail.clearSelection')}><X size={16} /></button>
            <span className="bulk-count" title={t('mail.selected', { n: checked.size })}><b>{checked.size}</b><span className="bulk-count-label">{t('mail.selectedShort')}</span></span>
            {checkedMsgs.some((m) => m.hasAttachments) && <AttachmentZipButton compact ids={checkedMsgs.filter((m) => m.hasAttachments).map((m) => m.id)} />}
            <div className="bulk-actions">
              <IconButton size="sm" label={t('mail.archive')} icon={<Archive size={16} />} onClick={() => { void mailActions.archive(checkedMsgs); setChecked(new Set()); }} />
              <IconButton size="sm" label={t('mail.delete')} icon={<Trash2 size={16} />} onClick={() => { void mailActions.trash(checkedMsgs); setChecked(new Set()); }} />
              {/* Um botão só: se todas as selecionadas já estão lidas, marca como não lidas (e vice-versa) */}
              {(() => {
                const allRead = checkedMsgs.length > 0 && checkedMsgs.every((m) => m.seen);
                return <IconButton size="sm" label={allRead ? t('mail.markUnread') : t('mail.markRead')} icon={allRead ? <Mail size={16} /> : <MailOpen size={16} />} onClick={() => void mailActions.read(checkedMsgs, !allRead)} />;
              })()}
              {(() => {
                const allStar = checkedMsgs.length > 0 && checkedMsgs.every((m) => m.flagged);
                return <IconButton size="sm" label={allStar ? t('mail.unstar') : t('mail.star')} icon={<Star size={16} fill={allStar ? 'currentColor' : 'none'} />} onClick={() => void mailActions.star(checkedMsgs, !allStar)} />;
              })()}
              <IconButton size="sm" label={t('move.action')} icon={<FolderInput size={16} />} onClick={() => openMoveDialog(checkedMsgs)} />
              <SnoozeButton msgs={checkedMsgs} size="sm" />
              <TagButton msgs={checkedMsgs} size="sm" />
              <IconButton size="sm" label={t('mail.toNeuro')} icon={<NeuroIcon size={16} />} onClick={() => mailActions.neuro(checkedMsgs)} />
              <Menu align="right" width={230} trigger={(o) => <IconButton size="sm" label={t('mail.category')} icon={<Inbox size={16} />} onClick={o} />} items={CategoryMenuItems(checkedMsgs)} />
              <Menu align="right" width={260} trigger={(o) => <IconButton size="sm" label={t('exp.selected')} icon={<FileDown size={16} />} onClick={o} />}
                items={[
                  { label: t('exp.print'), icon: <Printer size={15} />, onClick: () => void exportSelected('print') },
                  { label: t('exp.pdf'), icon: <FileDown size={15} />, onClick: () => void exportSelected('pdf') },
                  { label: t('exp.docx'), icon: <FileType2 size={15} />, onClick: () => void exportSelected('docx') },
                ]} />
            </div>
          </div>
        )}
        {!checked.size && items.length > 0 && (
          <div className="list-meta">
            <button className="list-meta-btn" onClick={() => setChecked(new Set(items.map((i) => i.head.id)))}><CheckSquare size={14} /> {t('mail.selectAll')}</button>
            {loading && <Spinner size={14} />}
            <span className="grow" />
            <button className="list-meta-btn" onClick={() => void markAllRead()} title={t('mail.markAllReadHint')}><MailCheck size={14} /> {t('mail.markAllRead')}</button>
            <Menu align="right" width={220} trigger={(o) => <button className="list-meta-btn" onClick={o}><ArrowDownUp size={14} /> {t(`sort.${s.settings.mailSort}`)}</button>}
              items={(['newest', 'oldest', 'sender', 'subject', 'size'] as const).map((k) => ({ label: t(`sort.${k}`), checked: s.settings.mailSort === k, onClick: () => s.patchSettings({ mailSort: k }) }))} />
          </div>
        )}

        <div className="mail-list-scroll" ref={ptr.ref} onScroll={(e) => {
          const el = e.currentTarget;
          if (!loading && list.length >= limit && el.scrollTop + el.clientHeight > el.scrollHeight - 300) setLimit(limit + PAGE);
        }}>
          {(ptr.pull > 0 || ptr.busy) && (
            <div className={`ptr ${ptr.ready ? 'is-ready' : ''} ${ptr.busy ? 'is-busy' : ''}`} style={{ height: ptr.pull }}>
              <RefreshCw size={18} style={{ transform: ptr.busy ? undefined : `rotate(${ptr.pull * 3}deg)` }} className={ptr.busy ? 'spin' : ''} />
              <span>{ptr.busy ? t('ptr.syncing', { a: ptrLabel }) : ptr.ready ? t('ptr.release') : t('ptr.pull')}</span>
            </div>
          )}
          {isDrafts ? (
            drafts.length || items.length ? (
              <div className="mlist">
                {drafts.map((d) => (
                  <div key={d.id} className="mrow" onClick={() => s.openComposer({ mode: d.mode, draftId: d.id })}>
                    <div className="mrow-lead"><span className="draft-icon"><FileText size={18} /></span></div>
                    <div className="mrow-main">
                      <div className="mrow-top"><span className="mrow-from ellipsis draft-label">{t('mail.draft')}</span><span className="mrow-from ellipsis">{d.to || '—'}</span><span className="mrow-date">{formatListDate(d.updatedAt, s.lang)}</span></div>
                      <div className="mrow-subject ellipsis">{d.subject || t('mail.noSubject')}</div>
                    </div>
                    <button className="mrow-star" aria-label={t('common.delete')} onClick={(e) => { e.stopPropagation(); void api.remove('drafts', d.id).then(load); }}><Trash2 size={16} /></button>
                  </div>
                ))}
                {items.length > 0 && <div className="section-label drafts-server-label">{t('mail.serverDrafts')}</div>}
                {items.length > 0 && <MessageList items={items} selectedId={s.selectedId} checked={checked} onOpen={(m) => void api.message(m.id).then((full) => s.openComposer({ mode: 'new', accountId: full.accountId, to: full.to.map((a) => a.email).join(', '), cc: full.cc?.map((a) => a.email).join(', '), subject: full.subject, html: full.html ?? full.text ?? '' }))} onCheck={onCheck} showAccount={mb.scope !== 'account'} />}
              </div>
            ) : <Empty icon={<FileText size={28} />} title={t('mail.empty.title')} text={t('mail.empty.text')} />
          ) : loading && !list.length ? (
            <div className="skeletons">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton-row"><span /><div><i /><i /><i /></div></div>)}</div>
          ) : items.length ? (
            <>
              <MessageList items={items} selectedId={s.selectedId} checked={checked} onOpen={(m) => s.select(m.id)} onCheck={onCheck} showAccount={mb.scope !== 'account'} />
              {list.length >= limit
                ? <div className="load-more"><Button size="sm" onClick={() => setLimit(limit + PAGE)}>{t('mail.loadMore')}</Button></div>
                : (s.search || (mb.special === 'attachments' && attNameDeb.trim()))
                  ? <div className="load-more load-older"><span className="muted">{t('mail.notFoundHint')}</span><Button size="sm" icon={<Server size={15} />} loading={serverBusy} onClick={() => void searchServer(s.search || attNameDeb)}>{t('mail.searchServer')}</Button></div>
                  : canFetchOlder && <div className="load-more load-older"><span className="muted">{t('mail.olderHint')}</span><Button size="sm" icon={<Server size={15} />} loading={olderBusy} onClick={() => void fetchOlder()}>{t('mail.fetchOlder')}</Button></div>}
            </>
          ) : (s.search || (mb.special === 'attachments' && attNameDeb.trim())) ? (
            <Empty icon={<Search size={28} />} title={t('mail.empty.search', { q: s.search || attNameDeb })} action={<Button icon={<Server size={16} />} loading={serverBusy} onClick={() => void searchServer(s.search || attNameDeb)}>{t('mail.searchServer')}</Button>} />
          ) : (
            <Empty icon={mb.special === 'snoozed' ? <Clock size={28} /> : <Inbox size={28} />} title={t('mail.empty.title')} text={t('mail.empty.text')}
              action={canFetchOlder ? <Button icon={<Server size={16} />} loading={olderBusy} onClick={() => void fetchOlder()}>{t('mail.fetchOlder')}</Button> : undefined} />
          )}
        </div>
      </section>
      {s.settings.readingPane !== 'off' && (
        <div className="mail-splitter" role="separator" aria-orientation={s.settings.readingPane === 'bottom' ? 'horizontal' : 'vertical'} title={t('mail.dragResize')}
          onDoubleClick={() => s.patchSettings({ listWidth: 440, listHeight: 380 })}
          onPointerDown={(e) => {
            const root = rootRef.current?.getBoundingClientRect();
            if (!root) return;
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            document.body.classList.add('is-resizing');
            const move = (ev: PointerEvent) => {
              if (s.settings.readingPane === 'bottom') useApp.getState().patchSettings({ listHeight: Math.round(Math.max(160, Math.min(root.height - 160, ev.clientY - root.top))) });
              else useApp.getState().patchSettings({ listWidth: Math.round(Math.max(300, Math.min(root.width - 320, ev.clientX - root.left))) });
            };
            const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); document.body.classList.remove('is-resizing'); };
            el.addEventListener('pointermove', move);
            el.addEventListener('pointerup', up);
          }} />
      )}
      <MoveFolderHost />
      <section className="mail-reader-pane">
        <Reader key={readerKey} onBack={() => s.select(null)} />
      </section>
    </div>
  );
}
