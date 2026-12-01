import { api, isTauri } from './api';

export async function downloadAttachmentsZip(ids: string[]): Promise<number | null> {
  const filename = 'anexos-gcp-mail.zip';
  const unique = [...new Set(ids)];
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: filename, filters: [{ name: 'ZIP', extensions: ['zip'] }] });
    return path ? api.attachmentsZip(unique, path) : null;
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  for (const id of unique) {
    const mail = await api.message(id);
    for (const file of mail.attachments.filter((a) => !a.inline)) {
      const clean = file.filename.replace(/[\x00-\x1f/\\:*?"<>|]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 180) || 'anexo';
      const dot = clean.lastIndexOf('.');
      const stem = dot > 0 ? clean.slice(0, dot) : clean;
      const ext = dot > 0 ? clean.slice(dot) : '';
      let name = clean;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = `${stem} (${n})${ext}`;
      used.add(name.toLowerCase());
      zip.file(name, await api.attachmentData(id, file.index), { base64: true });
    }
  }
  if (!used.size) return 0;
  const url = URL.createObjectURL(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return used.size;
}
