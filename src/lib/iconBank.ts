// Banco de ícones (lucide, convertidos em PNG para e-mail) e emojis com busca em PT/EN.
import { createElement } from 'react';
import { icons, type LucideProps } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

export interface Emoji { char: string; keys: string }
export interface EmojiCategory { id: string; label: string; items: Emoji[] }

const E = (label: string, id: string, list: string): EmojiCategory => ({
  id, label,
  items: list.trim().split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(' '); return { char: l.slice(0, i), keys: l.slice(i + 1).toLowerCase() }; }),
});

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  E('Carinhas', 'smileys', `
😀 sorriso feliz alegre smile happy grin
😃 sorriso grande feliz smile big
😄 rindo feliz alegria laugh happy
😁 sorriso dentes grin beam
😆 gargalhada riso laugh squint
😅 alívio suor riso sweat
🤣 rolando de rir lol laugh floor
😂 lágrimas de alegria chorar de rir joy tears
🙂 sorriso leve slight smile
😉 piscadela piscar wink
😊 sorriso corado blush feliz
😇 anjo inocente angel halo
🥰 apaixonado corações amor love hearts
😍 olhos de coração apaixonado heart eyes love
🤩 estrelas fascinado star struck
😘 beijo kiss
😋 delicioso gostoso yum tasty
😎 óculos legal cool sunglasses
🤓 nerd estudioso óculos
🧐 monóculo curioso analisando
🤔 pensando dúvida thinking
🤗 abraço hug
🤭 ops risadinha oops giggle
🤫 silêncio segredo shush
😐 neutro sério neutral
😏 sorriso de lado smirk
😌 aliviado calmo relieved
😴 dormindo sono sleep
🥳 festa comemoração party celebrate
😮 surpreso uau wow surprised
😲 espantado chocado astonished
😳 envergonhado corado flushed
🥺 pidão por favor pleading
😢 triste chorando sad cry
😭 chorando muito sob
😤 bravo bufando huff
😡 raiva irritado angry
🤯 mente explodindo mind blown
😱 grito medo scream
🤒 doente febre sick
🤧 espirro gripe sneeze
😷 máscara doente mask
🤠 cowboy chapéu
🤡 palhaço clown circo
👻 fantasma ghost
💀 caveira skull
🤖 robô robot ia
👽 alienígena alien
😺 gato feliz cat smile
`),
  E('Gestos e pessoas', 'people', `
👋 olá tchau aceno wave hello
🤚 mão levantada raised hand
✋ pare mão stop hand
👌 ok perfeito ok
🤌 italiano pinched
✌️ paz vitória peace
🤞 dedos cruzados sorte fingers crossed luck
🤟 te amo love you
🤘 rock roll
🤙 me liga call me
👈 esquerda apontar left
👉 direita apontar right
👆 acima cima up
👇 abaixo baixo down
☝️ atenção um point up
👍 curtir positivo joinha like thumbs up
👎 não curtir negativo dislike
✊ punho força fist
👊 soco punch
👏 aplausos palmas clap applause
🙌 celebração viva raise hands
👐 mãos abertas open hands
🤲 oferecer palms
🤝 acordo parceria aperto de mão handshake deal
🙏 obrigado por favor gratidão pray thanks
✍️ escrevendo assinar write
💪 força músculo strong
🧠 cérebro ideia inteligência brain
👀 olhos olhar ver eyes
👤 pessoa usuário user
👥 pessoas grupo equipe users team
🧑 pessoa person
👩 mulher woman
👨 homem man
🧒 criança child
👶 bebê baby
🧓 idoso older
🧑‍🎓 estudante formando student graduate
🧑‍🏫 professor teacher
🧑‍💼 executivo empresário office worker
🧑‍💻 programador tecnologia developer
🧑‍🎨 artista pintor artist
🧑‍🎤 cantor músico singer
🧑‍🍳 cozinheiro chef cook
🧑‍⚕️ médico saúde doctor
🧑‍🔧 técnico mecânico mechanic
💃 dança dançarina dance
🕺 dançando dancer
🧘 meditação yoga
🏃 correndo corrida run
🚶 caminhando andar walk
♿ cadeira de rodas acessibilidade wheelchair accessibility
🧏 surdo libras deaf
👨‍👩‍👧 família family
💑 casal couple
💍 anel casamento noivado ring wedding
`),
  E('Corações e símbolos', 'symbols', `
❤️ coração vermelho amor heart love red
🧡 coração laranja heart orange
💛 coração amarelo heart yellow
💚 coração verde heart green
💙 coração azul heart blue
💜 coração roxo heart purple
🖤 coração preto heart black
🤍 coração branco heart white
💕 dois corações hearts
💖 coração brilhante sparkling heart
💯 cem nota máxima hundred
✅ concluído certo check ok done
☑️ marcado checkbox
✔️ certo check
❌ erro errado não x cross
❎ negado cross mark
➕ mais adicionar plus
➖ menos minus
❗ exclamação importante atenção alert
❓ pergunta dúvida question
⚠️ aviso cuidado atenção warning
🚫 proibido não permitido forbidden
⛔ entrada proibida no entry
🔴 círculo vermelho red circle
🟠 círculo laranja orange circle
🟡 círculo amarelo yellow circle
🟢 círculo verde green circle
🔵 círculo azul blue circle
🟣 círculo roxo purple circle
⚫ círculo preto black circle
⭐ estrela favorito star
🌟 estrela brilhante glowing star
✨ brilho mágica sparkles
💫 tontura estrela dizzy
🔥 fogo quente sucesso fire hot
⚡ raio energia rápido lightning
💥 explosão impacto boom
🎯 alvo meta objetivo target goal
♻️ reciclagem sustentável recycle
🔁 repetir loop repeat
🔔 sino notificação bell
🔕 silencioso mute bell
📢 anúncio megafone announcement
📣 megafone chamada megaphone
💬 balão conversa chat comment
💭 pensamento thought
🆕 novo new
🆓 grátis gratuito free
🆗 ok
🆙 up atualização
🔝 topo top
🔜 em breve soon
ℹ️ informação info
©️ direitos autorais copyright
®️ marca registrada registered
™️ marca trademark
➡️ seta direita arrow right
⬅️ seta esquerda arrow left
⬆️ seta cima arrow up
⬇️ seta baixo arrow down
↗️ seta diagonal crescimento arrow up right
🔗 link elo corrente
`),
  E('Trabalho e escritório', 'work', `
💼 pasta trabalho negócios briefcase business
📁 pasta arquivo folder
📂 pasta aberta open folder
📄 documento página document page
📃 página dobrada page curl
📑 abas marcadores bookmark tabs
📝 anotar memorando escrever memo note
📋 prancheta lista clipboard checklist
📌 alfinete fixar pin
📍 local localização pin endereço location
📎 clipe anexo paperclip attachment
🖇️ clipes paperclips
✂️ tesoura cortar scissors
🗂️ divisórias fichário index
🗃️ arquivo caixa card file box
🗄️ arquivo gaveta cabinet
📅 calendário data agenda calendar date
📆 calendário destacável calendar
🗓️ agenda planner calendar spiral
⏰ despertador prazo alarme alarm deadline
⏱️ cronômetro tempo stopwatch
⏳ ampulheta tempo hourglass
⌛ tempo esgotado hourglass done
🕐 relógio uma hora clock
🕖 relógio sete horas clock seven
📈 gráfico crescimento alta chart up growth
📉 gráfico queda baixa chart down
📊 gráfico barras relatório bar chart report
💹 mercado ações market
🖥️ computador desktop
💻 notebook laptop
⌨️ teclado keyboard
🖱️ mouse
🖨️ impressora printer
📱 celular smartphone mobile phone
☎️ telefone phone
📞 ligação telefone call
📠 fax
📧 email e-mail
✉️ envelope carta mail letter
📨 e-mail recebido incoming
📩 envelope seta enviar envelope arrow
📤 caixa de saída outbox
📥 caixa de entrada inbox
📦 pacote caixa entrega package delivery box
📮 caixa de correio postbox
🗳️ urna votação ballot vote
✏️ lápis editar pencil
🖊️ caneta pen
🖋️ caneta tinteiro fountain pen
📐 esquadro régua ruler
🔍 lupa buscar search
🔎 lupa direita pesquisa search
🔒 cadeado seguro segurança lock secure
🔓 aberto desbloqueado unlock
🔑 chave key senha
🗝️ chave antiga old key
🛡️ escudo proteção shield
⚙️ engrenagem configurações settings gear
🔧 chave inglesa ferramenta wrench tool
🔨 martelo hammer
🛠️ ferramentas tools
🧰 caixa de ferramentas toolbox
💡 ideia lâmpada luz idea light bulb
🔋 bateria energia battery
🔌 tomada plug
🧾 recibo nota fiscal receipt invoice
`),
  E('Dinheiro e comércio', 'money', `
💰 saco de dinheiro money bag
💵 dólar nota cash dollar
💴 iene yen
💶 euro
💷 libra pound
💸 dinheiro voando gasto money wings
💳 cartão de crédito credit card pagamento payment
🪙 moeda coin
🏦 banco bank
🏧 caixa eletrônico atm
💲 cifrão dollar sign preço price
🛒 carrinho compras shopping cart
🛍️ sacolas compras shopping bags
🏷️ etiqueta preço tag price label
🎁 presente gift
🧧 envelope vermelho red envelope
📈 lucro alta profit
🤑 dinheiro rico money face
💎 diamante premium luxo gem diamond
👑 coroa rei vip crown
🏆 troféu prêmio vencedor trophy award
🥇 medalha ouro primeiro gold medal first
🥈 medalha prata segundo silver medal
🥉 medalha bronze terceiro bronze medal
🎖️ medalha honra medal
🏅 medalha esportiva sports medal
`),
  E('Cultura e eventos', 'culture', `
🎭 teatro máscaras artes cênicas theater masks
🎨 paleta artes plásticas pintura art palette
🖼️ quadro moldura galeria exposição frame picture
🎬 cinema claquete filme audiovisual clapper movie
🎥 câmera de filmagem filming camera
📽️ projetor cinema projector
🎞️ película filme film
📷 câmera foto fotografia camera photo
📸 câmera flash foto camera flash
🎤 microfone cantar mic microphone
🎧 fone de ouvido headphone
🎼 partitura música score
🎵 nota musical music note
🎶 notas musicais music notes
🎹 teclado piano
🥁 bateria tambor drum
🎷 saxofone sax
🎺 trompete trumpet
🎸 guitarra violão guitar
🪕 banjo
🎻 violino violin
🪘 tambor atabaque long drum
📚 livros biblioteca leitura books library
📖 livro aberto leitura book open
📕 livro vermelho book
📰 jornal notícias newspaper news
🗞️ jornal enrolado rolled newspaper
✒️ caneta escrita nib
🎟️ ingresso ticket
🎫 bilhete ticket
🎪 circo tenda circus tent
🎠 carrossel carousel
🎡 roda gigante ferris wheel
🎢 montanha russa roller coaster
🎉 festa confete celebração party popper
🎊 confete bola confetti
🎈 balão festa balloon
🎂 bolo aniversário birthday cake
🍰 bolo fatia cake
🥂 brinde taças cheers toast
🍾 champanhe celebration champagne
🎆 fogos de artifício fireworks
🎇 estrelinha sparkler
🏛️ museu patrimônio instituição museum classical building
⛪ igreja church
🏟️ estádio arena stadium
🎮 videogame game jogo
🧩 quebra-cabeça puzzle
♟️ xadrez chess
🎲 dado dice
🃏 carta coringa joker
🪅 piñata
🪩 globo de espelhos discoteca mirror ball disco
`),
  E('Educação e ciência', 'education', `
🎓 formatura graduação capelo graduation cap
🏫 escola school
🧑‍🏫 professor aula teacher
📓 caderno notebook
📔 caderno decorado notebook
📒 livro-razão ledger
✏️ lápis pencil
🖍️ giz de cera crayon
📏 régua ruler
🧮 ábaco calcular abacus
🔬 microscópio ciência microscope science
🔭 telescópio astronomia telescope
🧪 tubo de ensaio química test tube
🧫 placa de petri petri
🧬 dna genética
⚗️ alambique química alembic
🌐 globo internet web mundo globe
🗺️ mapa map
🧭 bússola direção compass
💻 aula online computador laptop
🧠 conhecimento cérebro brain
📜 certificado diploma pergaminho scroll certificate
🏅 medalha mérito medal
🗣️ falar palestra speaking
`),
  E('Natureza', 'nature', `
🌱 broto crescimento sustentabilidade seedling
🌿 erva folha herb
🍀 trevo sorte clover luck
🌳 árvore tree
🌴 palmeira palm tree
🌵 cacto cactus
🌸 flor de cerejeira blossom
🌹 rosa rose
🌻 girassol sunflower
🌺 hibisco flor hibiscus
🌷 tulipa tulip
💐 buquê flores bouquet
🍂 folhas outono autumn leaves
☀️ sol verão sun summer
🌤️ sol com nuvem sunny
⛅ nublado cloudy
🌧️ chuva rain
⛈️ tempestade storm
❄️ neve frio inverno snow winter
🌈 arco-íris diversidade rainbow pride
🌙 lua noite moon night
⭐ estrela noite star
🌊 onda mar ocean wave sea
🔥 fogueira fire
🌍 terra mundo planeta earth world
🐶 cachorro cão dog
🐱 gato cat
🐦 pássaro bird
🦋 borboleta butterfly
🐝 abelha bee
🐢 tartaruga turtle
🐟 peixe fish
`),
  E('Comida e bebida', 'food', `
☕ café coffee
🍵 chá tea
🧃 suco juice
🥤 refrigerante copo drink
🍺 cerveja beer
🍷 vinho wine
🍸 coquetel drink cocktail
🍹 drink tropical cocktail
🍕 pizza
🍔 hambúrguer burger
🌭 cachorro-quente hot dog
🍟 batata frita fries
🥪 sanduíche sandwich
🥗 salada saudável salad
🍝 macarrão massa pasta
🍣 sushi
🍜 lámen sopa noodles
🍚 arroz rice
🫘 feijão beans
🍞 pão bread
🧀 queijo cheese
🍎 maçã apple
🍌 banana
🍓 morango strawberry
🍇 uva grape
🍉 melancia watermelon
🍍 abacaxi pineapple
🥑 abacate avocado
🍫 chocolate
🍩 rosquinha donut
🍪 biscoito cookie
🍦 sorvete ice cream
🍿 pipoca popcorn cinema
🎂 bolo cake
🍽️ prato talheres restaurante dinner plate
`),
  E('Viagem e lugares', 'travel', `
✈️ avião viagem airplane travel
🚀 foguete lançamento rocket launch
🚗 carro car
🚕 táxi taxi
🚌 ônibus bus
🚇 metrô subway
🚆 trem train
🚲 bicicleta bike
🛵 moto scooter
⛵ barco veleiro boat
🚢 navio ship
🏠 casa home house
🏡 casa jardim house garden
🏢 prédio escritório empresa office building
🏬 shopping loja store
🏨 hotel
🏥 hospital
🏪 loja conveniência shop
🏗️ construção obra construction
🌆 cidade city
🏖️ praia beach
🏕️ acampamento camping
⛰️ montanha mountain
🗽 estátua liberdade statue
🗼 torre tower
🎢 parque park
🧳 mala bagagem luggage
🛎️ recepção bell service
🗺️ roteiro mapa map
🚩 bandeira flag
🏁 chegada bandeira quadriculada finish
`),
  E('Esportes e saúde', 'sports', `
⚽ futebol bola soccer
🏀 basquete basketball
🏐 vôlei volleyball
🎾 tênis tennis
🏓 pingue-pongue ping pong
🏸 badminton
🥊 boxe luva boxing
🥋 artes marciais martial arts
🏋️ musculação academia weight lifting gym
🚴 ciclismo cycling
🏊 natação swimming
🧗 escalada climbing
🏆 campeão troféu trophy
❤️‍🩹 coração curado saúde healing heart
💊 remédio pílula pill
🩺 estetoscópio saúde stethoscope
🩹 curativo bandage
🧴 creme loção lotion
🦷 dente dentista tooth
🫀 coração anatômico anatomical heart
🧘‍♀️ yoga meditação
`),
];

export const ALL_EMOJIS: Emoji[] = EMOJI_CATEGORIES.flatMap((c) => c.items);

/** Busca emojis por palavra (PT/EN). */
export function searchEmojis(q: string, category?: string): Emoji[] {
  const list = category ? EMOJI_CATEGORIES.find((c) => c.id === category)?.items ?? [] : ALL_EMOJIS;
  const terms = normalize(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return list;
  return list.filter((e) => { const k = normalize(e.keys); return terms.every((t) => k.includes(t)); });
}

// ---------------- Ícones (lucide) ----------------
type IconCmp = React.ComponentType<LucideProps>;
const ICONS = icons as Record<string, IconCmp>;

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase();
export const ICON_NAMES: { name: string; key: string }[] = Object.keys(ICONS).map((k) => ({ name: kebab(k), key: k }));

/** Palavras em português → termos dos nomes lucide. */
const PT: Record<string, string[]> = {
  casa: ['house', 'home'], email: ['mail'], 'e-mail': ['mail'], carta: ['mail', 'letter'], telefone: ['phone'], celular: ['smartphone'],
  calendario: ['calendar'], data: ['calendar'], relogio: ['clock'], hora: ['clock'], alarme: ['alarm'], pessoa: ['user'], pessoas: ['users'], equipe: ['users'],
  usuario: ['user'], coracao: ['heart'], amor: ['heart'], estrela: ['star'], favorito: ['star', 'bookmark'], busca: ['search'], buscar: ['search'], lupa: ['search'],
  configuracao: ['settings', 'cog'], engrenagem: ['cog', 'settings'], dinheiro: ['banknote', 'dollar', 'wallet', 'coins'], pagamento: ['credit-card', 'wallet'],
  cartao: ['credit-card'], carrinho: ['shopping-cart'], compras: ['shopping-bag', 'shopping-cart'], loja: ['store'], presente: ['gift'], etiqueta: ['tag'],
  musica: ['note', 'mic', 'guitar', 'piano', 'music'], teatro: ['drama', 'theater'], cinema: ['film', 'clapperboard', 'popcorn'], filme: ['film', 'clapperboard'],
  foto: ['camera', 'image'], imagem: ['image'], camera: ['camera'], video: ['video', 'film'], livro: ['book'], livros: ['book', 'library'], escola: ['school'],
  formatura: ['graduation'], aula: ['presentation', 'school'], professor: ['presentation', 'school'], lapis: ['pencil'], caneta: ['pen'], documento: ['file', 'scroll'],
  arquivo: ['file', 'folder', 'archive'], pasta: ['folder'], anexo: ['paperclip'], link: ['link'], seta: ['arrow'], direita: ['right'], esquerda: ['left'],
  cima: ['up'], baixo: ['down'], mais: ['plus'], menos: ['minus'], certo: ['check'], ok: ['check'], erro: ['x', 'circle-x'], aviso: ['triangle-alert', 'alert', 'info'],
  informacao: ['info'], ajuda: ['help', 'circle-question'], pergunta: ['question'], seguranca: ['shield', 'lock'], cadeado: ['lock'], chave: ['key'],
  grafico: ['chart'], relatorio: ['chart', 'file-chart'], crescimento: ['trending-up'], lampada: ['lightbulb'], ideia: ['lightbulb', 'sparkles'], brilho: ['sparkles'],
  fogo: ['flame'], raio: ['zap'], sol: ['sun'], lua: ['moon'], nuvem: ['cloud'], chuva: ['cloud-rain'], arvore: ['tree'], folha: ['leaf'], flor: ['flower'],
  mapa: ['map'], local: ['map-pin'], localizacao: ['map-pin'], endereco: ['map-pin'], mundo: ['globe', 'earth'], aviao: ['plane'], carro: ['car'], onibus: ['bus'],
  predio: ['building'], empresa: ['building', 'briefcase'], trabalho: ['briefcase'], negocio: ['briefcase', 'handshake'], acordo: ['handshake'], parceria: ['handshake'],
  premio: ['trophy', 'award', 'medal'], trofeu: ['trophy'], medalha: ['medal'], alvo: ['target'], meta: ['target', 'goal'], foguete: ['rocket'], comida: ['utensils', 'pizza', 'chef'],
  cafe: ['coffee'], bebida: ['wine', 'beer', 'cup'], vinho: ['wine'], bolo: ['cake'], festa: ['party', 'cake'], ingresso: ['ticket'], evento: ['calendar', 'ticket', 'party'],
  saude: ['heart-pulse', 'stethoscope', 'activity'], hospital: ['hospital'], acessibilidade: ['accessibility'], cadeira: ['armchair', 'accessibility'], mensagem: ['message'],
  conversa: ['message', 'messages'], chat: ['message'], notificacao: ['bell'], sino: ['bell'], megafone: ['megaphone'], anuncio: ['megaphone'], som: ['volume', 'speaker'],
  microfone: ['mic'], fone: ['headphones'], computador: ['monitor', 'laptop'], tela: ['monitor'], codigo: ['code'], robo: ['bot'], ia: ['bot', 'sparkles', 'brain'],
  cerebro: ['brain'], download: ['download'], baixar: ['download'], enviar: ['send', 'upload'], compartilhar: ['share'], lixeira: ['trash'], excluir: ['trash', 'x'],
  editar: ['pencil', 'pen'], copiar: ['copy'], salvar: ['save'], imprimir: ['printer'], filtro: ['filter'], lista: ['list'], tabela: ['table'], grade: ['grid'],
  paleta: ['palette'], pincel: ['brush', 'paintbrush'], tesoura: ['scissors'], ferramenta: ['wrench', 'hammer'], escudo: ['shield'], bandeira: ['flag'], casal: ['heart'],
  bebe: ['baby'], cachorro: ['dog'], gato: ['cat'], peixe: ['fish'], passaro: ['bird'], natureza: ['leaf', 'tree', 'flower'], reciclagem: ['recycle'], agua: ['droplet', 'waves'],
};

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function searchIcons(q: string): { name: string; key: string }[] {
  const terms = normalize(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return ICON_NAMES;
  const variants = terms.map((t) => [t, ...(PT[t] ?? [])]);
  return ICON_NAMES.filter((ic) => variants.every((vs) => vs.some((v) => ic.name.includes(v))));
}

export function iconComponent(name: string): IconCmp | undefined {
  const key = name.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
  if (ICONS[key]) return ICONS[key];
  const found = ICON_NAMES.find((i) => i.name === name);
  return found ? ICONS[found.key] : undefined;
}

/** SVG do ícone como texto. */
export function iconSvg(name: string, color: string, size = 48, strokeWidth = 2): string {
  const Cmp = iconComponent(name);
  if (!Cmp) return '';
  return renderToStaticMarkup(createElement(Cmp, { color, size, strokeWidth })).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
}

/**
 * Converte o ícone em PNG (data URL), aceito por clientes de e-mail que não exibem SVG.
 * Renderiza em 2× para telas de alta densidade; no envio vira anexo inline (cid).
 */
export async function iconToPng(name: string, color: string, size = 48, background?: string): Promise<string> {
  const svg = iconSvg(name, color, size * 2, 2);
  if (!svg) return '';
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const image = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const c = document.createElement('canvas');
  c.width = size * 2; c.height = size * 2;
  const ctx = c.getContext('2d')!;
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(image, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

/** Emoji em PNG (opcional — útil quando o cliente de e-mail não tem fonte de emoji). */
export async function emojiToPng(char: string, size = 48): Promise<string> {
  const c = document.createElement('canvas');
  c.width = size * 2; c.height = size * 2;
  const ctx = c.getContext('2d')!;
  ctx.font = `${Math.round(size * 1.6)}px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(char, size, size * 1.08);
  return c.toDataURL('image/png');
}

// ---------------------------------------------------------------- tons de pele
/** Modificadores Fitzpatrick (claro → escuro). '' = amarelo padrão. */
export const SKIN_TONES = ['', '\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];

// Faixas de emojis que aceitam modificador de tom (Emoji_Modifier_Base, Unicode 15).
const MODIFIER_BASE: [number, number][] = [
  [0x261d, 0x261d], [0x26f9, 0x26f9], [0x270a, 0x270d], [0x1f385, 0x1f385], [0x1f3c2, 0x1f3c4], [0x1f3c7, 0x1f3c7], [0x1f3ca, 0x1f3cc],
  [0x1f442, 0x1f443], [0x1f446, 0x1f450], [0x1f466, 0x1f478], [0x1f47c, 0x1f47c], [0x1f481, 0x1f483], [0x1f485, 0x1f487], [0x1f48f, 0x1f48f],
  [0x1f491, 0x1f491], [0x1f4aa, 0x1f4aa], [0x1f574, 0x1f575], [0x1f57a, 0x1f57a], [0x1f590, 0x1f590], [0x1f595, 0x1f596], [0x1f645, 0x1f647],
  [0x1f64b, 0x1f64f], [0x1f6a3, 0x1f6a3], [0x1f6b4, 0x1f6b6], [0x1f6c0, 0x1f6c0], [0x1f6cc, 0x1f6cc], [0x1f90c, 0x1f90c], [0x1f90f, 0x1f90f],
  [0x1f918, 0x1f91f], [0x1f926, 0x1f926], [0x1f930, 0x1f939], [0x1f93c, 0x1f93e], [0x1f977, 0x1f977], [0x1f9b5, 0x1f9b6], [0x1f9b8, 0x1f9b9],
  [0x1f9bb, 0x1f9bb], [0x1f9cd, 0x1f9cf], [0x1f9d1, 0x1f9dd], [0x1fac3, 0x1fac5], [0x1faf0, 0x1faf8],
];

export function supportsSkinTone(char: string): boolean {
  const cp = char.codePointAt(0) ?? 0;
  return MODIFIER_BASE.some(([a, b]) => cp >= a && cp <= b);
}

/** Aplica o tom ao primeiro caractere-base (remove o seletor de variação FE0F logo depois dele). */
export function withSkinTone(char: string, tone: string): string {
  if (!tone || !supportsSkinTone(char)) return char;
  const first = String.fromCodePoint(char.codePointAt(0)!);
  let rest = char.slice(first.length);
  if (rest.startsWith('\u{FE0F}')) rest = rest.slice(1);
  if (/^[\u{1F3FB}-\u{1F3FF}]/u.test(rest)) rest = rest.replace(/^[\u{1F3FB}-\u{1F3FF}]/u, '');
  return first + tone + rest;
}
