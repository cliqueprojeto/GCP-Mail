<p align="center"><img src="public/icon.svg" width="112" alt="GCP-Mail"></p>

<h1 align="center">GCP-Mail</h1>

<p align="center"><strong>Cliente de e-mail premium da Gestão Cultural Pro</strong><br>
Várias contas numa caixa unificada, Neuro Mails para ligar conversas, tarefas e modelos, editor com “/”, IA embarcada, calendário, contatos, mail marketing e WebApps integrados.<br>
Linux · Windows · Android — Português, English, Español</p>

<p align="center">
  <a href="https://github.com/cliqueprojeto/CGP-Mail/releases/latest"><strong>Baixar a última versão</strong></a> ·
  <a href="docs/release-notes.md">Notas de versão</a> ·
  <a href="docs/conectar-contas.md">Como conectar sua conta</a> ·
  <a href="#apoie-o-projeto">Apoie o projeto</a>
</p>

![Caixa de entrada do GCP-Mail](docs/screenshots/caixa.png)

> As imagens usam o modo de demonstração, com pessoas, endereços e projetos fictícios.

## Instalar com dois cliques

| Sistema | Arquivo na [release](https://github.com/cliqueprojeto/CGP-Mail/releases/latest) | Como instalar |
| --- | --- | --- |
| Arch Linux, Manjaro, BigLinux, Omarchy | `gcp-mail-x.y.z-1-x86_64.pkg.tar.zst` | Dois cliques no arquivo (instalador de pacotes) ou `sudo pacman -U gcp-mail-*.pkg.tar.zst` |
| Ubuntu, Debian, Mint, Pop!_OS | `GCP-Mail_x.y.z_amd64.deb` | Dois cliques no arquivo ou `sudo apt install ./GCP-Mail_*.deb` |
| Fedora, openSUSE | `GCP-Mail-x.y.z-1.x86_64.rpm` | Dois cliques no arquivo ou `sudo dnf install ./GCP-Mail-*.rpm` |
| Qualquer Linux | `GCP-Mail_x.y.z_amd64.AppImage` | Torne executável e abra |
| Windows 10/11 | `GCP-Mail_x.y.z_x64-setup.exe` ou `.msi` | Dois cliques no instalador |
| Android | `GCP-Mail_x.y.z_android.apk` | Abra o arquivo no celular e permita a instalação |

### Atualizar direto no app

Quem já tem o GCP-Mail instalado não precisa baixar nada à mão: quando sai uma versão nova, aparece o aviso no topo. Em **Atualizar agora**, o app baixa o instalador certo para a sua instalação (pacote Arch, `.deb`, `.rpm`, AppImage ou instalador do Windows), confere a assinatura SHA-256 publicada pelo GitHub, instala — o sistema pede a senha de administrador numa janela própria — e reinicia já na versão nova. A frequência da verificação (ao abrir, semanal, mensal ou nunca) fica em **Configurações → Atualizações**.

## O que você encontra

### Contas e caixa de entrada

**Contas prontas com ícones.** Gmail, Outlook/Hotmail, Microsoft 365, Yahoo, iCloud, Zoho, Proton Bridge, UOL, BOL, Terra, Locaweb, Hostinger, KingHost, GMX, AOL, Yandex, Fastmail, IMAP ou POP3 próprio. Digite o e-mail e o GCP-Mail detecta os servidores; o teste mostra cada etapa (servidor, TLS, login, pastas, envio) e explica o que fazer quando algo falha.

![Conectar uma conta](docs/screenshots/conta.png)

**Organizada do seu jeito.** Caixa unificada ou por conta (troca rápida com Alt+1…9 e modo privacidade que oculta os endereços), espaços por projeto, categorias coloridas no estilo Gmail, regras e filtros, marcadores com cor e ícone, pastas do servidor com cores próprias, favoritos, **Arquivados** (inclusive os do Gmail), caixa **Anexos** com filtros por tipo de arquivo, adiamento com data e hora, conversas agrupadas, marcar tudo como lido e ordenação.

**Pesquisa avançada.** Painel no estilo Gmail com remetente e destinatário sugeridos enquanto você digita, assunto, palavras a incluir e excluir, período, tamanho, pasta, anexos, não lidos e favoritos — além dos operadores `from:`, `to:`, `subject:`, `tag:`, `has:attachment`, `is:unread`.

![Pesquisa avançada](docs/screenshots/busca.png)

### Neuro Mails

Um ambiente em rede para os seus e-mails, **tarefas e modelos**: busque, selecione um ou vários e crie sinapses. Cada nó mostra remetente, endereço, assunto, data e conta; grupos por conversa, remetente, domínio ou marcador exibem contadores que se atualizam sozinhos. Visualização rápida, painéis redimensionáveis e exportação em imagem.

![Neuro Mails](docs/screenshots/neuro.png)

### Editor com “/”

Títulos, listas, checklist, destaques, tabelas completas (mesclar células, cores e gráficos), imagens com tamanhos prontos, botões, colunas, enquetes que o destinatário responde com um clique, convites de reunião com ícones de videochamada, vídeos do YouTube, gravação de áudio e vídeo, ícones e emojis com tons de pele, variáveis, modelos e IA. Arraste arquivos do computador para anexar ou incorporar, destinatários sugeridos pelo histórico (com sugestões fixadas por você), assinatura por conta, fonte padrão, desfazer envio, agendamento e prévia no celular.

![Editor com comandos “/”](docs/screenshots/editor.png)

### Mail marketing e modelos

Construtor por blocos no estilo Mailchimp/Brevo — blocos, layouts e estilos, zoom do canvas, prévia por dispositivo — e uma galeria com dezenas de modelos para produção cultural, editais, convites, pesquisas, vendas e relacionamento. Campanhas por segmento com personalização, descadastro, envio com ritmo controlado, agendamento e relatório de aberturas e cliques.

![Galeria de modelos](docs/screenshots/templates.png)

![Construtor de e-mails](docs/screenshots/construtor.png)

![Nova campanha](docs/screenshots/campanhas.png)

### Tarefas, calendário e contatos

**Tarefas no estilo Google Tarefas.** Listas, Kanban (a fazer, fazendo, concluído) e tabela; data e hora, lembretes, repetição, subtarefas, estrela e transformar e-mails em tarefas. Escolha qual visualização abre por padrão.

![Tarefas em Kanban](docs/screenshots/tarefas.png)

**Calendário.** Mês, semana, dia e agenda; lembretes por notificação e por e-mail; convites `.ics` com layout personalizado; calendários do Google/Outlook/iCloud por endereço ICS.

![Calendário](docs/screenshots/calendario.png)

**Contatos inteligentes.** Coletados dos e-mails, salvos e editados direto da mensagem recebida, segmentos, sincronização com as contas e importação/exportação CSV e vCard.

![Contatos](docs/screenshots/contatos.png)

### WebApps integrados

WhatsApp, Google Agenda, Keep, Drive, Tradutor, ChatGPT, Gemini, Claude, Spotify, YouTube, Netflix, Instagram, Discord e muitos outros, com os ícones originais, numa barra lateral no estilo Opera. O WebApp abre encaixado ao lado da barra, sem cobrir os ícones nem o e-mail: clique no ícone para expandir ou recolher, arraste a borda com encaixe em tamanhos prontos e feche quando quiser liberar memória. Os recolhidos continuam logados em segundo plano. **Arraste os ícones fixados para mudar a ordem.**

![WebApps](docs/screenshots/webapps.png)

### IA, temas e segurança

**IA com a sua chave.** Claude, OpenAI, Gemini, OpenRouter, Groq ou Ollama local. Resumo, tarefas, marcadores, classificação, respostas, tradução e um assistente que também age no app.

**Do seu jeito.** 38 temas — Gestão Cultural Pro, premium claros e escuros, paletas de editores no estilo Omarchy (Tokyo Night, Catppuccin, Gruvbox, Nord, Dracula…), retrôs (Fósforo CRT, Âmbar 1984, Synthwave, Clássico 95) — além de tema personalizado e acompanhamento do tema do sistema. O contraste do texto é calculado automaticamente em todos eles.

![Temas](docs/screenshots/temas.png)

**Seguro e seu.** Senhas no chaveiro do sistema, senha para abrir o app (digital no Android), backup criptografado para restaurar após formatar, imagens externas bloqueadas por padrão e leitura do servidor sem alterações até você agir.

## Desenvolvimento

Requisitos: Node 22, Rust estável e as dependências do Tauri 2 para o seu sistema ([guia](https://v2.tauri.app/start/prerequisites/)).

```sh
git clone https://github.com/cliqueprojeto/CGP-Mail.git
cd CGP-Mail
npm install
npm run tauri dev        # app nativo com recarga automática
npm run dev              # só a interface no navegador, com dados de demonstração
npm test                 # testes da interface (temas, contraste, ICS, blocos…)
cd src-tauri && cargo test   # núcleo IMAP/SMTP/POP3 contra servidor TLS local
npm run tauri build      # instaladores do seu sistema
```

Estrutura: `src/` interface (React + TypeScript), `src-tauri/` núcleo nativo (Rust: IMAP, POP3, SMTP, SQLite, cofre de senhas, IA, backup, atualizador), `tracking/` endpoint opcional de métricas de campanhas, `packaging/arch/` pacote Arch. As capturas desta página são geradas por `tests/docs-shots.cjs` a partir do modo de demonstração. Releases são publicadas pelo GitHub Actions ao criar uma tag `vX.Y.Z`.

## Apoie o projeto

O GCP-Mail é gratuito e sem anúncios. Se ele ajuda no seu dia a dia, considere apoiar o desenvolvimento — também pelo menu **Apoie o projeto** dentro do app.

- **PIX (Brasil):** abra o app em **Apoie o projeto** para ler o QR Code ou copiar o código.
- **Stripe (internacional):** [donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00](https://donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00)

## Licença

Copyright © 2026 Bruno Albertini | Gestão Cultural Pro. Todos os direitos reservados. Veja [LICENSE](LICENSE).

---

Desenvolvido por **Bruno Albertini** | [Gestão Cultural Pro](https://gestaoculturalpro.com.br)
