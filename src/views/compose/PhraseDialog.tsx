// Salvar/editar uma frase própria (usada no editor e em Configurações → Escrita inteligente).
import { useState } from 'react';
import { BookmarkPlus, Check, Keyboard } from 'lucide-react';
import '../../i18n/writing';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { PHRASE_CATEGORIES, useWriting } from '../../lib/writing/store';
import type { Phrase } from '../../lib/writing/model';
import { Button, Input, Modal, Select, Textarea } from '../../ui';

export function PhraseDialog({ initial, onClose, onSaved }: { initial: Partial<Phrase> & { text: string }; onClose: () => void; onSaved?: (p: Phrase) => void }) {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const phrases = useWriting((s) => s.phrases);
  const [text, setText] = useState(initial.text.trim());
  const [trigger, setTrigger] = useState(initial.trigger ?? '');
  const [category, setCategory] = useState(initial.category ?? 'other');
  const [busy, setBusy] = useState(false);
  const trig = trigger.trim().toLowerCase().replace(/\s+/g, '');
  const clash = trig && phrases.some((p) => p.id !== initial.id && p.trigger?.toLowerCase() === trig);
  const cats = [...new Set([...PHRASE_CATEGORIES, ...phrases.map((p) => p.category)])];
  const save = async () => {
    if (!text.trim() || clash) return;
    setBusy(true);
    try {
      const p = await useWriting.getState().savePhrase({ ...initial, text, trigger: trig || undefined, category });
      toast(t('wr.saved'), 'success');
      onSaved?.(p);
      onClose();
    } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} width={520} icon={<BookmarkPlus size={20} />} title={initial.id ? t('wr.editTitle') : t('wr.saveTitle')} subtitle={t('wr.saveSub')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" icon={<Check size={16} />} loading={busy} disabled={!text.trim() || !!clash} onClick={() => void save()}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 12 }}>
        <Textarea label={t('wr.text')} value={text} onChange={(e) => setText(e.target.value)} rows={4} autoFocus />
        <div className="phrase-grid">
          <Input label={t('wr.trigger')} icon={<Keyboard size={15} />} value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder="att" maxLength={20}
            error={clash ? t('wr.triggerClash') : undefined} hint={!clash ? t('wr.triggerHint') : undefined} />
          <Select label={t('wr.category')} value={category} onChange={setCategory} options={cats.map((c) => ({ value: c, label: (PHRASE_CATEGORIES as readonly string[]).includes(c) ? t(`wr.cat.${c}`) : c }))} />
        </div>
      </div>
    </Modal>
  );
}
