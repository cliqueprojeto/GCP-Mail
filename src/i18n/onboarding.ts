import { defineBundle } from './define';
import { registerBundle } from './index';

registerBundle(defineBundle({
  'ob.step.welcome': ['Boas-vindas', 'Welcome', 'Bienvenida'],
  'ob.step.look': ['Aparência', 'Appearance', 'Apariencia'],
  'ob.step.org': ['Organização', 'Organization', 'Organización'],
  'ob.step.accounts': ['Contas', 'Accounts', 'Cuentas'],
  'ob.welcome.title': ['Seu e-mail, do jeito premium', 'Your email, the premium way', 'Tu correo, al estilo premium'],
  'ob.welcome.text': ['Várias contas em uma caixa unificada, Neuro Mails para ligar conversas, editor com "/", IA embarcada, calendário, contatos e mail marketing — tudo local e sob seu controle.', 'Several accounts in one unified inbox, Neuro Mails to connect conversations, a "/" editor, built-in AI, calendar, contacts and email marketing — all local and under your control.', 'Varias cuentas en una bandeja unificada, Neuro Mails para conectar conversaciones, editor con "/", IA integrada, calendario, contactos y email marketing — todo local y bajo tu control.'],
  'ob.language': ['Idioma', 'Language', 'Idioma'],
  'ob.f.accounts': ['Gmail, Yahoo, iCloud, IMAP e POP3 prontos', 'Gmail, Yahoo, iCloud, IMAP and POP3 ready', 'Gmail, Yahoo, iCloud, IMAP y POP3 listos'],
  'ob.f.neuro': ['Neuro Mails: sinapses entre e-mails', 'Neuro Mails: synapses between emails', 'Neuro Mails: sinapsis entre correos'],
  'ob.f.ai': ['IA para resumir, reescrever e traduzir', 'AI to summarize, rewrite and translate', 'IA para resumir, reescribir y traducir'],
  'ob.f.marketing': ['Templates e mail marketing embutidos', 'Built-in templates and email marketing', 'Plantillas y email marketing integrados'],
  'ob.org.title': ['Como você prefere organizar?', 'How do you like to organize?', '¿Cómo prefieres organizar?'],
  'ob.org.threads': ['Agrupar por conversa', 'Group by conversation', 'Agrupar por conversación'],
  'ob.org.threadsDesc': ['Respostas aparecem juntas, com contador de mensagens.', 'Replies appear together with a message counter.', 'Las respuestas aparecen juntas, con contador de mensajes.'],
  'ob.org.categories': ['Abas de categorias', 'Category tabs', 'Pestañas de categorías'],
  'ob.org.categoriesDesc': ['Principal, Promoções, Atualizações, Social e Fóruns — configuráveis depois.', 'Primary, Promotions, Updates, Social and Forums — configurable later.', 'Principal, Promociones, Actualizaciones, Social y Foros — configurables después.'],
  'ob.org.density': ['Densidade da lista', 'List density', 'Densidad de la lista'],
  'ob.org.comfortable': ['Confortável', 'Comfortable', 'Cómoda'],
  'ob.org.compact': ['Compacta', 'Compact', 'Compacta'],
  'ob.org.notifications': ['Notificar novos e-mails', 'Notify new emails', 'Notificar correos nuevos'],
  'ob.skip': ['Fazer depois', 'Do it later', 'Hacerlo después'],
  'ob.finish': ['Começar a usar', 'Start using', 'Empezar a usar'],
  'ob.connectedCount': ['{n} conta(s) conectada(s)', '{n} account(s) connected', '{n} cuenta(s) conectada(s)'],
}));
