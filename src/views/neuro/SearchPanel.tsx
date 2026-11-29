import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckSquare, Eye, Layers, Link2, Paperclip, Plus, Search, Square, Star, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { MessageSummary } from '../../lib/types';
import { useApp } from '../../store/app';
import { useT, locales } from '../../i18n';
import { mailKind } from '../../lib/mailIcons';
import { Button, Input, Select, Spinner } from '../../ui';
import { LIcon } from '../../ui/LIcon';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { groupMembers, useNeuro } from './store';
import { useQuickLook } from './QuickLook';

export function SearchPanel({ onLink, onGroup, onAdded }: { onLink: (msgs: MessageSummary[]) => void; onGroup: (msgs: MessageSummary[]) => void; onAdded: (nodeIds: string[]) => void }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const tags = useApp((s) => s.tags);
  const categories = useApp((s) => s.categories);
  const refreshTick = useApp((s) => s.refreshTick);
  const nodes = useNeuro((s) => s.nodes);
  const addMails = useNeuro((s) => s.addMails);
  const [text, setText] = useState('');
  const [account, setAccount] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [range, setRange] = useState<'any' | '7' | '30' | '365'>('any');
  const [results, setResults] = useState<MessageSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const last = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const h = setTimeout(async () => {
      try {
        const list = await api.query({ folderRole: 'all', text: text.trim() || undefined, accountIds: account ? [account] : undefined, category: category || undefined, tag: tag || undefined, limit: 200 });
        const min = range === 'any' ? 0 : Date.now() - Number(range) * 86400_000;
        if (alive) setResults(list.filter((m) => new Date(m.date).getTime() >= min));
      } catch { if (alive) setResults([]); }
      finally { if (alive) setLoading(false); }
    }, 220);
    return () => { alive = false; clearTimeout(h); };
  }, [text, account, category, tag, range, refreshTick]);

  const onMap = useMemo(() => new Set(nodes.filter((n) => n.kind === 'mail').map((n) => n.ref)), [nodes]);
  const groups = useNeuro((s) => s.groups);
  const pool = useNeuro((s) => s.pool);
  const inGroup = useMemo(() => {
    const m = new Map<string, string>();
    const all = [...pool.values()];
    for (const g of groups) for (const x of groupMembers(g, all)) if (!m.has(x.id)) m.set(x.id, g.name);
    return m;
  }, [groups, pool]);
  const known = useRef(new Map<string, MessageSummary>());
  for (const m of results) known.current.set(m.id, m);
  const selMsgs = sel.map((id) => known.current.get(id)).filter((m): m is MessageSummary => !!m);
  const fmt = useMemo(() => new Intl.DateTimeFormat(locales[lang], { day: '2-digit', month: 'short' }), [lang]);

  const toggle = (i: number, e: React.MouseEvent) => {
    const id = results[i].id;
    if (e.shiftKey && last.current != null) {
      const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)];
      const ids = results.slice(a, b + 1).map((m) => m.id);
      setSel([...new Set([...sel, ...ids])]);
    } else setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
    last.current = i;
  };

  const add = async () => {
    const added = await addMails(selMsgs);
    setSel([]);
    onAdded(added.map((n) => n.id));
    useApp.getState().toast(t('neuro.added', { n: selMsgs.length }), 'success');
  };

  // Prévia rápida: Espaço abre os selecionados (ou o último clicado/realçado)
  const hover = useRef<number | null>(null);
  const preview = (from?: number) => {
    const ql = useQuickLook.getState();
    if (from == null && sel.length > 1) { ql.open(sel); return; }
    if (from == null && sel.length === 1) { const k = results.findIndex((m) => m.id === sel[0]); if (k >= 0) { ql.open(results.map((m) => m.id), k); return; } }
    const i = from ?? hover.current ?? last.current ?? 0;
    if (results.length) ql.open(results.map((m) => m.id), i);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== ' ' || (e.target as HTMLElement).closest('input, textarea, select')) return;
    e.preventDefault();
    e.stopPropagation();
    preview();
  };

  return (
    <div className="nm-search" tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="nm-panel-head">
        <h3><Search size={16} /> {t('neuro.searchTitle')}</h3>
      </div>
      <Input icon={<Search size={16} />} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('neuro.searchPh')} aria-label={t('neuro.searchTitle')}
        right={text ? <button className="icon-btn icon-btn-sm" aria-label={t('common.close')} onClick={() => setText('')}><X size={14} /></button> : undefined} />
      <div className="nm-filters">
        <Select value={account} onChange={setAccount} label={t('neuro.account')} options={[{ value: '', label: t('neuro.allAccounts') }, ...accounts.map((a) => ({ value: a.id, label: a.email }))]} />
        <Select value={category} onChange={setCategory} options={[{ value: '', label: t('neuro.allCategories') }, ...categories.map((c) => ({ value: c.id, label: t(`cat.${c.id}`) === `cat.${c.id}` ? c.name : t(`cat.${c.id}`) }))]} />
        <Select value={tag} onChange={setTag} options={[{ value: '', label: t('neuro.allTags') }, ...tags.map((x) => ({ value: x.id, label: x.name }))]} />
        <Select value={range} onChange={setRange} options={[{ value: 'any', label: t('neuro.anyDate') }, { value: '7', label: t('neuro.last7') }, { value: '30', label: t('neuro.last30') }, { value: '365', label: t('neuro.last365') }]} />
      </div>
      <div className="nm-results-bar">
        <span className="muted">{loading ? <Spinner size={14} /> : sel.length ? t('neuro.selected', { n: sel.length }) : t('neuro.results', { n: results.length })}</span>
        <span className="grow" />
        {results.some((m) => !sel.includes(m.id)) && (
          <button className="nm-linkbtn" onClick={() => setSel([...new Set([...sel, ...results.map((m) => m.id)])])}>{t('neuro.selectAll')}</button>
        )}
        {sel.length > 0 && <button className="nm-linkbtn" onClick={() => setSel([])}>{t('neuro.clearSel')}</button>}
      </div>
      <div className="nm-results" role="listbox" aria-multiselectable="true">
        {!loading && !results.length && <div className="nm-noresults muted">{t('neuro.noResults')}</div>}
        {results.map((m, i) => {
          const k = mailKind(m);
          const on = sel.includes(m.id);
          const acc = accounts.find((a) => a.id === m.accountId);
          return (
            <div key={m.id} role="option" aria-selected={on} className={`nm-result ${on ? 'is-on' : ''}`} onClick={(e) => { toggle(i, e); (e.currentTarget.closest('.nm-search') as HTMLElement | null)?.focus({ preventScroll: true }); }}
              onMouseEnter={() => { hover.current = i; }}
              onDoubleClick={() => { void addMails([m]).then((n) => onAdded(n.map((x) => x.id))); }}>
              <span className="nm-check">{on ? <CheckSquare size={17} /> : <Square size={17} />}</span>
              <span className="nm-kind" style={{ ['--kind' as string]: k.color }}><LIcon name={k.icon} size={16} /></span>
              <button className="nm-eye" title={t('neuro.preview')} aria-label={t('neuro.preview')} onClick={(e) => { e.stopPropagation(); preview(i); }}><Eye size={15} /></button>
              <span className="nm-result-main">
                <span className="nm-result-top">
                  <strong className={`ellipsis ${m.seen ? '' : 'is-unread'}`}>{m.from.name || m.from.email}</strong>
                  <span className="nm-date">{fmt.format(new Date(m.date))}</span>
                </span>
                <span className="nm-addr ellipsis">{m.from.email}</span>
                <span className="nm-subj ellipsis">{m.subject}</span>
                <span className="nm-meta">
                  {acc && <span className="nm-acc" title={acc.email}><ProviderIcon id={acc.provider} size={14} />{acc.email.split('@')[0]}</span>}
                  {m.flagged && <Star size={12} className="nm-star" />}
                  {m.hasAttachments && <Paperclip size={12} className="muted" />}
                  {m.tags.map((id) => { const tg = tags.find((x) => x.id === id); return tg ? <span key={id} className="chip" style={{ ['--chip' as string]: tg.color }}>{tg.name}</span> : null; })}
                  {onMap.has(m.id) && <span className="badge badge-accent">{t('neuro.onMap')}</span>}
                  {inGroup.has(m.id) && <span className="badge badge-accent" title={inGroup.get(m.id)}><Layers size={11} /> {inGroup.get(m.id)!.slice(0, 18)}</span>}
                </span>
              </span>
            </div>
          );
        })}
      </div>
      {sel.length > 0 && (
        <div className="nm-actions">
          <Button variant="primary" size="sm" icon={<Plus size={15} />} onClick={() => void add()}>{t('neuro.addToMap')}</Button>
          <Button size="sm" icon={<Link2 size={15} />} onClick={() => { onLink(selMsgs); setSel([]); }}>{t('neuro.linkSelected')}</Button>
          <Button size="sm" icon={<Layers size={15} />} onClick={() => { onGroup(selMsgs); setSel([]); }}>{t('neuro.groupSelected')}</Button>
        </div>
      )}
    </div>
  );
}
