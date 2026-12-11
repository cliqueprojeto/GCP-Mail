// Configurações → Escrita inteligente: sugestões com Tab, aprendizado e "Minhas frases e atalhos".
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Brain, Crown, Download, Eraser, Keyboard, Pencil, Pin, PinOff, Plus, RefreshCw, Search, Trash2, Upload, X } from 'lucide-react';
import '../../../i18n/writing';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { forgetLearned, learnFromSentFolder, modelStats, PHRASE_CATEGORIES, resetLearned, topLearned, useWriting } from '../../../lib/writing/store';
import type { Phrase } from '../../../lib/writing/model';
import { Button, Card, IconButton, Input, Toggle } from '../../../ui';
import { PhraseDialog } from '../../compose/PhraseDialog';
import './writing.css';

export function WritingSection() {
  const t = useT();
  const s = useApp();
  const { phrases, learning, load } = useWriting();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  const [edit, setEdit] = useState<(Partial<Phrase> & { text: string }) | null>(null);
  const [tick, setTick] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void load().then(() => setTick((n) => n + 1)); }, [load]);
  useEffect(() => { if (learning === null) setTick((n) => n + 1); }, [learning]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => modelStats(), [tick, phrases]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const top = useMemo(() => topLearned(24), [tick]);
  const label = (c: string) => ((PHRASE_CATEGORIES as readonly string[]).includes(c) ? t(`wr.cat.${c}`) : c);
  const cats = [...new Set([...PHRASE_CATEGORIES.filter((c) => phrases.some((p) => p.category === c)), ...phrases.map((p) => p.category)])];
  const ql = q.trim().toLowerCase();
  const list = phrases
    .filter((p) => (cat === 'all' || p.category === cat) && (!ql || `${p.text} ${p.trigger ?? ''}`.toLowerCase().includes(ql)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.uses - a.uses || a.text.localeCompare(b.text));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(phrases.map(({ text, trigger, category, pinned }) => ({ text, trigger, category, pinned })), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gcp-mail-frases.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const importJson = async (f: File) => {
    try {
      const data = JSON.parse(await f.text()) as Partial<Phrase>[];
      let n = 0;
      for (const d of Array.isArray(data) ? data : []) {
        if (!d.text?.trim() || phrases.some((p) => p.text === d.text)) continue;
        await useWriting.getState().savePhrase({ text: d.text, trigger: d.trigger, category: d.category ?? 'other', pinned: d.pinned });
        n++;
      }
      s.toast(t('wr.imported', { n }), 'success');
    } catch (e) { s.toast(t('common.error', { e: String(e) }), 'error'); }
  };

  return (
    <>
      <Card icon={<Keyboard size={20} />} title={t('wr.title')} subtitle={t('wr.subtitle')}>
        <div className="col" style={{ gap: 12 }}>
          <Toggle checked={s.settings.writingSuggest !== false} onChange={(v) => s.patchSettings({ writingSuggest: v })} label={t('wr.suggest')} description={t('wr.suggestDesc')} />
          <Toggle checked={s.settings.writingLearn !== false} onChange={(v) => s.patchSettings({ writingLearn: v })} label={t('wr.learn')} description={t('wr.learnDesc')} />
          <div className="wr-stats">
            <Brain size={16} />
            <span className="grow">{learning !== null ? t('wr.learning', { p: Math.round(learning * 100) }) : t('wr.stats', { w: stats.words, p: stats.phrases, e: stats.emails })}</span>
            <Button size="sm" icon={<RefreshCw size={14} className={learning !== null ? 'spin' : ''} />} disabled={learning !== null || s.settings.writingLearn === false} onClick={() => void learnFromSentFolder(400)}>{t('wr.learnNow')}</Button>
            <Button size="sm" variant="ghost" icon={<Eraser size={14} />} disabled={learning !== null} onClick={() => { if (confirm(t('wr.resetConfirm'))) void resetLearned().then(() => { s.toast(t('wr.resetDone'), 'info'); setTick((n) => n + 1); }); }}>{t('wr.reset')}</Button>
          </div>
        </div>
      </Card>

      <Card className="wr-premium" icon={<BookmarkPlus size={20} />} title={<span className="row" style={{ gap: 8 }}>{t('wr.mine')}<span className="wr-badge"><Crown size={12} /> {t('wr.premium')}</span></span>} subtitle={t('wr.mineSub')}
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit({ text: '', category: cat !== 'all' ? cat : 'other' })}>{t('wr.add')}</Button>}>
        <div className="wr-tools">
          <Input icon={<Search size={15} />} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('wr.search')} className="grow"
            right={q ? <button className="icon-btn icon-btn-sm" aria-label={t('common.close')} onClick={() => setQ('')}><X size={14} /></button> : undefined} />
          <Button size="sm" variant="ghost" icon={<Download size={14} />} disabled={!phrases.length} onClick={exportJson}>{t('wr.export')}</Button>
          <Button size="sm" variant="ghost" icon={<Upload size={14} />} onClick={() => file.current?.click()}>{t('wr.import')}</Button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importJson(f); }} />
        </div>
        {cats.length > 0 && (
          <div className="wr-cats">
            <button type="button" className={`wr-cat ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>{t('wr.all')} <small>{phrases.length}</small></button>
            {cats.map((c) => <button key={c} type="button" className={`wr-cat ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{label(c)} <small>{phrases.filter((p) => p.category === c).length}</small></button>)}
          </div>
        )}
        {!list.length ? <p className="muted wr-empty">{t('wr.empty')}</p> : (
          <div className="wr-list">
            {list.map((p) => (
              <div key={p.id} className={`wr-item ${p.pinned ? 'is-pinned' : ''}`}>
                <div className="wr-item-main" role="button" tabIndex={0} onClick={() => setEdit(p)} onKeyDown={(e) => { if (e.key === 'Enter') setEdit(p); }}>
                  <div className="wr-text">{p.text}</div>
                  <div className="wr-meta">
                    {p.trigger && <span className="wr-trigger"><Keyboard size={12} /> {p.trigger} + Tab</span>}
                    <span>{label(p.category)}</span>
                    <span>{t('wr.uses', { n: p.uses })}</span>
                  </div>
                </div>
                <IconButton size="sm" label={p.pinned ? t('wr.unpin') : t('wr.pin')} icon={p.pinned ? <PinOff size={15} /> : <Pin size={15} />} onClick={() => void useWriting.getState().savePhrase({ ...p, pinned: !p.pinned })} />
                <IconButton size="sm" label={t('common.edit')} icon={<Pencil size={15} />} onClick={() => setEdit(p)} />
                <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={15} />} onClick={() => void useWriting.getState().removePhrase(p.id).then(() => s.toast(t('wr.removed'), 'info'))} />
              </div>
            ))}
          </div>
        )}
        <p className="muted wr-tip">{t('wr.tip')}</p>
      </Card>

      <Card icon={<Brain size={20} />} title={t('wr.learned')} subtitle={t('wr.learnedSub')}>
        {!top.phrases.length ? <p className="muted">{t('wr.learnedEmpty')}</p> : (
          <div className="wr-learned">
            {top.phrases.map(([text, n]) => (
              <div key={text} className="wr-learned-item">
                <span className="grow">{text}</span>
                <small className="muted">×{n}</small>
                <Button size="sm" variant="ghost" icon={<BookmarkPlus size={14} />} onClick={() => setEdit({ text: text[0].toLocaleUpperCase() + text.slice(1), category: 'other' })}>{t('wr.keep')}</Button>
                <IconButton size="sm" label={t('wr.forget')} icon={<X size={14} />} onClick={() => { forgetLearned(text); setTick((x) => x + 1); }} />
              </div>
            ))}
          </div>
        )}
        {top.words.length > 0 && (
          <>
            <div className="section-label" style={{ marginTop: 14 }}>{t('wr.topWords')}</div>
            <div className="wr-words">{top.words.slice(0, 30).map(([w, n]) => <span key={w} className="wr-word" title={`×${n}`}>{w}</span>)}</div>
          </>
        )}
      </Card>

      {edit && <PhraseDialog initial={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
