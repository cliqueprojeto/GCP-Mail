import { useEffect, useRef, useState } from 'react';
import { Bot, Eraser, Mail, Send, BrainCircuit, X, Wand2 } from 'lucide-react';
import { defineBundle } from '../i18n/define';
import { registerBundle, useT } from '../i18n';
import { useApp, type View } from '../store/app';
import { api } from '../lib/api';
import { defaultProfile } from '../lib/ai';
import { reloadTags } from '../lib/bootstrap';
import { THEMES } from '../theme/themes';
import { assistantContextMeta, buildAssistantContext } from '../lib/assistantContext';
import type { ChatMessage } from '../lib/types';
import { Button, IconButton, Spinner } from '../ui';
import { Markdown } from '../ui/Markdown';
import './assistant.css';

registerBundle(defineBundle({
  'as.title': ['Assistente GCP', 'GCP Assistant', 'Asistente GCP'],
  'as.placeholder': ['Pergunte, peça um texto ou mande o app fazer algo…', 'Ask, request a draft or tell the app to do something…', 'Pregunta, pide un texto o pide a la app que haga algo…'],
  'as.context': ['Usar o e-mail aberto como contexto', 'Use the open email as context', 'Usar el correo abierto como contexto'],
  'as.hello': ['Olá! Eu acompanho a tela em que você está — e-mails, tarefas, agenda, contatos, Neuro Mails, campanhas, modelos ou configurações. Posso resumir, planejar, escrever textos e também agir no app: criar tarefas e eventos, buscar, abrir telas, mudar o tema ou começar um e-mail.', 'Hi! I follow the screen you are on — email, tasks, calendar, contacts, Neuro Mails, campaigns, templates or settings. I can summarize, plan, write and also act in the app: create tasks and events, search, open screens, change the theme or start an email.', '¡Hola! Sigo la pantalla en la que estás — correo, tareas, agenda, contactos, Neuro Mails, campañas, plantillas o configuración. Puedo resumir, planificar, escribir y también actuar en la app: crear tareas y eventos, buscar, abrir pantallas, cambiar el tema o empezar un correo.'],
  'as.q1': ['Resuma o e-mail aberto', 'Summarize the open email', 'Resume el correo abierto'],
  'as.q2': ['Escreva uma resposta educada aceitando a proposta', 'Write a polite reply accepting the proposal', 'Escribe una respuesta cortés aceptando la propuesta'],
  'as.q3': ['Busque e-mails com anexos do último mês', 'Find emails with attachments from last month', 'Busca correos con adjuntos del último mes'],
  'as.q4': ['Mude para o tema Tokyo Night', 'Switch to the Tokyo Night theme', 'Cambia al tema Tokyo Night'],
  'as.done': ['Ação executada: {a}', 'Action done: {a}', 'Acción realizada: {a}'],
  'as.clear': ['Limpar conversa', 'Clear chat', 'Borrar conversación'],
  'as.ctx.mail': ['Usar o e-mail aberto e a caixa como contexto', 'Use the open email and mailbox as context', 'Usar el correo abierto y la bandeja como contexto'],
  'as.ctx.tasks': ['Usar as tarefas como contexto', 'Use tasks as context', 'Usar las tareas como contexto'],
  'as.ctx.calendar': ['Usar a agenda como contexto', 'Use the calendar as context', 'Usar la agenda como contexto'],
  'as.ctx.contacts': ['Usar os contatos como contexto', 'Use contacts as context', 'Usar los contactos como contexto'],
  'as.ctx.neuro': ['Usar o mapa do Neuro Mails como contexto', 'Use the Neuro Mails map as context', 'Usar el mapa de Neuro Mails como contexto'],
  'as.ctx.campaigns': ['Usar as campanhas como contexto', 'Use campaigns as context', 'Usar las campañas como contexto'],
  'as.ctx.templates': ['Usar os modelos como contexto', 'Use templates as context', 'Usar las plantillas como contexto'],
  'as.ctx.settings': ['Usar as configurações como contexto', 'Use settings as context', 'Usar la configuración como contexto'],
  'as.ctx.screen': ['Usar esta tela como contexto', 'Use this screen as context', 'Usar esta pantalla como contexto'],
  'as.qMailTask': ['Crie uma tarefa a partir deste e-mail', 'Create a task from this email', 'Crea una tarea a partir de este correo'],
  'as.qMailEvent': ['Agende um evento com base neste e-mail', 'Schedule an event based on this email', 'Agenda un evento con base en este correo'],
  'as.qMailUnread': ['O que há de importante para eu responder hoje?', 'What important emails should I answer today?', '¿Qué correos importantes debo responder hoy?'],
  'as.qMailPriority': ['Organize estes e-mails por prioridade', 'Sort these emails by priority', 'Ordena estos correos por prioridad'],
  'as.qTasksPlan': ['Monte meu plano de hoje com estas tarefas', 'Plan my day with these tasks', 'Arma mi plan de hoy con estas tareas'],
  'as.qTasksLate': ['Quais tarefas estão atrasadas ou vencem esta semana?', 'Which tasks are overdue or due this week?', '¿Qué tareas están atrasadas o vencen esta semana?'],
  'as.qTasksCreate': ['Crie uma tarefa para amanhã às 10h: revisar o orçamento', 'Create a task for tomorrow at 10am: review the budget', 'Crea una tarea para mañana a las 10: revisar el presupuesto'],
  'as.qTasksPrioritize': ['Sugira prioridades e o que delegar', 'Suggest priorities and what to delegate', 'Sugiere prioridades y qué delegar'],
  'as.qCalWeek': ['Resuma minha agenda desta semana', 'Summarize my agenda for this week', 'Resume mi agenda de esta semana'],
  'as.qCalFree': ['Quais horários livres tenho nos próximos dias?', 'What free slots do I have in the next days?', '¿Qué horarios libres tengo en los próximos días?'],
  'as.qCalCreate': ['Agende uma reunião sexta às 15h por 1 hora', 'Schedule a meeting on Friday at 3pm for 1 hour', 'Agenda una reunión el viernes a las 15 por 1 hora'],
  'as.qCalPrep': ['O que preciso preparar para os próximos compromissos?', 'What should I prepare for upcoming events?', '¿Qué debo preparar para los próximos compromisos?'],
  'as.qCtFind': ['Quem destes contatos trabalha com editais ou patrocínio?', 'Which contacts work with grants or sponsorship?', '¿Qué contactos trabajan con convocatorias o patrocinio?'],
  'as.qCtSegment': ['Sugira segmentos para minhas campanhas', 'Suggest segments for my campaigns', 'Sugiere segmentos para mis campañas'],
  'as.qCtDupes': ['Há contatos duplicados ou incompletos?', 'Are there duplicated or incomplete contacts?', '¿Hay contactos duplicados o incompletos?'],
  'as.qCtWrite': ['Escreva um e-mail de reaproximação para um contato', 'Write a reconnection email to a contact', 'Escribe un correo para retomar el contacto'],
  'as.qNeuroSummary': ['Resuma o que este mapa mostra', 'Summarize what this map shows', 'Resume lo que muestra este mapa'],
  'as.qNeuroLinks': ['Que ligações estão faltando entre estes itens?', 'Which links are missing between these items?', '¿Qué conexiones faltan entre estos elementos?'],
  'as.qNeuroNext': ['Quais são os próximos passos a partir deste mapa?', 'What are the next steps from this map?', '¿Cuáles son los próximos pasos a partir de este mapa?'],
  'as.qNeuroGroups': ['Sugira grupos para organizar o mapa', 'Suggest groups to organize the map', 'Sugiere grupos para organizar el mapa'],
  'as.qCmpSubject': ['Sugira 5 assuntos para minha próxima campanha', 'Suggest 5 subjects for my next campaign', 'Sugiere 5 asuntos para mi próxima campaña'],
  'as.qCmpAnalyze': ['Analise os resultados das campanhas', 'Analyze the campaign results', 'Analiza los resultados de las campañas'],
  'as.qCmpIdeas': ['Ideias de campanha para este mês', 'Campaign ideas for this month', 'Ideas de campaña para este mes'],
  'as.qCmpTime': ['Qual o melhor dia e horário para enviar?', 'What is the best day and time to send?', '¿Cuál es el mejor día y horario para enviar?'],
  'as.qTplText': ['Escreva o texto de uma newsletter cultural', 'Write the copy for a cultural newsletter', 'Escribe el texto de un boletín cultural'],
  'as.qTplSubject': ['Sugira assuntos e pré-cabeçalhos', 'Suggest subjects and preheaders', 'Sugiere asuntos y preencabezados'],
  'as.qTplIdeas': ['Que modelos devo criar para meus projetos?', 'Which templates should I create for my projects?', '¿Qué plantillas debo crear para mis proyectos?'],
  'as.qTplReview': ['Como deixar meus e-mails mais claros e persuasivos?', 'How to make my emails clearer and more persuasive?', '¿Cómo hacer mis correos más claros y persuasivos?'],
  'as.qSetExplain': ['Explique as opções desta seção', 'Explain the options in this section', 'Explica las opciones de esta sección'],
  'as.qSetTheme': ['Sugira um tema confortável para a noite', 'Suggest a comfortable theme for night use', 'Sugiere un tema cómodo para la noche'],
  'as.qSetPrivacy': ['Como deixar o app mais seguro e privado?', 'How to make the app more secure and private?', '¿Cómo hacer la app más segura y privada?'],
  'as.qSetBackup': ['Como fazer backup e restaurar em outro computador?', 'How to back up and restore on another computer?', '¿Cómo hacer copia y restaurar en otro equipo?'],
  'as.qHelpScreen': ['Como usar esta tela?', 'How do I use this screen?', '¿Cómo uso esta pantalla?'],
}));

const ACTION_DOC = `Você pode executar ações no aplicativo GCP-Mail. Para isso, inclua no fim da resposta um bloco:
\`\`\`action
{"type": "...", ...}
\`\`\`
Tipos: search {"text"} (sintaxe: from:, subject:, tag:, has:attachment, is:unread); compose {"to","subject","body"}; createTag {"name","color"}; setTheme {"id"} (ids: ${THEMES.map((t) => t.id).join(', ')}, system); setLang {"lang": "pt"|"en"|"es"}; open {"view": "mail"|"neuro"|"calendar"|"tasks"|"contacts"|"campaigns"|"templates"|"webapps"|"settings"|"support"}; createTask {"title","due" (ISO 8601 com fuso, opcional),"notes" (opcional),"listId" (opcional)}; createEvent {"title","start","end" (ISO 8601 com fuso),"location" (opcional),"description" (opcional)}.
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
  const meta = assistantContextMeta(s.view, !!s.selectedId);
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
        case 'createTask': void import('../views/tasks/store').then(async ({ useTasks }) => { await useTasks.getState().load(); await useTasks.getState().add({ title: String(a.title ?? '').slice(0, 300), due: a.due ? new Date(a.due).toISOString() : null, notes: a.notes, listId: a.listId, status: 'todo' }); }); break;
        case 'createEvent': void import('../views/calendar/calStore').then(async ({ useCal }) => {
          await useCal.getState().load();
          const start = new Date(a.start); const end = a.end ? new Date(a.end) : new Date(start.getTime() + 3600_000);
          if (Number.isNaN(start.getTime())) return;
          const id = `ev-${Date.now().toString(36)}`;
          await useCal.getState().saveEvent({ id, uid: `${id}@gcp-mail`, calendarId: useCal.getState().calendars[0]?.id ?? 'local', title: String(a.title ?? '').slice(0, 300), start: start.toISOString(), end: end.toISOString(), allDay: false, location: a.location, description: a.description, attendees: [], reminders: [] } as Parameters<ReturnType<typeof useCal.getState>['saveEvent']>[0]);
        }); break;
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
      // contexto da tela aberta (e-mail, tarefas, agenda, contatos, Neuro, campanhas, modelos, configurações…)
      let ctx = '';
      if (useCtx) {
        const c = await buildAssistantContext(s.view);
        ctx = `\n\nContexto da tela em uso (priorize-o nas respostas):\n${c.text.slice(0, 14000)}`;
      }
      const lang = { pt: 'português do Brasil', en: 'English', es: 'español' }[s.lang];
      const chat: ChatMessage[] = [
        { role: 'system', content: `Você é o assistente do GCP-Mail, cliente de e-mail da Gestão Cultural Pro (e-mail, tarefas, agenda, contatos, Neuro Mails, mail marketing e modelos). Responda em ${lang}, de forma objetiva e cordial, em Markdown simples. Data e hora atuais: ${new Date().toString()}.\n${ACTION_DOC}${ctx}` },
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
            {meta.suggestions.map((k) => <button key={k} className="as-suggestion" onClick={() => void send(t(k))}><Wand2 size={14} /> {t(k)}</button>)}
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
        <label className="as-ctx"><input type="checkbox" checked={useCtx} onChange={(e) => setUseCtx(e.target.checked)} /> <Mail size={13} /> {t(meta.labelKey)}</label>
        <div className="as-row">
          <textarea className="input" rows={2} placeholder={t('as.placeholder')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
          <Button variant="primary" type="submit" icon={<Send size={16} />} disabled={!text.trim() || busy} aria-label="Enviar" />
        </div>
      </form>
    </aside>
  );
}
