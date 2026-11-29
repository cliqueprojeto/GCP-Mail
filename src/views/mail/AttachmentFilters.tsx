import { Search, X } from 'lucide-react';
import { useT } from '../../i18n';
import { FileTypeIcon } from '../../ui/FileTypeIcon';

/** Grupos de tipos de arquivo para a caixa "Anexos". */
export const ATTACHMENT_GROUPS: { id: string; exts: string[] }[] = [
  { id: 'pdf', exts: ['pdf'] },
  { id: 'word', exts: ['doc', 'docx', 'odt', 'rtf', 'pages'] },
  { id: 'excel', exts: ['xls', 'xlsx', 'ods', 'csv', 'numbers'] },
  { id: 'powerpoint', exts: ['ppt', 'pptx', 'odp', 'key'] },
  { id: 'image', exts: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'svg', 'bmp', 'tif', 'tiff'] },
  { id: 'video', exts: ['mp4', 'mov', 'avi', 'mkv', 'webm', 'wmv'] },
  { id: 'audio', exts: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'] },
  { id: 'archive', exts: ['zip', 'rar', '7z', 'tar', 'gz', 'xz'] },
  { id: 'text', exts: ['txt', 'md', 'json', 'xml', 'html', 'htm'] },
  { id: 'code', exts: ['js', 'ts', 'py', 'java', 'c', 'cpp', 'cs', 'php', 'rb', 'go', 'rs', 'sql', 'sh'] },
  { id: 'calendar', exts: ['ics', 'vcs'] },
  { id: 'contact', exts: ['vcf'] },
  { id: 'email', exts: ['eml', 'msg'] },
  { id: 'design', exts: ['psd', 'ai', 'fig', 'sketch', 'xd', 'indd', 'cdr'] },
  { id: 'xml', exts: ['p7s', 'xml', 'nfe'] },
];

export function AttachmentFilters({ selected, onChange, name, onName }: { selected: string[]; onChange: (ids: string[]) => void; name: string; onName: (v: string) => void }) {
  const t = useT();
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  return (
    <div className="att-filters">
      <div className="att-search">
        <Search size={15} />
        <input className="input" placeholder={t('att.searchName')} value={name} onChange={(e) => onName(e.target.value)} />
        {name && <button aria-label={t('common.close')} onClick={() => onName('')}><X size={14} /></button>}
      </div>
      <div className="att-chips">
        {ATTACHMENT_GROUPS.map((g) => (
          <button key={g.id} className={`att-chip ${selected.includes(g.id) ? 'on' : ''}`} onClick={() => toggle(g.id)} title={g.exts.map((e) => `.${e}`).join(' ')}>
            <FileTypeIcon kind={g.id} size={18} />
            <span>{t(`att.${g.id}`)}</span>
          </button>
        ))}
        {selected.length > 0 && <button className="att-chip att-clear" onClick={() => onChange([])}><X size={14} /> {t('adv.clear')}</button>}
      </div>
    </div>
  );
}

export function extsFor(ids: string[]) {
  return ATTACHMENT_GROUPS.filter((g) => ids.includes(g.id)).flatMap((g) => g.exts);
}

export function kindOfFile(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return ATTACHMENT_GROUPS.find((g) => g.exts.includes(ext))?.id ?? 'other';
}
