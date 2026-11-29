// Modelos adicionais: pesquisas, academia, convites, cultura e negócios.
import {
  ARIAL, MERRIWEATHER, MONTSERRAT, PLAYFAIR, POPPINS, SCRIPT, SERIF_ELEGANT,
  btn, design, divider, footer, h, img, logo, p, row, social, spacer, type PresetTemplate,
} from './presetKit';

const sig = (name = 'Bruno Albertini', role = 'Gestão Cultural Pro') => p(`Atenciosamente,<br><b>${name}</b><br>${role}`, { size: 14 });

export const MORE_PRESETS: PresetTemplate[] = [
  // ---------------- Pesquisas ----------------
  {
    id: 'pesquisa-nps', name: 'Pesquisa NPS', category: 'pesquisa', icon: 'gauge', color: '#2f9e44', description: 'De 0 a 10: quanto recomendaria? Respostas em um clique.',
    design: () => design([
      row([[logo()]], { padding: 20 }),
      row([[h('{{primeiro_nome}}, sua opinião vale muito', 1, { align: 'center' }), p('Leva 5 segundos. Escolha uma nota abaixo — sua resposta abre um e-mail pronto para enviar.', { align: 'center' })]], { padding: 24 }),
      row([[{ type: 'survey', mode: 'nps', question: 'De 0 a 10, quanto você recomendaria nosso trabalho a um amigo?', accent: '#2f9e44', align: 'center', lowLabel: 'Nada provável', highLabel: 'Muito provável' }]], { background: '#f4fbf5', padding: 24 }),
      row([[p('Quer contar mais? Responda este e-mail — lemos tudo.', { align: 'center', size: 13, color: '#6b6585' }), footer()]]),
    ], { background: '#eef6ef' }),
  },
  {
    id: 'pesquisa-satisfacao', name: 'Pesquisa de satisfação', category: 'pesquisa', icon: 'star', color: '#f59f00', description: 'Avaliação por estrelas após evento, curso ou atendimento.',
    design: () => design([
      row([[{ type: 'image', src: img(1200, 420, 'Foto do evento', '#fff3bf', '#e67700'), alt: 'Evento', width: 100, align: 'center' }]], { padding: 0 }),
      row([[h('Como foi sua experiência?', 1, { align: 'center' }), p('Obrigado por participar, {{primeiro_nome}}! Toque nas estrelas para avaliar.', { align: 'center' })]], { padding: 24 }),
      row([[{ type: 'survey', mode: 'stars', question: 'Avalie o evento de 1 a 5 estrelas', accent: '#f59f00', align: 'center' }]]),
      row([[{ type: 'survey', mode: 'options', question: 'Você participaria de novo?', options: ['Com certeza', 'Talvez', 'Não'], accent: '#e67700', align: 'center' }]], { padding: 20 }),
      row([[divider(), footer()]]),
    ], { background: '#fff9db' }),
  },
  {
    id: 'pesquisa-inscricao', name: 'Pesquisa de interesse / inscrição', category: 'pesquisa', icon: 'clipboard-list', color: '#1c7ed6', description: 'Descubra interesses e convide para se inscrever.',
    design: () => design([
      row([[h('Qual oficina você quer fazer em 2027?', 1, { align: 'center', color: '#1864ab' }), p('Estamos montando a programação gratuita do próximo semestre. Vote na sua favorita:', { align: 'center' })]], { padding: 28, background: '#e7f5ff' }),
      row([[{ type: 'survey', mode: 'options', question: 'Escolha uma opção', options: ['Fotografia', 'Teatro', 'Produção musical', 'Gestão de projetos'], accent: '#1c7ed6', align: 'center' }]], { padding: 24 }),
      row([[{ type: 'icons', perRow: 3, size: 36, align: 'center', layout: 'grid', items: [
        { kind: 'emoji', value: '🆓', title: 'Gratuito', text: 'Sem custo para participantes.' },
        { kind: 'emoji', value: '📜', title: 'Certificado', text: 'Ao concluir 75% das aulas.' },
        { kind: 'emoji', value: '♿', title: 'Acessível', text: 'Libras e audiodescrição.' }] }]], { background: '#f8fbff' }),
      row([[footer()]]),
    ]),
  },
  // ---------------- Acadêmico ----------------
  {
    id: 'aviso-aula', name: 'Aviso de aula', category: 'academico', icon: 'school', color: '#1971c2', description: 'Lembrete de aula com horário, sala e materiais.',
    design: () => design([
      row([[{ type: 'shape', shape: 'pill', text: 'AULA DE HOJE', bg: '#1971c2', color: '#ffffff', size: 34, align: 'left' }, h('Gestão de Projetos Culturais — Aula 7', 1), p('Olá, turma! Lembrete rápido da nossa aula:')]], { padding: 28 }),
      row([[{ type: 'icons', layout: 'list', size: 28, perRow: 1, align: 'left', items: [
        { kind: 'emoji', value: '🕖', title: 'Horário', text: 'Quinta-feira, 19h às 21h30' },
        { kind: 'emoji', value: '📍', title: 'Local', text: 'Sala 204 · Bloco B (ou online pelo link abaixo)' },
        { kind: 'emoji', value: '📚', title: 'Leitura prévia', text: 'Capítulo 4 — Orçamento e cronograma' }] }]], { background: '#f1f6fd' }),
      row([[btn('Entrar na aula online', '#1971c2'), sig('Prof. Nome Sobrenome', 'Curso de Produção Cultural')]], { padding: 24 }),
    ], { fontFamily: POPPINS, background: '#e8f1fb' }),
  },
  {
    id: 'boletim-notas', name: 'Boletim de notas', category: 'academico', icon: 'graduation-cap', color: '#5f3dc4', description: 'Notas por disciplina com média e situação.',
    design: () => design([
      row([[logo()]], { padding: 16 }),
      row([[h('Boletim — 2º semestre', 1), p('Aluno(a): <b>{{nome}}</b> · Turma 3ºA · Período letivo 2026')]], { padding: 24 }),
      row([[{ type: 'table', headers: ['Disciplina', 'N1', 'N2', 'Média', 'Situação'], colAlign: ['left', 'center', 'center', 'center', 'center'], rows: [['Língua Portuguesa', '8,5', '9,0', '8,8', 'Aprovado'], ['Matemática', '7,0', '8,0', '7,5', 'Aprovado'], ['História da Arte', '9,5', '9,0', '9,3', 'Aprovado'], ['Música', '10', '9,5', '9,8', 'Aprovado']], totals: [{ label: 'Média geral', value: '8,8' }], headerBg: '#5f3dc4', totalBg: '#f3f0ff' }]]),
      row([[p('Frequência: <b>96%</b>. Parabéns pelo excelente desempenho!', { size: 14 }), btn('Ver boletim completo', '#5f3dc4'), footer()]], { padding: 20 }),
    ]),
  },
  {
    id: 'convite-banca', name: 'Convite para banca / defesa', category: 'academico', icon: 'presentation', color: '#364fc7', description: 'Defesa de TCC, dissertação ou tese com dados da banca.',
    design: () => design([
      row([[h('Convite', 3, { align: 'center', color: '#364fc7' }), h('Defesa de Dissertação de Mestrado', 1, { align: 'center' }), p('“Políticas culturais e territórios: a experiência dos pontos de cultura em Minas Gerais”', { align: 'center', size: 17 })]], { padding: 32 }),
      row([[{ type: 'event', title: 'Mestranda(o): Nome Sobrenome', date: '15 dez · segunda', time: '14h', place: 'Auditório da Pós-Graduação · transmissão online', buttonLabel: 'Assistir online', accent: '#364fc7' }]]),
      row([[h('Banca examinadora', 3), p('Prof.ª Dr.ª Nome (orientadora)<br>Prof. Dr. Nome (membro interno)<br>Prof.ª Dr.ª Nome (membro externo)')]], { padding: 24 }),
      row([[divider(), footer()]]),
    ], { fontFamily: MERRIWEATHER, background: '#edf2ff' }),
  },
  {
    id: 'chamada-trabalhos', name: 'Chamada de trabalhos', category: 'academico', icon: 'file-pen-line', color: '#0b7285', description: 'Call for papers com eixos temáticos e prazos.',
    design: () => design([
      row([[h('Chamada de trabalhos', 3, { color: '#99e9f2' }), h('Seminário de Economia Criativa 2027', 1, { color: '#ffffff' }), p('Submissões abertas para artigos, relatos de experiência e pôsteres.', { color: '#c5f6fa' })]], { padding: 32, background: '#0b7285' }),
      row([[h('Eixos temáticos', 3), p('• Financiamento e leis de incentivo<br>• Cultura e território<br>• Tecnologia e criação<br>• Memória e patrimônio')], [h('Datas importantes', 3), { type: 'table', headers: ['Etapa', 'Data'], colAlign: ['left', 'right'], rows: [['Submissão', '20/02'], ['Resultado', '20/03'], ['Evento', '15 a 17/04']], totals: [], headerBg: '#0b7285' }]], { padding: 20 }),
      row([[btn('Enviar trabalho', '#0b7285', { align: 'center' }), footer()]], { padding: 20 }),
    ]),
  },
  {
    id: 'calendario-academico', name: 'Calendário acadêmico', category: 'academico', icon: 'calendar-days', color: '#2b8a3e', description: 'Datas do semestre em tabela clara e imprimível.',
    design: () => design([
      row([[h('📅 Calendário acadêmico 2027.1', 1), p('Guarde estas datas. Você pode adicionar todas à sua agenda pelo botão abaixo.')]], { padding: 28 }),
      row([[{ type: 'table', headers: ['Data', 'Atividade'], colAlign: ['left', 'left'], rows: [['03/02', 'Início das aulas'], ['17/02', 'Fim do período de ajuste de matrícula'], ['03 a 07/03', 'Carnaval — sem aulas'], ['14/04', 'Avaliações N1'], ['16/06', 'Avaliações N2'], ['30/06', 'Encerramento do semestre']], totals: [], headerBg: '#2b8a3e', stripe: '#f4fcf5' }]]),
      row([[btn('Adicionar à minha agenda', '#2b8a3e'), footer()]], { padding: 20 }),
    ], { fontFamily: ARIAL }),
  },
  {
    id: 'reuniao-pais', name: 'Reunião de pais', category: 'academico', icon: 'users', color: '#e8590c', description: 'Convocação para reunião com pauta e confirmação.',
    design: () => design([
      row([[{ type: 'image', src: img(1200, 380, 'Escola', '#fff4e6', '#e8590c'), alt: 'Escola', width: 100, align: 'center' }]], { padding: 0 }),
      row([[h('Reunião de pais e responsáveis', 1), p('Prezados responsáveis, convidamos para a reunião de acompanhamento do bimestre.')]], { padding: 24 }),
      row([[{ type: 'event', title: 'Reunião do 2º bimestre', date: '22 de maio', time: '19h', place: 'Auditório da escola', buttonLabel: 'Confirmar presença', accent: '#e8590c' }]]),
      row([[h('Pauta', 3), p('1. Desempenho da turma<br>2. Projeto cultural do semestre<br>3. Festa junina<br>4. Espaço para dúvidas')]], { padding: 20 }),
      row([[{ type: 'survey', mode: 'options', question: 'Você poderá comparecer?', options: ['Sim', 'Não poderei'], accent: '#e8590c', align: 'center' }, footer()]]),
    ], { background: '#fff4e6' }),
  },
  // ---------------- Convites ----------------
  {
    id: 'convite-casamento', name: 'Convite elegante (casamento)', category: 'convite', icon: 'heart', color: '#a67c52', description: 'Tipografia clássica, tons nude e dourado.',
    design: () => design([
      row([[spacer(18), { type: 'heading', text: 'Ana & Pedro', level: 1, align: 'center', color: '#8a6a3d', size: 46, font: SCRIPT }, { type: 'text', html: 'TÊM A ALEGRIA DE CONVIDAR PARA A CELEBRAÇÃO DO SEU CASAMENTO', align: 'center', size: 12, color: '#8a6a3d' }, divider('#d9c3a5')]], { padding: 28 }),
      row([[{ type: 'image', src: img(1000, 600, 'Foto do casal', '#f3e9dc', '#a67c52'), alt: 'Casal', width: 90, align: 'center', radius: 6 }]]),
      row([[h('Sábado, 20 de junho de 2027', 2, { align: 'center', color: '#4a3b2a' }), p('às 17h · Capela do Jardim<br>Recepção a seguir no Salão das Flores', { align: 'center', size: 16 })]], { padding: 20 }),
      row([[btn('Confirmar presença', '#a67c52', { align: 'center', radius: 0 }), spacer(8), p('Lista de presentes e mapa no site dos noivos.', { align: 'center', size: 13, color: '#8a7a66' })]], { padding: 20 }),
    ], { fontFamily: SERIF_ELEGANT, background: '#f7f1ea', contentBackground: '#fffdf9', textColor: '#4a3b2a', headingColor: '#4a3b2a', linkColor: '#a67c52' }),
  },
  {
    id: 'convite-aniversario', name: 'Convite de aniversário', category: 'convite', icon: 'cake', color: '#e64980', description: 'Divertido e colorido, com confirmação.',
    design: () => design([
      row([[{ type: 'heading', text: '🎉 Vem comemorar comigo! 🎂', level: 1, align: 'center', color: '#ffffff', size: 34 }, { type: 'text', html: 'Os 30 anos da Marina merecem festa — e você é convidado(a)!', align: 'center', color: '#fff0f6', size: 17 }]], { padding: 36, background: '#e64980' }),
      row([[{ type: 'shape', shape: 'circle', text: '30', bg: '#fcc419', color: '#5c0b2d', size: 96, align: 'center' }]], { padding: 16 }),
      row([[{ type: 'icons', layout: 'list', perRow: 1, size: 30, align: 'left', items: [
        { kind: 'emoji', value: '📅', title: 'Sábado, 14 de março', text: 'A partir das 20h' },
        { kind: 'emoji', value: '📍', title: 'Bar do Centro Cultural', text: 'Rua das Artes, 100' },
        { kind: 'emoji', value: '👗', title: 'Traje', text: 'Venha colorido!' }] }]], { padding: 20 }),
      row([[btn('Vou! Confirmar presença', '#e64980', { align: 'center', radius: 99 }), footer()]], { padding: 20 }),
    ], { fontFamily: POPPINS, background: '#fff0f6' }),
  },
  {
    id: 'convite-lancamento', name: 'Lançamento (livro / produto)', category: 'convite', icon: 'rocket', color: '#1d1838', description: 'Lançamento com destaque, sinopse e sessão de autógrafos.',
    design: () => design([
      row([[{ type: 'hero', title: 'Lançamento: “Cidades que cantam”', text: 'Noite de autógrafos com bate-papo e pocket show.', buttonLabel: 'Quero ir', image: img(1200, 620, 'Capa do livro', '#1d1838', '#f8f0e3'), overlayColor: '#1d1838', textColor: '#ffffff', buttonBg: '#f08c00', buttonColor: '#1d1838' }]], { padding: 0 }),
      row([[{ type: 'image', src: img(500, 700, 'Capa', '#fff4e6', '#f08c00'), alt: 'Capa', width: 100, align: 'center', radius: 6 }], [h('Sobre a obra', 3), p('Crônicas sobre música, bairros e memória urbana. 240 páginas, edição ilustrada.'), { type: 'event', title: 'Sessão de autógrafos', date: '28 nov', time: '19h', place: 'Livraria do Centro', buttonLabel: 'Agendar', accent: '#f08c00' }]], { spec: [1, 2] }),
      row([[social(), footer()]]),
    ], { fontFamily: PLAYFAIR }),
  },
  {
    id: 'convite-vernissage', name: 'Vernissage / exposição', category: 'convite', icon: 'palette', color: '#212529', description: 'Minimalista, estilo galeria de arte.',
    design: () => design([
      row([[{ type: 'text', html: 'GALERIA CENTRAL APRESENTA', align: 'center', size: 11, color: '#868e96' }, { type: 'heading', text: 'Matéria & Silêncio', level: 1, align: 'center', size: 40, color: '#111111' }, p('Exposição individual de <b>Nome do Artista</b>', { align: 'center' })]], { padding: 40 }),
      row([[{ type: 'image', src: img(1200, 800, 'Obra em destaque', '#e9ecef', '#495057'), alt: 'Obra', width: 100, align: 'center' }]], { padding: 0 }),
      row([[h('Abertura', 3, { align: 'center' }), p('Quinta · 9 de outubro · 19h<br>Visitação até 30/11, terça a domingo', { align: 'center' }), btn('Confirmar presença', '#111111', { align: 'center', radius: 0 })]], { padding: 32 }),
      row([[footer('#868e96')]]),
    ], { fontFamily: MONTSERRAT, background: '#f1f3f5', textColor: '#343a40', headingColor: '#111111', radius: 0 }),
  },
  {
    id: 'convite-webinar', name: 'Webinar / live', category: 'convite', icon: 'video', color: '#7048e8', description: 'Inscrição em evento online com palestrantes.',
    design: () => design([
      row([[{ type: 'shape', shape: 'pill', text: '● AO VIVO', bg: '#fa5252', color: '#ffffff', size: 30, align: 'left' }, h('Webinar: Como captar recursos via leis de incentivo', 1, { color: '#ffffff' }), p('Quarta, 10/12 · 19h (Brasília) · Online e gratuito', { color: '#d0bfff' }), btn('Garantir minha vaga', '#ffd43b', { color: '#1d1838' })]], { padding: 32, background: '#3b1f9e' }),
      row([[{ type: 'image', src: img(300, 300, 'Foto', '#e5dbff', '#7048e8'), alt: 'Palestrante', width: 70, align: 'center', radius: 999 }, h('Nome Palestrante', 3, { align: 'center' }), p('Gestora cultural', { align: 'center', size: 13 })], [{ type: 'image', src: img(300, 300, 'Foto', '#e5dbff', '#7048e8'), alt: 'Palestrante', width: 70, align: 'center', radius: 999 }, h('Nome Palestrante', 3, { align: 'center' }), p('Advogado tributarista', { align: 'center', size: 13 })]], { padding: 24 }),
      row([[h('Você vai aprender', 3), p('✓ Quais leis usar em cada caso<br>✓ Como abordar empresas patrocinadoras<br>✓ Erros comuns na prestação de contas')]], { background: '#f3f0ff', padding: 24 }),
      row([[footer()]]),
    ], { fontFamily: POPPINS }),
  },
  {
    id: 'convite-coquetel', name: 'Coquetel / evento corporativo', category: 'convite', icon: 'wine', color: '#862e9c', description: 'Convite sofisticado em fundo escuro.',
    design: () => design([
      row([[spacer(20), { type: 'text', html: 'VOCÊ É NOSSO CONVIDADO ESPECIAL', align: 'center', size: 12, color: '#e5dbff' }, { type: 'heading', text: 'Coquetel de encerramento da temporada', level: 1, align: 'center', color: '#ffffff', font: PLAYFAIR, size: 34 }, divider('#9c36b5')]], { padding: 32 }),
      row([[{ type: 'icons', layout: 'grid', perRow: 3, size: 34, align: 'center', titleColor: '#ffffff', items: [
        { kind: 'emoji', value: '🗓️', title: '12 de dezembro', text: '' }, { kind: 'emoji', value: '🕗', title: '20h', text: '' }, { kind: 'emoji', value: '🥂', title: 'Rooftop do Teatro', text: '' }] }]], { padding: 16 }),
      row([[btn('Confirmar presença (R.S.V.P.)', '#be4bdb', { align: 'center' }), p('Traje: esporte fino · Convite individual', { align: 'center', size: 13, color: '#d0bfff' })]], { padding: 24 }),
      row([[footer('#b197fc')]]),
    ], { background: '#1a0b24', contentBackground: '#2b1238', textColor: '#e5dbff', headingColor: '#ffffff', linkColor: '#e599f7' }),
  },
  {
    id: 'convite-formatura', name: 'Formatura', category: 'convite', icon: 'graduation-cap', color: '#1864ab', description: 'Colação de grau com programação.',
    design: () => design([
      row([[{ type: 'heading', text: '🎓 Formatura 2026', level: 1, align: 'center', color: '#ffd43b', size: 38 }, p('Turma de Produção Cultural convida para a colação de grau', { align: 'center', color: '#ffffff', size: 16 })]], { padding: 36, background: '#1864ab' }),
      row([[{ type: 'table', headers: ['Horário', 'Programação'], colAlign: ['left', 'left'], rows: [['18h', 'Recepção dos convidados'], ['19h', 'Colação de grau'], ['21h', 'Baile de formatura']], totals: [], headerBg: '#1864ab' }]], { padding: 24 }),
      row([[{ type: 'event', title: 'Colação de grau', date: '18 de dezembro', time: '19h', place: 'Grande Teatro · Palácio das Artes', buttonLabel: 'Confirmar presença', accent: '#1864ab' }, footer()]]),
    ], { fontFamily: MONTSERRAT, background: '#e7f5ff' }),
  },
  // ---------------- Cultura ----------------
  {
    id: 'festival-programacao', name: 'Festival — programação', category: 'evento', icon: 'guitar', color: '#d6336c', description: 'Programação por dia com atrações e ingressos.',
    design: () => design([
      row([[{ type: 'hero', title: 'Festival de Inverno 2027', text: '3 dias · 24 atrações · entrada gratuita em 70% da programação', buttonLabel: 'Ver programação', image: img(1200, 560, 'Arte do festival', '#d6336c', '#ffffff'), overlayColor: '#a61e4d', textColor: '#ffffff', buttonBg: '#ffffff', buttonColor: '#a61e4d' }]], { padding: 0 }),
      row([[{ type: 'menu', align: 'center', separator: '|', items: [{ label: 'Sexta', url: 'https://' }, { label: 'Sábado', url: 'https://' }, { label: 'Domingo', url: 'https://' }, { label: 'Mapa', url: 'https://' }] }]], { background: '#fff0f6' }),
      row([[{ type: 'products', perRow: 3, buttonBg: '#d6336c', priceColor: '#a61e4d', items: [
        { image: img(500, 360, 'Show 1', '#ffdeeb', '#d6336c'), name: 'Orquestra Jovem', price: 'Grátis', buttonLabel: 'Detalhes', url: 'https://' },
        { image: img(500, 360, 'Show 2', '#e5dbff', '#7048e8'), name: 'Noite do Samba', price: 'R$ 20', buttonLabel: 'Ingressos', url: 'https://' },
        { image: img(500, 360, 'Show 3', '#d3f9d8', '#2b8a3e'), name: 'Teatro de Rua', price: 'Grátis', buttonLabel: 'Detalhes', url: 'https://' }] }]], { padding: 20 }),
      row([[social(), footer()]]),
    ], { fontFamily: POPPINS }),
  },
  {
    id: 'cotas-patrocinio', name: 'Cotas de patrocínio', category: 'edital', icon: 'badge-dollar-sign', color: '#b7791f', description: 'Planos de cotas com contrapartidas para empresas.',
    design: () => design([
      row([[logo()]], { padding: 16 }),
      row([[h('Patrocine o Festival 2027 com incentivo fiscal', 1, { align: 'center' }), p('Associe sua marca a um projeto aprovado na Lei Rouanet, com dedução de até 100% do valor no IR.', { align: 'center' })]], { padding: 24 }),
      row([[{ type: 'plans', accent: '#b7791f', audienceLabel: 'Para quem é', painLabel: 'Entrega para a marca', featuresLabel: 'Contrapartidas', items: [
        { name: 'Cota Prata', price: 'R$ 50 mil', period: '', audience: 'Empresas locais', pain: 'Visibilidade regional', features: ['Logo no material', '10 convites', 'Menção nas redes'], buttonLabel: 'Quero esta cota', url: 'https://' },
        { name: 'Cota Ouro', price: 'R$ 150 mil', period: '', audience: 'Marcas regionais', pain: 'Reputação e relacionamento', features: ['Tudo da Prata', 'Ativação no evento', '50 convites', 'Relatório de mídia'], buttonLabel: 'Quero esta cota', url: 'https://', highlight: true },
        { name: 'Master', price: 'R$ 300 mil', period: '', audience: 'Grandes marcas', pain: 'Naming e posicionamento', features: ['Tudo da Ouro', 'Naming rights', 'Camarote exclusivo'], buttonLabel: 'Falar com a equipe', url: 'https://' }] }]], { padding: 12 }),
      row([[btn('Baixar apresentação completa (PDF)', '#b7791f', { align: 'center' }), footer()]], { padding: 20 }),
    ]),
  },
  {
    id: 'newsletter-minimalista', name: 'Newsletter minimalista', category: 'newsletter', icon: 'text-align-start', color: '#495057', description: 'Leitura limpa com três notas e links.',
    design: () => design([
      row([[{ type: 'menu', align: 'left', separator: '', bold: true, items: [{ label: 'CARTA MENSAL · Nº 12', url: 'https://' }] }, h('Três coisas que aprendemos este mês', 1)]], { padding: 32 }),
      row([[h('1. Público se forma com constância', 3), p('Manter um dia fixo de programação aumentou em 40% a frequência.'), h('2. Parceria local vale ouro', 3), p('Comércios do bairro patrocinaram metade das ações de rua.'), h('3. Acessibilidade amplia tudo', 3), p('Libras e audiodescrição trouxeram novos públicos — e novos apoiadores.')]], { padding: 32 }),
      row([[divider(), p('Até o próximo mês,<br><b>Bruno</b>'), footer()]], { padding: 32 }),
    ], { fontFamily: MERRIWEATHER, background: '#ffffff', contentBackground: '#ffffff', radius: 0 }),
  },
  {
    id: 'comunicado-interno', name: 'Comunicado interno', category: 'simples', icon: 'megaphone', color: '#1098ad', description: 'Aviso para equipe com tópicos e responsável.',
    design: () => design([
      row([[{ type: 'shape', shape: 'pill', text: 'COMUNICADO', bg: '#1098ad', color: '#ffffff', size: 30, align: 'left' }, h('Mudança no fluxo de aprovação de despesas', 1), p('Equipe, a partir de <b>1º de dezembro</b> todas as despesas acima de R$ 500 precisam de aprovação prévia da coordenação.')]], { padding: 28 }),
      row([[{ type: 'icons', layout: 'list', perRow: 1, size: 26, align: 'left', items: [
        { kind: 'emoji', value: '✅', title: 'O que muda', text: 'Pedido pelo formulário antes da compra.' },
        { kind: 'emoji', value: '⏱️', title: 'Prazo de resposta', text: 'Até 2 dias úteis.' },
        { kind: 'emoji', value: '❓', title: 'Dúvidas', text: 'Fale com a coordenação financeira.' }] }]], { background: '#f0fbfc' }),
      row([[sig('Coordenação', 'Gestão Cultural Pro')]], { padding: 24 }),
    ], { fontFamily: ARIAL }),
  },
  {
    id: 'confirmacao-inscricao', name: 'Confirmação de inscrição', category: 'relacionamento', icon: 'circle-check', color: '#2f9e44', description: 'Inscrição confirmada com próximos passos.',
    design: () => design([
      row([[{ type: 'shape', shape: 'circle', text: '✓', bg: '#2f9e44', color: '#ffffff', size: 72, align: 'center' }, h('Inscrição confirmada!', 1, { align: 'center' }), p('{{primeiro_nome}}, sua vaga na <b>Oficina de Produção Musical</b> está garantida.', { align: 'center' })]], { padding: 32 }),
      row([[{ type: 'table', headers: ['Detalhe', 'Informação'], colAlign: ['left', 'left'], rows: [['Início', '05/02 · 19h'], ['Local', 'Centro Cultural · Sala 3'], ['Duração', '8 encontros'], ['Nº de inscrição', '#2027-0158']], totals: [], headerBg: '#2f9e44' }]], { padding: 20 }),
      row([[btn('Adicionar à agenda', '#2f9e44', { align: 'center' }), footer()]], { padding: 20 }),
    ], { background: '#ebfbee' }),
  },
  {
    id: 'lancamento-curso', name: 'Lançamento de curso', category: 'vendas', icon: 'book-open', color: '#7048e8', description: 'Página de vendas compacta com planos.',
    design: () => design([
      row([[{ type: 'hero', title: 'Curso: Elabore projetos que são aprovados', text: '6 módulos práticos com modelos prontos e correção do seu projeto.', buttonLabel: 'Ver planos', image: img(1200, 560, 'Curso', '#3b1f9e', '#ffffff'), overlayColor: '#2b1680', textColor: '#ffffff', buttonBg: '#ffd43b', buttonColor: '#2b1680' }]], { padding: 0 }),
      row([[{ type: 'icons', perRow: 3, size: 38, align: 'center', layout: 'grid', items: [
        { kind: 'emoji', value: '🎬', title: '24 aulas', text: 'Curtas e objetivas.' }, { kind: 'emoji', value: '📂', title: 'Modelos', text: 'Planilhas e textos-base.' }, { kind: 'emoji', value: '🧑‍🏫', title: 'Mentoria', text: 'Encontros ao vivo.' }] }]], { padding: 24 }),
      row([[{ type: 'plans', accent: '#7048e8', audienceLabel: 'Para quem é', painLabel: 'Resolve a dor de', featuresLabel: 'Recursos inclusos', items: [
        { name: 'Individual', price: 'R$ 497', period: ' à vista', audience: 'Produtores iniciantes', pain: 'Não saber por onde começar', features: ['Acesso por 1 ano', 'Modelos editáveis', 'Certificado'], buttonLabel: 'Quero começar', url: 'https://' },
        { name: 'Com mentoria', price: 'R$ 997', period: ' à vista', audience: 'Quem vai inscrever projeto já', pain: 'Projetos reprovados', features: ['Tudo do Individual', 'Correção do seu projeto', '4 mentorias ao vivo'], buttonLabel: 'Quero mentoria', url: 'https://', highlight: true }] }]], { padding: 12 }),
      row([[footer()]]),
    ], { fontFamily: POPPINS }),
  },
  // ---------------- Negócios ----------------
  {
    id: 'orcamento', name: 'Orçamento detalhado', category: 'negocios', icon: 'calculator', color: '#1d1838', description: 'Itens, quantidades, valores unitários, subtotais e total geral.',
    design: () => design([
      row([[logo()], [{ type: 'text', html: '<b>ORÇAMENTO Nº 2026-087</b><br>Emitido em 28/11/2026<br>Válido por 15 dias', align: 'right', size: 13 }]]),
      row([[h('Olá, {{nome}}', 2), p('Conforme conversamos, segue a proposta de valores para o projeto <b>Festival de Inverno 2027</b>.')]], { padding: 20 }),
      row([[{ type: 'table', headers: ['Descrição', 'Qtd', 'Vl. unitário', 'Subtotal'], colAlign: ['left', 'center', 'right', 'right'], rows: [['Coordenação de produção', '1', 'R$ 6.000,00', 'R$ 6.000,00'], ['Técnico de som (diária)', '3', 'R$ 900,00', 'R$ 2.700,00'], ['Locação de palco 8x6 m', '1', 'R$ 4.500,00', 'R$ 4.500,00'], ['Material gráfico', '500', 'R$ 2,40', 'R$ 1.200,00']], totals: [{ label: 'Subtotal', value: 'R$ 14.400,00' }, { label: 'Desconto', value: '− R$ 400,00' }, { label: 'Total geral', value: 'R$ 14.000,00' }], headerBg: '#1d1838', totalBg: '#f3f0ff' }]], { padding: 16 }),
      row([[h('Condições', 3), p('Pagamento: 50% na assinatura e 50% na entrega.<br>Prazo de execução: 30 dias.')], [btn('Aprovar orçamento', '#2f9e44', { align: 'right' }), spacer(8), btn('Pedir ajustes', '#868e96', { align: 'right' })]], { padding: 20, spec: [3, 2] }),
      row([[sig(), footer()]]),
    ], { fontFamily: ARIAL, background: '#f1f3f5' }),
  },
  {
    id: 'cotacao', name: 'Pedido de cotação', category: 'negocios', icon: 'file-question-mark', color: '#1971c2', description: 'Solicite preços a fornecedores com lista de itens.',
    design: () => design([
      row([[h('Solicitação de cotação', 1, { color: '#1971c2' }), p('Prezado fornecedor, solicitamos cotação para os itens abaixo, com prazo de resposta até <b>05/12</b>.')]], { padding: 28 }),
      row([[{ type: 'table', headers: ['Item', 'Especificação', 'Qtd'], colAlign: ['left', 'left', 'center'], rows: [['Cadeiras', 'Plásticas, brancas, sem braço', '300'], ['Tendas', '10x10 m, piramidal', '4'], ['Gerador', '180 kVA silenciado', '1']], totals: [], headerBg: '#1971c2', stripe: '#f1f6fd' }]], { padding: 16 }),
      row([[p('Por favor, informe valores unitários, prazo de entrega e condições de pagamento.'), btn('Responder com a cotação', '#1971c2'), sig('Equipe de Produção', 'Gestão Cultural Pro')]], { padding: 24 }),
    ], { fontFamily: ARIAL }),
  },
  {
    id: 'proposta-comercial', name: 'Proposta comercial', category: 'negocios', icon: 'briefcase', color: '#0c8599', description: 'Apresentação, escopo, pacotes e próximos passos.',
    design: () => design([
      row([[{ type: 'text', html: 'PROPOSTA COMERCIAL', align: 'left', size: 12, color: '#99e9f2' }, h('Gestão completa do seu projeto cultural', 1, { color: '#ffffff' }), p('Preparada para {{empresa}}', { color: '#c5f6fa' })]], { padding: 32, background: '#0b7285' }),
      row([[{ type: 'icons', perRow: 3, size: 36, align: 'left', layout: 'grid', items: [
        { kind: 'emoji', value: '🧭', title: 'Diagnóstico', text: 'Entendemos objetivos e público.' }, { kind: 'emoji', value: '🛠️', title: 'Execução', text: 'Produção, captação e comunicação.' }, { kind: 'emoji', value: '📊', title: 'Relatórios', text: 'Métricas e prestação de contas.' }] }]], { padding: 24 }),
      row([[{ type: 'plans', accent: '#0c8599', audienceLabel: 'Para quem é', painLabel: 'Resolve a dor de', featuresLabel: 'Escopo incluso', items: [
        { name: 'Projeto', price: 'R$ 8.000', period: ' /projeto', audience: 'Ações pontuais', pain: 'Falta de equipe dedicada', features: ['Planejamento', 'Produção executiva', 'Relatório final'], buttonLabel: 'Escolher', url: 'https://' },
        { name: 'Contínuo', price: 'R$ 4.500', period: ' /mês', audience: 'Programação anual', pain: 'Gestão fragmentada', features: ['Tudo do Projeto', 'Captação de recursos', 'Comunicação mensal'], buttonLabel: 'Escolher', url: 'https://', highlight: true }] }]], { padding: 12 }),
      row([[h('Próximos passos', 3), p('1. Reunião de alinhamento (30 min)<br>2. Ajustes na proposta<br>3. Assinatura e início em até 7 dias'), btn('Agendar reunião', '#0c8599'), sig()]], { padding: 24 }),
    ], { fontFamily: MONTSERRAT }),
  },
  {
    id: 'followup-vendas', name: 'Follow-up de vendas', category: 'negocios', icon: 'message-circle-reply', color: '#5c7cfa', description: 'Retomada cordial após proposta enviada.',
    design: () => design([
      row([[p('Olá, {{primeiro_nome}}, tudo bem?<br><br>Passando para saber se conseguiu avaliar a proposta que enviei na semana passada. Fiquei pensando em duas ideias que podem ajudar o seu projeto:'), p('• Começar com uma fase piloto de 30 dias;<br>• Incluir a captação via lei de incentivo, reduzindo o custo para a empresa.'), p('Faz sentido conversarmos 15 minutos esta semana?'), btn('Escolher um horário', '#5c7cfa'), spacer(8), sig()]], { padding: 28 }),
      row([[{ type: 'footer', company: '', address: '', reason: 'Se preferir não receber mais mensagens, clique abaixo.', unsubscribeLabel: 'Descadastrar', color: '#9a96ab' }]]),
    ], { fontFamily: ARIAL, background: '#ffffff', contentBackground: '#ffffff' }),
  },
  {
    id: 'promocao-produtos', name: 'Promoção de produtos', category: 'vendas', icon: 'shopping-bag', color: '#f03e3e', description: 'Vitrine com preços, desconto e cupom.',
    design: () => design([
      row([[{ type: 'shape', shape: 'pill', text: 'BLACK WEEK · ATÉ 50% OFF', bg: '#f03e3e', color: '#ffffff', size: 36, align: 'center' }, h('Os favoritos da loja com preço especial', 1, { align: 'center' }), p('Use o cupom <b>CULTURA50</b> até domingo.', { align: 'center' })]], { padding: 28 }),
      row([[{ type: 'products', perRow: 2, buttonBg: '#f03e3e', priceColor: '#c92a2a', items: [
        { image: img(600, 420, 'Camiseta', '#ffe3e3', '#c92a2a'), name: 'Camiseta do festival', price: 'R$ 49,90', oldPrice: 'R$ 89,90', buttonLabel: 'Comprar', url: 'https://' },
        { image: img(600, 420, 'Ecobag', '#fff3bf', '#e67700'), name: 'Ecobag ilustrada', price: 'R$ 29,90', oldPrice: 'R$ 49,90', buttonLabel: 'Comprar', url: 'https://' },
        { image: img(600, 420, 'Livro', '#e5dbff', '#7048e8'), name: 'Livro de fotografia', price: 'R$ 79,90', oldPrice: 'R$ 129,90', buttonLabel: 'Comprar', url: 'https://' },
        { image: img(600, 420, 'Vinil', '#d3f9d8', '#2b8a3e'), name: 'Disco de vinil', price: 'R$ 119,90', oldPrice: 'R$ 159,90', buttonLabel: 'Comprar', url: 'https://' }] }]], { padding: 16 }),
      row([[social(), footer()]]),
    ], { fontFamily: POPPINS, background: '#fff5f5' }),
  },
  {
    id: 'carrinho-oferta', name: 'Carrinho abandonado / oferta', category: 'vendas', icon: 'shopping-cart', color: '#e67700', description: 'Lembrete com o item, benefício e prazo.',
    design: () => design([
      row([[h('Esqueceu algo, {{primeiro_nome}}? 🛒', 1, { align: 'center' }), p('Seu ingresso ainda está reservado — mas só por 24 horas.', { align: 'center' })]], { padding: 28 }),
      row([[{ type: 'products', perRow: 1, buttonBg: '#e67700', priceColor: '#e67700', items: [{ image: img(800, 420, 'Ingresso', '#fff4e6', '#e67700'), name: 'Ingresso inteira · Show de encerramento', price: 'R$ 60,00', buttonLabel: 'Finalizar compra', url: 'https://' }] }]], { padding: 16 }),
      row([[{ type: 'icons', perRow: 3, size: 30, align: 'center', layout: 'grid', items: [
        { kind: 'emoji', value: '🔒', title: 'Compra segura', text: '' }, { kind: 'emoji', value: '📱', title: 'Ingresso no celular', text: '' }, { kind: 'emoji', value: '↩️', title: 'Troca grátis', text: '' }] }]], { background: '#fff9db' }),
      row([[footer()]]),
    ]),
  },
  {
    id: 'cobranca-amigavel', name: 'Fatura / cobrança amigável', category: 'negocios', icon: 'receipt', color: '#2b8a3e', description: 'Resumo da fatura com vencimento e botão de pagamento.',
    design: () => design([
      row([[logo()], [{ type: 'text', html: '<b>FATURA Nº 1043</b><br>Vencimento: <b>10/12/2026</b>', align: 'right', size: 13 }]]),
      row([[h('Olá, {{nome}}! Sua fatura chegou', 2), p('Obrigado pela parceria. Segue o resumo dos serviços deste mês:')]], { padding: 20 }),
      row([[{ type: 'table', headers: ['Serviço', 'Período', 'Valor'], colAlign: ['left', 'center', 'right'], rows: [['Assessoria de projetos', 'Nov/2026', 'R$ 3.200,00'], ['Gestão de redes', 'Nov/2026', 'R$ 1.300,00']], totals: [{ label: 'Total a pagar', value: 'R$ 4.500,00' }], headerBg: '#2b8a3e', totalBg: '#ebfbee' }]], { padding: 16 }),
      row([[btn('Pagar com PIX', '#2b8a3e', { align: 'center' }), p('Já pagou? Desconsidere este e-mail. Dúvidas? É só responder.', { align: 'center', size: 13, color: '#6b6585' })]], { padding: 20 }),
      row([[footer()]]),
    ], { fontFamily: ARIAL }),
  },
  {
    id: 'agradecimento-pos-venda', name: 'Agradecimento pós-venda', category: 'negocios', icon: 'party-popper', color: '#e64980', description: 'Obrigado pela compra com dicas e avaliação.',
    design: () => design([
      row([[{ type: 'shape', shape: 'circle', text: '💜', bg: '#fff0f6', color: '#e64980', size: 80, align: 'center' }, h('Obrigado pela sua compra!', 1, { align: 'center' }), p('{{primeiro_nome}}, seu pedido foi confirmado e já está sendo preparado.', { align: 'center' })]], { padding: 32 }),
      row([[{ type: 'survey', mode: 'stars', question: 'Como foi sua experiência de compra?', accent: '#e64980', align: 'center' }]], { background: '#fff0f6', padding: 20 }),
      row([[h('Aproveite também', 3, { align: 'center' }), { type: 'products', perRow: 2, buttonBg: '#e64980', items: [
        { image: img(500, 360, 'Sugestão 1', '#ffdeeb', '#e64980'), name: 'Pôster do festival', price: 'R$ 39,90', buttonLabel: 'Ver', url: 'https://' },
        { image: img(500, 360, 'Sugestão 2', '#e5dbff', '#7048e8'), name: 'Caneca colecionável', price: 'R$ 44,90', buttonLabel: 'Ver', url: 'https://' }] }]], { padding: 20 }),
      row([[footer()]]),
    ], { fontFamily: POPPINS }),
  },
  {
    id: 'onboarding-cliente', name: 'Onboarding de cliente', category: 'negocios', icon: 'compass', color: '#5f3dc4', description: 'Primeiros passos em etapas numeradas.',
    design: () => design([
      row([[h('Bem-vindo(a) a bordo, {{primeiro_nome}}! 🚀', 1), p('Para começar com o pé direito, siga estes três passos:')]], { padding: 28 }),
      row([[{ type: 'shape', shape: 'circle', text: '1', bg: '#5f3dc4', color: '#ffffff', size: 48, align: 'left' }], [h('Complete seu cadastro', 3), p('Envie os documentos do projeto pela plataforma.')]], { spec: [1, 4] }),
      row([[{ type: 'shape', shape: 'circle', text: '2', bg: '#7950f2', color: '#ffffff', size: 48, align: 'left' }], [h('Agende a reunião inicial', 3), p('Escolha o melhor horário para conhecer a equipe.')]], { spec: [1, 4] }),
      row([[{ type: 'shape', shape: 'circle', text: '3', bg: '#9775fa', color: '#ffffff', size: 48, align: 'left' }], [h('Acesse seu painel', 3), p('Acompanhe prazos, entregas e relatórios em tempo real.')]], { spec: [1, 4] }),
      row([[btn('Começar agora', '#5f3dc4', { align: 'center' }), sig('Equipe de Sucesso do Cliente'), footer()]], { padding: 24 }),
    ], { fontFamily: POPPINS, background: '#f3f0ff' }),
  },
];
