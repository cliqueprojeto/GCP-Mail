import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines, BookmarkPlus, ChartArea, ChartColumn, ChartLine, ChartPie, CirclePause, CirclePlay, Code, Mic, Plug, RotateCcw, Shapes, Square, SquarePlay, Video,
} from 'lucide-react';
import '../../i18n/marketing';
import { useT } from '../../i18n';
import { Button, Input, Modal, Segmented, Select, Spinner, Textarea, Toggle } from '../../ui';
import { IconBank, type IconPick } from '../../ui/IconBank';
import { IconColorPicker } from '../../shell/dialogs';
import { CHART_COLORS, renderChart, type ChartType, type TableData } from './chart';
import { audioWave, fmtDuration, pickMime, videoPoster, youtubeId, youtubePoster } from './mediaTools';

// ---------------------------------------------------------------- gravação de áudio e vídeo
export interface Recording { blob: Blob; mime: string; durationMs: number; poster?: string; wave?: string; filename: string }

export function RecordDialog({ kind, onClose, onDone }: { kind: 'audio' | 'video'; onClose: () => void; onDone: (r: Recording) => void }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'asking' | 'recording' | 'paused' | 'done' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; url: string; mime: string; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const clock = useRef<{ start: number; acc: number }>({ start: 0, acc: 0 });

  const stopTracks = () => { stream.current?.getTracks().forEach((tr) => tr.stop()); stream.current = null; };
  useEffect(() => () => { stopTracks(); if (result) URL.revokeObjectURL(result.url); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (state !== 'recording') return;
    const id = setInterval(() => setElapsed(clock.current.acc + (Date.now() - clock.current.start)), 250);
    return () => clearInterval(id);
  }, [state]);

  const start = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setState('error'); setErr(t('rec.unsupported')); return; }
    setState('asking');
    try {
      const s = await navigator.mediaDevices.getUserMedia(kind === 'video' ? { audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 } } } : { audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      if (live.current && kind === 'video') { live.current.srcObject = s; live.current.muted = true; void live.current.play().catch(() => {}); }
      const mime = pickMime(kind);
      const r = new MediaRecorder(s, { mimeType: mime, ...(kind === 'video' ? { videoBitsPerSecond: 1_200_000 } : { audioBitsPerSecond: 64_000 }) });
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        const ms = clock.current.acc + (rec.current?.state === 'inactive' && clock.current.start ? 0 : 0);
        const blob = new Blob(chunks.current, { type: mime.split(';')[0] });
        stopTracks();
        if (live.current) live.current.srcObject = null;
        setResult({ blob, url: URL.createObjectURL(blob), mime: mime.split(';')[0], ms });
        setState('done');
      };
      rec.current = r;
      r.start(500);
      clock.current = { start: Date.now(), acc: 0 };
      setElapsed(0);
      setState('recording');
    } catch (e) {
      stopTracks();
      setState('error');
      const name = (e as { name?: string })?.name;
      setErr(name === 'NotAllowedError' || name === 'SecurityError' ? t('rec.denied') : name === 'NotFoundError' ? t(kind === 'video' ? 'rec.noCamera' : 'rec.noMic') : t('rec.failed', { e: String((e as Error)?.message ?? e) }));
    }
  };
  const pause = () => { if (rec.current?.state === 'recording') { rec.current.pause(); clock.current.acc += Date.now() - clock.current.start; setState('paused'); } };
  const resume = () => { if (rec.current?.state === 'paused') { rec.current.resume(); clock.current.start = Date.now(); setState('recording'); } };
  const stop = () => {
    if (!rec.current) return;
    if (rec.current.state === 'recording') clock.current.acc += Date.now() - clock.current.start;
    setElapsed(clock.current.acc);
    rec.current.stop();
  };
  const again = () => { if (result) URL.revokeObjectURL(result.url); setResult(null); setElapsed(0); setState('idle'); };

  const insert = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      const ext = result.mime.includes('mp4') ? (kind === 'video' ? 'mp4' : 'm4a') : result.mime.includes('ogg') ? 'ogg' : 'webm';
      const filename = `${kind === 'video' ? 'video' : 'audio'}-${stamp}.${ext}`;
      const poster = kind === 'video' ? await videoPoster(result.blob).catch(() => undefined) : undefined;
      const wave = kind === 'audio' ? await audioWave(result.blob).catch(() => undefined) : undefined;
      onDone({ blob: result.blob, mime: result.mime, durationMs: elapsed || result.ms, poster, wave, filename });
    } finally { setBusy(false); }
  };

  const sizeMb = result ? result.blob.size / 1048576 : 0;
  const running = state === 'recording' || state === 'paused';
  return (
    <Modal open onClose={() => { stopTracks(); onClose(); }} width={600} icon={kind === 'video' ? <Video size={20} /> : <Mic size={20} />}
      title={t(kind === 'video' ? 'rec.titleVideo' : 'rec.titleAudio')} subtitle={t('rec.sub')}
      footer={<>
        {state === 'done' && <Button variant="ghost" icon={<RotateCcw size={15} />} onClick={again}>{t('rec.again')}</Button>}
        <span className="grow" />
        <Button onClick={() => { stopTracks(); onClose(); }}>{t('common.cancel')}</Button>
        {state === 'done' && <Button variant="primary" loading={busy} onClick={() => void insert()}>{t('rec.insert')}</Button>}
      </>}>
      <div className="rec">
        {kind === 'video' && (
          <div className="rec-stage">
            {state === 'done' && result ? <video src={result.url} controls playsInline /> : <video ref={live} playsInline muted />}
            {!running && state !== 'done' && <div className="rec-stage-empty"><Video size={34} /></div>}
          </div>
        )}
        {kind === 'audio' && (
          <div className={`rec-audio ${state === 'recording' ? 'is-live' : ''}`}>
            {state === 'done' && result ? <audio src={result.url} controls /> : <><AudioLines size={40} /><span className="rec-bars">{Array.from({ length: 24 }).map((_, i) => <i key={i} style={{ animationDelay: `${(i % 6) * 0.12}s` }} />)}</span></>}
          </div>
        )}
        <div className="rec-controls">
          <span className={`rec-time ${state === 'recording' ? 'is-live' : ''}`}>{state === 'recording' && <i className="rec-dot" />}{fmtDuration(elapsed)}</span>
          {state === 'idle' || state === 'error' ? <Button variant="primary" icon={kind === 'video' ? <Video size={16} /> : <Mic size={16} />} onClick={() => void start()}>{t('rec.start')}</Button> : null}
          {state === 'asking' && <span className="row muted"><Spinner size={16} /> {t('rec.asking')}</span>}
          {state === 'recording' && <Button icon={<CirclePause size={16} />} onClick={pause}>{t('rec.pause')}</Button>}
          {state === 'paused' && <Button icon={<CirclePlay size={16} />} onClick={resume}>{t('rec.resume')}</Button>}
          {running && <Button variant="danger" icon={<Square size={14} />} onClick={stop}>{t('rec.stop')}</Button>}
          {state === 'done' && <span className={`rec-size ${sizeMb > 20 ? 'is-big' : ''}`}>{sizeMb.toFixed(1)} MB{sizeMb > 20 ? ` · ${t('rec.big')}` : ''}</span>}
        </div>
        {err && <p className="field-error">{err}</p>}
        <p className="muted rec-note">{t('rec.note')}</p>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- gráfico a partir da tabela
export function ChartDialog({ data, onClose, onInsert }: { data: TableData; onClose: () => void; onInsert: (png: string, title: string) => void }) {
  const t = useT();
  const textCols = data.headers.map((_, i) => i).filter((i) => !data.numeric.includes(i));
  const [type, setType] = useState<ChartType>('bar');
  const [title, setTitle] = useState('');
  const [labelCol, setLabelCol] = useState(textCols[0] ?? 0);
  const [valueCols, setValueCols] = useState<number[]>(data.numeric.filter((i) => i !== (textCols[0] ?? 0)).slice(0, 3));
  const single = type === 'pie' || type === 'donut';
  const cols = single ? valueCols.slice(0, 1) : valueCols;
  const png = useMemo(() => (cols.length ? renderChart({ type, title, labelCol, valueCols: cols, data }) : ''), [type, title, labelCol, cols.join(','), data]); // eslint-disable-line react-hooks/exhaustive-deps
  const types: { value: ChartType; label: string; icon: React.ReactNode }[] = [
    { value: 'bar', label: t('chart.bar'), icon: <ChartColumn size={15} /> },
    { value: 'hbar', label: t('chart.hbar'), icon: <ChartColumn size={15} style={{ transform: 'rotate(90deg)' }} /> },
    { value: 'line', label: t('chart.line'), icon: <ChartLine size={15} /> },
    { value: 'area', label: t('chart.area'), icon: <ChartArea size={15} /> },
    { value: 'pie', label: t('chart.pie'), icon: <ChartPie size={15} /> },
    { value: 'donut', label: t('chart.donut'), icon: <ChartPie size={15} /> },
  ];
  return (
    <Modal open onClose={onClose} width={820} icon={<ChartColumn size={20} />} title={t('chart.title')} subtitle={t('chart.sub')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!png} onClick={() => onInsert(png, title)}>{t('chart.insert')}</Button></>}>
      {!data.numeric.length ? <p className="field-error">{t('chart.noNumbers')}</p> : (
        <div className="chart-dlg">
          <div className="chart-opts col">
            <div className="chart-types">
              {types.map((ty) => <button key={ty.value} type="button" className={`chart-type ${type === ty.value ? 'is-active' : ''}`} onClick={() => setType(ty.value)}>{ty.icon}<span>{ty.label}</span></button>)}
            </div>
            <Input label={t('chart.chartTitle')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('chart.titlePh')} />
            <Select label={t('chart.labels')} value={String(labelCol)} onChange={(v) => setLabelCol(Number(v))} options={data.headers.map((h, i) => ({ value: String(i), label: h || `#${i + 1}` }))} />
            <div className="field">
              <span className="field-label">{single ? t('chart.value') : t('chart.values')}</span>
              {data.numeric.map((i, k) => (
                <label key={i} className="chart-col">
                  <input type={single ? 'radio' : 'checkbox'} name="chart-col" checked={cols.includes(i)} onChange={(e) => setValueCols(single ? [i] : e.target.checked ? [...valueCols, i] : valueCols.filter((x) => x !== i))} />
                  <i style={{ background: CHART_COLORS[k % CHART_COLORS.length] }} />{data.headers[i] || `#${i + 1}`}
                </label>
              ))}
            </div>
          </div>
          <div className="chart-preview">{png ? <img src={png} alt={title} /> : <span className="muted">{t('chart.pickValues')}</span>}</div>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- salvar como modelo
export const TEMPLATE_CATEGORIES = ['newsletter', 'evento', 'convite', 'edital', 'relacionamento', 'vendas', 'negocios', 'pesquisa', 'academico', 'simples'];
export interface TemplateMeta { name: string; description: string; category: string; icon: string; color: string }

export function SaveTemplateDialog({ initialName, onClose, onSave }: { initialName: string; onClose: () => void; onSave: (m: TemplateMeta) => void }) {
  const t = useT();
  const [m, setM] = useState<TemplateMeta>({ name: initialName, description: '', category: 'simples', icon: 'mail', color: '#5e3feb' });
  return (
    <Modal open onClose={onClose} width={560} icon={<BookmarkPlus size={20} />} title={t('tpl.saveTitle')} subtitle={t('tpl.saveSub')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!m.name.trim()} onClick={() => onSave({ ...m, name: m.name.trim() })}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <Input label={t('common.name')} value={m.name} autoFocus onChange={(e) => setM({ ...m, name: e.target.value })} />
        <Input label={t('tpl.description')} value={m.description} onChange={(e) => setM({ ...m, description: e.target.value })} />
        <Select label={t('tpl.category')} value={m.category} onChange={(v) => setM({ ...m, category: v })} options={TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: t(`mk.cat.${c}`) }))} />
        <div className="field">
          <span className="field-label">{t('tpl.iconColor')}</span>
          <IconColorPicker icon={m.icon} color={m.color} onIcon={(icon) => setM({ ...m, icon })} onColor={(color) => setM({ ...m, color })} />
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- banco de ícones e emojis
export function IconBankDialog({ onClose, onPick, initialTab }: { onClose: () => void; onPick: (p: IconPick) => void; initialTab?: 'emoji' | 'icon' }) {
  const t = useT();
  return (
    <Modal open onClose={onClose} width={640} icon={<Shapes size={20} />} title={t('ib.dialogTitle')} className="ib-modal">
      <IconBank onPick={onPick} initialTab={initialTab} />
    </Modal>
  );
}

// ---------------------------------------------------------------- YouTube
export function YouTubeDialog({ onClose, onInsert, initialUrl = '' }: { onClose: () => void; onInsert: (y: { url: string; id: string; title: string; poster: string }) => void; initialUrl?: string }) {
  const t = useT();
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const id = youtubeId(url);
  return (
    <Modal open onClose={onClose} width={560} icon={<SquarePlay size={20} />} title={t('yt.title')} subtitle={t('yt.sub')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" disabled={!id} loading={busy} onClick={async () => {
        if (!id) return;
        setBusy(true);
        const poster = await youtubePoster(id);
        setBusy(false);
        onInsert({ url: url.trim(), id, title: title.trim(), poster });
      }}>{t('common.add')}</Button></>}>
      <div className="col" style={{ gap: 12 }}>
        <Input label={t('yt.url')} value={url} autoFocus placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => setUrl(e.target.value)} error={url && !id ? t('yt.invalid') : undefined} />
        <Input label={t('yt.videoTitle')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('yt.videoTitlePh')} />
        {id && <div className="yt-preview"><img src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`} alt="" referrerPolicy="no-referrer" /><span>▶</span></div>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- incorporações (Forms, Typeform, Calendly, Figma, Loom, Vimeo, Spotify, código)
const PROVIDERS: { re: RegExp; name: string }[] = [
  { re: /docs\.google\.com\/forms|forms\.gle/, name: 'Google Forms' }, { re: /typeform\.com/, name: 'Typeform' }, { re: /calendly\.com/, name: 'Calendly' },
  { re: /figma\.com/, name: 'Figma' }, { re: /loom\.com/, name: 'Loom' }, { re: /vimeo\.com/, name: 'Vimeo' }, { re: /spotify\.com/, name: 'Spotify' },
  { re: /docs\.google\.com\/(document|spreadsheets|presentation)/, name: 'Google Docs' }, { re: /canva\.com/, name: 'Canva' }, { re: /notion\.(so|site)/, name: 'Notion' },
  { re: /github\.com/, name: 'GitHub' }, { re: /miro\.com/, name: 'Miro' }, { re: /forms\.office\.com/, name: 'Microsoft Forms' },
];

export function EmbedDialog({ onClose, onEmbed, onCode }: { onClose: () => void; onEmbed: (e: { url: string; title: string; desc: string }) => void; onCode: (code: string) => void }) {
  const t = useT();
  const [tab, setTab] = useState<'link' | 'code'>('link');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [code, setCode] = useState('');
  const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : url.trim() ? `https://${url.trim()}` : '';
  const valid = (() => { try { return !!normalized && !!new URL(normalized).hostname.includes('.'); } catch { return false; } })();
  const provider = PROVIDERS.find((p) => p.re.test(normalized))?.name;
  useEffect(() => { if (provider && !title) setTitle(provider); }, [provider]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open onClose={onClose} width={580} icon={<Plug size={20} />} title={t('emb.title')} subtitle={t('emb.sub')}
      footer={<><Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" disabled={tab === 'link' ? !valid : !code.trim()} onClick={() => (tab === 'link' ? onEmbed({ url: normalized, title: title.trim(), desc: desc.trim() }) : onCode(code))}>{t('common.add')}</Button></>}>
      <div className="col" style={{ gap: 12 }}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'link', label: t('emb.link'), icon: <Plug size={14} /> }, { value: 'code', label: t('emb.code'), icon: <Code size={14} /> }]} />
        {tab === 'link' ? (
          <>
            <Input label="URL" value={url} autoFocus placeholder="https://forms.gle/…" onChange={(e) => setUrl(e.target.value)} hint={provider ? `✓ ${provider}` : t('emb.hint')} />
            <Input label={t('emb.cardTitle')} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea label={t('emb.desc')} value={desc} rows={2} onChange={(e) => setDesc(e.target.value)} />
          </>
        ) : (
          <Textarea label={t('emb.codeLabel')} value={code} rows={8} className="mono" placeholder="<div>…</div>" onChange={(e) => setCode(e.target.value)} />
        )}
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{t('emb.note')}</p>
      </div>
    </Modal>
  );
}

export { Toggle };
