// Utilitários de mídia: gravação, quadro de capa do vídeo, forma de onda do áudio, miniatura do YouTube.

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function pickMime(kind: 'audio' | 'video'): string {
  const list = kind === 'video'
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const m of list) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) return m;
  return kind === 'video' ? 'video/webm' : 'audio/webm';
}

/** Captura um quadro do vídeo (para a capa do cartão no e-mail), com o botão de play desenhado por cima. */
export async function videoPoster(blob: Blob): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.src = url;
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('video')); setTimeout(res, 4000); });
    try { v.currentTime = Math.min(0.5, (v.duration || 1) / 3); await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); }); } catch { /* usa o primeiro quadro */ }
    const w = 480;
    const h = Math.round(w * ((v.videoHeight || 270) / (v.videoWidth || 480)));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    g.fillStyle = '#1d1838'; g.fillRect(0, 0, w, h);
    try { g.drawImage(v, 0, 0, w, h); } catch { /* quadro indisponível */ }
    drawPlay(g, w / 2, h / 2, Math.min(w, h) * 0.16);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

function drawPlay(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill();
  g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke();
  g.beginPath(); g.moveTo(cx - r * 0.32, cy - r * 0.45); g.lineTo(cx + r * 0.5, cy); g.lineTo(cx - r * 0.32, cy + r * 0.45); g.closePath();
  g.fillStyle = '#ffffff'; g.fill();
}

/** Desenha a forma de onda do áudio como imagem (barras) para o cartão no e-mail. */
export async function audioWave(blob: Blob, color = '#5e3feb'): Promise<string> {
  const w = 480; const h = 120;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f3f0ff'; g.beginPath(); g.roundRect(0, 0, w, h, 16); g.fill();
  let peaks: number[] = [];
  try {
    const Ctx = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    const ctx = new Ctx();
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const data = buf.getChannelData(0);
    const bars = 56;
    const step = Math.floor(data.length / bars) || 1;
    for (let i = 0; i < bars; i++) {
      let m = 0;
      for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 16) m = Math.max(m, Math.abs(data[j]));
      peaks.push(m);
    }
    void ctx.close();
  } catch { peaks = Array.from({ length: 56 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(i * 0.7))); }
  const max = Math.max(0.01, ...peaks);
  const left = 120;
  const bw = (w - left - 20) / peaks.length;
  g.fillStyle = color;
  peaks.forEach((p, i) => {
    const bh = Math.max(6, (p / max) * (h - 36));
    g.beginPath(); g.roundRect(left + i * bw + 1, (h - bh) / 2, Math.max(2, bw - 3), bh, 2); g.fill();
  });
  // botão de play à esquerda
  g.beginPath(); g.arc(60, h / 2, 34, 0, Math.PI * 2); g.fillStyle = color; g.fill();
  g.beginPath(); g.moveTo(50, h / 2 - 15); g.lineTo(74, h / 2); g.lineTo(50, h / 2 + 15); g.closePath(); g.fillStyle = '#ffffff'; g.fill();
  return c.toDataURL('image/png');
}

/** Extrai o ID de um link do YouTube (watch, youtu.be, shorts, embed, live). */
export function youtubeId(url: string): string | null {
  const m = url.trim().match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : null;
}

/** Tenta compor a miniatura do YouTube com o botão de play (precisa de CORS; se falhar, usa a miniatura remota). */
export async function youtubePoster(id: string): Promise<string> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.src = `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('thumb')); setTimeout(() => rej(new Error('timeout')), 6000); });
    const w = 560; const h = 315;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    // a miniatura hq tem faixas pretas (4:3); recorta para 16:9
    const sh = img.height * 0.75;
    g.drawImage(img, 0, (img.height - sh) / 2, img.width, sh, 0, 0, w, h);
    g.beginPath(); g.roundRect(w / 2 - 34, h / 2 - 24, 68, 48, 14); g.fillStyle = '#e00000'; g.fill();
    g.beginPath(); g.moveTo(w / 2 - 9, h / 2 - 12); g.lineTo(w / 2 + 14, h / 2); g.lineTo(w / 2 - 9, h / 2 + 12); g.closePath(); g.fillStyle = '#ffffff'; g.fill();
    return c.toDataURL('image/jpeg', 0.86);
  } catch { return ''; }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
