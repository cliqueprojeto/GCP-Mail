import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, History, KeyRound, Pencil, Plus, Star, Trash2, Zap } from 'lucide-react';
import { useT } from '../../../i18n';
import { useApp } from '../../../store/app';
import { api } from '../../../lib/api';
import type { AiProfile, AiProvider } from '../../../lib/types';
import { Badge, Button, Card, Empty, IconButton, Input, Modal, Select } from '../../../ui';
import { shortDateTime } from '../../../lib/format';

export const AI_PRESETS: Record<AiProvider, { name: string; baseUrl: string; models: string[]; keyUrl?: string }> = {
  anthropic: { name: 'Anthropic Claude', baseUrl: 'https://api.anthropic.com', models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'], keyUrl: 'https://console.anthropic.com/settings/keys' },
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'], keyUrl: 'https://platform.openai.com/api-keys' },
  gemini: { name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com', models: ['gemini-2.5-flash', 'gemini-2.5-pro'], keyUrl: 'https://aistudio.google.com/apikey' },
  openrouter: { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', models: ['openrouter/auto'], keyUrl: 'https://openrouter.ai/keys' },
  groq: { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', models: ['llama-3.3-70b-versatile'], keyUrl: 'https://console.groq.com/keys' },
  ollama: { name: 'Ollama (local)', baseUrl: 'http://localhost:11434/v1', models: ['llama3.2', 'qwen2.5', 'gemma3'] },
  custom: { name: 'Compatível com OpenAI', baseUrl: 'https://', models: [] },
};

interface HistoryItem { id: string; action: string; input: string; output: string; at: string }

export function AiSection() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [profiles, setProfiles] = useState<AiProfile[]>([]);
  const [edit, setEdit] = useState<AiProfile | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const load = async () => {
    const list = await api.list<AiProfile>('aiProfiles');
    setProfiles(await Promise.all(list.map(async (p) => ({ ...p, hasKey: await api.hasSecret(`ai:${p.id}`).catch(() => false) }))));
    setHistory((await api.list<HistoryItem>('aiHistory')).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50));
  };
  useEffect(() => { void load(); }, []);
  const makeDefault = async (id: string) => { for (const p of profiles) await api.put('aiProfiles', { ...p, isDefault: p.id === id }); await load(); };
  const clear = async () => { for (const h of history) await api.remove('aiHistory', h.id); await load(); };

  return (
    <>
      <Card icon={<Bot size={20} />} title={t('set.ai')} subtitle={t('set.ai.sub')}
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit({ id: `ai-${Date.now().toString(36)}`, name: 'Claude', provider: 'anthropic', baseUrl: AI_PRESETS.anthropic.baseUrl, model: AI_PRESETS.anthropic.models[0], isDefault: !profiles.length, temperature: 0.4 })}>{t('set.ai.new')}</Button>}>
        {!profiles.length ? <Empty icon={<Bot size={26} />} title={t('set.ai.new')} text={t('ai.noProfile')} /> : (
          <div className="list-cards">
            {profiles.map((p) => (
              <div key={p.id} className="list-card">
                <span className="cat-swatch" style={{ ['--c' as string]: '#5e3feb' }}><Bot size={18} /></span>
                <div className="list-card-main">
                  <strong>{p.name} {p.isDefault && <Badge tone="accent"><Star size={11} /> {t('set.ai.default')}</Badge>}</strong>
                  <small>{AI_PRESETS[p.provider]?.name} · {p.model} · {p.hasKey ? <><KeyRound size={11} /> {t('set.ai.keySaved')}</> : p.provider === 'ollama' ? 'local' : '—'}</small>
                </div>
                <div className="list-card-actions">
                  {!p.isDefault && <Button size="sm" variant="ghost" onClick={() => void makeDefault(p.id)}>{t('set.ai.makeDefault')}</Button>}
                  <IconButton size="sm" label={t('common.edit')} icon={<Pencil size={15} />} onClick={() => setEdit(p)} />
                  <IconButton size="sm" label={t('common.delete')} icon={<Trash2 size={15} />} onClick={async () => { await api.remove('aiProfiles', p.id); await api.deleteSecret(`ai:${p.id}`).catch(() => {}); await load(); }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card icon={<History size={20} />} title={t('set.ai.history')} actions={history.length ? <Button size="sm" variant="ghost" onClick={() => void clear()}>{t('set.ai.clearHistory')}</Button> : undefined}>
        {!history.length ? <p className="muted">{t('set.ai.historyEmpty')}</p> : (
          <div className="history">
            {history.map((h) => <div key={h.id} className="history-item"><small>{h.action} · {shortDateTime(new Date(h.at), lang)}</small><p>{h.output}</p></div>)}
          </div>
        )}
      </Card>
      {edit && <ProfileDialog profile={edit} onClose={() => setEdit(null)} onSaved={async () => { setEdit(null); await load(); }} />}
    </>
  );
}

function ProfileDialog({ profile, onClose, onSaved }: { profile: AiProfile; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [p, setP] = useState<AiProfile>(profile);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const preset = AI_PRESETS[p.provider];
  const persist = async () => {
    const { hasKey, ...doc } = p;
    await api.put('aiProfiles', doc);
    if (key.trim()) await api.setSecret(`ai:${p.id}`, key.trim());
  };
  const test = async () => {
    setBusy(true); setResult(null);
    try { await persist(); const r = await api.aiTest(p); setResult({ ok: true, text: t('set.ai.ok', { r: r.slice(0, 120) }) }); }
    catch (e) { setResult({ ok: false, text: String(e instanceof Error ? e.message : e) }); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} width={600} icon={<Bot size={20} />} title={p.name || t('set.ai.new')}
      footer={<><Button icon={<Zap size={16} />} loading={busy} onClick={() => void test()}>{t('set.ai.test')}</Button><span className="grow" /><Button onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" onClick={async () => { await persist(); onSaved(); }}>{t('common.save')}</Button></>}>
      <div className="col" style={{ gap: 14 }}>
        <div className="grid-2">
          <Input label={t('common.name')} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
          <Select label={t('set.ai.provider')} value={p.provider} onChange={(v) => setP({ ...p, provider: v, baseUrl: AI_PRESETS[v].baseUrl, model: AI_PRESETS[v].models[0] ?? '' })} options={(Object.keys(AI_PRESETS) as AiProvider[]).map((k) => ({ value: k, label: AI_PRESETS[k].name }))} />
        </div>
        <Input label={t('set.ai.baseUrl')} value={p.baseUrl} onChange={(e) => setP({ ...p, baseUrl: e.target.value })} />
        <Input label={t('set.ai.model')} value={p.model} onChange={(e) => setP({ ...p, model: e.target.value })} list="ai-models" />
        <datalist id="ai-models">{preset.models.map((m) => <option key={m} value={m} />)}</datalist>
        {p.provider !== 'ollama' && (
          <Input label={t('set.ai.key')} type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={profile.hasKey ? '••••••••••••' : 'sk-…'} hint={profile.hasKey ? t('set.ai.keyReplace') : preset.keyUrl ? <a href={preset.keyUrl} onClick={(e) => { e.preventDefault(); void api.openUrl(preset.keyUrl!); }}>{preset.keyUrl}</a> : undefined} icon={<KeyRound size={16} />} />
        )}
        {result && <div className={`status-line ${result.ok ? 'ok' : 'warn'}`}>{result.ok ? <CheckCircle2 size={16} /> : <Zap size={16} />} {result.text}</div>}
      </div>
    </Modal>
  );
}
