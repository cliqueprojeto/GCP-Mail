// Backend de demonstração para o navegador e para testes de interface.
// Implementa os mesmos comandos do núcleo Rust com dados fictícios.
import type {
  Account, AccountConfig, AiProfile, ChatMessage, ConnectionReport, Doc, Folder, LocalPatch, MessageFull, MessageQuery,
  MessageSummary, OutgoingMail, ProviderPreset,
} from './types';
import { PRESETS } from './presets';
import { sortDate } from './format';

const now = Date.now();
const H = 3600_000;
const D = 24 * H;

const accounts: Account[] = [
  { id: 'acc-gmail', name: 'Ana Ribeiro', email: 'ana.demo@gmail.com', username: 'ana.demo@gmail.com', provider: 'gmail', incomingProtocol: 'imap', incoming: { host: 'imap.gmail.com', port: 993, security: 'tls' }, smtp: { host: 'smtp.gmail.com', port: 465, security: 'tls' }, auth: 'app-password', color: '#ea4335', createdAt: new Date(now - 30 * D).toISOString(), lastSync: new Date(now - 4 * 60_000).toISOString(), status: 'ok' },
  { id: 'acc-gcp', name: 'Coletivo Aurora', email: 'contato@exemplo-cultural.com.br', username: 'contato@exemplo-cultural.com.br', provider: 'hostinger', incomingProtocol: 'imap', incoming: { host: 'imap.hostinger.com', port: 993, security: 'tls' }, smtp: { host: 'smtp.hostinger.com', port: 465, security: 'tls' }, auth: 'password', color: '#5e3feb', createdAt: new Date(now - 20 * D).toISOString(), lastSync: new Date(now - 2 * 60_000).toISOString(), status: 'ok' },
  { id: 'acc-yahoo', name: 'Ana', email: 'ana.demo@yahoo.com', username: 'ana.demo@yahoo.com', provider: 'yahoo', incomingProtocol: 'imap', incoming: { host: 'imap.mail.yahoo.com', port: 993, security: 'tls' }, smtp: { host: 'smtp.mail.yahoo.com', port: 465, security: 'tls' }, auth: 'app-password', color: '#6001d2', createdAt: new Date(now - 10 * D).toISOString(), lastSync: new Date(now - 9 * 60_000).toISOString(), status: 'ok' },
];

type Seed = [acc: string, fromName: string, from: string, subject: string, snippet: string, hoursAgo: number, category: string, opts?: Partial<MessageSummary> & { thread?: string; body?: string; folder?: string }];

const seeds: Seed[] = [
  ['acc-gcp', 'Marina Costa', 'marina.costa@fundacaoarte.org.br', 'Edital Rumos 2027 — dúvidas sobre a contrapartida', 'Oi Ana, revisei a planilha e a contrapartida social precisa aparecer no cronograma físico. Consegue ajustar até sexta?', 1.2, 'principal', { thread: 'rumos', flagged: true }],
  ['acc-gcp', 'Ana Ribeiro', 'contato@exemplo-cultural.com.br', 'Re: Edital Rumos 2027 — dúvidas sobre a contrapartida', 'Marina, ajustei o cronograma e incluí as oficinas gratuitas como contrapartida. Segue a nova versão.', 0.8, 'principal', { thread: 'rumos', folder: 'Sent', seen: true }],
  ['acc-gcp', 'Marina Costa', 'marina.costa@fundacaoarte.org.br', 'Re: Edital Rumos 2027 — dúvidas sobre a contrapartida', 'Perfeito! Agora só falta a carta de anuência do espaço cultural. Te mando o modelo.', 0.3, 'principal', { thread: 'rumos' }],
  ['acc-gcp', 'Patrocínios Vale Cultural', 'patrocinio@valecultural.com.br', 'Proposta de cota Ouro — Festival de Inverno', 'Recebemos a proposta e gostaríamos de agendar uma reunião para alinhar as contrapartidas de marca e o plano de mídia.', 5, 'principal', { hasAttachments: true, thread: 'cota-ouro' }],
  ['acc-gcp', 'Agenda Secult', 'agenda@secult.mg.gov.br', 'Convite: Reunião de alinhamento LEIC — 12/12 às 14h', 'Você foi convidado para a reunião de alinhamento sobre a prestação de contas da LEIC. Local: online (link no convite).', 7, 'atualizacoes', { hasAttachments: true }],
  ['acc-gcp', 'Contabilidade Silva', 'financeiro@contabsilva.com.br', 'Nota fiscal nº 4821 — serviços de novembro', 'Segue em anexo a nota fiscal referente aos serviços de contabilidade de novembro. Vencimento: 10/12.', 9, 'atualizacoes', { hasAttachments: true }],
  ['acc-gcp', 'Rafael Mendes', 'rafael@produtoraeixo.com', 'Orçamento da cenografia', 'Ana, segue o orçamento revisado da cenografia com os três cenários de montagem. O item de iluminação baixou 12%.', 26, 'principal', { hasAttachments: true, thread: 'cenografia' }],
  ['acc-gcp', 'Rafael Mendes', 'rafael@produtoraeixo.com', 'Re: Orçamento da cenografia', 'Também consigo antecipar a entrega para o dia 20 se fecharmos até quarta.', 20, 'principal', { thread: 'cenografia' }],
  ['acc-gcp', 'Ministério da Cultura', 'naoresponda@cultura.gov.br', 'Salic: diligência no projeto Pronac 254321', 'Há uma diligência aberta no seu projeto. Acesse o Salic para responder em até 20 dias.', 30, 'atualizacoes', { flagged: true }],
  ['acc-gcp', 'Juliana Prado', 'juliana@coletivoraiz.art.br', 'Fotos da oficina de sábado', 'Oi! Separei as melhores fotos da oficina para o relatório. Estão no link e também anexei algumas aqui.', 50, 'principal', { hasAttachments: true }],
  ['acc-gcp', 'Newsletter Cultura & Mercado', 'news@culturaemercado.com.br', '10 editais abertos em dezembro', 'Confira os editais com inscrições abertas, prazos e valores. Inclui Funarte, Itaú Cultural e programas estaduais.', 14, 'promocoes', { listUnsubscribe: '<mailto:sair@culturaemercado.com.br>' }],
  ['acc-gmail', 'Google', 'no-reply@accounts.google.com', 'Alerta de segurança: nova senha de app criada', 'Uma senha de app foi criada para o GCP-Mail. Se não foi você, revise a atividade da conta.', 2, 'atualizacoes', { seen: true }],
  ['acc-gmail', 'Lúcia Prado', 'lucia.prado@gmail.com', 'Almoço de domingo 🍝', 'Vamos fazer aquele almoço no domingo? Confirma até sexta pra eu comprar as coisas.', 3, 'principal', { thread: 'almoco' }],
  ['acc-gmail', 'LinkedIn', 'messages-noreply@linkedin.com', 'Você apareceu em 23 pesquisas esta semana', 'Veja quem está buscando por perfis como o seu e as empresas que visualizaram seu perfil.', 11, 'social', { listUnsubscribe: '<https://linkedin.com/unsub>' }],
  ['acc-gmail', 'Instagram', 'no-reply@mail.instagram.com', 'gestaoculturalpro e mais 5 curtiram sua publicação', 'Sua publicação sobre o edital teve 128 curtidas. Veja os comentários.', 16, 'social'],
  ['acc-gmail', 'Mercado Livre', 'promocoes@mercadolivre.com', 'Ofertas de fim de ano com até 40% OFF', 'Aproveite descontos em eletrônicos, casa e muito mais. Frete grátis acima de R$ 79.', 18, 'promocoes', { listUnsubscribe: '<https://ml.com/unsub>' }],
  ['acc-gmail', 'Correios', 'rastreamento@correios.com.br', 'Seu objeto saiu para entrega', 'O objeto QB123456789BR saiu para entrega ao destinatário. Acompanhe pelo app.', 22, 'atualizacoes'],
  ['acc-gmail', 'GitHub', 'noreply@github.com', '[cliqueprojeto/GCP-Mail] Nova release publicada', 'A release v1.0.0 foi publicada com instaladores para Linux, Windows e Android.', 28, 'atualizacoes', { seen: true }],
  ['acc-gmail', 'Lista Produtores Culturais', 'produtores@googlegroups.com', '[produtores] Alguém já usou o novo módulo do Salic?', 'Pessoal, o módulo de prestação de contas mudou. Alguém tem um passo a passo atualizado?', 40, 'foruns'],
  ['acc-gmail', 'Spotify', 'no-reply@spotify.com', 'Sua retrospectiva chegou', 'Descubra suas músicas e artistas mais ouvidos do ano.', 60, 'promocoes', { listUnsubscribe: '<https://spotify.com/unsub>', seen: true }],
  ['acc-gmail', 'Lúcia Prado', 'lucia.prado@gmail.com', 'Re: Almoço de domingo 🍝', 'Combinado então! Leva aquela sobremesa?', 2.5, 'principal', { thread: 'almoco', seen: true }],
  ['acc-yahoo', 'Teatro Municipal', 'bilheteria@teatromunicipal.org', 'Seus ingressos: Orquestra Jovem — 14/12', 'Obrigado pela compra! Apresente o QR Code na entrada. Portões abrem às 19h.', 4, 'atualizacoes', { hasAttachments: true }],
  ['acc-yahoo', 'Carlos Nunes', 'carlos.nunes@yahoo.com', 'Parceria para o sarau', 'Ana, consegui o espaço do centro cultural para o sarau de janeiro. Podemos conversar sobre a divulgação?', 8, 'principal', { thread: 'sarau' }],
  ['acc-yahoo', 'Banco Digital', 'avisos@bancodigital.com.br', 'Fatura de dezembro disponível', 'Sua fatura no valor de R$ 1.284,90 vence em 15/12. Pague pelo app ou boleto.', 12, 'atualizacoes'],
  ['acc-yahoo', 'Amazon', 'ofertas@amazon.com.br', 'Livros de gestão cultural em promoção', 'Selecionamos títulos sobre produção cultural, captação de recursos e economia criativa.', 35, 'promocoes', { listUnsubscribe: '<https://amazon.com.br/unsub>' }],
  ['acc-yahoo', 'Carlos Nunes', 'carlos.nunes@yahoo.com', 'Re: Parceria para o sarau', 'Pensei em fazermos um card para Instagram e um e-mail para a lista de contatos.', 6, 'principal', { thread: 'sarau' }],
  ['acc-gcp', 'Itaú Cultural', 'editais@itaucultural.org.br', 'Resultado preliminar — Rumos', 'O resultado preliminar foi publicado. O prazo de recurso é de 5 dias úteis.', 70, 'atualizacoes', { seen: true }],
  ['acc-gcp', 'Fernanda Lima', 'fernanda@escolademusica.org', 'Aulas abertas no projeto', 'Temos 3 turmas novas e gostaríamos de incluir no relatório de metas. Pode confirmar os números?', 80, 'principal', { seen: true }],
  ['acc-gcp', 'Patrocínios Vale Cultural', 'patrocinio@valecultural.com.br', 'Re: Proposta de cota Ouro — Festival de Inverno', 'Podemos na quinta, às 10h? Enviaremos o convite com o link.', 3.5, 'principal', { thread: 'cota-ouro' }],
  ['acc-gcp', 'Rafael Mendes', 'rafael@produtoraeixo.com', 'Cronograma de montagem', 'Montagem começa dia 18 com equipe de 6 pessoas. Precisamos da liberação do teatro.', 4.5, 'principal'],
];

const messages: MessageFull[] = seeds.map((s, i) => {
  const [acc, fromName, from, subject, snippet, hoursAgo, category, opts = {}] = s;
  const account = accounts.find((a) => a.id === acc)!;
  const folder = opts.folder ?? 'INBOX';
  const body = opts.body ?? `<p>${snippet}</p><p>${i % 3 === 0 ? 'Fico no aguardo do seu retorno.' : 'Qualquer dúvida, é só chamar.'}</p><p>Abraços,<br>${fromName}</p>`;
  return {
    id: `${acc}:${folder}:${100 + i}`,
    accountId: acc,
    folder,
    uid: 100 + i,
    messageId: `<demo-${i}@gcp-mail.local>`,
    threadId: opts.thread ? `${acc}:${opts.thread}` : `${acc}:t${i}`,
    subject,
    from: { name: fromName, email: from },
    to: [{ name: account.name, email: account.email }],
    date: new Date(now - hoursAgo * H).toISOString(),
    snippet,
    seen: opts.seen ?? hoursAgo > 24,
    flagged: opts.flagged ?? false,
    answered: false,
    hasAttachments: opts.hasAttachments ?? false,
    category,
    tags: i % 7 === 0 ? ['tag-projetos'] : i % 5 === 0 ? ['tag-financeiro'] : [],
    snoozedUntil: null,
    archived: false,
    listUnsubscribe: opts.listUnsubscribe,
    html: body,
    text: snippet,
    attachments: opts.hasAttachments ? [{ index: 0, filename: subject.toLowerCase().includes('nota') ? 'NF-4821.pdf' : 'documento.pdf', mime: 'application/pdf', size: 184_320, inline: false }] : [],
    attachmentNames: opts.hasAttachments ? [subject.toLowerCase().includes('nota') ? 'NF-4821.pdf' : i % 3 === 0 ? 'orcamento-cenografia.xlsx' : i % 3 === 1 ? 'fotos-oficina.zip' : 'documento.pdf'] : [],
  };
});

// ---------- documentos ----------
const memory = new Map<string, Doc[]>();
function load(c: string): Doc[] {
  if (memory.has(c)) return memory.get(c)!;
  let docs: Doc[] = [];
  try { docs = JSON.parse(localStorage.getItem(`gcp-mock:${c}`) || '[]'); } catch { /* sem armazenamento */ }
  if (!docs.length && c === 'tags') docs = [
    { id: 'tag-projetos', name: 'Projetos', color: '#5e3feb', icon: 'folder-kanban' },
    { id: 'tag-financeiro', name: 'Financeiro', color: '#16a34a', icon: 'wallet' },
    { id: 'tag-urgente', name: 'Urgente', color: '#dc2626', icon: 'flame' },
  ];
  memory.set(c, docs);
  return docs;
}
function save(c: string) {
  try { localStorage.setItem(`gcp-mock:${c}`, JSON.stringify(memory.get(c) ?? [])); } catch { /* ignora */ }
}

const secrets = new Map<string, string>();
let lockHash: string | null = null;

const roleOf = (folder: string): string => (folder === 'Sent' ? 'sent' : folder === 'Trash' ? 'trash' : folder === 'Spam' ? 'spam' : folder === 'Archive' ? 'archive' : 'inbox');

function matches(m: MessageSummary, q: MessageQuery): boolean {
  if (q.accountIds?.length && !q.accountIds.includes(m.accountId)) return false;
  if (q.threadId) return m.threadId === q.threadId;
  const role = q.folderRole ?? 'inbox';
  if (q.folder) { if (m.folder !== q.folder) return false; }
  else if (role === 'flagged') { if (!m.flagged) return false; }
  else if (role === 'all') { /* todas */ }
  else if (role === 'archive') { if (!m.archived && roleOf(m.folder) !== 'archive') return false; }
  else if (roleOf(m.folder) !== role || (role === 'inbox' && m.archived)) return false;
  if (q.archived === true && !m.archived) return false;
  const snoozedActive = !!m.snoozedUntil && new Date(m.snoozedUntil).getTime() > Date.now();
  if (q.snoozed === true) { if (!snoozedActive) return false; } else if (snoozedActive) return false;
  if (q.category && m.category !== q.category) return false;
  if (q.tag && !m.tags.includes(q.tag)) return false;
  if (q.starred && !m.flagged) return false;
  if ((q.hasAttachments || q.attachmentExts?.length || q.attachmentName) && !m.hasAttachments) return false;
  if (q.attachmentExts?.length && !(m.attachmentNames ?? []).some((n) => q.attachmentExts!.some((e) => n.toLowerCase().endsWith(`.${e}`)))) return false;
  if (q.attachmentName && !(m.attachmentNames ?? []).some((n) => n.toLowerCase().includes(q.attachmentName!.toLowerCase()))) return false;
  if (q.after && m.date < q.after) return false;
  if (q.before && m.date > q.before) return false;
  if (q.exclude && q.exclude.toLowerCase().split(/\s+/).filter(Boolean).some((w) => `${m.subject} ${m.snippet} ${m.from.email}`.toLowerCase().includes(w))) return false;
  if (q.unread && m.seen) return false;
  if (q.text) {
    for (const raw of q.text.toLowerCase().split(/\s+/).filter(Boolean)) {
      const [op, ...rest] = raw.split(':');
      const v = rest.join(':');
      if (rest.length) {
        if (op === 'from' && !(m.from.email + (m.from.name ?? '')).toLowerCase().includes(v)) return false;
        else if (op === 'to' && !m.to.some((a) => a.email.includes(v))) return false;
        else if (op === 'subject' && !m.subject.toLowerCase().includes(v)) return false;
        else if (op === 'tag' && !m.tags.some((t) => t.includes(v))) return false;
        else if (op === 'has' && v === 'attachment' && !m.hasAttachments) return false;
        else if (op === 'is' && v === 'unread' && m.seen) return false;
        else if (op === 'is' && v === 'starred' && !m.flagged) return false;
        else if (op === 'category' && m.category !== v) return false;
        continue;
      }
      const hay = `${m.subject} ${m.snippet} ${m.from.name} ${m.from.email} ${m.to.map((a) => a.email).join(' ')}`.toLowerCase();
      if (!hay.includes(raw)) return false;
    }
  }
  return true;
}

const summary = (m: MessageFull): MessageSummary => {
  const { html, text, attachments, headers, ...s } = m;
  return s;
};

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));

export async function mockInvoke<T>(cmd: string, args: Record<string, any> = {}): Promise<T> {
  await delay(cmd.startsWith('store') ? 5 : 90);
  const r = (v: unknown) => v as T;
  switch (cmd) {
    case 'app_info': return r({ version: '1.0.0', platform: 'web', secretBackend: 'memory' });
    case 'providers_list': return r(PRESETS as ProviderPreset[]);
    case 'provider_autoconfig': {
      const domain = String(args.email).split('@')[1]?.toLowerCase() ?? '';
      const p = PRESETS.find((x) => x.domains.includes(domain));
      if (!p) return r({ name: '', email: args.email, username: args.email, provider: 'custom-imap', incomingProtocol: 'imap', incoming: { host: `imap.${domain}`, port: 993, security: 'tls' }, smtp: { host: `smtp.${domain}`, port: 465, security: 'tls' }, auth: 'password' } as AccountConfig);
      return r({ name: '', email: args.email, username: args.email, provider: p.id, incomingProtocol: p.incomingProtocol, incoming: p.imap ?? p.pop3!, smtp: p.smtp, auth: p.auth } as AccountConfig);
    }
    case 'account_test': {
      await delay(700);
      const cfg = args.config as AccountConfig;
      const pw = String(args.password ?? '');
      const steps = [{ step: 'dns', ok: true }, { step: 'connect', ok: true }, { step: 'tls', ok: true }];
      if (cfg.auth === 'oauth2') return r({ ok: false, steps: [...steps, { step: 'login', ok: false }], errorCode: 'oauth-required' } as ConnectionReport);
      if (pw.length < 4 || pw === 'errada') return r({ ok: false, steps: [...steps, { step: 'login', ok: false }], errorCode: cfg.auth === 'app-password' ? 'app-password-required' : 'auth-failed', errorDetail: 'NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)' } as ConnectionReport);
      return r({ ok: true, steps: [...steps, { step: 'login', ok: true }, { step: 'list', ok: true }, { step: 'smtp', ok: true }], folders: 8 } as ConnectionReport);
    }
    case 'account_add': {
      const cfg = args.config as AccountConfig;
      const acc: Account = { ...cfg, id: `acc-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString(), status: 'ok', lastSync: new Date().toISOString() };
      accounts.push(acc);
      return r(acc);
    }
    case 'account_update': {
      const a = args.account as Account;
      const i = accounts.findIndex((x) => x.id === a.id);
      if (i >= 0) accounts[i] = a;
      return r(a);
    }
    case 'account_remove': {
      const i = accounts.findIndex((x) => x.id === args.id);
      if (i >= 0) accounts.splice(i, 1);
      return r(undefined);
    }
    case 'accounts_list': return r([...accounts]);
    case 'accounts_reorder': { const ids = args.ids as string[]; accounts.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id)); return r(undefined); }
    case 'sync_account': await delay(500); return r({ accountId: args.accountId, ok: true, newMessages: 0, folders: 6 });
    case 'folders_list': {
      const base: [string, string, any][] = [['INBOX', 'Caixa de entrada', 'inbox'], ['Sent', 'Enviados', 'sent'], ['Drafts', 'Rascunhos', 'drafts'], ['Archive', 'Arquivo', 'archive'], ['Spam', 'Spam', 'spam'], ['Trash', 'Lixeira', 'trash'], ['Projetos/2027', 'Projetos/2027', 'other']];
      return r(base.map(([path, name, role]) => ({ accountId: args.accountId, path, name, role, unread: messages.filter((m) => m.accountId === args.accountId && m.folder === path && !m.seen).length, total: messages.filter((m) => m.accountId === args.accountId && m.folder === path).length })) as Folder[]);
    }
    case 'messages_query': {
      const q = args.q as MessageQuery;
      const cmp: Record<string, (a: MessageFull, b: MessageFull) => number> = {
        oldest: (a, b) => sortDate(a).localeCompare(sortDate(b)),
        sender: (a, b) => (a.from.name || a.from.email).localeCompare(b.from.name || b.from.email),
        subject: (a, b) => a.subject.localeCompare(b.subject),
        size: (a, b) => (b.size ?? 0) - (a.size ?? 0),
      };
      const list = messages.filter((m) => accounts.some((a) => a.id === m.accountId) && matches(m, q)).sort(q.threadId ? cmp.oldest : cmp[q.sort ?? ''] ?? ((a, b) => sortDate(b).localeCompare(sortDate(a))));
      return r(list.slice(q.offset ?? 0, (q.offset ?? 0) + (q.limit ?? 100)).map(summary));
    }
    case 'messages_count': return r(messages.filter((m) => accounts.some((a) => a.id === m.accountId) && matches(m, args.q)).length);
    case 'message_get': {
      const m = messages.find((x) => x.id === args.id);
      if (!m) throw new Error('Mensagem não encontrada');
      return r({ ...m });
    }
    case 'message_set_flags': {
      for (const m of messages) if (args.ids.includes(m.id)) {
        if (args.seen != null) m.seen = args.seen;
        if (args.flagged != null) m.flagged = args.flagged;
      }
      return r(undefined);
    }
    case 'message_move': {
      const map: Record<string, string> = { trash: 'Trash', spam: 'Spam', inbox: 'INBOX', archive: 'Archive' };
      for (const m of messages) if (args.ids.includes(m.id)) {
        m.folder = map[args.target] ?? args.target;
        if (args.target === 'archive') m.snoozedUntil = null;
      }
      return r(undefined);
    }
    case 'message_update_local': {
      const p = args.patch as LocalPatch;
      for (const m of messages) if (args.ids.includes(m.id)) {
        if (p.tags) m.tags = p.tags;
        if (p.addTags) m.tags = [...new Set([...m.tags, ...p.addTags])];
        if (p.removeTags) m.tags = m.tags.filter((t) => !p.removeTags!.includes(t));
        if (p.category) m.category = p.category;
        if (p.snoozedUntil !== undefined) m.snoozedUntil = p.snoozedUntil;
        if (p.archived !== undefined) m.archived = p.archived;
        if (p.snoozedUntil) m.resurfacedAt = null;
        if (p.resurface) { m.snoozedUntil = null; m.resurfacedAt = new Date().toISOString(); }
      }
      return r(undefined);
    }
    case 'server_search': return r(0);
    case 'messages_fetch_older': return r(0);
    case 'messages_mark_all_read': { let n = 0; for (const m of messages) if (accounts.some((a) => a.id === m.accountId) && matches(m, { ...args.q, unread: true })) { m.seen = true; n++; } return r(n); }
    case 'rules_reapply': return r(0);
    case 'send_mail': {
      await delay(600);
      const mail = args.mail as OutgoingMail;
      const acc = accounts.find((a) => a.id === mail.accountId);
      if (!acc) return r({ ok: false, errorCode: 'unknown', errorDetail: 'Conta não encontrada' });
      simulateTracking(mail.html);
      const i = messages.length;
      messages.push({ id: `${acc.id}:Sent:${900 + i}`, accountId: acc.id, folder: 'Sent', uid: 900 + i, threadId: `${acc.id}:s${i}`, subject: mail.subject, from: { name: acc.name, email: acc.email }, to: mail.to, date: new Date().toISOString(), snippet: mail.text.slice(0, 160), seen: true, flagged: false, answered: false, hasAttachments: !!mail.attachments?.length, category: 'principal', tags: [], html: mail.html, text: mail.text, attachments: [] });
      return r({ ok: true, messageId: `<sent-${i}@gcp-mail.local>` });
    }
    case 'attachment_data': return r('JVBERi0xLjQKJcOkw7zDtsOfCjEgMCBvYmoKPDw+PgplbmRvYmoKdHJhaWxlcgo8PD4+CiUlRU9GCg==');
    case 'attachment_save': return r(undefined);
    case 'store_list': return r([...load(args.collection)]);
    case 'store_get': return r(load(args.collection).find((d) => d.id === args.id) ?? null);
    case 'store_put': {
      const list = load(args.collection);
      const i = list.findIndex((d) => d.id === args.doc.id);
      if (i >= 0) list[i] = args.doc; else list.push(args.doc);
      save(args.collection);
      return r(args.doc);
    }
    case 'store_delete': {
      const list = load(args.collection);
      const i = list.findIndex((d) => d.id === args.id);
      if (i >= 0) list.splice(i, 1);
      save(args.collection);
      return r(undefined);
    }
    case 'secret_set': secrets.set(args.key, args.value); return r(undefined);
    case 'secret_has': return r(secrets.has(args.key));
    case 'secret_delete': secrets.delete(args.key); return r(undefined);
    case 'ai_test': {
      const p = args.profile as AiProfile;
      if (p.provider !== 'ollama' && !secrets.has(`ai:${p.id}`)) throw new Error('Chave de API ausente para este perfil.');
      return r('OK — modelo de demonstração respondeu.');
    }
    case 'ai_chat': {
      await delay(700);
      const msgs = args.messages as ChatMessage[];
      const last = msgs[msgs.length - 1]?.content ?? '';
      return r(demoAi(last));
    }
    case 'http_request': {
      const h = Object.fromEntries(Object.entries((args.headers ?? {}) as Record<string, string>).map(([k, v]) => [k, v.replace('{{secret:tracking}}', secrets.get('tracking:secret') ?? '')]));
      return r(mockTracking(String(args.method), String(args.url), h, args.body as string | null));
    }
    case 'http_get_text': {
      if (String(args.url).includes('api.github.com')) return r(JSON.stringify({ tag_name: 'v1.0.0', html_url: 'https://github.com/cliqueprojeto/GCP-Mail/releases', body: '## GCP-Mail 1.0.0\n- Primeira versão estável.' }));
      throw new Error('Sem rede no modo demonstração.');
    }
    case 'backup_export': case 'backup_import': return r(undefined);
    case 'lock_set': lockHash = args.password ?? null; return r(undefined);
    case 'lock_enabled': return r(!!lockHash);
    case 'lock_verify': return r(args.password === lockHash);
    case 'file_write_text': case 'file_read_text': case 'file_read_dropped': throw new Error('Indisponível no modo demonstração.');
    case 'oauth_status': return r({ googleConfigured: localStorage.getItem('gcp-mock:oauth') === 'google', microsoftConfigured: false, googleMail: false, identities: [] });
    case 'oauth_sign_in': throw new Error('oauth-not-configured');
    case 'oauth_sign_out': case 'oauth_set_client': return r(undefined);
    case 'oauth_fetch': throw new Error('oauth-required');
    case 'open_url': window.open(args.url, '_blank', 'noopener'); return r(undefined);
    default: throw new Error(`Comando desconhecido no modo demonstração: ${cmd}`);
  }
}

function demoAi(prompt: string): string {
  const text = prompt.split('\n---\n').pop() ?? prompt;
  if (/json/i.test(prompt) && /tags?/i.test(prompt)) return '["projetos", "edital", "prazo"]';
  if (/tarefas|tasks/i.test(prompt)) return '- Ajustar o cronograma físico até sexta\n- Enviar a carta de anuência do espaço\n- Confirmar a reunião de alinhamento';
  if (/resum|summar/i.test(prompt)) return `Resumo: ${text.replace(/<[^>]+>/g, ' ').slice(0, 180).trim()}…`;
  if (/tradu|transl/i.test(prompt)) return `[EN] ${text.slice(0, 400)}`;
  return `${text.trim()}\n\n(versão revisada pela IA de demonstração)`;
}

// ---------- Servidor de rastreamento simulado (demonstração) ----------
const trk = { ws: new Map<string, string>(), campaigns: new Map<string, string[]>(), events: [] as { ws: string; campaign: string; token: string; type: string; link?: number; at: number }[] };

function simulateTracking(html: string) {
  const m = html.match(/\/o\/([A-Za-z0-9_.-]+)\.gif/);
  if (!m) return;
  const [ws, campaign] = m[1].split('.');
  const at = Date.now();
  if (Math.random() < 0.65) trk.events.push({ ws, campaign, token: m[1], type: 'open', at });
  const click = html.match(/\/c\/[A-Za-z0-9_.-]+\/(\d+)/);
  if (click && Math.random() < 0.3) trk.events.push({ ws, campaign, token: m[1], type: 'click', link: Number(click[1]), at });
  if (Math.random() < 0.04) trk.events.push({ ws, campaign, token: m[1], type: 'unsub', at });
}

function mockTracking(method: string, url: string, headers: Record<string, string>, body: string | null): { status: number; body: string } {
  const u = new URL(url);
  const out = (status: number, data: unknown) => ({ status, body: JSON.stringify(data) });
  const path = u.pathname.replace(/\/+$/, '');
  const secret = (headers.authorization ?? headers.Authorization ?? '').replace(/^Bearer\s+/, '');
  const ok = (ws: string | null) => !!ws && trk.ws.get(ws) === `s:${secret.length}:${secret.slice(-6)}`;
  if (path === '/v1/health') return out(200, { ok: true, service: 'gcp-mail-tracking', demo: true });
  const b = body ? JSON.parse(body) : {};
  if (path === '/v1/register' && method === 'POST') { if (!trk.ws.has(b.workspaceId)) trk.ws.set(b.workspaceId, `pending:${b.secretHash}`); return out(201, { ok: true }); }
  // No modo demonstração o segredo é associado ao espaço na primeira chamada autenticada.
  const wsParam = b.workspaceId ?? u.searchParams.get('workspaceId');
  if (wsParam && trk.ws.get(wsParam)?.startsWith('pending:')) trk.ws.set(wsParam, `s:${secret.length}:${secret.slice(-6)}`);
  if (!ok(wsParam)) return out(401, { error: 'unauthorized' });
  if (path === '/v1/campaigns' && method === 'POST') { trk.campaigns.set(`${wsParam}/${b.campaignId}`, b.links ?? []); return out(200, { ok: true }); }
  if (path === '/v1/stats') {
    const cid = u.searchParams.get('campaignId');
    const links = (trk.campaigns.get(`${wsParam}/${cid}`) ?? []).map((url, i) => ({ i, url, clicks: 0 }));
    const per = new Map<string, { token: string; opens: number; clicks: number; unsubscribed: boolean }>();
    let opens = 0, clicks = 0;
    for (const e of trk.events.filter((x) => x.ws === wsParam && x.campaign === cid)) {
      const p = per.get(e.token) ?? { token: e.token, opens: 0, clicks: 0, unsubscribed: false };
      if (e.type === 'open') { p.opens++; opens++; }
      if (e.type === 'click') { p.clicks++; clicks++; if (links[e.link ?? -1]) links[e.link!].clicks++; }
      if (e.type === 'unsub') p.unsubscribed = true;
      per.set(e.token, p);
    }
    const perToken = [...per.values()];
    return out(200, { opens, clicks, uniqueOpens: perToken.filter((p) => p.opens || p.clicks).length, uniqueClicks: perToken.filter((p) => p.clicks).length, unsubscribes: perToken.filter((p) => p.unsubscribed).length, perToken, links });
  }
  if (path === '/v1/unsubscribes') {
    const since = Number(u.searchParams.get('since') ?? 0);
    return out(200, { unsubscribes: trk.events.filter((e) => e.ws === wsParam && e.type === 'unsub' && e.at > since).map((e) => ({ token: e.token, campaign: e.campaign, at: e.at })), now: Date.now() });
  }
  if (method === 'DELETE') return out(200, { ok: true });
  return out(404, { error: 'not found' });
}
