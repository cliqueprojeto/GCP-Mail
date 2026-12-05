import { useRef, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { useT } from '../i18n';
import { CONTEXT_FILE_ACCEPT, readContextFile, type ContextFile } from '../lib/assistantFiles';
import { IconButton } from './index';
import '../i18n/assistant';

export function AssistantFiles({ files, onChange, onLoading, disabled }: { files: ContextFile[]; onChange: (files: ContextFile[]) => void; onLoading: (busy: boolean) => void; disabled?: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const add = async (items: File[]) => {
    const next = [...files];
    const errors = items.length > 4 - next.length ? [t('ax.fileLimit')] : [];
    onLoading(true);
    try {
      for (const file of items.slice(0, 4 - next.length)) {
        try { next.push(await readContextFile(file)); }
        catch { errors.push(t('ax.fileError', { name: file.name })); }
      }
      onChange(next);
      setErrors(errors);
    } finally { onLoading(false); }
  };
  return (
    <div className="ax-files">
      <input hidden ref={input} type="file" multiple accept={CONTEXT_FILE_ACCEPT} onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ''; void add(picked); }} />
      <button type="button" className="as-chip" title={t('ax.files')} disabled={disabled || files.length === 4} onClick={() => input.current?.click()}><Paperclip size={13} /><span className="ellipsis">{t('ax.filesShort')}</span>{files.length > 0 && <b className="as-chip-n">{files.length}</b>}</button>
      {files.length > 0 && <div className="ax-file-list">{files.map((file, i) => <span className="ax-file" key={i}><span>{file.name}{file.truncated ? ` · ${t('ax.partial')}` : ''}</span><IconButton size="sm" icon={<X size={13} />} label={t('common.delete')} disabled={disabled} onClick={() => onChange(files.filter((_, k) => i !== k))} /></span>)}</div>}
      {errors.map((error, i) => <div key={i} className="field-error" role="status">{error}</div>)}
    </div>
  );
}
