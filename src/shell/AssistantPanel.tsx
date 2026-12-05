import { useEffect, useRef, useState } from 'react';
import { Bot, Check, Copy, Eraser, Mail, Send, BrainCircuit, X, Wand2, PenLine, Reply, ListChecks } from 'lucide-react';
import { defineBundle } from '../i18n/define';
import { registerBundle, useT } from '../i18n';
import { useApp, type View } from '../store/app';
import { api } from '../lib/api';
import { defaultProfile } from '../lib/ai';
import { reloadTags } from '../lib/bootstrap';
import { THEMES } from '../theme/themes';
import { assistantContextMeta, buildAssistantContext, importantToday } from '../lib/assistantContext';
import type { ChatMessage, MessageSummary, Rule } from '../lib/types';
import { Button, IconButton, Spinner } from '../ui';
import { ASSISTANT_FORMAT, assistantHtml, futureDate, splitAssistantReply } from '../lib/assistantContent';
import { contextFilesText, type ContextFile } from '../lib/assistantFiles';
import { assistantRule, ruleDestinations } from '../lib/assistantRules';
import { AssistantFiles } from '../ui/AssistantFiles';
import '../i18n/assistant';
import { lazy, Suspense } from 'react';

const RuleDialog = lazy(() => import('../views/settings/sections/Organize').then((m) => ({ default: m.RuleDialog })));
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

/** Papel do assistente: o que faz bem e como raciocinar sobre os dados da tela. */
const ASSISTANT_ROLE = `Você é o Assistente GCP, assistente pessoal de produtividade dentro do GCP-Mail, o cliente de e-mail da Gestão Cultural Pro. Os usuários costumam ser produtores, gestores e equipes de projetos culturais (editais, leis de incentivo como Rouanet, ProAC e ICMS, patrocínio, prestação de contas, fornecedores, artistas e parceiros), mas atenda bem qualquer assunto de e-mail, agenda, tarefas e contatos.
Como trabalhar:
- Baseie-se nos dados da tela enviados (e-mails, conversa inteira, tarefas, agenda, contatos, arquivos). Ao falar de um e-mail, cite remetente, assunto e data. Se algo não estiver nos dados, diga que não encontrou em vez de supor.
- Para priorizar, considere prazos e datas citados, pedidos diretos ao usuário, perguntas sem resposta, valores e documentos, remetentes institucionais (patrocinadores, órgãos públicos, editais) e mensagens não lidas. Separe o que exige ação hoje do que pode esperar.
- Para resumir uma conversa: contexto em uma frase, decisões, pendências com responsável e prazo, e a próxima ação sugerida.
- Para escrever e-mails: use o tom do usuário visto nas mensagens dele, seja cordial e objetivo, mantenha nomes, valores e datas exatos e não invente compromissos. Entregue o texto pronto para usar.
- Comece pela resposta e depois os detalhes. Sugira um próximo passo útil quando fizer sentido.`;

const ACTION_DOC = `Você pode executar ações no aplicativo GCP-Mail. Para isso, inclua no fim da resposta um bloco:
\`\`\`action
{"type": "...", ...}
\`\`\`
Tipos: search {"text"} (sintaxe: from:, subject:, tag:, has:attachment, is:unread); compose {"to","subject","body"}; createTag {"name","color"}; setTheme {"id"} (ids: ${THEMES.map((t) => t.id).join(', ')}, system); setLang {"lang": "pt"|"en"|"es"}; open {"view": "mail"|"neuro"|"calendar"|"tasks"|"contacts"|"campaigns"|"templates"|"webapps"|"settings"|"support"}; createTask {"title","due" (ISO 8601 com fuso, opcional),"notes" (opcional),"listId" (opcional)}; createEvent {"title","start","end" (ISO 8601 com fuso),"location" (opcional),"description" (opcional)}.
Também aceita schedule {"to","subject","body","sendAt"} (sendAt ISO 8601 com fuso, futuro; só propõe, nunca envia); createRule {"name","matchAll","conditions":[{"field":"from|domain|subject|to|body","op":"contains|equals|startsWith","value":"..."}],"actions":[{"type":"tag|category|star|read|archive|folder","value":"id ou caminho","accountId":"obrigatório para folder"}]}. Para marcadores, categorias e pastas apenas use os identificadores fornecidos.
Ações são propostas, executadas só após revisão do usuário. Use no máximo uma ação, apenas se o usuário a pedir.`;

interface Msg { role: 'user' | 'assistant'; content: string; sourceId?: string; files?: string[]; warning?: boolean }

export default function AssistantPanel() {
  const t = useT();
  const s = useApp();
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(sessionStorage.getItem('gcp-assistant') || '[]'); } catch { return []; } });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [useCtx, setUseCtx] = useState(true);
  const [files, setFiles] = useState<ContextFile[]>([]);
  const [reading, setReading] = useState(false);
  const [proposal, setProposal] = useState<{ action: Record<string, unknown>; index: number } | null>(null);
  const [rule, setRule] = useState<Rule | null>(null);
  const [daily, setDaily] = useState<MessageSummary[] | null>(null);
  const pending = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const copyText = async (md: string) => {
    try { await navigator.clipboard.writeText(md.replace(/<[^>]+>/g, '')); s.toast(t('ax.copied'), 'success'); } catch { s.toast(t('common.error', { e: '' }), 'error'); }
  };
  const meta = assistantContextMeta(s.view, !!s.selectedId);
  useEffect(() => { try { sessionStorage.setItem('gcp-assistant', JSON.stringify(msgs.slice(-40))); } catch { /* ignora */ } scroller.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [msgs]);

  const useResult = async (content: string, sourceId?: string) => {
    try {
      const html = assistantHtml(content);
      if (!sourceId && useApp.getState().composer) {
        window.dispatchEvent(new CustomEvent('gcp:assistant-insert', { detail: html }));
      } else {
        const source = sourceId ? await api.message(sourceId) : undefined;
        if (useApp.getState().composer) throw new Error(t('ax.newDraft'));
        useApp.getState().openComposer(source ? { mode: 'reply', source, html, editableHtml: true } : { mode: 'new', html, editableHtml: true });
      }
    } catch (e) { s.toast(String(e), 'error'); }
  };

  const runAction = async (a: Record<string, unknown>) => {
    const st = useApp.getState();
    const str = (k: string) => typeof a[k] === 'string' ? String(a[k]).slice(0, k === 'body' ? 30000 : 1000) : '';
    const fail = () => { throw new Error(t('ax.invalid')); };
    try {
      switch (a.type) {
        case 'search':
          if (!str('text').trim()) return fail();
          st.setMailbox({ scope: 'all', role: 'inbox' }, true);
          useApp.setState({ search: str('text') });
          window.dispatchEvent(new Event('gcp:assistant-search'));
          break;
        case 'schedule':
        case 'compose': {
          if (st.composer) throw new Error(t('ax.newDraft'));
          const date = a.type === 'schedule' ? futureDate(a.sendAt) : undefined;
          if (a.type === 'schedule' && (!date || !str('to').trim())) return fail();
          st.openComposer({ mode: 'new', to: str('to'), subject: str('subject'), html: assistantHtml(str('body')), editableHtml: true, scheduleAt: date?.toISOString() });
          break;
        }
        case 'createRule': {
          const result = await assistantRule(a);
          if (!result) return fail();
          setRule(result);
          setProposal(null);
          return;
        }
        case 'createTag':
          if (!str('name').trim()) return fail();
          await api.put('tags', { id: `tag-${crypto.randomUUID()}`, name: str('name').trim().slice(0, 80), color: /^#[0-9a-f]{6}$/i.test(str('color')) ? str('color') : '#5e3feb', icon: 'tag' });
          await reloadTags();
          break;
        case 'setTheme':
          if (str('id') !== 'system' && !THEMES.some((x) => x.id === a.id)) return fail();
          st.patchSettings({ theme: str('id') });
          break;
        case 'setLang':
          if (a.lang !== 'pt' && a.lang !== 'en' && a.lang !== 'es') return fail();
          st.setLang(a.lang);
          break;
        case 'open':
          if (!['mail','neuro','calendar','tasks','contacts','campaigns','templates','webapps','settings','support'].includes(str('view'))) return fail();
          st.go(str('view') as View);
          break;
        case 'createTask': {
          const due = str('due') ? new Date(str('due')) : null;
          if (!str('title').trim() || (due && !Number.isFinite(due.getTime()))) return fail();
          const { useTasks } = await import('../views/tasks/store');
          await useTasks.getState().load();
          const listId = useTasks.getState().lists.find((l) => l.id === a.listId)?.id;
          await useTasks.getState().add({ title: str('title').slice(0, 300), due: due?.toISOString() ?? null, notes: str('notes'), listId, status: 'todo' });
          break;
        }
        case 'createEvent': {
          const start = new Date(str('start'));
          const end = str('end') ? new Date(str('end')) : new Date(start.getTime() + 3600_000);
          if (!str('title').trim() || !Number.isFinite(start.getTime()) || !(end > start)) return fail();
          const { useCal } = await import('../views/calendar/calStore');
          await useCal.getState().load();
          const id = `ev-${crypto.randomUUID()}`;
          await useCal.getState().saveEvent({ id, uid: `${id}@gcp-mail`, calendarId: useCal.getState().calendars[0]?.id ?? 'local', title: str('title').slice(0, 300), start: start.toISOString(), end: end.toISOString(), allDay: false, location: str('location'), description: str('description'), attendees: [], reminders: [] } as Parameters<ReturnType<typeof useCal.getState>['saveEvent']>[0]);
          break;
        }
        default: return fail();
      }
      setProposal(null);
      if (a.type !== 'schedule' && a.type !== 'compose') st.toast(t('as.done', { a: str('type') }), 'success');
    } catch (e) { st.toast(e instanceof Error ? e.message : String(e), 'error'); }
  };

  const send = async (prompt: string) => {
    if (!prompt.trim() || pending.current || reading) return;
    pending.current = true;
    const next: Msg[] = [...msgs, { role: 'user', content: prompt.trim(), files: files.map((f) => f.name) }];
    setMsgs(next); setText(''); setBusy(true); setProposal(null);
    if (inputRef.current) inputRef.current.style.height = 'auto';
    try {
      const profile = await defaultProfile();
      if (!profile) throw new Error(t('ai.noProfile'));
      const context = useCtx ? (await buildAssistantContext(s.view)).text.slice(0, 60000) : '';
      const destinations = /regr|automa|filter|rule|regla|filtro|direcion|rote|pasta|folder/i.test(prompt) ? JSON.stringify(await ruleDestinations()).slice(0, 12000) : '';
      const lang = { pt: 'português do Brasil', en: 'English', es: 'español' }[s.lang];
      const chat: ChatMessage[] = [
        { role: 'system', content: `${ASSISTANT_ROLE}\nResponda em ${lang}. ${ASSISTANT_FORMAT}\n${ACTION_DOC}\nAgora: ${new Date().toString()}.` },
        ...msgs.slice(-20).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: `Pedido: ${prompt.trim()}\nDados da tela: ${JSON.stringify(context)}\nArquivos disponíveis: ${contextFilesText(files)}\nDestinos válidos para regras: ${destinations}` },
      ];
      const result = splitAssistantReply(await api.aiChat(profile, chat));
      setMsgs([...next, { role: 'assistant', content: result.content, sourceId: useCtx ? s.selectedId ?? undefined : undefined }]);
      if (result.action) setProposal({ action: result.action, index: next.length });
    } catch (e) {
      setMsgs([...next, { role: 'assistant', content: e instanceof Error ? e.message : String(e), warning: true }]);
    } finally { pending.current = false; setBusy(false); }
  };

  const showToday = async () => {
    try { setDaily(await importantToday()); }
    catch (e) { s.toast(String(e), 'error'); }
  };

  return (
    <aside className="assistant-panel">
      <header className="as-head">
        <span className="as-icon"><Bot size={18} /></span>
        <strong className="grow">{t('as.title')}</strong>
        <IconButton size="sm" label={t('as.clear')} icon={<Eraser size={16} />} disabled={busy} onClick={() => { setMsgs([]); setDaily(null); setProposal(null); setFiles([]); }} />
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
        {daily && <section className="ax-review" aria-label={t('ax.day')}>
          <strong>{t('ax.day')}</strong>
          {!daily.length && <span>{t('mail.empty.title')}</span>}
          {daily.map((m) => <button key={m.id} className="as-suggestion" onClick={() => {
            s.setMailbox({ scope: 'account', id: m.accountId, role: 'inbox' }, true);
            useApp.getState().select(m.id);
            if (window.innerWidth <= 900) s.patchSettings({ aiPanel: false });
          }}>{m.flagged ? '★ ' : ''}{m.subject || t('editor.noSubject')} · {m.from.name ?? m.from.email}</button>)}
        </section>}
        {msgs.map((m, i) => (
          <div key={i} className={`as-msg ${m.role}`}>
            {m.role === 'user' ? <>{m.content}{!!m.files?.length && <small className="ax-file-list">{m.files.join(' · ')}</small>}</>
              : m.warning ? <span role="alert">{m.content}</span> : <>
                {m.content && <div className="ax-response" dangerouslySetInnerHTML={{ __html: assistantHtml(m.content) }} />}
                {m.content && <div className="ax-actions">
                  <Button size="sm" icon={<PenLine size={14} />} onClick={() => void useResult(m.content)}>{t('ax.insert')}</Button>
                  <Button size="sm" variant="ghost" icon={<Copy size={14} />} onClick={() => void copyText(m.content)}>{t('ax.copy')}</Button>
                  {m.sourceId && <Button size="sm" icon={<Reply size={14} />} onClick={() => void useResult(m.content, m.sourceId)}>{t('ax.reply')}</Button>}
                </div>}
                {proposal?.index === i && <section className="ax-review">
                  <strong>{t('ax.review')}</strong>
                  <dl>{Object.entries(proposal.action).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{(typeof v === 'string' ? v : JSON.stringify(v))?.slice(0, 2500)}</dd></div>)}</dl>
                  <div className="row wrap"><Button size="sm" onClick={() => setProposal(null)}>{t('common.cancel')}</Button>
                    <Button size="sm" variant="primary" loading={busy} onClick={async () => { if (pending.current) return; pending.current = true; setBusy(true); try { await runAction(proposal.action); } finally { pending.current = false; setBusy(false); } }}>{t(proposal.action.type === 'schedule' ? 'ax.schedule' : proposal.action.type === 'createRule' ? 'ax.rule' : 'ax.apply')}</Button></div>
                </section>}
              </>}
          </div>
        ))}
        {busy && <div className="as-msg assistant"><Spinner size={16} /></div>}
      </div>
      {rule && <Suspense fallback={<Spinner />}><RuleDialog rule={rule} onClose={() => setRule(null)} onSave={async (value) => {
        try { await api.put('rules', value); setRule(null); s.toast(t('ax.ruleSaved'), 'success'); }
        catch (e) { s.toast(String(e), 'error'); }
      }} /></Suspense>}
      <form className="as-input" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        {/* uma linha de atalhos compactos: contexto da tela (liga/desliga), arquivos e importantes de hoje */}
        <div className="as-tools">
          <button type="button" className={`as-chip ${useCtx ? 'is-on' : ''}`} aria-pressed={useCtx} title={t(meta.labelKey)} onClick={() => setUseCtx(!useCtx)}>
            {useCtx ? <Check size={13} /> : <Mail size={13} />}<span className="ellipsis">{t('ax.ctxShort')}</span>
          </button>
          <AssistantFiles files={files} onChange={setFiles} onLoading={setReading} disabled={busy || reading} />
          <button type="button" className="as-chip" title={t('ax.day')} onClick={() => void showToday()}><ListChecks size={13} /><span className="ellipsis">{t('ax.dayShort')}</span></button>
        </div>
        <div className="as-row">
          <textarea ref={inputRef} className="input" rows={2} placeholder={t('as.placeholder')} value={text}
            onChange={(e) => { setText(e.target.value); const el = e.currentTarget; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 160)}px`; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
          <Button variant="primary" type="submit" icon={<Send size={16} />} disabled={!text.trim() || busy || reading} aria-label="Enviar" />
        </div>
      </form>
    </aside>
  );
}
