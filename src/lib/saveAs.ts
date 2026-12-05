// Gravar um arquivo no lugar escolhido pelo usuário no diálogo do sistema.
// No Android (e onde o diálogo devolve um endereço content://), só o plugin de arquivos sabe gravar no
// local escolhido — qualquer pasta do gerenciador de arquivos do celular, cartão SD ou nuvem.
export const isMobileOS = () => typeof navigator !== 'undefined' && /android|iphone|ipad/i.test(navigator.userAgent);

/** O caminho devolvido pelo diálogo precisa ser gravado pelo plugin de arquivos (não é um caminho comum). */
export const needsPluginWrite = (path: string) => isMobileOS() || !/^([a-z]:[\\/]|\/)/i.test(path);

export const base64ToBytes = (b64: string) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

export async function writePickedFile(path: string, data: Uint8Array | string) {
  const fs = await import('@tauri-apps/plugin-fs');
  // texto também vai como bytes (UTF-8): uma única permissão de escrita no Android
  await fs.writeFile(path, typeof data === 'string' ? new TextEncoder().encode(data) : data);
}

/** Filtro do diálogo pela extensão do nome (no Android, define o tipo do arquivo criado). */
export function filtersFor(name: string) {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return ext && /^[a-z0-9]{1,8}$/.test(ext) ? [{ name: ext.toUpperCase(), extensions: [ext] }] : undefined;
}
