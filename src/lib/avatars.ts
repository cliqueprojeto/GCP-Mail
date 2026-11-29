// Fotos de contatos: Gravatar (foto pessoal cadastrada) e logotipo da empresa pelo domínio.
// O IMAP não expõe as fotos de perfil do Google; estas são as fontes públicas disponíveis.
const FREE = new Set(['gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com', 'live.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'zoho.com', 'msn.com', 'ymail.com']);
const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();
const KEY = 'gcp-avatars-v1';

try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))) cache.set(k, v as string | null); } catch { /* sem cache */ }
let saveTimer: ReturnType<typeof setTimeout> | undefined;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...cache].slice(-1500)))); } catch { /* cheio */ } }, 800);
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function probe(url: string, minSize = 24): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img.naturalWidth >= minSize);
    img.onerror = () => resolve(false);
    img.src = url;
    setTimeout(() => resolve(false), 6000);
  });
}

export function cachedAvatar(email: string): string | null | undefined {
  return cache.get(email.toLowerCase());
}

/** Resolve a melhor imagem para um endereço (ou null). Resultado fica em cache. */
export function resolveAvatar(email: string): Promise<string | null> {
  const e = email.trim().toLowerCase();
  if (cache.has(e)) return Promise.resolve(cache.get(e)!);
  if (pending.has(e)) return pending.get(e)!;
  const p = (async () => {
    let url: string | null = null;
    try {
      const g = `https://gravatar.com/avatar/${await sha256(e)}?s=96&d=404`;
      if (await probe(g)) url = g;
      const domain = e.split('@')[1] ?? '';
      if (!url && domain && !FREE.has(domain)) {
        const root = domain.split('.').slice(-3).join('.').replace(/^(mail|email|news|novidades|noreply|no-reply|info|mkt|marketing|e|em|m)\./, '');
        const fav = `https://www.google.com/s2/favicons?domain=${root}&sz=128`;
        if (await probe(fav, 32)) url = fav;
      }
    } catch { url = null; }
    cache.set(e, url);
    persist();
    pending.delete(e);
    return url;
  })();
  pending.set(e, p);
  return p;
}
