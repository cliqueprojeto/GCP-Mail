// Modelos prontos para produtores culturais.
import { defaultSettings, newBlock, placeholderImage, uid, type Block, type EmailDesign, type Row } from './model';

export interface PresetTemplate {
  id: string;
  name: string;
  category: 'newsletter' | 'evento' | 'edital' | 'relacionamento' | 'vendas' | 'simples';
  description: string;
  design: () => EmailDesign;
}

type P = Partial<Block> & { type: Block['type'] };
const b = (p: P): Block => ({ ...newBlock(p.type), ...p, id: uid() } as Block);
const row = (cells: P[][], extra: Partial<Row> = {}): Row => {
  const columns = cells.length as 1 | 2 | 3;
  return { id: uid(), columns, ratios: columns === 1 ? [100] : columns === 2 ? [50, 50] : [33.33, 33.33, 33.34], padding: 16, cells: cells.map((c) => c.map(b)), ...extra };
};
const design = (rows: Row[], s: Partial<EmailDesign['settings']> = {}): EmailDesign => ({ version: 1, settings: { ...defaultSettings(), ...s }, rows });

const logo = (bg = '#ffffff', fg = '#5e3feb'): P => ({ type: 'logo', src: placeholderImage(320, 96, 'Seu logo', bg, fg), width: 150, align: 'center' });
const footer = (color = '#8a84a3'): P => ({ type: 'footer', color });
const social = (style: 'color' | 'mono' = 'color'): P => ({ type: 'social', style, align: 'center' });

export const PRESETS: PresetTemplate[] = [
  {
    id: 'newsletter-cultural', name: 'Newsletter cultural', category: 'newsletter', description: 'Destaques do mês com agenda, artigo e chamadas.',
    design: () => design([
      row([[logo(), { type: 'text', html: '<b>Edição de dezembro</b> · Agenda, bastidores e oportunidades', align: 'center', size: 13, color: '#6b6585' }]], { padding: 20 }),
      row([[{ type: 'image', src: placeholderImage(1200, 520, 'Foto de capa', '#2a1a6e', '#ffffff'), alt: 'Capa', width: 100, align: 'center', radius: 10 }]]),
      row([[{ type: 'heading', text: 'Olá, {{primeiro_nome}}! Veja o que movimenta a cena este mês', level: 1, align: 'left' }, { type: 'text', html: 'Separamos as estreias, os editais abertos e as histórias de quem faz cultura acontecer. Boa leitura!', align: 'left' }]]),
      row([
        [{ type: 'card', title: 'Estreia no Teatro', text: 'Uma montagem inédita com elenco local.', price: '', buttonLabel: 'Ver detalhes', image: placeholderImage(600, 360, 'Teatro', '#ffe3f1', '#d6336c') }],
        [{ type: 'card', title: 'Oficina gratuita', text: 'Inscrições abertas para jovens de 15 a 29 anos.', price: '', buttonLabel: 'Inscrever-se', image: placeholderImage(600, 360, 'Oficina', '#e3f6ff', '#1c7ed6') }],
      ]),
      row([[{ type: 'quote', text: '“Cultura é o que nos conecta quando tudo parece distante.”', author: 'Equipe Gestão Cultural Pro', accent: '#5e3feb', align: 'left' }]]),
      row([[{ type: 'button', label: 'Ver a agenda completa', align: 'center' }]]),
      row([[{ type: 'divider' }, social(), footer()]], { background: '#faf9ff' }),
    ]),
  },
  {
    id: 'convite-estreia', name: 'Convite para estreia', category: 'evento', description: 'Convite elegante com data, local e confirmação.',
    design: () => design([
      row([[{ type: 'hero', title: 'Você está convidado(a) para a nossa estreia', text: '{{primeiro_nome}}, reservamos um lugar especial para você nesta noite.', buttonLabel: 'Confirmar presença', image: placeholderImage(1200, 600, 'Imagem do espetáculo', '#140c33', '#ffd43b'), overlayColor: '#140c33', textColor: '#ffffff', buttonBg: '#ffd43b', buttonColor: '#140c33' }]], { padding: 0 }),
      row([[{ type: 'event', title: 'Nome do espetáculo', date: '12 dez · sexta', time: '20h', place: 'Teatro Municipal · Centro', buttonLabel: 'Adicionar à agenda', accent: '#7048e8' }]], { padding: 24 }),
      row([[{ type: 'text', html: 'Classificação livre · Duração 80 min · Acessibilidade em Libras e audiodescrição.', align: 'center', size: 13, color: '#6b6585' }]]),
      row([[social('mono'), footer()]], { background: '#f7f5ff' }),
    ], { background: '#0f0a24', contentBackground: '#ffffff' }),
  },
  {
    id: 'edital-aberto', name: 'Inscrições abertas (edital)', category: 'edital', description: 'Divulgação de edital com prazos, valores e passo a passo.',
    design: () => design([
      row([[logo()]], { padding: 20 }),
      row([[{ type: 'heading', text: 'Inscrições abertas: Edital de Fomento 2027', level: 1, align: 'center', color: '#0b7285' }, { type: 'text', html: 'Projetos de música, teatro, dança, artes visuais e patrimônio podem receber até <b>R$ 150 mil</b>.', align: 'center' }]], { background: '#e6fcf5', padding: 28 }),
      row([
        [{ type: 'heading', text: 'R$ 2 mi', level: 2, align: 'center', color: '#0b7285' }, { type: 'text', html: 'em recursos', align: 'center', size: 13 }],
        [{ type: 'heading', text: '40', level: 2, align: 'center', color: '#0b7285' }, { type: 'text', html: 'projetos selecionados', align: 'center', size: 13 }],
        [{ type: 'heading', text: '30/01', level: 2, align: 'center', color: '#0b7285' }, { type: 'text', html: 'prazo final', align: 'center', size: 13 }],
      ]),
      row([[{ type: 'heading', text: 'Como participar', level: 3, align: 'left' }, { type: 'text', html: '1. Leia o regulamento completo.<br>2. Prepare a documentação e o orçamento.<br>3. Envie a proposta pela plataforma até 30/01.', align: 'left' }, { type: 'button', label: 'Ler o edital', bg: '#0b7285', align: 'left' }]]),
      row([[{ type: 'divider' }, footer()]]),
    ]),
  },
  {
    id: 'agradecimento-patrocinador', name: 'Agradecimento a patrocinador', category: 'relacionamento', description: 'Reconhecimento com resultados e próximos passos.',
    design: () => design([
      row([[logo('#fff8e6', '#b7791f')]], { padding: 20, background: '#fff8e6' }),
      row([[{ type: 'heading', text: 'Obrigado por acreditar na cultura, {{empresa}}', level: 1, align: 'left' }, { type: 'text', html: 'Graças ao seu apoio, o festival chegou a <b>12 mil pessoas</b> em 5 cidades, com 60% das atividades gratuitas.', align: 'left' }]], { padding: 24 }),
      row([[{ type: 'image', src: placeholderImage(1200, 540, 'Foto do público', '#fff3bf', '#b7791f'), alt: 'Público do festival', width: 100, align: 'center', radius: 12 }]]),
      row([[{ type: 'quote', text: '“Foi a primeira vez que meus filhos foram a um concerto.”', author: 'Participante do festival', accent: '#b7791f', align: 'left' }]]),
      row([[{ type: 'button', label: 'Ver o relatório completo', bg: '#b7791f', align: 'left' }, { type: 'text', html: 'Com gratidão,<br><b>Bruno Albertini</b><br>Gestão Cultural Pro', align: 'left' }]], { padding: 24 }),
      row([[footer()]]),
    ]),
  },
  {
    id: 'relatorio-impacto', name: 'Relatório de impacto', category: 'relacionamento', description: 'Números do projeto em destaque, ideal para parceiros.',
    design: () => design([
      row([[{ type: 'heading', text: 'Relatório de impacto 2026', level: 1, align: 'center', color: '#ffffff' }, { type: 'text', html: 'O que construímos juntos neste ano', align: 'center', color: '#d0c8ff' }]], { background: '#2d1b8f', padding: 32 }),
      row([
        [{ type: 'heading', text: '18.400', level: 2, align: 'center', color: '#5e3feb' }, { type: 'text', html: 'pessoas alcançadas', align: 'center', size: 13 }],
        [{ type: 'heading', text: '96', level: 2, align: 'center', color: '#5e3feb' }, { type: 'text', html: 'atividades gratuitas', align: 'center', size: 13 }],
        [{ type: 'heading', text: '210', level: 2, align: 'center', color: '#5e3feb' }, { type: 'text', html: 'artistas remunerados', align: 'center', size: 13 }],
      ], { padding: 24 }),
      row([
        [{ type: 'image', src: placeholderImage(600, 400, 'Oficinas', '#ede9ff', '#5e3feb'), alt: 'Oficinas', width: 100, align: 'center', radius: 10 }],
        [{ type: 'heading', text: 'Formação em 12 bairros', level: 3, align: 'left' }, { type: 'text', html: 'Oficinas de audiovisual e música levaram formação a territórios que não tinham equipamentos culturais.', align: 'left' }],
      ]),
      row([[{ type: 'button', label: 'Baixar o relatório (PDF)', align: 'center' }, { type: 'divider' }, footer()]]),
    ]),
  },
  {
    id: 'ingressos-promo', name: 'Promoção de ingressos', category: 'vendas', description: 'Lote promocional com cupom e cards de atrações.',
    design: () => design([
      row([[{ type: 'hero', title: 'Último lote com 30% OFF', text: 'Use o cupom CULTURA30 até domingo.', buttonLabel: 'Comprar agora', image: placeholderImage(1200, 520, 'Festival', '#ff6b6b', '#ffffff'), overlayColor: '#c92a2a', textColor: '#ffffff', buttonBg: '#ffffff', buttonColor: '#c92a2a' }]], { padding: 0 }),
      row([
        [{ type: 'card', title: 'Sexta · Rock', text: 'Bandas independentes da cidade.', price: 'R$ 35,00', buttonBg: '#c92a2a', image: placeholderImage(600, 360, 'Sexta', '#ffe3e3', '#c92a2a') }],
        [{ type: 'card', title: 'Sábado · MPB', text: 'Encontro de compositoras.', price: 'R$ 45,00', buttonBg: '#c92a2a', image: placeholderImage(600, 360, 'Sábado', '#fff0f6', '#c2255c') }],
      ]),
      row([[social(), footer()]]),
    ], { linkColor: '#c92a2a' }),
  },
  {
    id: 'boas-vindas', name: 'Boas-vindas', category: 'relacionamento', description: 'Primeiro contato com quem entrou na sua lista.',
    design: () => design([
      row([[logo()]], { padding: 20 }),
      row([[{ type: 'heading', text: 'Que bom ter você aqui, {{primeiro_nome}}!', level: 1, align: 'center' }, { type: 'text', html: 'A partir de agora você recebe em primeira mão nossa agenda, oportunidades e conteúdos sobre gestão cultural.', align: 'center' }, { type: 'button', label: 'Conheça nosso trabalho', align: 'center' }]], { padding: 28 }),
      row([
        [{ type: 'heading', text: '📅 Agenda', level: 3, align: 'center' }, { type: 'text', html: 'Eventos e estreias.', align: 'center', size: 13 }],
        [{ type: 'heading', text: '📝 Editais', level: 3, align: 'center' }, { type: 'text', html: 'Prazos e dicas.', align: 'center', size: 13 }],
        [{ type: 'heading', text: '🎓 Cursos', level: 3, align: 'center' }, { type: 'text', html: 'Formação prática.', align: 'center', size: 13 }],
      ], { background: '#f6f4fe' }),
      row([[social(), footer()]]),
    ]),
  },
  {
    id: 'lembrete-prazo', name: 'Lembrete de prazo', category: 'edital', description: 'Aviso curto e direto para prazos importantes.',
    design: () => design([
      row([[{ type: 'heading', text: '⏰ Faltam 3 dias', level: 1, align: 'left', color: '#e8590c' }, { type: 'text', html: '{{primeiro_nome}}, o prazo para <b>envio da prestação de contas</b> termina na sexta-feira, às 18h. Confira o que ainda falta:', align: 'left' }, { type: 'text', html: '☐ Relatório de execução<br>☐ Comprovantes fiscais<br>☐ Fotos e clipping', align: 'left' }, { type: 'button', label: 'Abrir checklist', bg: '#e8590c', align: 'left' }]], { padding: 28 }),
      row([[{ type: 'divider' }, footer()]]),
    ], { background: '#fff4e6' }),
  },
  {
    id: 'prestacao-contas', name: 'Prestação de contas resumida', category: 'edital', description: 'Resumo financeiro e de metas para financiadores.',
    design: () => design([
      row([[logo()]], { padding: 20 }),
      row([[{ type: 'heading', text: 'Prestação de contas — Projeto Nome', level: 2, align: 'left' }, { type: 'text', html: 'Pronac 254321 · Período: jan a nov/2026', align: 'left', size: 13, color: '#6b6585' }]]),
      row([[{ type: 'html', html: '<table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;color:#2b2640"><tr style="background:#f3f0ff"><th align="left">Item</th><th align="right">Previsto</th><th align="right">Executado</th></tr><tr><td>Recursos humanos</td><td align="right">R$ 80.000</td><td align="right">R$ 78.450</td></tr><tr style="background:#faf9ff"><td>Produção</td><td align="right">R$ 45.000</td><td align="right">R$ 46.120</td></tr><tr><td>Divulgação</td><td align="right">R$ 15.000</td><td align="right">R$ 14.300</td></tr><tr style="font-weight:bold;border-top:2px solid #5e3feb"><td>Total</td><td align="right">R$ 140.000</td><td align="right">R$ 138.870</td></tr></table>' }]]),
      row([[{ type: 'text', html: '<b>Metas:</b> 100% das apresentações realizadas, 112% do público previsto.', align: 'left' }, { type: 'button', label: 'Ver documentos', align: 'left' }]]),
      row([[footer()]]),
    ]),
  },
  {
    id: 'texto-simples', name: 'Texto simples pessoal', category: 'simples', description: 'Aparência de e-mail pessoal, ótimo para entregabilidade.',
    design: () => design([
      row([[{ type: 'text', html: 'Olá, {{primeiro_nome}},<br><br>Escrevo rapidamente para contar uma novidade e pedir sua opinião. Estamos preparando a próxima temporada e queremos ouvir quem acompanha nosso trabalho.<br><br>Você pode responder este e-mail com uma frase? Leio todas as respostas.<br><br>Um abraço,<br>Bruno', align: 'left', size: 15 }]], { padding: 28 }),
      row([[{ type: 'footer', company: '', address: '', reason: 'Se não quiser mais receber, é só clicar abaixo.', unsubscribeLabel: 'Descadastrar', color: '#9a96ab' }]]),
    ], { background: '#ffffff', contentBackground: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif' }),
  },
  {
    id: 'em-branco', name: 'Em branco', category: 'simples', description: 'Comece do zero com o construtor.',
    design: () => design([row([[{ type: 'heading', text: 'Título', level: 1, align: 'left' }, { type: 'text', html: 'Comece a escrever…', align: 'left' }]], { padding: 24 }), row([[footer()]])]),
  },
];
