import { useEffect, useRef, useState } from 'react';
import { Bot, Eraser, Mail, Send, BrainCircuit, X, Wand2 } from 'lucide-react';
import { defineBundle } from '../i18n/define';
import { registerBundle, useT } from '../i18n';
import { useApp, type View } from '../store/app';
import { api } from '../lib/api';
import { defaultProfile } from '../lib/ai';
import { reloadTags } from '../lib/bootstrap';
import { THEMES } from '../theme/themes';
import type { ChatMessage } from '../lib/types';
import { Button, IconButton, Spinner } from '../ui';
import { Markdown } from '../ui/Markdown';
import './assistant.css';

registerBundle(defineBundle({
  'as.title': ['Assistente GCP', 'GCP Assistant', 'Asistente GCP'],
  'as.placeholder': ['Pergunte, peça um texto ou mande o app fazer algo…', 'Ask, request a draft or tell the app to do something…', 'Pregunta, pide un texto o pide a la app que haga algo…'],
  'as.context': ['Usar o e-mail aberto como contexto', 'Use the open email as context', 'Usar el correo abierto como contexto'],
  'as.hello': ['Olá! Posso resumir e-mails, escrever respostas, traduzir, sugerir assuntos e também agir no app: buscar, criar marcadores, mudar o tema, abrir telas ou começar um e-mail.', 'Hi! I can summarize emails, write replies, translate, suggest subjects and also act in the app: search, create labels, change the theme, open screens or start an email.', '¡Hola! Puedo resumir correos, escribir respuestas, traducir, sugerir asuntos y también actuar en la app: buscar, crear etiquetas, cambiar el tema, abrir pantallas o empezar un correo.'],
  'as.q1': ['Resuma o e-mail aberto', 'Summarize the open email', 'Resume el correo abierto'],
  'as.q2': ['Escreva uma resposta educada aceitando a proposta', 'Write a polite reply accepting the proposal', 'Escribe una respuesta cortés aceptando la propuesta'],
  'as.q3': ['Busque e-mails com anexos do último mês', 'Find emails with attachments from last month', 'Busca correos con adjuntos del último mes'],
  'as.q4': ['Mude para o tema Tokyo Night', 'Switch to the Tokyo Night theme', 'Cambia al tema Tokyo Night'],
  'as.done': ['Ação executada: {a}', 'Action done: {a}', 'Acción realizada: {a}'],
  'as.clear': ['Limpar conversa', 'Clear chat', 'Borrar conversación'],
}));

const ACTION_DOC = `Você pode executar ações no aplicativo GCP-Mail. Para isso, inclua no fim da resposta um bloco:
\`\`\`action
{"type": "...", ...}
\`\`\`
Tipos: search {"text"} (sintaxe: from:, subject:, tag:, has:attachment, is:unread); compose {"to","subject","body"}; createTag {"name","color"}; setTheme {"id"} (ids: ${THEMES.map((t) => t.id).join(', ')}, system); setLang {"lang": "pt"|"en"|"es"}; open {"view": "mail"|"neuro"|"calendar"|"contacts"|"campaigns"|"templates"|"settings"|"support"}.
Use no máximo uma ação por resposta e apenas quando o usuário pedir algo no app.`;

interface Msg { role: 'user' | 'assistant'; content: string }

export default function AssistantPanel() {
  const t = useT();
  const s = useApp();
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(sessionStorage.getItem('gcp-assistant') || '[]'); } catch { return []; } });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [useCtx, setUseCtx] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { try { sessionStorage.setItem('gcp-assistant', JSON.stringify(msgs.slice(-40))); } catch { /* ignora */ } scroller.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [msgs]);

  const runAction = (raw: string) => {
    try {
      const a = JSON.parse(raw);
      const st = useApp.getState();
      switch (a.type) {
        case 'search': st.setMailbox({ scope: 'all', role: 'inbox' }, true); useApp.setState({ search: a.text ?? '' }); setTimeout(() => { const el = document.getElementById('global-search') as HTMLInputElement | null; if (el) { el.value = a.text ?? ''; el.dispatchEvent(new Event('input', { bubbles: true })); } }, 50); break;
        case 'compose': st.openComposer({ mode: 'new', to: a.to, subject: a.subject, html: String(a.body ?? '').split('\n').map((l: string) => `<p>${l}</p>`).join('') }); break;
        case 'createTag': void api.put('tags', { id: `tag-${Date.now().toString(36)}`, name: a.name, color: a.color ?? '#5e3feb', icon: 'tag' }).then(reloadTags); break;
        case 'setTheme': st.patchSettings({ theme: a.id }); break;
        case 'setLang': st.setLang(a.lang); break;
        case 'open': st.go(a.view as View); break;
        default: return;
      }
      st.toast(t('as.done', { a: a.type }), 'success');
    } catch { /* ação inválida */ }
  };

  const send = async (prompt: string) => {
    if (!prompt.trim() || busy) return;
    const next = [...msgs, { role: 'user' as const, content: prompt.trim() }];
    setMsgs(next); setText(''); setBusy(true);
    try {
      const profile = await defaultProfile();
      if (!profile) throw new Error(t('ai.noProfile'));
      let ctx = '';
      if (useCtx && s.selectedId) {
        const m = await api.message(s.selectedId).catch(() => null);
        if (m) ctx = `\n\nE-mail aberto:\nDe: ${m.from.name ?? ''} <${m.from.email}>\nAssunto: ${m.subject}\nData: ${m.date}\n\n${(m.text || m.snippet).slice(0, 8000)}`;
      }
      const lang = { pt: 'português do Brasil', en: 'English', es: 'español' }[s.lang];
      const chat: ChatMessage[] = [
        { role: 'system', content: `Você é o assistente do GCP-Mail, cliente de e-mail da Gestão Cultural Pro. Responda em ${lang}, de forma objetiva e cordial, em Markdown simples.\n${ACTION_DOC}${ctx}` },
        ...next.slice(-12).map((m) => ({ role: m.role, content: m.content })),
      ];
      const reply = await api.aiChat(profile, chat);
      const action = reply.match(/```action\s*([\s\S]*?)```/);
      setMsgs([...next, { role: 'assistant', content: reply.replace(/```action[\s\S]*?```/, '').trim() || '✓' }]);
      if (action) runAction(action[1]);
    } catch (e) {
      setMsgs([...next, { role: 'assistant', content: `⚠️ ${e instanceof Error ? e.message : String(e)}` }]);
    } finally { setBusy(false); }
  };

  return (
    <aside className="assistant">
      <header className="as-head">
        <span className="as-icon"><Bot size={18} /></span>
        <strong className="grow">{t('as.title')}</strong>
        <IconButton size="sm" label={t('as.clear')} icon={<Eraser size={16} />} onClick={() => setMsgs([])} />
        <IconButton size="sm" label={t('common.close')} icon={<X size={16} />} onClick={() => s.patchSettings({ aiPanel: false })} />
      </header>
      <div className="as-scroll" ref={scroller}>
        {!msgs.length && (
          <div className="as-hello">
            <BrainCircuit size={22} />
            <p>{t('as.hello')}</p>
            {['as.q1', 'as.q2', 'as.q3', 'as.q4'].map((k) => <button key={k} className="as-suggestion" onClick={() => void send(t(k))}><Wand2 size={14} /> {t(k)}</button>)}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`as-msg ${m.role}`}>
            {m.role === 'assistant' ? <Markdown text={m.content} /> : m.content}
          </div>
        ))}
        {busy && <div className="as-msg assistant"><Spinner size={16} /></div>}
      </div>
      <form className="as-input" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <label className="as-ctx"><input type="checkbox" checked={useCtx} onChange={(e) => setUseCtx(e.target.checked)} /> <Mail size={13} /> {t('as.context')}</label>
        <div className="as-row">
          <textarea className="input" rows={2} placeholder={t('as.placeholder')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
          <Button variant="primary" type="submit" icon={<Send size={16} />} disabled={!text.trim() || busy} aria-label="Enviar" />
        </div>
      </form>
    </aside>
  );
}
