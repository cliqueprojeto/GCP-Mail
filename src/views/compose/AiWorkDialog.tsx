import { useRef, useState } from 'react';
import { CalendarClock, Sparkles } from 'lucide-react';
import { useT } from '../../i18n';
import '../../i18n/assistant';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import type { MessageFull } from '../../lib/types';
import { defaultProfile } from '../../lib/ai';
import { ASSISTANT_FORMAT, assistantHtml, futureDate, splitAssistantReply } from '../../lib/assistantContent';
import { contextFilesText, type ContextFile } from '../../lib/assistantFiles';
import { AssistantFiles } from '../../ui/AssistantFiles';
import { Button, Modal, Textarea } from '../../ui';
import '../../shell/assistant.css';

export function AiWorkDialog({ draft, selected, source, onClose, onApply, onSchedule }: {
  draft: string; selected: string; source?: MessageFull; onClose: () => void;
  onApply: (html: string, replace: boolean) => void; onSchedule: (html: string, date: Date) => void;
}) {
  const t = useT();
  const [prompt, setPrompt] = useState('');
  const [context, setContext] = useState(true);
  const [files, setFiles] = useState<ContextFile[]>([]);
  const [reading, setReading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ html: string; date?: Date } | null>(null);
  const [error, setError] = useState('');
  const running = useRef(false);

  const generate = async () => {
    if (!prompt.trim() || running.current || reading) return;
    running.current = true;
    setLoading(true); setError('');
    try {
      const profile = await defaultProfile();
      if (!profile) throw new Error(t('ai.noProfile'));
      const s = useApp.getState();
      const open = context ? source ?? (s.selectedId ? await api.message(s.selectedId) : undefined) : undefined;
      const data = { draft: draft.slice(0, 12000), selected: selected.slice(0, 6000),
        email: open && { subject: open.subject, sender: open.from.email, date: open.date, text: (open.text || open.snippet).slice(0, 10000) },
      };
      const raw = await api.aiChat(profile, [
        { role: 'system', content: `Você é o assistente de redação de e-mails. Responda no idioma ${s.lang}. ${ASSISTANT_FORMAT} Se o usuário pedir agendamento, acrescente um bloco \`\`\`action JSON com {"type":"schedule","sendAt":"ISO 8601 com fuso"} seguido de \`\`\`. Agora: ${new Date().toString()}. Nunca envie e-mails.` },
        { role: 'user', content: `Pedido: ${prompt.trim()}\nDados do editor e e-mail: ${JSON.stringify(data)}\nArquivos: ${contextFilesText(files)}` },
      ]);
      const reply = splitAssistantReply(raw);
      const date = reply.action?.type === 'schedule' ? futureDate(reply.action.sendAt) : undefined;
      if (reply.action?.type === 'schedule' && !date) throw new Error(t('ax.invalid'));
      const html = assistantHtml(reply.content);
      if (!html && !date) throw new Error(t('ax.invalid'));
      setResult({ html, date });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { running.current = false; setLoading(false); }
  };

  return (
    <Modal open onClose={onClose} width={680} title={t('ax.workspace')} icon={<Sparkles size={20} />}
      footer={<div className="row wrap">
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button loading={loading} disabled={reading || !prompt.trim()} onClick={() => void generate()}>{t('ax.generate')}</Button>
        {result?.html && selected && <Button onClick={() => onApply(result.html, true)}>{t('ax.replace')}</Button>}
        {result?.html && <Button variant="primary" onClick={() => onApply(result.html, false)}>{t('ax.insert')}</Button>}
        {result?.date && <Button variant="primary" icon={<CalendarClock size={16} />} onClick={() => onSchedule(result.html, result.date!)}>{t('ax.schedule')}</Button>}
      </div>}>
      <div className="col" style={{ gap: 10 }}>
        <Textarea autoFocus label={t('ax.prompt')} value={prompt} rows={3} onChange={(e) => { setPrompt(e.target.value); setResult(null); }} />
        <label className="as-ctx"><input type="checkbox" checked={context} onChange={(e) => setContext(e.target.checked)} />{t('ax.source')}</label>
        <AssistantFiles files={files} onChange={setFiles} onLoading={setReading} disabled={loading || reading} />
        {reading && <div role="status">{t('common.loading')}</div>}
        {error && <div role="alert" className="field-error">{error}</div>}
        {result?.date && <strong>{result.date.toLocaleString()}</strong>}
        {result?.html && <div className="ax-preview ax-response" dangerouslySetInnerHTML={{ __html: result.html }} />}
      </div>
    </Modal>
  );
}
