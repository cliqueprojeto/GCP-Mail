import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Layers, Megaphone, Plus, Search, Send, Trash2, UserPlus, X } from 'lucide-react';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { segmentMembers } from '../../lib/contacts';
import type { Contact, Segment, SegmentRule } from '../../lib/types';
import { Avatar, Button, Empty, IconButton, Input, Segmented, Select } from '../../ui';
import { ICON_CHOICES, LIcon } from '../../ui/LIcon';

const COLORS = ['#5e3feb', '#2563eb', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777'];

export function SegmentsPanel({ contacts, segments, setSegments }: { contacts: Contact[]; segments: Segment[]; setSegments: (s: Segment[]) => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [selId, setSelId] = useState<string | null>(segments[0]?.id ?? null);
  const [draft, setDraft] = useState<Segment | null>(null);
  const current = segments.find((s) => s.id === selId) ?? null;

  useEffect(() => { setDraft(current ? { ...current, rules: [...current.rules], contactIds: [...(current.contactIds ?? [])] } : null); }, [selId, segments]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = () => {
    const s: Segment = { id: `sg-${Date.now().toString(36)}`, name: '', color: COLORS[segments.length % COLORS.length], icon: 'users', rules: [{ field: 'tag', op: 'contains', value: '' }], matchAll: true, contactIds: [] };
    setSelId(null);
    setDraft(s);
  };
  const save = async () => {
    if (!draft) return;
    const s = { ...draft, name: draft.name.trim() || t('sg.new'), rules: draft.rules.filter((r) => r.value.trim()) };
    await api.put('segments', s);
    const exists = segments.some((x) => x.id === s.id);
    setSegments(exists ? segments.map((x) => (x.id === s.id ? s : x)) : [...segments, s]);
    setSelId(s.id);
    toast(t('sg.saved'), 'success');
  };
  const remove = async () => {
    if (!draft || !confirm(t('sg.deleteConfirm'))) return;
    await api.remove('segments', draft.id);
    const rest = segments.filter((x) => x.id !== draft.id);
    setSegments(rest);
    setSelId(rest[0]?.id ?? null);
    setDraft(null);
  };

  return (
    <div className={`ct-body sg ${draft ? 'has-detail' : ''}`}>
      <section className="ct-listpane">
        <div className="ct-toolbar"><Button variant="primary" block icon={<Plus size={16} />} onClick={create}>{t('sg.new')}</Button></div>
        <div className="ct-list sg-list">
          {!segments.length && <Empty icon={<Layers size={28} />} title={t('sg.empty')} text={t('sg.emptyText')} />}
          {segments.map((s) => {
            const n = segmentMembers(s, contacts).length;
            return (
              <button key={s.id} className={`sg-item ${selId === s.id ? 'is-active' : ''}`} style={{ ['--chip' as string]: s.color }} onClick={() => setSelId(s.id)}>
                <span className="sg-icon"><LIcon name={s.icon ?? 'users'} size={18} /></span>
                <span className="ct-row-text"><strong className="ellipsis">{s.name}</strong><span>{t('sg.members', { n })}</span></span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="ct-detailpane">
        {draft ? <SegmentEditor key={draft.id} draft={draft} setDraft={setDraft} contacts={contacts} onSave={save} onDelete={segments.some((x) => x.id === draft.id) ? remove : undefined} onBack={() => { setDraft(null); setSelId(null); }} />
          : <Empty icon={<Layers size={28} />} title={t('sg.pick')} text={t('sg.emptyText')} action={<Button variant="primary" icon={<Plus size={16} />} onClick={create}>{t('sg.new')}</Button>} />}
      </section>
    </div>
  );
}

function SegmentEditor({ draft, setDraft, contacts, onSave, onDelete, onBack }: { draft: Segment; setDraft: (s: Segment) => void; contacts: Contact[]; onSave: () => Promise<void>; onDelete?: () => Promise<void>; onBack: () => void }) {
  const t = useT();
  const [memberQ, setMemberQ] = useState('');
  const members = useMemo(() => segmentMembers(draft, contacts), [draft, contacts]);
  const fixed = new Set(draft.contactIds ?? []);
  const suggestions = memberQ.trim().length > 0
    ? contacts.filter((c) => !fixed.has(c.id) && `${c.name} ${c.email}`.toLowerCase().includes(memberQ.toLowerCase())).slice(0, 6) : [];
  const setRule = (i: number, p: Partial<SegmentRule>) => setDraft({ ...draft, rules: draft.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const allTags = useMemo(() => [...new Set(contacts.flatMap((c) => c.tags))].sort(), [contacts]);

  const sendMail = () => {
    // Envio em cópia oculta para preservar a privacidade dos membros.
    const bcc = members.map((c) => c.email).join(', ');
    const st = useApp.getState();
    const own = st.accounts.find((a) => a.id === st.settings.defaultAccountId) ?? st.accounts[0];
    st.openComposer({ mode: 'new', to: own?.email ?? '', bcc } as Parameters<typeof st.openComposer>[0]);
  };

  return (
    <div className="ct-detail sg-editor">
      <div className="ct-detail-bar">
        <IconButton className="ct-back" label={t('common.back')} icon={<ArrowLeft size={18} />} onClick={onBack} />
        <span className="grow" />
        {onDelete && <IconButton label={t('common.delete')} icon={<Trash2 size={17} />} className="ct-danger" onClick={() => void onDelete()} />}
        <Button variant="primary" size="sm" onClick={() => void onSave()}>{t('common.save')}</Button>
      </div>

      <div className="sg-head" style={{ ['--chip' as string]: draft.color }}>
        <span className="sg-icon lg"><LIcon name={draft.icon ?? 'users'} size={24} /></span>
        <Input label={t('sg.name')} placeholder={t('sg.namePh')} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus={!draft.name} />
      </div>
      <div className="sg-style">
        <div className="ev-colors">
          {COLORS.map((c) => <button key={c} type="button" className={`ev-color ${draft.color === c ? 'is-on' : ''}`} style={{ ['--sw' as string]: c }} aria-label={c} onClick={() => setDraft({ ...draft, color: c })} />)}
        </div>
        <div className="sg-icons">
          {ICON_CHOICES.slice(0, 24).map((ic) => (
            <button key={ic} type="button" className={`sg-icon-pick ${draft.icon === ic ? 'on' : ''}`} aria-label={ic} title={ic} onClick={() => setDraft({ ...draft, icon: ic })}><LIcon name={ic} size={16} /></button>
          ))}
        </div>
      </div>

      <div className="sg-section">
        <div className="row"><h3 className="ct-sub">{t('sg.rules')}</h3><span className="grow" />
          <Segmented size="sm" value={draft.matchAll ? 'all' : 'any'} onChange={(v) => setDraft({ ...draft, matchAll: v === 'all' })} options={[{ value: 'all', label: t('sg.matchAll') }, { value: 'any', label: t('sg.matchAny') }]} />
        </div>
        {draft.rules.map((r, i) => (
          <div key={i} className="sg-rule">
            <Select value={r.field} onChange={(v) => setRule(i, { field: v })} options={(['tag', 'domain', 'email', 'name', 'org'] as const).map((f) => ({ value: f, label: t(`sg.f.${f}`) }))} />
            <Select value={r.op} onChange={(v) => setRule(i, { op: v })} options={(['contains', 'equals', 'notContains'] as const).map((o) => ({ value: o, label: t(`sg.op.${o}`) }))} />
            <Input value={r.value} placeholder={r.field === 'domain' ? 'empresa.com.br' : t('sg.valuePh')} list={r.field === 'tag' ? 'sg-tags' : undefined} onChange={(e) => setRule(i, { value: e.target.value })} />
            <IconButton size="sm" label={t('common.delete')} icon={<X size={15} />} onClick={() => setDraft({ ...draft, rules: draft.rules.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <datalist id="sg-tags">{allTags.map((tg) => <option key={tg} value={tg} />)}</datalist>
        <Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => setDraft({ ...draft, rules: [...draft.rules, { field: 'tag', op: 'contains', value: '' }] })}>{t('sg.addRule')}</Button>
      </div>

      <div className="sg-section">
        <h3 className="ct-sub">{t('sg.fixed')}</h3>
        <p className="muted sg-hint">{t('sg.fixedHint')}</p>
        <div className="sg-member-search">
          <Input icon={<UserPlus size={16} />} placeholder={t('sg.addMember')} value={memberQ} onChange={(e) => setMemberQ(e.target.value)} />
          {suggestions.length > 0 && (
            <div className="sg-suggest">
              {suggestions.map((c) => (
                <button key={c.id} onClick={() => { setDraft({ ...draft, contactIds: [...(draft.contactIds ?? []), c.id] }); setMemberQ(''); }}>
                  <Avatar name={c.name} email={c.email} size={24} /><span className="ellipsis">{c.name} · {c.email}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="ct-tags-edit">
          {contacts.filter((c) => fixed.has(c.id)).map((c) => (
            <span key={c.id} className="chip" style={{ ['--chip' as string]: draft.color }}>{c.name || c.email}
              <button aria-label={t('common.delete')} onClick={() => setDraft({ ...draft, contactIds: (draft.contactIds ?? []).filter((x) => x !== c.id) })}><X size={11} /></button>
            </span>
          ))}
        </div>
      </div>

      <div className="sg-section">
        <div className="row"><h3 className="ct-sub"><Search size={15} />{t('sg.preview')}</h3><span className="badge badge-accent">{t('sg.members', { n: members.length })}</span></div>
        {!members.length ? <p className="muted">{t('sg.noMembers')}</p> : (
          <ul className="sg-preview">
            {members.slice(0, 12).map((c) => <li key={c.id}><Avatar name={c.name} email={c.email} size={26} /><span className="ellipsis"><strong>{c.name}</strong> · {c.email}</span></li>)}
            {members.length > 12 && <li className="muted">{t('sg.more', { n: members.length - 12 })}</li>}
          </ul>
        )}
        <div className="row wrap sg-actions">
          <Button icon={<Send size={16} />} disabled={!members.length} onClick={sendMail}>{t('sg.sendMail')}</Button>
          <Button variant="soft" icon={<Megaphone size={16} />} onClick={() => { void onSave().then(() => useApp.getState().go('campaigns')); }}>{t('sg.campaign')}</Button>
        </div>
      </div>
    </div>
  );
}
