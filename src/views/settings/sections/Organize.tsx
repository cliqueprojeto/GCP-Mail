import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Filter, Folder as FolderIcon, FolderTree, Inbox, Pencil, Play, Plus, Tags, Trash2, X } from 'lucide-react';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { ruleDestinations } from '../../../lib/assistantRules';
import { api } from '../../../lib/api';
import { reloadCategories } from '../../../lib/bootstrap';
import type { Category, Folder, Rule, Tag } from '../../../lib/types';
import { folderLabel, isSystemFolder } from '../../mail/folderNames';
import { Button, Card, Empty, IconButton, Input, Modal, Segmented, Select, Toggle } from '../../../ui';
import { LIcon } from '../../../ui/LIcon';
import { IconColorPicker, TagDialog } from '../../../shell/dialogs';
import { categoryLabel } from '../../mail/menus';

export function CategoriesSection() {
  const t = useT();
  const s = useApp();
  const [edit, setEdit] = useState<Category | null>(null);
  const save = async (c: Category) => { await api.put('categories', c); await reloadCategories(); };
  const move = async (i: number, d: number) => {
    const list = [...s.categories];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (const [k, c] of list.entries()) await api.put('categories', { ...c, order: k });
    await reloadCategories();
  };
  return (
    <Card icon={<Inbox size={20} />} title={t('set.boxes')} subtitle={t('set.boxes.sub')}
      actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit({ id: `cat-${Date.now().toString(36)}`, name: '', icon: 'folder', color: '#7c3aed', order: s.categories.length, match: [{ field: 'from', contains: '' }], enabled: true })}>{t('set.cat.new')}</Button>}>
      <div className="list-cards">
        {s.categories.map((c, i) => (
          <div key={c.id} className="list-card">
            <span className="cat-swatch" style={{ ['--c' as string]: c.color }}><LIcon name={c.icon} size={18} /></span>
            <div className="list-card-main">
              <strong>{categoryLabel(c.id, c.name, c.builtin, s.lang)}</strong>
              <small>{c.match.filter((m) => m.contains).map((m) => `${t(`set.field.${m.field}`)} “${m.contains}”`).join(' · ') || (c.builtin ? '✦ IA/heurística' : '—')}</small>
            </div>
            <div className="list-card-actions">
              <IconButton size="sm" label="↑" icon={<ArrowUp size={15} />} onClick={() => void move(i, -1)} />
              <IconButton size="sm" label="↓" icon={<ArrowDown size={15} />} onClick={() => void move(i, 1)} />
              <IconButton size="sm" label={t('common.edit')} icon={<Pencil size={15} />} onClick={() => setEdit(c)} />
              <button type="button" role="switch" aria-checked={c.enabled} className={`toggle ${c.enabled ? 'on' : ''}`} onClick={() => void save({ ...c, enabled: !c.enabled })}><span className="toggle-knob" /></button>
            </div>
          </div>
        ))}
      </div>
      {edit && <CategoryDialog cat={edit} onClose={() => setEdit(null)} onSave={async (c) => { await save(c); setEdit(null); }} />}
    </Card>
  );
}

function CategoryDialog({ cat, onClose, onSave }: { cat: Category; onClose: () => void; onSave: (c: Category) => void }) {
  const t = useT();
  const [c, setC] = useState<Category>(cat);
  const fields: Category['match'][number]['field'][] = ['from', 'domain', 'subject', 'to', 'header'];
  const remove = async () => { await api.remove('categories', c.id); await reloadCategories(); onClose(); };
  return (
    <Modal open onClose={onClose} width={620} icon={<LIcon name={c.icon} size={20} />} title={c.name || t('set.cat.new')}
      footer={<>{!c.builtin && cat.name && <Button variant="ghost" className="mr-auto danger-text" icon={<Trash2 size={16} />} onClick={() => void remove()}>{t('common.delete')}</Button>}<Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!c.name.trim()} onClick={() => onSave({ ...c, match: c.match.filter((m) => m.contains.trim()) })}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} autoFocus />
        <div className="field">
          <span className="field-label">{t('set.cat.match')}</span>
          <span className="field-hint">{t('set.cat.matchHint')}</span>
          {c.match.map((m, i) => (
            <div key={i} className="cond-row">
              <Select value={m.field} onChange={(v) => setC({ ...c, match: c.match.map((x, k) => (k === i ? { ...x, field: v } : x)) })} options={fields.map((f) => ({ value: f, label: t(`set.field.${f}`) }))} />
              <Input value={m.contains} placeholder="newsletter, @loja.com…" onChange={(e) => setC({ ...c, match: c.match.map((x, k) => (k === i ? { ...x, contains: e.target.value } : x)) })} />
              <IconButton label={t('common.delete')} icon={<X size={16} />} onClick={() => setC({ ...c, match: c.match.filter((_, k) => k !== i) })} />
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => setC({ ...c, match: [...c.match, { field: 'from', contains: '' }] })}>{t('set.addCondition')}</Button>
        </div>
        <IconColorPicker icon={c.icon} color={c.color} onIcon={(icon) => setC({ ...c, icon })} onColor={(color) => setC({ ...c, color })} />
      </div>
    </Modal>
  );
}

export function RulesSection() {
  const t = useT();
  const s = useApp();
  const [rules, setRules] = useState<Rule[]>([]);
  const [edit, setEdit] = useState<Rule | null>(null);
  const load = async () => setRules(await api.list<Rule>('rules'));
  useEffect(() => { void load(); }, []);
  const [applying, setApplying] = useState(false);
  const reapply = async () => {
    setApplying(true);
    try { const n = await api.rulesReapply(); s.toast(t('set.rule.applied', { n }), 'success'); s.refresh(); }
    catch (e) { s.toast(String(e), 'error'); }
    finally { setApplying(false); }
  };
  const describe = (r: Rule) => `${r.conditions.map((c) => `${t(`set.field.${c.field}`)} “${c.value}”`).join(r.matchAll ? ' + ' : ' / ')} → ${r.actions.map((a) => t(`set.act.${a.type}`) + (a.value ? `: ${a.type === 'folder' ? a.value : a.type === 'tag' ? s.tags.find((x) => x.id === a.value)?.name ?? a.value : categoryLabel(a.value, s.categories.find((x) => x.id === a.value)?.name ?? a.value, true, s.lang)}` : '')).join(', ')}`;
  return (
    <Card icon={<Filter size={20} />} title={t('set.rules')} subtitle={t('set.rules.sub')}
      actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit({ id: `rule-${Date.now().toString(36)}`, name: '', enabled: true, matchAll: true, conditions: [{ field: 'from', op: 'contains', value: '' }], actions: [{ type: 'category', value: 'principal' }] })}>{t('set.rule.new')}</Button>}>
      {!rules.length ? <Empty icon={<Filter size={26} />} title={t('set.rule.new')} text={t('set.rules.sub')} /> : (
        <div className="list-cards">
          {rules.map((r) => (
            <div key={r.id} className="list-card">
              <span className="cat-swatch" style={{ ['--c' as string]: '#5e3feb' }}><Filter size={17} /></span>
              <div className="list-card-main"><strong>{r.name || describe(r)}</strong><small>{describe(r)}</small></div>
              <div className="list-card-actions">
                <IconButton size="sm" label={t('common.edit')} icon={<Pencil size={15} />} onClick={() => setEdit(r)} />
                <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={15} />} onClick={() => void api.remove('rules', r.id).then(load)} />
                <button type="button" role="switch" aria-checked={r.enabled} className={`toggle ${r.enabled ? 'on' : ''}`} onClick={() => void api.put('rules', { ...r, enabled: !r.enabled }).then(load)}><span className="toggle-knob" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="row wrap" style={{ marginTop: 14 }}>
        <Button icon={<Play size={15} />} loading={applying} onClick={() => void reapply()}>{t('set.rule.applyExisting')}</Button>
        <span className="muted" style={{ fontSize: 12.5 }}>{t('set.rule.applyHint')}</span>
      </div>
      {edit && <RuleDialog rule={edit} onClose={() => setEdit(null)} onSave={async (r) => { await api.put('rules', r); await load(); setEdit(null); void reapply(); }} />}
    </Card>
  );
}

export function RuleDialog({ rule, onClose, onSave }: { rule: Rule; onClose: () => void; onSave: (r: Rule) => void }) {
  const t = useT();
  const s = useApp();
  const [r, setR] = useState<Rule>(rule);
  const [folders, setFolders] = useState<Awaited<ReturnType<typeof ruleDestinations>>['folders']>([]);
  useEffect(() => { void ruleDestinations().then((data) => setFolders(data.folders)); }, []);
  const validFolders = r.actions.filter((a) => a.type === 'folder').every((a) => folders.some((f) => f.accountId === a.accountId && f.path === a.value));
  const folderKey = (a: { accountId?: string; path?: string }) => JSON.stringify([a.accountId, a.path]);

  const fields: Rule['conditions'][number]['field'][] = ['from', 'domain', 'subject', 'to', 'body'];
  const ops: Rule['conditions'][number]['op'][] = ['contains', 'equals', 'startsWith'];
  const types: Rule['actions'][number]['type'][] = ['category', 'tag', 'star', 'read', 'archive', 'folder'];
  return (
    <Modal open onClose={onClose} width={700} icon={<Filter size={20} />} title={r.name || t('set.rule.new')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" onClick={() => onSave({ ...r, conditions: r.conditions.filter((c) => c.value.trim()) })} disabled={!r.conditions.some((c) => c.value.trim()) || !r.actions.length || !validFolders || r.actions.filter((a) => a.type === 'folder').length > 1}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder={t('ph.rule')} />
        <Segmented value={r.matchAll ? 'all' : 'any'} onChange={(v) => setR({ ...r, matchAll: v === 'all' })} options={[{ value: 'all', label: t('set.rule.all') }, { value: 'any', label: t('set.rule.any') }]} />
        {r.conditions.map((c, i) => (
          <div key={i} className="cond-row cond-row-4">
            <Select value={c.field} onChange={(v) => setR({ ...r, conditions: r.conditions.map((x, k) => (k === i ? { ...x, field: v } : x)) })} options={fields.map((f) => ({ value: f, label: t(`set.field.${f}`).replace(/ (contém|contains|contiene|é|is|es)$/, '') }))} />
            <Select value={c.op} onChange={(v) => setR({ ...r, conditions: r.conditions.map((x, k) => (k === i ? { ...x, op: v } : x)) })} options={ops.map((o) => ({ value: o, label: t(`set.op.${o}`) }))} />
            <Input value={c.value} onChange={(e) => setR({ ...r, conditions: r.conditions.map((x, k) => (k === i ? { ...x, value: e.target.value } : x)) })} />
            <IconButton label={t('common.delete')} icon={<X size={16} />} onClick={() => setR({ ...r, conditions: r.conditions.filter((_, k) => k !== i) })} />
          </div>
        ))}
        <Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => setR({ ...r, conditions: [...r.conditions, { field: 'subject', op: 'contains', value: '' }] })}>{t('set.addCondition')}</Button>
        <div className="section-label">{t('set.rule.then')}</div>
        {r.actions.map((a, i) => (
          <div key={i} className="cond-row">
            <Select value={a.type} onChange={(v) => setR({ ...r, actions: r.actions.map((x, k) => (k === i ? { type: v, value: v === 'category' ? 'principal' : v === 'tag' ? s.tags[0]?.id : undefined } : x)) })} options={types.map((x) => ({ value: x, label: t(`set.act.${x}`) }))} />
            {a.type === 'category' ? <Select value={a.value ?? 'principal'} onChange={(v) => setR({ ...r, actions: r.actions.map((x, k) => (k === i ? { ...x, value: v } : x)) })} options={s.categories.map((c) => ({ value: c.id, label: categoryLabel(c.id, c.name, c.builtin, s.lang) }))} />
              : a.type === 'tag' ? <Select value={a.value ?? ''} onChange={(v) => setR({ ...r, actions: r.actions.map((x, k) => (k === i ? { ...x, value: v } : x)) })} options={s.tags.map((x) => ({ value: x.id, label: x.name }))} />
              : a.type === 'folder' ? <Select value={folderKey({ accountId: a.accountId, path: a.value })} onChange={(v) => {
                const folder = folders.find((f) => folderKey(f) === v);
                if (folder) setR({ ...r, actions: r.actions.map((x, k) => k === i ? { type: 'folder', accountId: folder.accountId, value: folder.path } : x) });
              }} options={[{ value: '', label: t('set.rule.folderChoice') }, ...folders.map((f) => ({ value: folderKey(f), label: `${f.email} · ${f.name}` }))]} />
              : <span />}
            <IconButton label={t('common.delete')} icon={<X size={16} />} onClick={() => setR({ ...r, actions: r.actions.filter((_, k) => k !== i) })} />
          </div>
        ))}
        <Button size="sm" variant="ghost" icon={<Plus size={15} />} onClick={() => setR({ ...r, actions: [...r.actions, { type: 'star' }] })}>{t('set.addAction')}</Button>
        {r.actions.some((a) => a.type === 'folder') && <small className="muted">{t('set.rule.folderHint')}</small>}
        <Toggle checked={r.enabled} onChange={(v) => setR({ ...r, enabled: v })} label={r.enabled ? '✓' : '—'} />
      </div>
    </Modal>
  );
}

export function TagsSection() {
  const t = useT();
  const tags = useApp((s) => s.tags);
  const [edit, setEdit] = useState<Tag | null | undefined>(undefined);
  return (
    <Card icon={<Tags size={20} />} title={t('set.tags')} subtitle={t('set.tags.sub')} actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit(null)}>{t('tags.new')}</Button>}>
      <div className="list-cards">
        {tags.map((tag) => (
          <div key={tag.id} className="list-card">
            <span className="cat-swatch" style={{ ['--c' as string]: tag.color }}><LIcon name={tag.icon ?? 'tag'} size={17} /></span>
            <div className="list-card-main"><strong>{tag.name}</strong><small>tag:{tag.name.toLowerCase()}</small></div>
            <div className="list-card-actions">
              <IconButton size="sm" label={t('common.edit')} icon={<Pencil size={15} />} onClick={() => setEdit(tag)} />
            </div>
          </div>
        ))}
      </div>
      {edit !== undefined && <TagDialog tag={edit} onClose={() => setEdit(undefined)} />}
    </Card>
  );
}

/** Pastas do servidor que aparecem na barra lateral (por conta). As ocultas continuam no servidor e na busca. */
export function SidebarFoldersSection() {
  const t = useT();
  const s = useApp();
  const [folders, setFolders] = useState<Record<string, Folder[]>>({});
  useEffect(() => {
    let alive = true;
    void Promise.all(s.accounts.map(async (a) => [a.id, await api.folders(a.id).catch(() => [])] as const)).then((pairs) => { if (alive) setFolders(Object.fromEntries(pairs)); });
    return () => { alive = false; };
  }, [s.accounts]);
  const hidden = new Set(s.settings.hiddenFolders ?? []);
  const toggle = (key: string, show: boolean) => {
    const next = new Set(hidden);
    if (show) next.delete(key); else next.add(key);
    s.patchSettings({ hiddenFolders: [...next] });
  };
  const setAll = (accId: string, list: Folder[], show: boolean) => {
    const next = new Set(hidden);
    for (const f of list) { const k = `${accId}:${f.path}`; if (show) next.delete(k); else next.add(k); }
    s.patchSettings({ hiddenFolders: [...next] });
  };
  return (
    <Card icon={<FolderTree size={20} />} title={t('sf.title')} subtitle={t('sf.sub')}>
      {!s.accounts.length && <p className="muted">{t('sf.noAccounts')}</p>}
      {s.accounts.map((a) => {
        const list = (folders[a.id] ?? []).filter((f) => f.role !== 'inbox' && !/^\[(gmail|google mail)\]$/i.test(f.path));
        if (!list.length) return null;
        return (
          <details key={a.id} className="sf-acc" open={s.accounts.length === 1}>
            <summary><strong className="ellipsis">{a.email}</strong><small className="muted">{t('sf.count', { v: list.filter((f) => !hidden.has(`${a.id}:${f.path}`)).length, n: list.length })}</small></summary>
            <div className="sf-bulk">
              <Button size="sm" variant="ghost" onClick={() => setAll(a.id, list, true)}>{t('sf.showAll')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setAll(a.id, list.filter(isSystemFolder), false)}>{t('sf.hideSystem')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setAll(a.id, list, false)}>{t('sf.hideAll')}</Button>
            </div>
            <div className="sf-list">
              {list.map((f) => {
                const key = `${a.id}:${f.path}`;
                return (
                  <Toggle key={key} checked={!hidden.has(key)} onChange={(v) => toggle(key, v)}
                    label={<span className="row" style={{ gap: 6 }}><FolderIcon size={14} />{folderLabel(f, s.lang)}{isSystemFolder(f) && <small className="muted">· {t('sf.system')}</small>}</span>}
                    description={f.path !== f.name ? f.path : undefined} />
                );
              })}
            </div>
          </details>
        );
      })}
    </Card>
  );
}
