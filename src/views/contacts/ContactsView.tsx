import { useEffect, useMemo, useRef, useState } from 'react';
import { NeuroIcon } from '../../ui/NeuroIcon';
import {
  ArrowLeft, BookUser, Building2, CalendarPlus, Check, Download, FileSpreadsheet, HelpCircle, Inbox, Layers, Mail, MailX, MoreHorizontal, Network,
  Pencil, Phone, Plus, Search, Send, StickyNote, Tag as TagIcon, Trash2, Upload, UserPlus, Users, Wand2, X,
} from 'lucide-react';
import '../../i18n/contacts';
import './contacts.css';
import { useT, locales } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { segmentMembers } from '../../lib/contacts';
import type { Contact, MessageSummary, Segment } from '../../lib/types';
import { Avatar, Button, Empty, IconButton, Input, Menu, Modal, Segmented, Select, Spinner, Textarea, Toggle } from '../../ui';
import { pickTextFile, saveTextFile } from '../calendar/fileio';
import { openEventEditor } from '../calendar/calStore';
import { EventEditorHost } from '../calendar/EventEditor';
import { collectFromMail, contactsFromCsv, contactsFromVcf, contactsToCsv, contactsToVcf, isEmail, mergeDuplicates, newContactId, upsertContacts } from './contactsIO';
import { SegmentsPanel } from './SegmentsPanel';
import '../../i18n/sync';
import '../settings/sections/connections.css';
import { GoogleG, MicrosoftLogo } from '../../lib/sync/BrandIcons';

type Sort = 'name' | 'recent' | 'frequent';

export default function ContactsView() {
  const t = useT();
  const [tab, setTab] = useState<'contacts' | 'segments'>('contacts');
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const reload = async () => {
    const [c, s] = await Promise.all([api.list<Contact>('contacts'), api.list<Segment>('segments')]);
    setContacts(c.map((x) => ({ ...x, tags: x.tags ?? [] })));
    setSegments(s.map((x) => ({ ...x, rules: x.rules ?? [] })));
  };
  useEffect(() => { void reload(); }, []);

  if (!contacts) return <div className="boot"><Spinner /></div>;
  return (
    <div className="ct">
      <header className="ct-top">
        <div className="ct-top-title">
          <span className="ct-top-icon"><BookUser size={20} /></span>
          <h1>{t('ct.title')}</h1>
        </div>
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'contacts', label: t('ct.tab.contacts'), icon: <Users size={15} /> },
          { value: 'segments', label: t('ct.tab.segments'), icon: <Layers size={15} /> },
        ]} />
      </header>
      {tab === 'contacts'
        ? <ContactsPanel contacts={contacts} setContacts={setContacts} segments={segments} reloadSegments={reload} />
        : <SegmentsPanel contacts={contacts} segments={segments} setSegments={setSegments} />}
      <EventEditorHost />
    </div>
  );
}

function ContactsPanel({ contacts, setContacts, segments, reloadSegments }: { contacts: Contact[]; setContacts: (c: Contact[]) => void; segments: Segment[]; reloadSegments: () => Promise<void> }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const toast = useApp((s) => s.toast);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all'); // all | unsub | tag:<x> | seg:<id>
  const [sort, setSort] = useState<Sort>('name');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [segPick, setSegPick] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const autoCollected = useRef(false);

  const allTags = useMemo(() => [...new Set(contacts.flatMap((c) => c.tags))].sort(), [contacts]);

  // Primeira visita sem contatos: coleta automaticamente dos e-mails.
  useEffect(() => {
    if (autoCollected.current || contacts.length || !accounts.length) return;
    autoCollected.current = true;
    void collect(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = contacts;
    if (filter === 'unsub') list = list.filter((c) => c.unsubscribed);
    else if (filter.startsWith('tag:')) list = list.filter((c) => c.tags.includes(filter.slice(4)));
    else if (filter.startsWith('seg:')) { const s = segments.find((x) => x.id === filter.slice(4)); list = s ? segmentMembers(s, list) : []; }
    if (term) list = list.filter((c) => `${c.name} ${c.email} ${c.org ?? ''} ${c.tags.join(' ')} ${c.phone ?? ''} ${((c.emails as string[]) ?? []).join(' ')}`.toLowerCase().includes(term));
    const coll = new Intl.Collator(locales[lang], { sensitivity: 'base' });
    return [...list].sort((a, b) => sort === 'recent' ? (b.lastContact ?? '').localeCompare(a.lastContact ?? '') || coll.compare(a.name, b.name)
      : sort === 'frequent' ? (b.count ?? 0) - (a.count ?? 0) || coll.compare(a.name, b.name)
      : coll.compare(a.name || a.email, b.name || b.email));
  }, [contacts, q, filter, sort, segments, lang]);

  const letterOf = (c: Contact) => {
    const ch = (c.name || c.email).trim().charAt(0).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return /[A-Z]/.test(ch) ? ch : '#';
  };
  const letters = useMemo(() => (sort === 'name' ? [...new Set(filtered.map(letterOf))] : []), [filtered, sort]);
  const selected = contacts.find((c) => c.id === selectedId) ?? null;

  async function collect(silent = false) {
    setBusy(true);
    try {
      const [n, u, list] = await collectFromMail(contacts, accounts);
      setContacts(list);
      if (!silent || n) toast(t('ct.collected', { n, u }), 'success');
    } catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    finally { setBusy(false); }
  }

  const importFile = async (kind: 'csv' | 'vcf') => {
    const f = await pickTextFile(kind === 'csv' ? '.csv,text/csv' : '.vcf,text/vcard');
    if (!f) return;
    const drafts = kind === 'csv' ? contactsFromCsv(f.text) : contactsFromVcf(f.text);
    if (!drafts.length) { toast(t('ct.importEmpty'), 'error'); return; }
    setBusy(true);
    try {
      const [n, u, list] = await upsertContacts(contacts, drafts, 'import');
      setContacts(list);
      toast(t('ct.imported', { n, u }), 'success');
    } finally { setBusy(false); }
  };

  const exportFile = async (kind: 'csv' | 'vcf') => {
    const list = checked.size ? contacts.filter((c) => checked.has(c.id)) : filtered;
    const r = kind === 'csv'
      ? await saveTextFile('contatos-gcp-mail.csv', contactsToCsv(list), 'text/csv')
      : await saveTextFile('contatos-gcp-mail.vcf', contactsToVcf(list), 'text/vcard');
    if (r !== 'cancelled') toast(r === 'clipboard' ? t('cal.copiedClipboard') : t('ct.exported'), 'success');
  };

  const merge = async () => {
    const [n, list] = await mergeDuplicates(contacts);
    setContacts(list);
    toast(t('ct.merged', { n }), 'success');
  };

  const save = async (c: Contact, syncTargets?: { provider: 'google' | 'microsoft'; email: string }[]) => {
    await api.put('contacts', c);
    // [OAuth] envia o contato às contas Google/Microsoft escolhidas (e atualiza as já vinculadas)
    void import('../../lib/sync/engine').then((m) => m.queueRemoteChange('contact', c as unknown as Record<string, unknown> & { id: string }, syncTargets)).catch(() => {});
    const exists = contacts.some((x) => x.id === c.id);
    setContacts(exists ? contacts.map((x) => (x.id === c.id ? c : x)) : [...contacts, c]);
    setSelectedId(c.id);
    toast(t('ct.saved'), 'success');
  };

  const remove = async (ids: string[]) => {
    for (const id of ids) await api.remove('contacts', id);
    setContacts(contacts.filter((c) => !ids.includes(c.id)));
    setChecked(new Set());
    if (selectedId && ids.includes(selectedId)) setSelectedId(null);
  };

  const bulkTag = async () => {
    const tag = prompt(t('ct.bulkTagPrompt'))?.trim().toLowerCase();
    if (!tag) return;
    const next = contacts.map((c) => (checked.has(c.id) && !c.tags.includes(tag) ? { ...c, tags: [...c.tags, tag] } : c));
    for (const c of next) if (checked.has(c.id)) await api.put('contacts', c);
    setContacts(next);
  };

  const addToSegment = async (seg: Segment) => {
    const next = { ...seg, contactIds: [...new Set([...(seg.contactIds ?? []), ...checked])] };
    await api.put('segments', next);
    await reloadSegments();
    setSegPick(false);
    toast(t('sg.saved'), 'success');
  };

  const toggleCheck = (id: string) => {
    const s = new Set(checked);
    if (s.has(id)) s.delete(id); else s.add(id);
    setChecked(s);
  };

  const composeTo = (list: Contact[]) => {
    useApp.getState().openComposer({ mode: 'new', to: list.map((c) => (c.name ? `${c.name} <${c.email}>` : c.email)).join(', ') });
  };

  const jump = (L: string) => {
    const el = listRef.current?.querySelector(`[data-letter="${L}"]`);
    el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const filterOptions = [
    { value: 'all', label: t('ct.filter.all') },
    { value: 'unsub', label: t('ct.filter.unsub') },
    ...segments.map((s) => ({ value: `seg:${s.id}`, label: t('ct.filter.segment', { s: s.name }) })),
    ...allTags.map((tg) => ({ value: `tag:${tg}`, label: `# ${tg}` })),
  ];

  let lastLetter = '';
  return (
    <div className={`ct-body ${selected ? 'has-detail' : ''}`}>
      <section className="ct-listpane">
        <div className="ct-toolbar">
          <Input icon={<Search size={16} />} placeholder={t('ct.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('ct.search')}
            right={q ? <IconButton size="sm" label={t('common.close')} icon={<X size={14} />} onClick={() => setQ('')} /> : undefined} />
          <div className="ct-toolbar-row">
            <Select value={filter} onChange={setFilter} options={filterOptions} className="ct-filter" />
            <Select value={sort} onChange={setSort} options={[{ value: 'name', label: t('ct.sort.name') }, { value: 'recent', label: t('ct.sort.recent') }, { value: 'frequent', label: t('ct.sort.frequent') }]} className="ct-sort" />
            <IconButton label={t('ct.new')} icon={<UserPlus size={18} />} className="bordered" onClick={() => setEditing({ id: newContactId(), name: '', email: '', tags: [], source: 'manual', createdAt: new Date().toISOString() })} />
            <Menu align="right" width={260} trigger={(open) => <IconButton label={t('ct.more')} icon={busy ? <Spinner size={16} /> : <MoreHorizontal size={18} />} className="bordered" onClick={open} />} items={[
              { label: t('ct.collect'), icon: <Wand2 size={15} />, onClick: () => void collect() },
              { divider: true, label: '' },
              { label: t('ct.importCsv'), icon: <FileSpreadsheet size={15} />, onClick: () => void importFile('csv') },
              { label: t('ct.importVcf'), icon: <Upload size={15} />, onClick: () => void importFile('vcf') },
              { label: t('ct.exportCsv'), icon: <Download size={15} />, onClick: () => void exportFile('csv') },
              { label: t('ct.exportVcf'), icon: <Download size={15} />, onClick: () => void exportFile('vcf') },
              { divider: true, label: '' },
              { label: t('ct.merge'), icon: <Users size={15} />, onClick: () => void merge() },
              { label: t('ct.syncInfo'), icon: <HelpCircle size={15} />, onClick: () => setHelp(true) },
            ]} />
          </div>
        </div>

        {checked.size > 0 ? (
          <div className="ct-bulk">
            <span className="ct-bulk-count">{t('ct.selected', { n: checked.size })}</span>
            <IconButton size="sm" label={t('ct.bulkCompose')} icon={<Send size={15} />} onClick={() => composeTo(contacts.filter((c) => checked.has(c.id)))} />
            <IconButton size="sm" label={t('ct.bulkTag')} icon={<TagIcon size={15} />} onClick={() => void bulkTag()} />
            <IconButton size="sm" label={t('ct.bulkSegment')} icon={<Layers size={15} />} onClick={() => setSegPick(true)} />
            <IconButton size="sm" label={t('ct.bulkDelete')} icon={<Trash2 size={15} />} className="ct-danger" onClick={() => { if (confirm(t('ct.bulkDeleteConfirm', { n: checked.size }))) void remove([...checked]); }} />
            <span className="grow" />
            <button className="ct-link" onClick={() => setChecked(new Set(filtered.map((c) => c.id)))}>{t('ct.selectAll')}</button>
            <IconButton size="sm" label={t('ct.clearSel')} icon={<X size={15} />} onClick={() => setChecked(new Set())} />
          </div>
        ) : (
          <div className="ct-meta">{t('ct.count', { n: filtered.length })}</div>
        )}

        <div className="ct-list-wrap">
          <div className="ct-list" ref={listRef} role="listbox" aria-label={t('ct.title')}>
            {!contacts.length && (
              <Empty icon={<Users size={28} />} title={t('ct.empty')} text={t('ct.emptyText')}
                action={<div className="row wrap" style={{ justifyContent: 'center' }}>
                  <Button variant="primary" icon={<Wand2 size={16} />} loading={busy} onClick={() => void collect()}>{t('ct.collect')}</Button>
                  <Button icon={<FileSpreadsheet size={16} />} onClick={() => void importFile('csv')}>{t('ct.importCsv')}</Button>
                </div>} />
            )}
            {!!contacts.length && !filtered.length && <Empty icon={<Search size={26} />} title={t('ct.noResults')} />}
            {filtered.map((c) => {
              const L = letterOf(c);
              const head = sort === 'name' && L !== lastLetter;
              lastLetter = L;
              return (
                <div key={c.id}>
                  {head && <div className="ct-letter" data-letter={L}>{L}</div>}
                  <div className={`ct-row ${selectedId === c.id ? 'is-active' : ''} ${checked.has(c.id) ? 'is-checked' : ''}`} role="option" aria-selected={selectedId === c.id}
                    onClick={() => setSelectedId(c.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSelectedId(c.id); }}>
                    <button className={`ct-check ${checked.has(c.id) ? 'on' : ''}`} role="checkbox" aria-checked={checked.has(c.id)} aria-label={c.name}
                      onClick={(e) => { e.stopPropagation(); toggleCheck(c.id); }}>
                      {checked.has(c.id) ? <Check size={14} /> : <Avatar name={c.name} email={c.email} size={34} />}
                    </button>
                    <div className="ct-row-text">
                      <strong className="ellipsis">{c.name || c.email}{c.unsubscribed && <MailX size={13} className="ct-unsub-icon" aria-label={t('ct.unsub')} />}</strong>
                      <span className="ellipsis">{c.email}{c.org ? ` · ${c.org}` : ''}</span>
                    </div>
                    <div className="ct-row-tags">
                      {c.tags.slice(0, 2).map((tg) => <span key={tg} className="chip ct-tag">{tg}</span>)}
                      {!!c.count && sort === 'frequent' && <span className="badge">{c.count}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {letters.length > 4 && (
            <nav className="ct-index" aria-label="A–Z">
              {letters.map((L) => <button key={L} onClick={() => jump(L)}>{L}</button>)}
            </nav>
          )}
        </div>
      </section>

      <section className="ct-detailpane">
        {selected
          ? <ContactDetail key={selected.id} c={selected} onBack={() => setSelectedId(null)} onEdit={() => setEditing(selected)} onSave={save}
              onDelete={() => { if (confirm(t('ct.deleteConfirm'))) { void remove([selected.id]); toast(t('ct.deleted')); } }} segments={segments} reloadSegments={reloadSegments} />
          : <Empty icon={<BookUser size={28} />} title={t('ct.pick')} text={t('ct.pickText')} />}
      </section>

      {editing && <ContactEditor c={editing} contacts={contacts} onClose={() => setEditing(null)} onSave={(c, targets) => { void save(c, targets); setEditing(null); }} />}
      {help && (
        <Modal open onClose={() => setHelp(false)} title={t('ct.syncInfo')} icon={<HelpCircle size={20} />} width={520}
          footer={<Button variant="primary" onClick={() => setHelp(false)}>{t('common.close')}</Button>}>
          <p className="ct-help">{t('ct.syncText')}</p>
        </Modal>
      )}
      {segPick && (
        <Modal open onClose={() => setSegPick(false)} title={t('ct.bulkSegment')} icon={<Layers size={20} />} width={420}>
          <div className="col">
            {!segments.length && <p className="muted">{t('sg.emptyText')}</p>}
            {segments.map((s) => (
              <button key={s.id} className="ct-seg-pick" style={{ ['--chip' as string]: s.color }} onClick={() => void addToSegment(s)}>
                <span className="chip">{s.name}</span><span className="muted">{t('sg.members', { n: segmentMembers(s, contacts).length })}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function ContactDetail({ c, onBack, onEdit, onSave, onDelete, segments, reloadSegments }: { c: Contact; onBack: () => void; onEdit: () => void; onSave: (c: Contact) => Promise<void>; onDelete: () => void; segments: Segment[]; reloadSegments?: () => Promise<void> }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [history, setHistory] = useState<MessageSummary[] | null>(null);
  const [tagInput, setTagInput] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      const [a, b] = await Promise.all([
        api.query({ folderRole: 'all', text: `from:${c.email}`, limit: 30 }).catch(() => []),
        api.query({ folderRole: 'all', text: `to:${c.email}`, limit: 30 }).catch(() => []),
      ]);
      const map = new Map<string, MessageSummary>();
      for (const m of [...a, ...b]) map.set(m.id, m);
      if (alive) setHistory([...map.values()].sort((x, y) => y.date.localeCompare(x.date)));
    })();
    return () => { alive = false; };
  }, [c.email]);

  const inSegments = segments.filter((s) => segmentMembers(s, [c]).length);
  const addTag = () => {
    const v = tagInput.trim().toLowerCase();
    if (!v || c.tags.includes(v)) { setTagInput(''); return; }
    void onSave({ ...c, tags: [...c.tags, v] });
    setTagInput('');
  };
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(locales[lang], { day: '2-digit', month: 'short', year: 'numeric' });
  const extra = (c.emails as string[] | undefined) ?? [];

  return (
    <div className="ct-detail">
      <div className="ct-detail-bar">
        <IconButton className="ct-back" label={t('common.back')} icon={<ArrowLeft size={18} />} onClick={onBack} />
        <span className="grow" />
        <IconButton label={t('common.edit')} icon={<Pencil size={17} />} onClick={onEdit} />
        <IconButton label={t('common.delete')} icon={<Trash2 size={17} />} className="ct-danger" onClick={onDelete} />
      </div>
      <div className="ct-hero">
        <Avatar name={c.name} email={c.email} size={72} />
        <div className="ct-hero-text">
          <h2>{c.name || c.email}</h2>
          <a href={`mailto:${c.email}`} onClick={(e) => { e.preventDefault(); useApp.getState().openComposer({ mode: 'new', to: c.name ? `${c.name} <${c.email}>` : c.email }); }}>{c.email}</a>
          <span className="ct-hero-meta">
            {t(`ct.source.${c.source}`)}
            {!!c.count && ` · ${t(c.count === 1 ? 'ct.messagesCount1' : 'ct.messagesCount', { n: c.count })}`}
            {c.lastContact && ` · ${t('ct.lastContact', { d: fmt(c.lastContact) })}`}
          </span>
        </div>
      </div>
      <div className="ct-actions">
        <Button variant="primary" icon={<Mail size={16} />} onClick={() => useApp.getState().openComposer({ mode: 'new', to: c.name ? `${c.name} <${c.email}>` : c.email })}>{t('ct.compose')}</Button>
        <Button icon={<NeuroIcon size={16} />} disabled={!history?.length} onClick={() => useApp.getState().sendToNeuro((history ?? []).map((m) => m.id))}>{t('ct.neuro')}</Button>
        <Button icon={<CalendarPlus size={16} />} onClick={() => openEventEditor({ attendees: [c.email], title: c.name })}>{t('ct.event')}</Button>
      </div>

      <dl className="ct-fields">
        {extra.length > 0 && <><dt><Mail size={15} />{t('ct.otherEmails')}</dt><dd>{extra.join(', ')}</dd></>}
        {c.phone && <><dt><Phone size={15} />{t('ct.phone')}</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></>}
        {c.org && <><dt><Building2 size={15} />{t('ct.org')}</dt><dd>{c.org}</dd></>}
        {c.notes && <><dt><StickyNote size={15} />{t('ct.notes')}</dt><dd className="ct-notes">{c.notes}</dd></>}
        <dt><TagIcon size={15} />{t('ct.tags')}</dt>
        <dd>
          <div className="ct-tags-edit">
            {c.tags.map((tg) => (
              <span key={tg} className="chip ct-tag">{tg}
                <button aria-label={`${t('common.delete')} ${tg}`} onClick={() => void onSave({ ...c, tags: c.tags.filter((x) => x !== tg) })}><X size={11} /></button>
              </span>
            ))}
            <input className="ct-tag-input" placeholder={t('ct.tagsPh')} value={tagInput} onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); } }} onBlur={addTag} />
          </div>
        </dd>
        <dt><Layers size={15} />{t('ct.tab.segments')}</dt>
        <dd className="row wrap ct-seg-picker">
          {segments.map((sg) => {
            const fixed = (sg.contactIds ?? []).includes(c.id);
            const member = inSegments.some((x) => x.id === sg.id);
            const auto = member && !fixed;
            return (
              <button key={sg.id} type="button" className={`ct-seg-btn ${member ? 'is-on' : ''}`} style={{ ['--chip' as string]: sg.color }} disabled={auto}
                title={auto ? 'Incluído automaticamente pelas regras do segmento' : member ? 'Remover deste segmento' : 'Adicionar a este segmento'}
                onClick={async () => {
                  const ids = new Set(sg.contactIds ?? []);
                  if (fixed) ids.delete(c.id); else ids.add(c.id);
                  await api.put('segments', { ...sg, contactIds: [...ids] });
                  await reloadSegments?.();
                }}>
                {member ? '✓ ' : '+ '}{sg.name}{auto ? ' · auto' : ''}
              </button>
            );
          })}
          <button type="button" className="ct-seg-btn ct-seg-new" onClick={async () => {
            const name = prompt(t('ct.newSegmentName'));
            if (!name?.trim()) return;
            await api.put('segments', { id: `seg-${Date.now().toString(36)}`, name: name.trim(), color: '#5e3feb', icon: 'users', rules: [], matchAll: true, contactIds: [c.id] });
            await reloadSegments?.();
          }}>+ {t('ct.newSegment')}</button>
        </dd>
      </dl>

      <div className="ct-unsub">
        <Toggle checked={!!c.unsubscribed} onChange={(v) => void onSave({ ...c, unsubscribed: v || undefined })} label={t('ct.unsub')} description={t('ct.unsubDesc')} />
      </div>

      <h3 className="ct-sub"><Inbox size={15} />{t('ct.history')}</h3>
      {!history ? <Spinner /> : !history.length ? <p className="muted ct-nohist">{t('ct.noHistory')}</p> : (
        <ul className="ct-history">
          {history.slice(0, 20).map((m) => (
            <li key={m.id}>
              <button onClick={() => { const st = useApp.getState(); st.setMailbox({ scope: 'all', role: 'all' }, true); st.select(m.id); }}>
                <span className={`ct-hist-dir ${m.from.email.toLowerCase() === c.email.toLowerCase() ? 'in' : 'out'}`}>{m.from.email.toLowerCase() === c.email.toLowerCase() ? <Inbox size={13} /> : <Send size={13} />}</span>
                <span className="ct-hist-text"><strong className="ellipsis">{m.subject || '—'}</strong><span className="ellipsis">{m.snippet}</span></span>
                <time>{fmt(m.date)}</time>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ContactEditor({ c, contacts, onClose, onSave }: { c: Contact; contacts: Contact[]; onClose: () => void; onSave: (c: Contact, targets?: { provider: 'google' | 'microsoft'; email: string }[]) => void }) {
  const t = useT();
  // [OAuth] contas Google/Microsoft conectadas que podem receber o contato
  const [syncAccounts, setSyncAccounts] = useState<{ provider: 'google' | 'microsoft'; email: string }[]>([]);
  const [targets, setTargets] = useState<Set<string>>(() => new Set((c.remoteRefs ?? []).map((r) => `${r.provider}:${r.accountEmail}`)));
  useEffect(() => { void import('../../lib/sync/engine').then((m) => m.getConfig()).then((cfg) => setSyncAccounts(cfg.accounts.filter((a) => a.contacts).map((a) => ({ provider: a.provider, email: a.email })))).catch(() => {}); }, []);
  const isNew = !contacts.some((x) => x.id === c.id);
  const [d, setD] = useState<Contact>(c);
  const [emails, setEmails] = useState(((c.emails as string[] | undefined) ?? []).join(', '));
  const [tags, setTags] = useState(c.tags.join(', '));
  const [err, setErr] = useState('');
  const submit = () => {
    const email = d.email.trim().toLowerCase();
    if (!isEmail(email)) { setErr(t('ct.invalidEmail')); return; }
    if (contacts.some((x) => x.id !== d.id && x.email.toLowerCase() === email)) { setErr(t('ct.duplicate')); return; }
    const extra = emails.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter((e) => isEmail(e) && e !== email);
    onSave({ ...d, email, name: d.name.trim() || email.split('@')[0], emails: extra.length ? extra : undefined, tags: [...new Set(tags.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))] },
      syncAccounts.filter((a) => targets.has(`${a.provider}:${a.email}`)));
  };
  return (
    <Modal open onClose={onClose} width={560} title={isNew ? t('ct.new') : t('ct.edit')} icon={<UserPlus size={20} />}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" onClick={submit}>{t('common.save')}</Button></>}>
      <form className="ct-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Input label={t('ct.name')} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} autoFocus />
        <Input label={t('ct.email')} type="email" icon={<Mail size={16} />} value={d.email} onChange={(e) => { setD({ ...d, email: e.target.value }); setErr(''); }} error={err || undefined} />
        <Input label={t('ct.otherEmails')} value={emails} onChange={(e) => setEmails(e.target.value)} />
        <div className="ct-form-2">
          <Input label={t('ct.phone')} icon={<Phone size={16} />} value={d.phone ?? ''} onChange={(e) => setD({ ...d, phone: e.target.value || undefined })} />
          <Input label={t('ct.org')} icon={<Building2 size={16} />} value={d.org ?? ''} onChange={(e) => setD({ ...d, org: e.target.value || undefined })} />
        </div>
        <Input label={t('ct.tags')} icon={<TagIcon size={16} />} value={tags} onChange={(e) => setTags(e.target.value)} hint="patrocinador, imprensa, edital-2027" />
        <Textarea label={t('ct.notes')} rows={3} value={d.notes ?? ''} onChange={(e) => setD({ ...d, notes: e.target.value || undefined })} />
        <Toggle checked={!!d.unsubscribed} onChange={(v) => setD({ ...d, unsubscribed: v || undefined })} label={t('ct.unsub')} description={t('ct.unsubDesc')} />
        {syncAccounts.length > 0 && (
          <div className="field">
            <span className="field-label">{t('sync.syncTo')}</span>
            <div className="ct-sync-targets">
              {syncAccounts.map((a) => {
                const k = `${a.provider}:${a.email}`;
                return (
                  <label key={k} className="ct-sync-target">
                    <input type="checkbox" checked={targets.has(k)} onChange={(e) => { const n = new Set(targets); if (e.target.checked) n.add(k); else n.delete(k); setTargets(n); }} />
                    {a.provider === 'google' ? <GoogleG size={16} /> : <MicrosoftLogo size={14} />} {a.email}
                  </label>
                );
              })}
            </div>
            <span className="field-hint">{t('sync.syncToHint')}</span>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

