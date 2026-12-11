<div align="center">

<img src="docs/branding/icon-256.png" width="128" alt="GCP-Mail" />

# GCP-Mail

**Cliente de e-mail premium: várias contas numa caixa unificada, Neuro Mails, editor com “/”, IA, tarefas, calendário, contatos, mail marketing e WebApps integrados — nativo e com os seus dados no seu computador.**

Gratuito · Sem anúncios · Linux, Windows, macOS e Android · Português, English e Español

[![Última versão](https://img.shields.io/github/v/release/cliqueprojeto/GCP-Mail?label=vers%C3%A3o&color=7c5cff)](https://github.com/cliqueprojeto/GCP-Mail/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/cliqueprojeto/GCP-Mail/total?color=4cc3f5)](https://github.com/cliqueprojeto/GCP-Mail/releases)
![Plataformas](https://img.shields.io/badge/Linux%20%C2%B7%20Windows%20%C2%B7%20macOS%20%C2%B7%20Android-ec4899)
![Idiomas](https://img.shields.io/badge/PT%20%C2%B7%20EN%20%C2%B7%20ES-34d399)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-GPL--3.0-f59e0b)](LICENSE)

**[⬇️ Baixar](#️-download-e-instalação)** · **[✨ Recursos](#-recursos)** · **[⌨️ Comandos /](#️-todos-os-comandos-)** · **[🖼️ Telas](#️-telas)** · **[🔐 Segurança](#-segurança-e-privacidade)** · **[📜 Versões](docs/release-notes.md)** · **[❤️ Apoie](#️-apoie-o-projeto)**

🇧🇷 Português · [🇺🇸 English](#-english) · [🇪🇸 Español](#-español)

<img src="docs/screenshots/caixa.png" width="900" alt="Caixa de entrada do GCP-Mail" />

</div>

---

## Sobre

O **GCP-Mail** faz parte da série de aplicativos **GCP** da [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br). Ele reúne em um único aplicativo nativo:

- **Cliente de e-mail completo** (no estilo do Gmail): todas as suas contas — Gmail, Outlook, Yahoo, iCloud, Hostinger, KingHost, provedores brasileiros, IMAP ou POP3 — numa caixa unificada, com categorias, marcadores, regras, adiamento e pesquisa avançada.
- **Neuro Mails**: um mapa em rede onde e-mails, tarefas e modelos viram nós ligados por **sinapses**, com grupos e contadores que se atualizam sozinhos.
- **Produtividade ao redor do e-mail**: editor com comandos `/`, tarefas no estilo Google Tarefas, calendário, contatos inteligentes, **mail marketing** com construtor de modelos (no estilo Mailchimp/Brevo) e **WebApps** (WhatsApp, Agenda, Drive, ChatGPT, Gemini…) encaixados ao lado do e-mail, no estilo do Opera.

As mensagens ficam **no seu computador** (SQLite embutido), as senhas no **chaveiro do sistema** e a leitura do servidor não altera nada até você agir. A IA é opcional: você usa a sua própria chave.

## 🆕 Novidades recentes

| Versão | Destaques |
|---|---|
| **1.3.0** | **Escrita inteligente**: sugestões com **Tab** que aprendem com os seus e-mails, **Minhas frases e atalhos** (ex.: `att` + Tab), salvar trecho como frase e grupo no menu `/`; **abertura do app 46% mais leve** e editor mais ágil |
| **1.2.9** | **Marcadores e regras aplicados no servidor de origem** (marcadores do Gmail / palavras-chave IMAP), **Mover para pasta** espelhado no servidor, **regras sincronizadas entre aparelhos**, pastas da barra lateral ocultáveis, aplicativos acima das contas e nomes de pastas traduzidos |
| **1.2.8** | **E-mails largos ajustados à tela**, Assistente mais inteligente (conversa inteira) e com janela corrigida no celular, Claude 5.5 funcionando, WebApps com limite de memória, texto mais nítido no Linux; Android: atualização dentro do app com progresso e anexos salvos em qualquer pasta |
| **1.2.7** | ZIP de anexos, endereços com acesso aos contatos e Assistente com arquivos, HTML, agendamento e regras de e-mail |
| **1.2.6** | WebApps sob demanda, encerramento do contexto dos painéis no Linux e menos atualizações redundantes na sincronização |
| **1.2.5** | Modelos pelo comando /, backups restauráveis com credenciais e cópias no Drive, conversas sem cópias repetidas e arquivamento ao responder adiados |
| **1.2.4** | Assunto com dica e destaque no editor e título da conversa em uma linha própria no leitor |
| **1.2.3** | Seletor de mapas responsivo no Neuro Mails, sugestões de escrita com Tab, envio com opção de arquivar a conversa e edição e exclusão por escopo no calendário |
| **1.2.2** | **Ordem personalizada das contas**, detalhes ao passar o mouse/segurar, atalhos do painel sempre visíveis (com opção de ocultar), erros de sincronização explicados, fonte padrão valendo no editor; Android: lida/não lida no mesmo botão e WebApps sem travar |
| **1.2.1** | **Adiados voltam no topo como não lidos** e adiados do Gmail espelhados; caixa conferida a cada 45 s; Enviados na hora; sem piscar; Responder com Reply-To; Android: puxar para atualizar e notificações com logo e resumo; **sincronização entre aparelhos** (adiados, marcadores, categorias); texto de PDFs selecionável na prévia |
| **1.2.0** | **Assistente de IA em todas as telas** (tarefas, agenda, contatos, Neuro, campanhas…) com criação de tarefas e eventos; **Gmail sem senha de app** com Entrar com Google; links dos e-mails abrem no navegador |
| **1.1.9** | Leitor de e-mails sem piscar em nenhuma largura de janela |
| **1.1.8** | Android: exportar/imprimir funcionando, **gestos de voltar/avançar**, telas afinadas; e-mail formatado nas tarefas; **editar/excluir séries** de tarefas repetidas; exportar e-mails selecionados |
| **1.1.7** | **Imprimir e exportar e-mails** (conversa ou mensagem) em PDF fiel à tela e Word editável, com cabeçalhos para comprovação; baixar o original .eml; expandir/recolher a conversa; buscar mensagens mais antigas no servidor |
| **1.1.6** | Arrastar arquivos do computador para a **conversa aberta** do WhatsApp Web (além da lista de conversas) |
| **1.1.5** | **Arquivados do Gmail** aparecem na pasta Arquivados, com contador |
| **1.1.4** | **Assinaturas** exatamente como salvas e editáveis no e-mail; **Responder/Encaminhar em cada mensagem** da conversa, favoritar por mensagem e cor pela idade; contadores em todas as pastas; **arquivar tarefas concluídas**; Android com área de escrita maior |
| **1.1.3** | **Campanhas rastreadas** (aberturas, cliques e descadastro) com servidor no Google Cloud ligado para todos; **backup automático no Google Drive** com restauração em outro computador; **Entrar com Google** com um clique; **Android** sem sobrepor a barra de status, com o ícone do app e telas adaptadas ao celular |
| **1.1.2** | **Arrastar arquivos** do computador para o editor e para o WhatsApp/WebApps; caixa **Envios Agendados**; WebApps sempre dentro do painel; **login com o seu próprio aplicativo do Google/Microsoft** para sincronizar Agenda, Tarefas e Contatos |
| **1.1.1** | **E-mail → tarefa** pergunta em qual lista salvar (ou cria uma nova) e funciona com vários e-mails de uma vez; **arraste anexos dos e-mails para o WhatsApp** e outros WebApps |
| **1.1.0** | **Atualização dentro do app** com verificação SHA-256; **WebApps** encaixados ao lado da barra, com recolher/expandir pelo ícone, tamanhos com ímã e **reordenação por arrastar**; arrastar arquivos do computador para o editor; **Arquivados** do Gmail; seletor de hora próprio; pesquisa avançada com sugestões |
| **1.0.0** | Reconstrução completa em Tauri 2 + React + Rust: contas com ícones e teste em etapas, Neuro Mails, editor com “/”, mail marketing, calendário, contatos, IA, 38 temas, backup criptografado |

O histórico completo está nas [notas de versão](docs/release-notes.md).

## ✨ Recursos

### 📬 Contas e caixa de entrada

| | Recurso | Detalhes |
|---|---|---|
| 🔌 | **Contas prontas** | Gmail, Outlook/Hotmail, Microsoft 365, Yahoo, iCloud, Zoho, Proton Bridge, UOL, BOL, Terra, Locaweb, Hostinger, KingHost, GMX, AOL, Yandex, Fastmail, IMAP e POP3 próprios — com o ícone de cada provedor |
| 🧪 | **Teste em etapas** | Servidor, conexão, TLS, autenticação, pastas e envio; mensagens de erro que dizem o que fazer (ex.: gerar a **senha de app** do Google com um botão) |
| 🗃️ | **Caixa unificada** | Todas as contas juntas ou uma por vez (Alt + 1…9), **espaços** por projeto e **modo privacidade** que oculta os endereços |
| 🏷️ | **Organização** | Categorias coloridas no estilo Gmail, marcadores com cor e ícone, **regras e filtros**, pastas do servidor com cores próprias, favoritos, conversas agrupadas |
| 📤 | **Envios Agendados** | Caixa própria acima de Enviados: enviar agora, reagendar, editar ou cancelar o que vai sair sozinho |
| ⏰ | **Adiar** | Hoje mais tarde, amanhã, fim de semana, próxima semana ou data e hora à escolha — o e-mail volta com notificação |
| 🗄️ | **Arquivados e Anexos** | Arquivados de todas as contas (inclusive o "Todos os e-mails" do Gmail) e uma caixa só de anexos, com filtros por tipo de arquivo |
| 🔎 | **Pesquisa avançada** | Remetente e destinatário sugeridos enquanto você digita, assunto, palavras a incluir e excluir, período, tamanho, pasta, anexos; operadores `from:` `to:` `subject:` `tag:` `has:attachment` `is:unread` |
| 🛡️ | **Leitor seguro** | HTML isolado, imagens externas bloqueadas até você permitir, prévia de anexos, descadastro com um clique, enquetes que respondem sozinhas |
| 🔔 | **Notificações** | Do sistema e do celular, com **foco inteligente** (só a categoria Principal) |

### 🧠 Neuro Mails

- **Rede de e-mails, tarefas e modelos**: busque, selecione um ou vários e crie **sinapses** (em cadeia, todos com todos ou ligados a um nó central).
- Cada nó mostra **remetente, endereço, assunto**, data, conta e marcadores; visualização rápida no estilo *Quick Look*.
- **Grupos dinâmicos** por conversa, remetente, domínio, marcador ou conta, com contadores de e-mails e não lidos que se atualizam sozinhos.
- Vários mapas, layouts (força, radial, linha do tempo), painéis redimensionáveis e exportação em imagem.

### ✍️ Editor de e-mails

| | Recurso | Detalhes |
|---|---|---|
| ✨ | **Escrita inteligente** | Sugestões em cinza enquanto você digita, aprendidas com os seus e-mails enviados: **Tab** aceita, **Ctrl+→** aceita uma palavra, **Esc** dispensa |
| 💎 | **Minhas frases e atalhos** | Frases próprias por categoria, fixadas no topo e com **atalho** (`att` + Tab → "Atenciosamente, …"); salve qualquer trecho selecionado com **Salvar como frase** |
| ⌨️ | **Comando `/`** | Mais de 35 blocos em grupos, com busca: veja a [lista completa](#️-todos-os-comandos-) |
| 👥 | **Destinatários inteligentes** | Sugestões pelo histórico (Para, Cc e Cco), sugestões **fixadas por você**, contatos frequentes e `@menção` |
| 📎 | **Anexos** | Botão **Anexar** destacado, **arrastar arquivos do computador** e colar; imagens perguntam se devem ir no corpo ou como anexo |
| 🖼️ | **Mídia** | Imagens com tamanhos prontos, YouTube com capa, **gravação de áudio e vídeo**, banco de ícones e emojis com tom de pele |
| 📊 | **Tabelas e gráficos** | Mesclar células, linhas e colunas, cores e gráficos a partir da tabela |
| 📅 | **Reuniões e enquetes** | Convites com layout próprio e ícones de Meet, Teams, Zoom e Jitsi; enquetes respondidas com um clique |
| 🔤 | **Tipografia** | Fontes seguras para e-mail, fonte padrão com prévia ao vivo, assinatura por conta com logo |
| ⏱️ | **Envio** | Desfazer envio, agendar, prévia no computador e no celular, salvar como modelo, janela solta, maximizada ou embutida no leitor |

### 📣 Mail marketing e modelos

- **Construtor por blocos** no estilo Mailchimp/Brevo: blocos, layouts e estilos, zoom do canvas, propriedades por bloco, prévia por dispositivo.
- **Galeria com dezenas de modelos** para produção cultural, editais, convites, pesquisas, aulas, vendas, orçamentos e relacionamento; modelos com nome, ícone e cor.
- **Campanhas** por segmento com personalização (`{{nome}}`), descadastro, envio com ritmo controlado, agendamento e relatório de aberturas e cliques — rastreamento [já ligado](tracking/README.md) pelo servidor comunitário no Google Cloud, ou no seu próprio servidor gratuito na Cloudflare.

### ✅ Tarefas, 📅 calendário e 👥 contatos

- **Tarefas no estilo Google Tarefas**: listas, **Kanban** e **tabela**; data e hora, lembretes, repetição, subtarefas, estrela; **transformar e-mails em tarefas** escolhendo a lista; visualização padrão à sua escolha.
- **Calendário**: mês, semana, dia e agenda; lembretes por notificação e por e-mail; convites `.ics`; calendários do Google, Outlook e iCloud por endereço ICS.
- **Contatos**: coletados dos e-mails, salvos e editados direto da mensagem recebida, **segmentos**, sincronização com as contas, importação e exportação CSV e vCard.

### 🌐 WebApps integrados

WhatsApp, Telegram, Google, Agenda, Keep, Drive, Tradutor, Maps, ChatGPT, Gemini, Claude, Spotify, YouTube, Netflix, Prime Video, Instagram, Facebook, Discord, X, TikTok, Teams, Jitsi e outros — **com os ícones originais** — numa barra lateral no estilo do Opera.

- O WebApp abre **encaixado ao lado da barra**, sem cobrir os ícones nem o e-mail; clique no ícone para **expandir ou recolher**; abrir outro recolhe o atual.
- Os recolhidos continuam **logados em segundo plano**; o × fecha e libera memória.
- Tamanhos com **ímã** (compacto, padrão, metade, máximo) e **tela cheia**; a largura de cada WebApp e o que estava aberto são lembrados ao reabrir o app, barra de carregamento, voltar/avançar, copiar link, abrir em janela ou no navegador e `Ctrl + Shift + E`.
- **Arraste anexos dos e-mails** (ou arquivos do computador) para dentro do WhatsApp, Drive, Telegram e outros WebApps.
- **Arraste os ícones** para mudar a ordem; adicione os seus próprios WebApps.

### 🤖 Inteligência artificial (opcional)

Resumo, tarefas, marcadores e categorias automáticas, respostas, tradução, mudança de tom, assuntos sugeridos, geração de modelos e um **assistente** que também age no app. Provedores: **Anthropic Claude, OpenAI, Google Gemini, OpenRouter, Groq e Ollama (local)** — com a sua própria chave.

### 🎨 Interface

- **38 temas**: Gestão Cultural Pro, premium claros e escuros, paletas de editores no estilo Omarchy (Tokyo Night, Catppuccin, Gruvbox, Nord, Dracula, Rosé Pine…), retrôs (Fósforo CRT, Âmbar 1984, Synthwave, Clássico 95), tema personalizado e seguir o sistema — **contraste do texto calculado automaticamente** em todos.
- **Português, inglês e espanhol**, com troca rápida PT · EN · ES.
- Painéis redimensionáveis que lembram o tamanho, barra lateral recolhível, menus de botão direito e responsivo para celular e tablet.
- **Atualizações dentro do app** a partir das [Releases](https://github.com/cliqueprojeto/GCP-Mail/releases), com verificação SHA-256.

## ⌨️ Todos os comandos `/`

Digite `/` em qualquer linha do editor e continue digitando para filtrar (ex.: `/tab`, `/enquete`, `/youtube`).

<img src="docs/screenshots/editor.png" width="760" alt="Menu do comando /" />

| Grupo | Comando | O que faz |
|---|---|---|
| 🔤 **Texto** | Texto · Título 1 · Título 2 · Título 3 | Parágrafo e títulos |
| 📋 **Listas** | Lista · Lista numerada · Checklist | Marcadores, passos em ordem e caixas de seleção |
| 🧱 **Blocos** | Citação | Destaca uma fala ou trecho |
| | Destaque: informação · atenção · sucesso · ideia | Caixas coloridas para avisos, prazos, confirmações e sugestões |
| | Divisor · Bloco de código | Linha separadora e texto monoespaçado |
| | Tabela | Tabela 3×3 com cabeçalho, mesclar células e cores |
| | Duas colunas | Conteúdo lado a lado (empilha no celular) |
| | Gráfico | Gráfico a partir da tabela onde está o cursor |
| 🖼️ **Mídia e anexos** | Imagem · Anexar arquivo | Imagem do computador (no corpo ou anexada) e PDF, planilhas, fotos… |
| | Gravar áudio · Gravar vídeo | Pelo microfone ou pela câmera, com capa no e-mail |
| | YouTube · Incorporar | Capa do vídeo com play; Forms, Calendly, Figma, Loom, código… |
| | Ícones e emojis | Banco com milhares de ícones coloridos e emojis com tom de pele |
| 🧩 **Interativos** | Botão · Link | Chamada para ação e texto com endereço |
| | Enquete / pesquisa | Pergunta com opções respondidas com um clique |
| | Agendar reunião | Cartão com data e link de videochamada, cria o evento no calendário |
| ➕ **Inserir** | Data e hora · Mencionar contato | Data atual; `@` insere o nome e adiciona aos destinatários |
| | Variável: nome · Variável: e-mail | `{{nome}}` e `{{email}}` para personalizar |
| | Assinatura · Modelo · Salvar como modelo | Assinatura da conta, modelo salvo ou guardar este e-mail em Modelos |
| 🤖 **IA** | Escrever com IA · Continuar escrevendo | Redige a partir de um pedido ou continua do cursor |
| | Resumir · Traduzir · Mudar tom | Resumo em tópicos, tradução e tom formal, amigável, persuasivo… |
| | Gerar modelo | Cria um modelo de e-mail completo |

**Outros atalhos de escrita:** selecione um trecho para formatar ou pedir à IA · `@` menciona um contato · arraste arquivos para anexar · cole um link do YouTube sozinho para virar cartão de vídeo.

## ⬇️ Download e instalação

Baixe o arquivo do seu sistema na [página da última versão](https://github.com/cliqueprojeto/GCP-Mail/releases/latest). **Dois cliques e pronto** — nada mais precisa ser instalado.

| Sistema | Arquivo | Como instalar |
|---|---|---|
| **Arch, Omarchy, BigLinux, Manjaro, EndeavourOS** | `gcp-mail-x.y.z-1-x86_64.pkg.tar.zst` | Dê dois cliques (abre no gerenciador de pacotes) e confirme. |
| **Debian, Ubuntu, Mint, Pop!_OS, Zorin** | `GCP-Mail_x.y.z_amd64.deb` | Dê dois cliques e escolha **Instalar**. |
| **Fedora, openSUSE, RHEL** | `GCP-Mail-x.y.z-1.x86_64.rpm` | Dê dois cliques e escolha **Instalar**. |
| **Qualquer Linux** | `GCP-Mail_x.y.z_amd64.AppImage` | Torne executável e abra. |
| **Windows 10/11** | `GCP-Mail_x.y.z_x64-setup.exe` ou `.msi` | Dê dois cliques e avance. |
| **macOS (Intel e série M)** | `GCP-Mail_x.y.z_universal.dmg` | Abra e arraste o GCP-Mail para **Aplicativos**. Na primeira vez: botão direito no app → **Abrir**. |
| **Android 7.0+ (celular e tablet)** | `GCP-Mail_x.y.z_android.apk` | Baixe pelo celular, toque no arquivo, permita *Instalar apps desconhecidos* e confirme. |

<details>
<summary><b>Instalar pelo terminal (Linux)</b></summary>

```bash
# Arch / Omarchy / BigLinux / Manjaro
sudo pacman -U gcp-mail-*-x86_64.pkg.tar.zst

# Debian / Ubuntu / Mint
sudo apt install ./GCP-Mail_*_amd64.deb

# Fedora
sudo dnf install ./GCP-Mail-*.x86_64.rpm
```

Depois, abra pelo menu de aplicativos ou rode `gcp-mail`.
</details>

<details>
<summary><b>Atualizar direto no app</b></summary>

Quando sai uma versão nova, aparece um aviso no topo do app. Em **Atualizar agora**, o GCP-Mail baixa o instalador certo para a forma como você o instalou (pacote Arch, `.deb`, `.rpm`, AppImage ou instalador do Windows), **confere o SHA-256** publicado pelo GitHub, instala — o sistema pede a senha de administrador numa janela própria — e reinicia já na versão nova. A frequência da verificação (ao abrir, semanal, mensal ou nunca) fica em **Configurações → Atualizações**.
</details>

<details>
<summary><b>Avisos de segurança no primeiro uso (Windows)</b></summary>

O GCP-Mail ainda não usa certificado pago de assinatura de código, por isso o Windows pode exibir um aviso na primeira vez: clique em **Mais informações → Executar assim mesmo**.

No **macOS**, o aviso é “não é possível verificar o desenvolvedor”: clique com o botão direito no GCP-Mail em Aplicativos → **Abrir** → **Abrir**. Se aparecer “está danificado”, rode no Terminal `xattr -cr /Applications/GCP-Mail.app` e abra de novo.
</details>

<details>
<summary><b>Verificar a integridade do download</b></summary>

Cada arquivo da release mostra o seu SHA-256 na página do GitHub. Para conferir:

```bash
sha256sum GCP-Mail_*_amd64.deb
```
</details>

<details>
<summary><b>Conectar Gmail, Outlook e outros</b></summary>

Veja o passo a passo em [docs/conectar-contas.md](docs/conectar-contas.md) — inclusive como gerar a **senha de app** do Google, da Microsoft e do Yahoo.
</details>

### Tudo embutido

O instalador já traz o núcleo nativo (Rust), o banco de dados SQLite, as fontes e todas as bibliotecas. No Windows, o WebView2 (já presente no Windows 10/11 atualizados) é instalado automaticamente se faltar; no Linux, o gerenciador de pacotes resolve as dependências do sistema sozinho.

## 🖼️ Telas

> As telas usam apenas dados fictícios do modo de demonstração.

| Neuro Mails | Editor com comando `/` |
|---|---|
| <img src="docs/screenshots/neuro.png" alt="Neuro Mails" /> | <img src="docs/screenshots/editor.png" alt="Editor" /> |
| **Escrita inteligente: Tab completa** | **Minhas frases e atalhos** |
| <img src="docs/screenshots/escrita-sugestao.png" alt="Sugestão de escrita no editor" /> | <img src="docs/screenshots/escrita-frases.png" alt="Minhas frases e atalhos" /> |
| **Pesquisa avançada** | **WebApps integrados** |
| <img src="docs/screenshots/busca.png" alt="Pesquisa avançada" /> | <img src="docs/screenshots/webapps.png" alt="WebApps" /> |
| **Galeria de modelos** | **Construtor de e-mails** |
| <img src="docs/screenshots/templates.png" alt="Modelos" /> | <img src="docs/screenshots/construtor.png" alt="Construtor" /> |
| **Tarefas em Kanban** | **Calendário** |
| <img src="docs/screenshots/tarefas.png" alt="Tarefas" /> | <img src="docs/screenshots/calendario.png" alt="Calendário" /> |
| **Contatos** | **Nova campanha** |
| <img src="docs/screenshots/contatos.png" alt="Contatos" /> | <img src="docs/screenshots/campanhas.png" alt="Campanhas" /> |
| **Conectar uma conta** | **38 temas** |
| <img src="docs/screenshots/conta.png" alt="Conectar conta" /> | <img src="docs/screenshots/temas.png" alt="Temas" /> |
| **Tema Violeta Noturno** | **Neuro Mails no Tokyo Night** |
| <img src="docs/screenshots/escuro-caixa.png" alt="Tema escuro" /> | <img src="docs/screenshots/escuro-neuro.png" alt="Neuro Mails no tema escuro" /> |
| **Tarefas em tabela no Catppuccin** | |
| <img src="docs/screenshots/escuro-tarefas.png" alt="Tarefas no tema escuro" /> | |

## 🔐 Segurança e privacidade

- **Seus dados ficam no seu computador**: mensagens, contatos, tarefas e configurações num banco SQLite local; nada passa por servidores do GCP-Mail.
- **Senhas e chaves** (contas, IA, rastreamento) no **chaveiro do sistema**; sem chaveiro, num cofre local cifrado com **AES-256-GCM**.
- **Senha para abrir o app** (e digital no Android), com bloqueio manual.
- **Backup criptografado** (Argon2 + AES-256-GCM) para restaurar tudo depois de formatar ou trocar de computador, em arquivo ou **automático no Google Drive** (o app só vê a própria pasta de backups).
- **Leitura sem alterações**: o app não move, apaga nem marca nada no servidor até você agir; imagens externas bloqueadas por padrão para evitar rastreadores.
- Conexões sempre com **TLS**; atualizações com verificação **SHA-256**.
- Detalhes em [docs/privacidade.md](docs/privacidade.md).

## ⌨️ Atalhos

| Atalho | Ação |
|---|---|
| `C` ou `Ctrl/⌘ + N` | Escrever e-mail |
| `/` ou `Ctrl/⌘ + K` | Buscar e-mails |
| `Ctrl/⌘ + R` | Sincronizar todas as contas |
| `J` / `K` ou `↓` / `↑` | Próximo / anterior |
| `R` | Responder |
| `E` | Arquivar |
| `#` ou `Delete` | Excluir |
| `S` | Favoritar |
| `U` | Marcar como não lido |
| `Esc` | Fechar o e-mail aberto |
| `Alt + 1…9` | Trocar de conta |
| `Ctrl + Shift + E` | Recolher ou reabrir o WebApp |
| `Ctrl/⌘ + Enter` | Enviar (no editor) |
| `Tab` | Aceitar a sugestão de escrita (ou expandir um atalho, ex.: `att`) |
| `Ctrl + →` · `Esc` | Aceitar só a próxima palavra · dispensar a sugestão |

## 📱 Android (celular e tablet)

App **nativo**, com os mesmos recursos do computador e uma interface pensada para toque: menu em gaveta, leitor em tela cheia, editor com barra de envio fixa, tarefas, calendário em agenda, contatos e **digital** para abrir o app.

| Caixa de entrada | Leitor | Editor |
|---|---|---|
| <img src="docs/screenshots/android/01-caixa.png" width="220" alt="Caixa de entrada no Android" /> | <img src="docs/screenshots/android/02-leitor.png" width="220" alt="Leitor no Android" /> | <img src="docs/screenshots/android/03-editor.png" width="220" alt="Editor no Android" /> |
| **Tarefas** | **Agenda** | **Contatos** |
| <img src="docs/screenshots/android/04-tarefas.png" width="220" alt="Tarefas no Android" /> | <img src="docs/screenshots/android/05-calendario.png" width="220" alt="Agenda no Android" /> | <img src="docs/screenshots/android/06-contatos.png" width="220" alt="Contatos no Android" /> |

## 🛠️ Desenvolvimento

```bash
git clone https://github.com/cliqueprojeto/GCP-Mail.git
cd GCP-Mail
npm install
npm run tauri dev        # app nativo com recarga automática
npm run dev              # só a interface no navegador, com dados de demonstração
npm test                 # testes da interface (temas, contraste, ICS, blocos…)
cd src-tauri && cargo test   # núcleo IMAP/SMTP/POP3 contra servidor TLS local
npm run tauri build      # instaladores do seu sistema
```

Requisitos: Node 22, Rust estável e, no Linux, `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev`. Para lançar uma versão: atualize `version` em `package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`, escreva as notas em [docs/release-notes.md](docs/release-notes.md) e crie a tag `vX.Y.Z` — ou use **Actions → Release → Run workflow** informando a versão. O [release.yml](.github/workflows/release.yml) compila e publica os instaladores de Linux (Arch, deb, rpm, AppImage), Windows, macOS (universal: Intel e série M) e Android. As capturas desta página são geradas por `tests/docs-shots.cjs`.

Estrutura: `src/` interface (React + TypeScript), `src-tauri/` núcleo nativo (Rust: IMAP, POP3, SMTP, SQLite, cofre de senhas, IA, backup, atualizador, WebApps), `tracking/` servidor opcional de métricas de campanhas, `packaging/arch/` pacote Arch.

**Tecnologias:** Tauri 2 · Rust · SQLite (FTS5) · React · TypeScript · TipTap/ProseMirror · async-imap · lettre · rustls · d3-force · Lucide · ical.js · Argon2 · AES-256-GCM.

## ❤️ Apoie o projeto

O GCP-Mail é gratuito e sem anúncios. Se ele ajuda no seu trabalho, considere apoiar o desenvolvimento — também pelo menu **Apoie o projeto** dentro do app:

| PIX (Brasil) | Stripe (internacional) |
|---|---|
| <img src="docs/pix-qrcode.png" width="200" alt="QR Code PIX" /> | [**Contribuir via Stripe →**](https://donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00) |
| <details><summary>Código PIX copia e cola</summary><code>00020126850014br.gov.bcb.pix0136e474b71b-7491-4eac-992f-632652e5a4eb0223DEV GESTAO CULTURAL PRO5204000053039865802BR5915BRUNO ALBERTINI6006BRASIL62200516ChromeExtensions63042B27</code></details> | Qualquer valor, checkout seguro. |

O apoio é voluntário: todas as funções estão disponíveis sem contribuição.

## 📄 Licença

Software livre sob a [GNU General Public License v3.0](LICENSE) ou posterior. Copyright © 2026 Bruno Albertini | Gestão Cultural Pro. Desenvolvido por **Bruno Albertini** · [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br).

---

## 🇺🇸 English

**GCP-Mail** is a premium email client that brings all your accounts into one unified inbox, with **Neuro Mails** (a network map linking emails, tasks and templates through synapses), a `/` command editor, built-in AI, tasks, calendar, contacts, email marketing and integrated **web apps** — native for Linux, Windows, macOS and Android, with your data stored on your own device.

- **Accounts:** Gmail, Outlook/Microsoft 365, Yahoo, iCloud, Zoho, Proton Bridge, Hostinger, Brazilian providers, IMAP and POP3, with a step-by-step connection test and actionable errors.
- **Inbox:** unified or per account (Alt+1…9), privacy mode, color categories, labels, rules, snooze, Archived and Attachments boxes, Gmail-style advanced search with contact suggestions.
- **Neuro Mails:** synapses between emails, tasks and templates; dynamic groups with live counters.
- **Smart writing:** gray suggestions as you type, learned from your sent mail — Tab accepts; save your own phrases with shortcuts (e.g. `att` + Tab).
- **Editor:** 35+ `/` commands, smart recipients, drag-and-drop attachments, tables and charts, polls, meeting invites, audio/video recording, YouTube, icons and emojis, undo send, scheduling.
- **Email marketing:** Mailchimp/Brevo-style block builder, dozens of templates, segmented campaigns with open/click tracking.
- **Tasks, calendar and contacts:** Google Tasks-style lists, Kanban and table; turn emails into tasks; ICS calendars; smart contacts and segments.
- **Web apps:** WhatsApp, Google apps, ChatGPT, Gemini, Claude, Spotify and more, docked Opera-style next to your email, collapsible and reorderable.
- **AI (optional, your own key):** Claude, OpenAI, Gemini, OpenRouter, Groq, Ollama.
- **38 themes** with automatic text contrast, Portuguese/English/Spanish, in-app updates with SHA-256 verification, encrypted backup and app lock.

Download the installer for your system from the [latest release](https://github.com/cliqueprojeto/GCP-Mail/releases/latest). Developed by **Bruno Albertini** · [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br).

## 🇪🇸 Español

**GCP-Mail** es un cliente de correo premium que reúne todas tus cuentas en una bandeja unificada, con **Neuro Mails** (un mapa en red que conecta correos, tareas y plantillas mediante sinapsis), editor con comandos `/`, IA integrada, tareas, calendario, contactos, email marketing y **web apps** integradas — nativo para Linux, Windows, macOS y Android, con tus datos en tu propio dispositivo.

- **Cuentas:** Gmail, Outlook/Microsoft 365, Yahoo, iCloud, Zoho, Proton Bridge, Hostinger, IMAP y POP3, con prueba de conexión paso a paso.
- **Bandeja:** unificada o por cuenta, modo privacidad, categorías, etiquetas, reglas, posponer, Archivados y Adjuntos, búsqueda avanzada con sugerencias.
- **Neuro Mails:** sinapsis entre correos, tareas y plantillas; grupos con contadores en vivo.
- **Escritura inteligente:** sugerencias en gris mientras escribes, aprendidas de tus correos enviados — Tab acepta; guarda tus propias frases con atajos (ej.: `att` + Tab).
- **Editor:** más de 35 comandos `/`, destinatarios inteligentes, adjuntos arrastrando, tablas y gráficos, encuestas, invitaciones, grabación de audio y video.
- **Email marketing:** constructor por bloques, decenas de plantillas y campañas segmentadas con métricas.
- **Tareas, calendario y contactos**, **web apps** acopladas al estilo Opera e **IA opcional** con tu propia clave.
- **38 temas** con contraste automático, portugués/inglés/español y actualizaciones dentro de la app.

Descarga el instalador de tu sistema en la [última versión](https://github.com/cliqueprojeto/GCP-Mail/releases/latest). Desarrollado por **Bruno Albertini** · [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br).
