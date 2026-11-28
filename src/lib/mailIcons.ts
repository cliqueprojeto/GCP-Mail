// Classificador de ícones contextuais de e-mails (PT/EN/ES).
// Usado pelo Neuro Mails, pela lista de mensagens e pelo leitor.
import type { MessageSummary } from './types';

export type MailKindId =
  | 'invoice' | 'meeting' | 'project' | 'contract' | 'shipping' | 'security' | 'newsletter' | 'promo'
  | 'social' | 'travel' | 'ticket' | 'bank' | 'dev' | 'personal' | 'photos' | 'attachment' | 'forum' | 'mail';

export interface MailKind {
  kind: MailKindId;
  icon: string; // nome lucide (kebab-case)
  color: string; // matiz base (ajuste o contraste ao fundo antes de usar como texto)
}

/** Chaves i18n dos tipos (registradas em src/i18n/neuro.ts). */
export const KIND_LABELS: Record<MailKindId, string> = {
  invoice: 'kind.invoice', meeting: 'kind.meeting', project: 'kind.project', contract: 'kind.contract',
  shipping: 'kind.shipping', security: 'kind.security', newsletter: 'kind.newsletter', promo: 'kind.promo',
  social: 'kind.social', travel: 'kind.travel', ticket: 'kind.ticket', bank: 'kind.bank', dev: 'kind.dev',
  personal: 'kind.personal', photos: 'kind.photos', attachment: 'kind.attachment', forum: 'kind.forum', mail: 'kind.mail',
};

export const KINDS: Record<MailKindId, MailKind> = {
  invoice: { kind: 'invoice', icon: 'receipt', color: '#16a34a' },
  meeting: { kind: 'meeting', icon: 'calendar-days', color: '#2563eb' },
  project: { kind: 'project', icon: 'landmark', color: '#7c3aed' },
  contract: { kind: 'contract', icon: 'file-pen-line', color: '#0d9488' },
  shipping: { kind: 'shipping', icon: 'truck', color: '#d97706' },
  security: { kind: 'security', icon: 'shield-check', color: '#dc2626' },
  newsletter: { kind: 'newsletter', icon: 'newspaper', color: '#0891b2' },
  promo: { kind: 'promo', icon: 'megaphone', color: '#ea580c' },
  social: { kind: 'social', icon: 'users', color: '#2563eb' },
  travel: { kind: 'travel', icon: 'plane', color: '#0284c7' },
  ticket: { kind: 'ticket', icon: 'ticket', color: '#db2777' },
  bank: { kind: 'bank', icon: 'credit-card', color: '#059669' },
  dev: { kind: 'dev', icon: 'code-xml', color: '#475569' },
  personal: { kind: 'personal', icon: 'heart', color: '#e11d48' },
  photos: { kind: 'photos', icon: 'image', color: '#c026d3' },
  attachment: { kind: 'attachment', icon: 'paperclip', color: '#64748b' },
  forum: { kind: 'forum', icon: 'messages-square', color: '#9333ea' },
  mail: { kind: 'mail', icon: 'mail', color: '#5e3feb' },
};

const RULES: [MailKindId, RegExp][] = [
  ['security', /\b(senha|password|contraseña|login|verifica(ç|c)(ã|a)o|verification|c(ó|o)digo de (acesso|seguran)|security alert|alerta de seguran|autentica|2fa|two-factor|inicio de sesi(ó|o)n)/i],
  ['invoice', /\b(fatura|nota fiscal|nf-?e|boleto|pagamento|recibo|invoice|receipt|payment|factura|pago|cobran(ç|c)a|vencimento|due date)/i],
  ['meeting', /\b(reuni(ã|a)o|convite|invitation|invite|meeting|agenda|calend|reuni(ó|o)n|call|videoconfer|zoom|meet\.google|teams)\b|\.ics\b/i],
  ['contract', /\b(contrato|contract|assinatura|signature|docusign|termo de|firma|aditivo)/i],
  ['project', /\b(edital|editais|projeto|proposta|patroc(í|i)nio|capta(ç|c)(ã|a)o|pronac|salic|rouanet|leic|lmic|fomento|convocatoria|grant|proposal|sponsorship|presta(ç|c)(ã|a)o de contas|contrapartida|cota)/i],
  ['shipping', /\b(entrega|rastreamento|rastreio|objeto|pedido enviado|shipping|shipped|delivery|tracking|env(í|i)o|seguimiento|correios)/i],
  ['travel', /\b(viagem|passagem|voo|embarque|reserva de hotel|check-in|flight|boarding|hotel|travel|vuelo|viaje|pasaje)/i],
  ['ticket', /\b(ingresso|ingressos|bilheteria|ticket|tickets|entrada|show|espet(á|a)culo|concerto|entradas|boleto de entrada)/i],
  ['bank', /\b(banco|bank|extrato|cart(ã|a)o|credit card|tarjeta|pix|transfer(ê|e)ncia|statement|saldo)/i],
  ['dev', /\b(github|gitlab|pull request|commit|release|deploy|build|bitbucket|npm|issue)\b/i],
  ['photos', /\b(fotos?|photos?|imagens|images|im(á|a)genes|álbum|album)\b/i],
  ['personal', /(fam(í|i)lia|almo(ç|c)o|jantar|anivers(á|a)rio|birthday|domingo|cumplea(ñ|n)os|m(ã|a)e|pai|❤|🍝)/i],
];

const SOCIAL_DOMAINS = /(facebookmail|linkedin|instagram|twitter|x\.com|tiktok|youtube|pinterest|threads\.net|whatsapp|telegram)/i;
const DEV_DOMAINS = /(github|gitlab|bitbucket|vercel|netlify|npmjs)/i;
const BANK_DOMAINS = /(banco|bank|nubank|itau|bradesco|santander|caixa|inter\.co|c6bank|paypal)/i;

/** Classifica um e-mail em um tipo contextual com ícone e cor. */
export function mailKind(m: Pick<MessageSummary, 'subject' | 'snippet' | 'from' | 'category' | 'hasAttachments' | 'listUnsubscribe'>): MailKind {
  const domain = (m.from?.email ?? '').split('@')[1] ?? '';
  if (SOCIAL_DOMAINS.test(domain)) return KINDS.social;
  if (DEV_DOMAINS.test(domain)) return KINDS.dev;
  const text = `${m.subject ?? ''} ${m.snippet ?? ''}`;
  const subject = m.subject ?? '';
  // O assunto tem prioridade sobre o corpo.
  for (const [kind, re] of RULES) if (re.test(subject)) return KINDS[kind];
  if (BANK_DOMAINS.test(domain)) return KINDS.bank;
  if (m.category === 'social') return KINDS.social;
  if (m.category === 'promocoes') return m.listUnsubscribe && /news|boletim|bolet(í|i)n|edi(ç|c)(ã|a)o|weekly|semanal/i.test(text + domain) ? KINDS.newsletter : KINDS.promo;
  if (m.category === 'foruns') return KINDS.forum;
  for (const [kind, re] of RULES) if (re.test(text)) return KINDS[kind];
  if (/news|newsletter|boletim/i.test(domain)) return KINDS.newsletter;
  if (m.hasAttachments) return KINDS.attachment;
  return KINDS.mail;
}
