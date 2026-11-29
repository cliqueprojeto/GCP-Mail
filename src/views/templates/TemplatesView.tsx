// Galeria de modelos + construtor de blocos.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, FileUp, LayoutTemplate, Mail, Megaphone, MoreHorizontal, Pencil, Plus, Search, BrainCircuit, Tag, Trash2 } from 'lucide-react';
import { Button, Empty, IconButton, Input, Menu, Modal, Select } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { currentLocale } from '../campaigns/locale';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { EmailTemplate } from '../../lib/types';
import { cloneDesign, normalizeDesign, type EmailDesign } from '../../lib/blocks/model';
import { designFromHtml, renderEmail } from '../../lib/blocks/render';
import { PRESETS, type PresetCategory } from '../../lib/blocks/presets';
import { LIcon } from '../../ui/LIcon';
import { IconColorPicker } from '../../shell/dialogs';
import { Builder, downloadHtml } from './Builder';
import { setPendingCampaignTemplate } from '../campaigns/pending';
import './templates.css';

type Filter = 'all' | 'mine' | PresetCategory;
const CATEGORIES: PresetCategory[] = ['newsletter', 'evento', 'convite', 'edital', 'relacionamento', 'vendas', 'negocios', 'pesquisa', 'academico', 'simples'];
const CATS: Filter[] = ['all', 'mine', ...CATEGORIES];

// Fila de renderização: uma miniatura por vez, em tempo ocioso (a janela nunca congela).
const thumbQueue: (() => void)[] = [];
let thumbBusy = false;
function scheduleThumb(job: () => void) {
  thumbQueue.push(job);
  if (thumbBusy) return;
  thumbBusy = true;
  const idle = (cb: () => void) => ((window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 16)))(cb, { timeout: 200 });
  const next = () => {
    const j = thumbQueue.shift();
    if (!j) { thumbBusy = false; return; }
    try { j(); } catch { /* miniatura inválida não derruba a galeria */ }
    idle(next);
  };
  idle(next);
}

const thumbCache = new Map<string, string>();
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

/** Prepara o HTML da miniatura: sem scripts, links externos nem mídia pesada embutida. */
function thumbMarkup(full: string): string {
  const cached = thumbCache.get(full);
  if (cached) return cached;
  const light = full.length > 300_000 ? full.replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{100000,}/gi, GIF) : full;
  const doc = new DOMParser().parseFromString(light, 'text/html');
  doc.querySelectorAll('script, link, meta, title, iframe, object, embed, video, audio, svg foreignObject').forEach((n) => n.remove());
  doc.querySelectorAll('img').forEach((img) => { img.setAttribute('loading', 'lazy'); img.setAttribute('decoding', 'async'); img.setAttribute('referrerpolicy', 'no-referrer'); });
  const styles = [...doc.querySelectorAll('style')].map((st) => st.textContent ?? '').join('\n');
  const bodyStyle = doc.body.getAttribute('style') ?? '';
  const out = `<style>:host{all:initial;display:block}.mk-email{width:660px;font-family:Arial,Helvetica,sans-serif;background:#fff;${bodyStyle}}${styles}</style><div class="mk-email">${doc.body.innerHTML}</div>`;
  if (thumbCache.size > 80) thumbCache.clear();
  thumbCache.set(full, out);
  return out;
}

/**
 * Miniatura leve do e-mail: Shadow DOM isolado (sem iframe), reduzida com `zoom` (não cria camadas de GPU),
 * montada só enquanto o cartão está visível e renderizada em fila, em tempo ocioso.
 */
export function Thumb({ html, height = 240 }: { html: string | (() => string); height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)), { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const host = hostRef.current;
    const box = ref.current;
    if (!host || !box) return;
    if (!visible) { if (host.shadowRoot) host.shadowRoot.innerHTML = ''; return; }
    let cancelled = false;
    scheduleThumb(() => {
      if (cancelled) return;
      const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
      root.innerHTML = thumbMarkup(typeof html === 'function' ? html() : html);
      (host.style as CSSStyleDeclaration & { zoom: string }).zoom = String(Math.max(0.1, box.clientWidth / 660));
    });
    return () => { cancelled = true; };
  }, [visible, html]);
  return (
    <div className="mk-thumb" ref={ref} style={{ height }}>
      <div ref={hostRef} className="mk-thumb-host" aria-hidden />
    </div>
  );
}

export function templateDesign(tpl: EmailTemplate): EmailDesign {
  const d = tpl.design as EmailDesign | undefined;
  return d && d.version === 1 ? normalizeDesign(cloneDesign(d)) : designFromHtml(tpl.html);
}

interface Meta { name: string; description: string; category: PresetCategory; icon: string; color: string }

/** Diálogo de detalhes do modelo: nome, descrição, categoria, ícone e cor. */
function MetaDialog({ initial, title, onCancel, onSave }: { initial: Meta; title: string; onCancel: () => void; onSave: (m: Meta) => void }) {
  const t = useT();
  const [m, setM] = useState<Meta>(initial);
  return (
    <Modal open onClose={onCancel} width={560} icon={<span style={{ color: m.color, display: 'grid' }}><LIcon name={m.icon} size={20} /></span>} title={title} subtitle={t('mk.metaHint')}
      footer={<><Button variant="ghost" onClick={onCancel}>{t('common.cancel')}</Button><Button variant="primary" disabled={!m.name.trim()} onClick={() => onSave({ ...m, name: m.name.trim() })}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={m.name} autoFocus onChange={(e) => setM({ ...m, name: e.target.value })} />
        <Input label={t('mk.description')} value={m.description} placeholder={t('mk.descriptionHint')} onChange={(e) => setM({ ...m, description: e.target.value })} />
        <Select label={t('mk.category')} value={m.category} onChange={(v) => setM({ ...m, category: v })} options={CATEGORIES.map((c) => ({ value: c, label: t(`mk.cat.${c}`) }))} />
        <div className="field">
          <span className="field-label">{t('mk.iconAndColor')}</span>
          <IconColorPicker icon={m.icon} color={m.color} onIcon={(icon) => setM({ ...m, icon })} onColor={(color) => setM({ ...m, color })} />
        </div>
      </div>
    </Modal>
  );
}

function Badge({ icon, color }: { icon?: string; color?: string }) {
  return <span className="mk-badge" style={{ ['--b' as string]: color ?? '#5e3feb' }}><LIcon name={icon ?? 'layout-template'} size={16} /></span>;
}

export default function TemplatesView() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [mine, setMine] = useState<EmailTemplate[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<{ id?: string; name: string; design: EmailDesign; meta?: Partial<Meta> } | null>(null);
  const [metaFor, setMetaFor] = useState<{ tpl?: EmailTemplate; pending?: { design: EmailDesign; name: string; html: string; openAfter?: boolean }; initial: Meta } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const reload = async () => setMine((await api.list<EmailTemplate>('templates')).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')));
  useEffect(() => { void reload(); }, []);

  // Renderiza cada modelo pronto só quando a miniatura aparece (e guarda em cache).
  const presetHtml = useMemo(() => {
    const cache = new Map<string, string>();
    return Object.fromEntries(PRESETS.map((p) => [p.id, () => { if (!cache.has(p.id)) cache.set(p.id, renderEmail(p.design())); return cache.get(p.id)!; }]));
  }, []);

  const saveTemplate = async (design: EmailDesign, name: string, html: string, id?: string, meta?: Partial<Meta>) => {
    const prev = id ? mine.find((m) => m.id === id) : undefined;
    const doc: EmailTemplate = {
      ...(prev ?? {}), id: id ?? `tpl-${Date.now().toString(36)}`, name, kind: 'campaign', html, design, updatedAt: new Date().toISOString(),
      ...(meta ? { description: meta.description, category: meta.category, icon: meta.icon, color: meta.color } : {}),
    };
    await api.put('templates', doc);
    await reload();
    return doc;
  };

  const defaultMeta = (name: string, extra?: Partial<Meta>): Meta => ({ name, description: '', category: 'simples', icon: 'layout-template', color: '#5e3feb', ...extra });

  const useInCampaign = (design: EmailDesign, name: string) => {
    setPendingCampaignTemplate({ design: cloneDesign(design), name });
    useApp.getState().go('campaigns');
  };
  const useInEmail = (html: string) => useApp.getState().openComposer({ mode: 'new', html });

  const importHtml = async (file: File) => {
    const text = await file.text();
    const doc = await saveTemplate(designFromHtml(text.replace(/^[\s\S]*<body[^>]*>|<\/body>[\s\S]*$/gi, '')), file.name.replace(/\.html?$/i, ''), text, undefined, defaultMeta(file.name));
    toast(t('mk.imported', { name: doc.name }), 'success');
  };

  const metaDialog = metaFor && (
    <MetaDialog initial={metaFor.initial} title={metaFor.tpl ? t('mk.editDetails') : t('mk.saveAsTemplate')} onCancel={() => setMetaFor(null)}
      onSave={async (m) => {
        if (metaFor.tpl) {
          await api.put('templates', { ...metaFor.tpl, name: m.name, description: m.description, category: m.category, icon: m.icon, color: m.color, updatedAt: new Date().toISOString() });
          await reload();
        } else if (metaFor.pending) {
          const doc = await saveTemplate(metaFor.pending.design, m.name, metaFor.pending.html, undefined, m);
          if (metaFor.pending.openAfter !== false) setEditing({ id: doc.id, name: m.name, design: metaFor.pending.design });
        }
        setMetaFor(null);
        toast(t('mk.saved'), 'success');
      }} />
  );

  if (editing) {
    return (
      <>
        <Builder key={editing.id ?? 'new'} initial={editing.design} name={editing.name} onClose={() => setEditing(null)}
          onSave={async (design, name, html) => {
            if (!editing.id) { setMetaFor({ pending: { design, name, html }, initial: defaultMeta(name, editing.meta) }); return false; }
            const doc = await saveTemplate(design, name, html, editing.id);
            setEditing({ id: doc.id, name, design });
          }} />
        {metaDialog}
      </>
    );
  }

  const match = (...parts: (string | undefined)[]) => !q.trim() || parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const presets = PRESETS.filter((p) => (filter === 'all' || filter === p.category) && match(p.name, p.description, t(`mk.cat.${p.category}`)));
  const own = mine.filter((m) => (filter === 'all' || filter === 'mine' || filter === m.category) && match(m.name, m.description, m.category ? t(`mk.cat.${m.category}`) : ''));
  const ownGroups = filter === 'mine'
    ? CATEGORIES.map((c) => ({ c, items: own.filter((m) => (m.category ?? 'simples') === c) })).filter((g) => g.items.length)
    : [{ c: null as PresetCategory | null, items: own }];

  const ownCard = (tpl: EmailTemplate) => (
    <article key={tpl.id} className="mk-card">
      <button type="button" className="mk-card-preview" onClick={() => setEditing({ id: tpl.id, name: tpl.name, design: templateDesign(tpl) })} aria-label={t('common.edit')}>
        <Thumb html={tpl.html} />
      </button>
      <div className="mk-card-body">
        <Badge icon={tpl.icon} color={tpl.color} />
        <div className="grow">
          <strong className="ellipsis">{tpl.name}</strong>
          <span className="mk-card-meta">{tpl.description || `${tpl.category ? t(`mk.cat.${tpl.category}`) : tpl.kind === 'email' ? t('mk.kindEmail') : t('mk.kindCampaign')} · ${new Date(tpl.updatedAt).toLocaleDateString(currentLocale())}`}</span>
        </div>
        <Menu align="right" width={240} trigger={(open) => <IconButton label={t('mk.more')} icon={<MoreHorizontal size={18} />} onClick={open} />} items={[
          { label: t('mk.useInCampaign'), icon: <Megaphone size={15} />, onClick: () => useInCampaign(templateDesign(tpl), tpl.name) },
          { label: t('mk.useInEmail'), icon: <Mail size={15} />, onClick: () => useInEmail(tpl.html) },
          { label: t('common.edit'), icon: <Pencil size={15} />, onClick: () => setEditing({ id: tpl.id, name: tpl.name, design: templateDesign(tpl) }) },
          { label: t('mk.editDetails'), icon: <Tag size={15} />, onClick: () => setMetaFor({ tpl, initial: defaultMeta(tpl.name, { description: tpl.description ?? '', category: (tpl.category as PresetCategory) ?? 'simples', icon: tpl.icon ?? 'layout-template', color: tpl.color ?? '#5e3feb' }) }) },
          { label: t('mk.duplicate'), icon: <Copy size={15} />, onClick: async () => { await saveTemplate(templateDesign(tpl), `${tpl.name} (${t('mk.copy')})`, tpl.html, undefined, { description: tpl.description ?? '', category: (tpl.category as PresetCategory) ?? 'simples', icon: tpl.icon ?? 'layout-template', color: tpl.color ?? '#5e3feb' }); } },
          { label: t('mk.exportHtml'), icon: <Download size={15} />, onClick: () => downloadHtml(tpl.name, tpl.html) },
          { divider: true, label: '' },
          { label: t('common.delete'), icon: <Trash2 size={15} />, danger: true, onClick: async () => { if (confirm(t('mk.confirmDelete', { name: tpl.name }))) { await api.remove('templates', tpl.id); await reload(); } } },
        ]} />
      </div>
    </article>
  );

  return (
    <div className="mk-page">
      <div className="mk-page-head">
        <div>
          <h1 className="mk-h1"><LayoutTemplate size={24} className="accent-text" /> {t('mk.templates')}</h1>
          <p className="muted">{t('mk.templatesSub')} · {t('mk.templatesCount', { n: PRESETS.length })}</p>
        </div>
        <div className="row wrap">
          <Button icon={<FileUp size={16} />} onClick={() => importRef.current?.click()}>{t('mk.importHtml')}</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({ name: t('mk.newTemplate'), design: { version: 1, settings: PRESETS.find((p) => p.id === 'em-branco')!.design().settings, rows: [] } })}>{t('mk.newTemplate')}</Button>
        </div>
        <input ref={importRef} type="file" accept=".html,.htm,text/html" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importHtml(f); e.target.value = ''; }} />
      </div>

      <div className="mk-filters">
        <Input icon={<Search size={16} />} placeholder={t('mk.searchTemplates')} value={q} onChange={(e) => setQ(e.target.value)} className="mk-search" />
        <div className="mk-cat-chips">
          {CATS.map((c) => <button key={c} type="button" className={`mk-cat ${filter === c ? 'is-active' : ''}`} onClick={() => setFilter(c)}>{t(`mk.cat.${c}`)}{c === 'mine' && mine.length ? ` · ${mine.length}` : ''}</button>)}
        </div>
      </div>

      {own.length > 0 && ownGroups.map((g) => (
        <div key={g.c ?? 'mine'}>
          <h2 className="mk-h2">{g.c ? <><LIcon name="folder" size={15} /> {t(`mk.cat.${g.c}`)}</> : t('mk.cat.mine')}</h2>
          <div className="mk-grid">{g.items.map(ownCard)}</div>
        </div>
      ))}
      {filter === 'mine' && !own.length && <Empty icon={<LayoutTemplate size={26} />} title={t('mk.noMine')} text={t('mk.noMineHint')} />}

      {filter !== 'mine' && (
        <>
          <h2 className="mk-h2"><BrainCircuit size={16} className="accent-text" /> {t('mk.gallery')}</h2>
          {presets.length === 0 && <Empty icon={<Search size={26} />} title={t('mk.noResults')} />}
          <div className="mk-grid">
            {presets.map((p) => (
              <article key={p.id} className="mk-card">
                <button type="button" className="mk-card-preview" onClick={() => setEditing({ name: p.name, design: p.design(), meta: { category: p.category, icon: p.icon, color: p.color, description: p.description } })} aria-label={t('mk.customize')}>
                  <Thumb html={presetHtml[p.id]} />
                  <span className="mk-card-cat">{t(`mk.cat.${p.category}`)}</span>
                  <span className="mk-card-overlay"><Pencil size={15} /> {t('mk.customize')}</span>
                </button>
                <div className="mk-card-body">
                  <Badge icon={p.icon} color={p.color} />
                  <div className="grow">
                    <strong className="ellipsis">{p.name}</strong>
                    <span className="mk-card-meta">{p.description}</span>
                  </div>
                  <Menu align="right" width={240} trigger={(open) => <IconButton label={t('mk.more')} icon={<MoreHorizontal size={18} />} onClick={open} />} items={[
                    { label: t('mk.useInCampaign'), icon: <Megaphone size={15} />, onClick: () => useInCampaign(p.design(), p.name) },
                    { label: t('mk.useInEmail'), icon: <Mail size={15} />, onClick: () => useInEmail(presetHtml[p.id]()) },
                    { label: t('mk.customize'), icon: <Pencil size={15} />, onClick: () => setEditing({ name: p.name, design: p.design(), meta: { category: p.category, icon: p.icon, color: p.color, description: p.description } }) },
                    { label: t('mk.saveCopy'), icon: <Copy size={15} />, onClick: () => setMetaFor({ pending: { design: p.design(), name: p.name, html: presetHtml[p.id](), openAfter: false }, initial: defaultMeta(p.name, { category: p.category, icon: p.icon, color: p.color, description: p.description }) }) },
                    { label: t('mk.exportHtml'), icon: <Download size={15} />, onClick: () => downloadHtml(p.name, presetHtml[p.id]()) },
                  ]} />
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {metaDialog}
    </div>
  );
}
