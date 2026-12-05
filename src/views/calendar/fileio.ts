// Leitura e gravação de arquivos de texto (importar/exportar .ics, .csv, .vcf).
import { isTauri } from '../../lib/api';

export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.onchange = async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return resolve(null);
      resolve({ name: f.name, text: await f.text() });
    };
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Salva um texto em arquivo. No app nativo usa o diálogo do sistema e o comando `file_write_text`;
 * se indisponível, recorre ao download do navegador e, por fim, à área de transferência.
 * Retorna 'saved' | 'downloaded' | 'clipboard' | 'cancelled'.
 */
export async function saveTextFile(name: string, text: string, mime: string): Promise<'saved' | 'downloaded' | 'clipboard' | 'cancelled'> {
  if (isTauri) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { filtersFor, needsPluginWrite, writePickedFile } = await import('../../lib/saveAs');
      const path = await save({ defaultPath: name, filters: filtersFor(name) });
      if (!path) return 'cancelled';
      if (needsPluginWrite(path)) await writePickedFile(path, text);
      else {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('file_write_text', { path, contents: text });
      }
      return 'saved';
    } catch {
      try { await navigator.clipboard.writeText(text); return 'clipboard'; } catch { /* segue para download */ }
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

/** Codifica texto UTF-8 em base64 (anexos de convite). */
export function utf8ToBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
