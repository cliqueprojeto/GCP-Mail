import { api, isTauri } from './api';

export async function downloadAttachmentsZip(ids: string[]): Promise<number | null> {
  const filename = 'anexos-gcp-mail.zip';
  const unique = [...new Set(ids)];
  if (isTauri) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: filename, filters: [{ name: 'ZIP', extensions: ['zip'] }] });
    if (!path) return null;
    const { needsPluginWrite, writePickedFile } = await import('./saveAs');
    if (!needsPluginWrite(path)) return api.attachmentsZip(unique, path);
    // Android: monta o ZIP aqui e grava no local escolhido
    const built = await buildZip(unique);
    if (!built) return 0;
    await writePickedFile(path, new Uint8Array(await built.blob.arrayBuffer()));
    return built.count;
  }

  const built = await buildZip(unique);
  if (!built) return 0;
  const url = URL.createObjectURL(built.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return built.count;
}

/** Monta o ZIP com os anexos (nomes repetidos ganham número). */
async function buildZip(ids: string[]): Promise<{ blob: Blob; count: number } | null> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  for (const id of ids) {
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
  if (!used.size) return null;
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), count: used.size };
}
