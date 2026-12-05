// Contexto do Assistente de IA conforme a tela aberta: o que há nela (resumido), sugestões próprias e as ações
// que o assistente pode executar ali. O e-mail aberto continua sendo usado na caixa de entrada.
import { api } from './api';
import { useApp, type View } from '../store/app';
import type { Contact, MessageQuery } from './types';

export interface AssistantContext {
  /** chave i18n do rótulo "Usar … como contexto" */
  labelKey: string;
  /** texto enviado ao modelo */
  text: string;
  /** chaves i18n das sugestões rápidas desta tela */
  suggestions: string[];
}

const fmt = (iso?: string | null) => { if (!iso) return ''; try { return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); } catch { return iso; } };
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

function mailScope(): MessageQuery {
  const s = useApp.getState();
  const mb = s.mailbox;
  const accounts = mb.scope === 'space' ? s.spaces.find((space) => space.id === mb.id)?.accountIds : undefined;
  const scope: MessageQuery = {
    accountIds: mb.scope === 'account' && mb.id ? [mb.id] : mb.scope === 'provider' ? s.accounts.filter((a) => a.provider === mb.id).map((a) => a.id) : accounts,
    folder: mb.folder, folderRole: mb.role, category: mb.category, tag: mb.tag,
    text: s.search || undefined,
  };
  if (mb.special === 'archived') { scope.folderRole = 'archive'; scope.archived = true; }
  if (mb.special === 'starred') scope.folderRole = 'flagged';
  if (mb.special === 'snoozed') { scope.folderRole = 'all'; scope.snoozed = true; }
  if (mb.special === 'attachments') { scope.folderRole = 'all'; scope.hasAttachments = true; }
  return scope;
}

export async function importantToday() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const scope = mailScope();
  const query: MessageQuery = { accountIds: scope.accountIds, folderRole: 'inbox', after: start.toISOString(), before: end.toISOString(), limit: 60 };
  const [recent, starred] = await Promise.all([api.query(query), api.query({ ...query, starred: true })]);
  const mails = [...new Map([...starred, ...recent].map((m) => [m.id, m])).values()];
  const score = (m: typeof mails[number]) => Number(m.flagged) * 4 + Number(!m.seen) * 2 + Number(m.category === 'principal');
  return mails.sort((a, b) => score(b) - score(a) || b.date.localeCompare(a.date)).slice(0, 12);
}

async function mailContext(): Promise<AssistantContext> {
  const s = useApp.getState();
  let text = `Tela: Caixa de e-mails (pasta: ${s.mailbox.special ?? s.mailbox.folder ?? s.mailbox.role}${s.search ? `, busca: "${s.search}"` : ''}).`;
  const mine = new Set(s.accounts.map((a) => a.email.toLowerCase()));
  const me = (email: string) => (mine.has(email.toLowerCase()) ? ' (o próprio usuário)' : '');
  text += `\nContas do usuário: ${s.accounts.map((a) => `${a.name ? `${a.name} ` : ''}<${a.email}>`).join(', ') || 'nenhuma'}.`;
  if (s.selectedId) {
    const m = await api.message(s.selectedId).catch(() => null);
    if (m) {
      text += `\n\nE-mail aberto:\nDe: ${m.from.name ?? ''} <${m.from.email}>${me(m.from.email)}\nPara: ${m.to.map((a) => a.email).join(', ')}${m.cc?.length ? `\nCc: ${m.cc.map((a) => a.email).join(', ')}` : ''}\nAssunto: ${m.subject}\nData: ${fmt(m.date)}\nAnexos: ${(m.attachments ?? []).filter((a) => !a.inline).map((a) => a.filename).join(', ') || 'nenhum'}\n\n${clip(m.text || m.snippet || '', 12000)}`;
      // a conversa inteira dá o contexto do pedido/negociação, não só a última mensagem
      const thread = (await api.query({ threadId: m.threadId, accountIds: [m.accountId], limit: 30 }).catch(() => [])).filter((x) => x.id !== m.id);
      if (thread.length) {
        const fulls = (await Promise.all(thread.slice(-6).map((x) => api.message(x.id).catch(() => null)))).filter((x): x is NonNullable<typeof x> => !!x);
        text += `\n\nMensagens anteriores da mesma conversa (da mais antiga para a mais recente):\n${fulls.map((x) => `--- ${fmt(x.date)} · ${x.from.name || x.from.email}${me(x.from.email)}\n${clip((x.text || x.snippet || '').replace(/\n{3,}/g, '\n\n'), 3000)}`).join('\n')}`;
      }
    }
  }
  {
    const list = await api.query({ ...mailScope(), limit: 50 }).catch(() => []);
    if (list.length) text += `\n\nE-mails mais recentes da lista (${list.filter((m) => !m.seen).length} não lidos):\n${list.map((m) => `- ${fmt(m.date)} · ${m.from.name || m.from.email} <${m.from.email}>: ${m.subject}${m.seen ? '' : ' (não lido)'}${m.flagged ? ' ★' : ''}${m.hasAttachments ? ' 📎' : ''} — ${clip((m.snippet || '').replace(/\s+/g, ' '), 160)}`).join('\n')}`;
  }
  return { labelKey: 'as.ctx.mail', text, suggestions: s.selectedId ? ['as.q1', 'as.q2', 'as.qMailTask', 'as.qMailEvent'] : ['as.qMailUnread', 'as.q3', 'as.qMailPriority', 'as.q4'] };
}

async function tasksContext(): Promise<AssistantContext> {
  const { useTasks } = await import('../views/tasks/store');
  await useTasks.getState().load();
  const st = useTasks.getState();
  const listName = (id: string) => st.lists.find((l) => l.id === id)?.name || 'Minhas tarefas';
  const pending = st.tasks.filter((t) => !t.parentId && !t.done && !t.archived).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')).slice(0, 80);
  const done = st.tasks.filter((t) => !t.parentId && t.done).length;
  const text = `Tela: Tarefas. Listas: ${st.lists.map((l) => `${l.name || 'Minhas tarefas'} (id ${l.id})`).join(', ')}. Pendentes: ${pending.length}; concluídas: ${done}. Agora: ${fmt(new Date().toISOString())}.\n\nTarefas pendentes:\n${pending.map((t) => `- [${listName(t.listId)}] ${t.title}${t.due ? ` · prazo ${fmt(t.due)}` : ''}${t.starred ? ' · ★' : ''}${t.status === 'doing' ? ' · fazendo' : ''}${t.repeat ? ` · repete (${t.repeat.freq})` : ''}${t.notes ? ` · ${clip(t.notes.replace(/\s+/g, ' '), 120)}` : ''}`).join('\n') || '(nenhuma)'}`;
  return { labelKey: 'as.ctx.tasks', text, suggestions: ['as.qTasksPlan', 'as.qTasksLate', 'as.qTasksCreate', 'as.qTasksPrioritize'] };
}

async function calendarContext(): Promise<AssistantContext> {
  const { useCal } = await import('../views/calendar/calStore');
  await useCal.getState().load();
  const now = Date.now();
  const evs = useCal.getState().events
    .filter((e) => { const t = new Date(e.start).getTime(); return t > now - 7 * 864e5 && t < now + 45 * 864e5; })
    .sort((a, b) => a.start.localeCompare(b.start)).slice(0, 80);
  const text = `Tela: Calendário. Agora: ${fmt(new Date().toISOString())}.\n\nEventos (últimos 7 dias e próximos 45):\n${evs.map((e) => `- ${fmt(e.start)}–${fmt(e.end)} · ${e.title}${e.location ? ` · ${e.location}` : ''}${e.attendees?.length ? ` · com ${e.attendees.slice(0, 5).join(', ')}` : ''}`).join('\n') || '(nenhum)'}`;
  return { labelKey: 'as.ctx.calendar', text, suggestions: ['as.qCalWeek', 'as.qCalFree', 'as.qCalCreate', 'as.qCalPrep'] };
}

async function contactsContext(): Promise<AssistantContext> {
  const contacts = (await api.list<Contact>('contacts').catch(() => [])) as Contact[];
  const sample = contacts.slice(0, 150);
  const text = `Tela: Contatos (${contacts.length} no total).\n\nContatos:\n${sample.map((c) => `- ${c.name || '(sem nome)'} <${c.email}>${c.org ? ` · ${c.org}` : ''}${c.tags?.length ? ` · ${c.tags.join(', ')}` : ''}${c.unsubscribed ? ' · descadastrado' : ''}`).join('\n')}`;
  return { labelKey: 'as.ctx.contacts', text, suggestions: ['as.qCtFind', 'as.qCtSegment', 'as.qCtDupes', 'as.qCtWrite'] };
}

async function neuroContext(): Promise<AssistantContext> {
  const { useNeuro } = await import('../views/neuro/store');
  const n = useNeuro.getState();
  const map = n.maps.find((m) => m.id === n.mapId);
  const labelOf = (node: { label?: string; ref?: string }) => node.label || node.ref || '';
  const text = `Tela: Neuro Mails (mapa de e-mails, tarefas e tópicos ligados por sinapses). Mapa atual: ${map?.name ?? '—'}. Nós: ${n.nodes.length}; ligações: ${n.edges.length}; grupos: ${n.groups.length}.\n\nNós:\n${n.nodes.slice(0, 80).map((x) => `- ${(x as unknown as { kind?: string }).kind ?? 'nó'}: ${clip(labelOf(x as unknown as { label?: string; ref?: string }), 100)}`).join('\n')}\n\nGrupos: ${n.groups.map((g) => (g as unknown as { label?: string }).label ?? '').filter(Boolean).join(', ') || 'nenhum'}`;
  return { labelKey: 'as.ctx.neuro', text, suggestions: ['as.qNeuroSummary', 'as.qNeuroLinks', 'as.qNeuroNext', 'as.qNeuroGroups'] };
}

async function campaignsContext(): Promise<AssistantContext> {
  const list = (await api.list<{ id: string; name: string; subject: string; status: string; stats?: Record<string, number> }>('campaigns').catch(() => [])) as { name: string; subject: string; status: string; stats?: Record<string, number> }[];
  const text = `Tela: Mail marketing (campanhas).\n\nCampanhas:\n${list.slice(0, 40).map((c) => `- ${c.name} · "${c.subject}" · ${c.status}${c.stats ? ` · enviados ${c.stats.sent ?? 0}, aberturas únicas ${c.stats.uniqueOpens ?? 0}, cliques únicos ${c.stats.uniqueClicks ?? 0}, descadastros ${c.stats.unsubscribes ?? 0}` : ''}`).join('\n') || '(nenhuma)'}`;
  return { labelKey: 'as.ctx.campaigns', text, suggestions: ['as.qCmpSubject', 'as.qCmpAnalyze', 'as.qCmpIdeas', 'as.qCmpTime'] };
}

async function templatesContext(): Promise<AssistantContext> {
  const list = (await api.list<{ id: string; name: string; category?: string }>('templates').catch(() => [])) as { name: string; category?: string }[];
  return { labelKey: 'as.ctx.templates', text: `Tela: Modelos de e-mail.\n\nModelos do usuário: ${list.map((x) => x.name).join(', ') || 'nenhum ainda'}.`, suggestions: ['as.qTplText', 'as.qTplSubject', 'as.qTplIdeas', 'as.qTplReview'] };
}

function settingsContext(): AssistantContext {
  const s = useApp.getState();
  let section = 'general';
  try { section = sessionStorage.getItem('settings-section') || 'general'; } catch { /* ignora */ }
  const st = s.settings as unknown as Record<string, unknown>;
  const text = `Tela: Configurações (seção aberta: ${section}). Ajustes atuais: tema ${String(st.theme)}, idioma ${s.lang}, densidade ${String(st.density ?? 'confortável')}, conversas agrupadas ${st.groupThreads ? 'sim' : 'não'}, imagens remotas ${String(st.remoteImages ?? 'perguntar')}, contas: ${s.accounts.map((a) => a.email).join(', ') || 'nenhuma'}.`;
  return { labelKey: 'as.ctx.settings', text, suggestions: ['as.qSetExplain', 'as.qSetTheme', 'as.qSetPrivacy', 'as.qSetBackup'] };
}

function genericContext(view: View): AssistantContext {
  const names: Record<string, string> = { webapps: 'WebApps (sites integrados ao lado do e-mail)', support: 'Apoie o projeto', about: 'Sobre o GCP-Mail' };
  return { labelKey: 'as.ctx.screen', text: `Tela: ${names[view] ?? view}.`, suggestions: ['as.q3', 'as.q4', 'as.qHelpScreen', 'as.qMailUnread'] };
}

export async function buildAssistantContext(view: View): Promise<AssistantContext> {
  try {
    switch (view) {
      case 'mail': return await mailContext();
      case 'tasks': return await tasksContext();
      case 'calendar': return await calendarContext();
      case 'contacts': return await contactsContext();
      case 'neuro': return await neuroContext();
      case 'campaigns': return await campaignsContext();
      case 'templates': return await templatesContext();
      case 'settings': return settingsContext();
      default: return genericContext(view);
    }
  } catch {
    return genericContext(view);
  }
}

/** Rótulo e sugestões sem carregar dados (para a interface reagir na hora à troca de tela). */
export function assistantContextMeta(view: View, hasOpenMail: boolean): Pick<AssistantContext, 'labelKey' | 'suggestions'> {
  switch (view) {
    case 'mail': return { labelKey: 'as.ctx.mail', suggestions: hasOpenMail ? ['as.q1', 'as.q2', 'as.qMailTask', 'as.qMailEvent'] : ['as.qMailUnread', 'as.q3', 'as.qMailPriority', 'as.q4'] };
    case 'tasks': return { labelKey: 'as.ctx.tasks', suggestions: ['as.qTasksPlan', 'as.qTasksLate', 'as.qTasksCreate', 'as.qTasksPrioritize'] };
    case 'calendar': return { labelKey: 'as.ctx.calendar', suggestions: ['as.qCalWeek', 'as.qCalFree', 'as.qCalCreate', 'as.qCalPrep'] };
    case 'contacts': return { labelKey: 'as.ctx.contacts', suggestions: ['as.qCtFind', 'as.qCtSegment', 'as.qCtDupes', 'as.qCtWrite'] };
    case 'neuro': return { labelKey: 'as.ctx.neuro', suggestions: ['as.qNeuroSummary', 'as.qNeuroLinks', 'as.qNeuroNext', 'as.qNeuroGroups'] };
    case 'campaigns': return { labelKey: 'as.ctx.campaigns', suggestions: ['as.qCmpSubject', 'as.qCmpAnalyze', 'as.qCmpIdeas', 'as.qCmpTime'] };
    case 'templates': return { labelKey: 'as.ctx.templates', suggestions: ['as.qTplText', 'as.qTplSubject', 'as.qTplIdeas', 'as.qTplReview'] };
    case 'settings': return { labelKey: 'as.ctx.settings', suggestions: ['as.qSetExplain', 'as.qSetTheme', 'as.qSetPrivacy', 'as.qSetBackup'] };
    default: return { labelKey: 'as.ctx.screen', suggestions: ['as.q3', 'as.q4', 'as.qHelpScreen', 'as.qMailUnread'] };
  }
}
