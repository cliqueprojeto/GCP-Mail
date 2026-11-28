// Galeria de modelos + construtor de blocos.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, FileUp, LayoutTemplate, Mail, Megaphone, MoreHorizontal, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { Button, Empty, IconButton, Input, Menu } from '../../ui';
import { useT } from '../../i18n';
import '../../i18n/marketing';
import { currentLocale } from '../campaigns/locale';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { EmailTemplate } from '../../lib/types';
import { cloneDesign, type EmailDesign } from '../../lib/blocks/model';
import { designFromHtml, renderEmail } from '../../lib/blocks/render';
import { PRESETS, type PresetTemplate } from '../../lib/blocks/presets';
import { Builder, downloadHtml } from './Builder';
import { setPendingCampaignTemplate } from '../campaigns/pending';
import './templates.css';

type Filter = 'all' | 'mine' | PresetTemplate['category'];
const CATS: Filter[] = ['all', 'mine', 'newsletter', 'evento', 'edital', 'relacionamento', 'vendas', 'simples'];

export function Thumb({ html, height = 240 }: { html: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (el.clientWidth > 0) setScale(el.clientWidth / 660); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="mk-thumb" ref={ref} style={{ height }}>
      <iframe title="preview" srcDoc={html} loading="lazy" tabIndex={-1} sandbox="" style={{ width: 660, height: height / scale, transform: `scale(${scale})` }} />
    </div>
  );
}

export function templateDesign(tpl: EmailTemplate): EmailDesign {
  const d = tpl.design as EmailDesign | undefined;
  return d && d.version === 1 ? cloneDesign(d) : designFromHtml(tpl.html);
}

export default function TemplatesView() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [mine, setMine] = useState<EmailTemplate[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<{ id?: string; name: string; design: EmailDesign } | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const reload = async () => setMine((await api.list<EmailTemplate>('templates')).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')));
  useEffect(() => { void reload(); }, []);

  const presetHtml = useMemo(() => Object.fromEntries(PRESETS.map((p) => [p.id, renderEmail(p.design())])), []);

  const saveTemplate = async (design: EmailDesign, name: string, html: string, id?: string) => {
    const doc: EmailTemplate = { id: id ?? `tpl-${Date.now().toString(36)}`, name, kind: 'campaign', html, design, updatedAt: new Date().toISOString() };
    await api.put('templates', doc);
    await reload();
    return doc;
  };

  const useInCampaign = (design: EmailDesign, name: string) => {
    setPendingCampaignTemplate({ design: cloneDesign(design), name });
    useApp.getState().go('campaigns');
  };
  const useInEmail = (html: string) => useApp.getState().openComposer({ mode: 'new', html });

  const importHtml = async (file: File) => {
    const text = await file.text();
    const doc = await saveTemplate(designFromHtml(text.replace(/^[\s\S]*<body[^>]*>|<\/body>[\s\S]*$/gi, '')), file.name.replace(/\.html?$/i, ''), text);
    toast(t('mk.imported', { name: doc.name }), 'success');
  };

  if (editing) {
    return (
      <Builder initial={editing.design} name={editing.name} onClose={() => setEditing(null)}
        onSave={async (design, name, html) => { const doc = await saveTemplate(design, name, html, editing.id); setEditing({ id: doc.id, name, design }); }} />
    );
  }

  const match = (name: string, desc = '') => !q.trim() || `${name} ${desc}`.toLowerCase().includes(q.trim().toLowerCase());
  const presets = PRESETS.filter((p) => (filter === 'all' || filter === p.category) && match(p.name, p.description));
  const own = mine.filter((m) => (filter === 'all' || filter === 'mine') && match(m.name));

  return (
    <div className="mk-page">
      <div className="mk-page-head">
        <div>
          <h1 className="mk-h1"><LayoutTemplate size={24} className="accent-text" /> {t('mk.templates')}</h1>
          <p className="muted">{t('mk.templatesSub')}</p>
        </div>
        <div className="row wrap">
          <Button icon={<FileUp size={16} />} onClick={() => importRef.current?.click()}>{t('mk.importHtml')}</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({ name: t('mk.newTemplate'), design: PRESETS.find((p) => p.id === 'em-branco')!.design() })}>{t('mk.newTemplate')}</Button>
        </div>
        <input ref={importRef} type="file" accept=".html,.htm,text/html" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importHtml(f); e.target.value = ''; }} />
      </div>

      <div className="mk-filters">
        <Input icon={<Search size={16} />} placeholder={t('mk.searchTemplates')} value={q} onChange={(e) => setQ(e.target.value)} className="mk-search" />
        <div className="mk-cat-chips">
          {CATS.map((c) => <button key={c} type="button" className={`mk-cat ${filter === c ? 'is-active' : ''}`} onClick={() => setFilter(c)}>{t(`mk.cat.${c}`)}{c === 'mine' && mine.length ? ` · ${mine.length}` : ''}</button>)}
        </div>
      </div>

      {own.length > 0 && (
        <>
          <h2 className="mk-h2">{t('mk.cat.mine')}</h2>
          <div className="mk-grid">
            {own.map((tpl) => (
              <article key={tpl.id} className="mk-card">
                <button type="button" className="mk-card-preview" onClick={() => setEditing({ id: tpl.id, name: tpl.name, design: templateDesign(tpl) })} aria-label={t('common.edit')}>
                  <Thumb html={tpl.html} />
                </button>
                <div className="mk-card-body">
                  <div className="grow">
                    <strong className="ellipsis">{tpl.name}</strong>
                    <span className="mk-card-meta">{tpl.kind === 'email' ? t('mk.kindEmail') : t('mk.kindCampaign')} · {new Date(tpl.updatedAt).toLocaleDateString(currentLocale())}</span>
                  </div>
                  <Menu align="right" width={230} trigger={(open) => <IconButton label={t('mk.more')} icon={<MoreHorizontal size={18} />} onClick={open} />} items={[
                    { label: t('mk.useInCampaign'), icon: <Megaphone size={15} />, onClick: () => useInCampaign(templateDesign(tpl), tpl.name) },
                    { label: t('mk.useInEmail'), icon: <Mail size={15} />, onClick: () => useInEmail(tpl.html) },
                    { label: t('common.edit'), icon: <Pencil size={15} />, onClick: () => setEditing({ id: tpl.id, name: tpl.name, design: templateDesign(tpl) }) },
                    { label: t('mk.duplicate'), icon: <Copy size={15} />, onClick: async () => { await saveTemplate(templateDesign(tpl), `${tpl.name} (${t('mk.copy')})`, tpl.html); } },
                    { label: t('mk.exportHtml'), icon: <Download size={15} />, onClick: () => downloadHtml(tpl.name, tpl.html) },
                    { divider: true, label: '' },
                    { label: t('common.delete'), icon: <Trash2 size={15} />, danger: true, onClick: async () => { if (confirm(t('mk.confirmDelete', { name: tpl.name }))) { await api.remove('templates', tpl.id); await reload(); } } },
                  ]} />
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {filter !== 'mine' && (
        <>
          <h2 className="mk-h2"><Sparkles size={16} className="accent-text" /> {t('mk.gallery')}</h2>
          {presets.length === 0 && <Empty icon={<Search size={26} />} title={t('mk.noResults')} />}
          <div className="mk-grid">
            {presets.map((p) => (
              <article key={p.id} className="mk-card">
                <button type="button" className="mk-card-preview" onClick={() => setEditing({ name: p.name, design: p.design() })} aria-label={t('mk.customize')}>
                  <Thumb html={presetHtml[p.id]} />
                  <span className="mk-card-overlay"><Pencil size={15} /> {t('mk.customize')}</span>
                </button>
                <div className="mk-card-body">
                  <div className="grow">
                    <strong className="ellipsis">{p.name}</strong>
                    <span className="mk-card-meta">{p.description}</span>
                  </div>
                  <Menu align="right" width={230} trigger={(open) => <IconButton label={t('mk.more')} icon={<MoreHorizontal size={18} />} onClick={open} />} items={[
                    { label: t('mk.useInCampaign'), icon: <Megaphone size={15} />, onClick: () => useInCampaign(p.design(), p.name) },
                    { label: t('mk.useInEmail'), icon: <Mail size={15} />, onClick: () => useInEmail(presetHtml[p.id]) },
                    { label: t('mk.customize'), icon: <Pencil size={15} />, onClick: () => setEditing({ name: p.name, design: p.design() }) },
                    { label: t('mk.saveCopy'), icon: <Copy size={15} />, onClick: async () => { await saveTemplate(p.design(), p.name, presetHtml[p.id]); toast(t('mk.saved'), 'success'); } },
                    { label: t('mk.exportHtml'), icon: <Download size={15} />, onClick: () => downloadHtml(p.name, presetHtml[p.id]) },
                  ]} />
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
