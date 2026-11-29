import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Paperclip } from 'lucide-react';
import { useT } from '../../i18n';
import { Modal } from '../../ui';

export type ImageChoice = 'inline' | 'attach';
const PREF_KEY = 'gcp-composer-img-choice';

export function rememberedImageChoice(): ImageChoice | null {
  try { const v = localStorage.getItem(PREF_KEY); return v === 'inline' || v === 'attach' ? v : null; } catch { return null; }
}
export function setRememberedImageChoice(v: ImageChoice | null) {
  try { if (v) localStorage.setItem(PREF_KEY, v); else localStorage.removeItem(PREF_KEY); } catch { /* ignora */ }
}

/** Pergunta se as imagens coladas/enviadas vão no corpo do e-mail ou como anexo. */
export function ImageChoiceDialog({ files, onChoose, onClose }: { files: File[]; onChoose: (c: ImageChoice, remember: boolean) => void; onClose: () => void }) {
  const t = useT();
  const [remember, setRemember] = useState(false);
  const urls = useMemo(() => files.slice(0, 6).map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <Modal open onClose={onClose} width={520} icon={<ImagePlus size={20} />} title={files.length > 1 ? t('editor.img.titleN', { n: files.length }) : t('editor.img.title')} subtitle={t('editor.img.sub')}>
      <div className="imgc">
        <div className="imgc-thumbs">
          {urls.map((u, i) => <img key={u} src={u} alt={files[i].name} />)}
          {files.length > urls.length && <span className="imgc-more">+{files.length - urls.length}</span>}
        </div>
        <div className="imgc-options">
          <button type="button" className="imgc-option" autoFocus onClick={() => onChoose('inline', remember)}>
            <span className="imgc-icon"><ImagePlus size={22} /></span>
            <span className="imgc-text"><strong>{t('editor.img.inline')}</strong><small>{t('editor.img.inlineDesc')}</small></span>
          </button>
          <button type="button" className="imgc-option" onClick={() => onChoose('attach', remember)}>
            <span className="imgc-icon is-attach"><Paperclip size={22} /></span>
            <span className="imgc-text"><strong>{t('editor.img.attach')}</strong><small>{t('editor.img.attachDesc')}</small></span>
          </button>
        </div>
        <label className="imgc-remember"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t('editor.img.remember')}</label>
      </div>
    </Modal>
  );
}
