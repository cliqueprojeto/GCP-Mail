<p align="center"><img src="public/icon.svg" width="112" alt="GCP-Mail"></p>

<h1 align="center">GCP-Mail</h1>

<p align="center"><strong>Cliente de e-mail premium da Gestão Cultural Pro</strong><br>
Várias contas em uma caixa unificada, Neuro Mails para ligar conversas, editor com “/”, IA embarcada, calendário, contatos e mail marketing.<br>
Linux · Windows · Android — Português, English, Español</p>

<p align="center">
  <a href="https://github.com/cliqueprojeto/CGP-Mail/releases/latest">Baixar a última versão</a> ·
  <a href="docs/release-notes.md">Notas de versão</a> ·
  <a href="docs/conectar-contas.md">Como conectar sua conta</a> ·
  <a href="#apoie-o-projeto">Apoie o projeto</a>
</p>

![Caixa de entrada do GCP-Mail](docs/screenshots/caixa.png)

## Instalar com dois cliques

| Sistema | Arquivo na [release](https://github.com/cliqueprojeto/CGP-Mail/releases/latest) | Como instalar |
| --- | --- | --- |
| Arch Linux, Manjaro, BigLinux, Omarchy | `gcp-mail-x.y.z-1-x86_64.pkg.tar.zst` | Dois cliques no arquivo (instalador de pacotes) ou `sudo pacman -U gcp-mail-*.pkg.tar.zst` |
| Ubuntu, Debian, Mint, Pop!_OS | `GCP-Mail_x.y.z_amd64.deb` | Dois cliques no arquivo ou `sudo apt install ./GCP-Mail_*.deb` |
| Fedora, openSUSE | `GCP-Mail-x.y.z-1.x86_64.rpm` | Dois cliques no arquivo ou `sudo dnf install ./GCP-Mail-*.rpm` |
| Qualquer Linux | `GCP-Mail_x.y.z_amd64.AppImage` | Torne executável e abra |
| Windows 10/11 | `GCP-Mail_x.y.z_x64-setup.exe` ou `.msi` | Dois cliques no instalador |
| Android | `GCP-Mail_x.y.z_android.apk` | Abra o arquivo no celular e permita a instalação |

Nenhum instalador extra é necessário. O app verifica novas versões no GitHub (ao abrir, semanalmente, mensalmente ou nunca — você escolhe em **Configurações → Atualizações**).

## O que você encontra

**Contas prontas com ícones.** Gmail, Outlook/Hotmail, Microsoft 365, Yahoo, iCloud, Zoho, Proton Bridge, UOL, BOL, Terra, Locaweb, Hostinger, KingHost, GMX, AOL, Yandex, Fastmail, IMAP ou POP3 próprio. Digite o e-mail e o GCP-Mail detecta os servidores. O teste mostra cada etapa (servidor, TLS, login, pastas, envio) e explica o que fazer quando algo falha.

**Caixa de entrada organizada.** Caixa unificada, espaços por projeto, categorias configuráveis no estilo Gmail, regras e filtros, marcadores com cor e ícone, favoritos, adiamento com data e hora, conversas agrupadas, busca com operadores (`from:`, `subject:`, `tag:`, `has:attachment`, `is:unread`) e atalhos de teclado.

**Neuro Mails.** Um ambiente em rede para os seus e-mails: busque, selecione um ou vários e crie sinapses. Cada nó mostra remetente, endereço, assunto, data e conta. Grupos por conversa, remetente, domínio ou marcador exibem contadores que se atualizam sozinhos.

![Neuro Mails](docs/screenshots/neuro.png)

![Editor com comandos “/”](docs/screenshots/editor.png)

**Editor com “/”.** Títulos, listas, checklist, destaques, tabelas, imagens, botões, colunas, enquetes, reuniões, variáveis, modelos e IA. Selecione um trecho para reescrever, traduzir ou mudar o tom. Assinatura por conta com logo, desfazer envio, agendamento e prévia no celular.

**Mail marketing embutido.** Construtor de templates por blocos no estilo Mailchimp/Brevo, galeria de modelos para produção cultural, campanhas por segmento com personalização, descadastro, envio com ritmo controlado e relatório.

![Construtor de templates](docs/screenshots/templates.png)

**IA com a sua chave.** Claude, OpenAI, Gemini, OpenRouter, Groq ou Ollama local. Resumo, tarefas, marcadores, classificação, respostas, tradução e um assistente que também age no app.

**Calendário e contatos.** Mês, semana, dia e agenda; lembretes por notificação e por e-mail; convites `.ics`; calendários do Google/Outlook/iCloud por endereço ICS. Contatos coletados dos e-mails, importação/exportação CSV e vCard e segmentos.

**Do seu jeito.** 38 temas — Gestão Cultural Pro, premium claros e escuros, paletas de editores no estilo Omarchy (Tokyo Night, Catppuccin, Gruvbox, Nord, Dracula…), retrôs (Fósforo CRT, Âmbar 1984, Synthwave, Clássico 95) — além de tema personalizado e acompanhamento do tema do sistema. O contraste do texto é calculado automaticamente em todos eles.

**Seguro e seu.** Senhas no chaveiro do sistema, senha para abrir o app (digital no Android), backup criptografado para restaurar após formatar, imagens externas bloqueadas por padrão e leitura do servidor sem alterações até você agir.

![Temas](docs/screenshots/temas.png)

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

Estrutura: `src/` interface (React + TypeScript), `src-tauri/` núcleo nativo (Rust: IMAP, POP3, SMTP, SQLite, cofre de senhas, IA, backup), `tracking/` endpoint opcional de métricas de campanhas, `packaging/arch/` pacote Arch. Releases são publicadas pelo GitHub Actions ao criar uma tag `vX.Y.Z`.

## Apoie o projeto

O GCP-Mail é gratuito e sem anúncios. Se ele ajuda no seu dia a dia, considere apoiar o desenvolvimento — também pelo menu **Apoie o projeto** dentro do app.

- **PIX (Brasil):** abra o app em **Apoie o projeto** para ler o QR Code ou copiar o código.
- **Stripe (internacional):** [donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00](https://donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00)

## Licença

Copyright © 2026 Bruno Albertini | Gestão Cultural Pro. Todos os direitos reservados. Veja [LICENSE](LICENSE).

---

Desenvolvido por **Bruno Albertini** | [Gestão Cultural Pro](https://gestaoculturalpro.com.br)
