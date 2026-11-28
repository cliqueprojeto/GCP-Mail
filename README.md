# GCP-Mail

Cliente de e-mail nativo da Gestão Cultural Pro para organizar contas, conversar e ligar mensagens pelo contexto. A versão 0.1 prioriza Omarchy e distribuições compatíveis com Arch Linux x86_64.

![Caixa de entrada do GCP-Mail no tema Gestão Cultural Pro](docs/screenshots/caixa.webp)

## Instalar no Omarchy

1. Baixe o arquivo `gcp-mail-0.1.0-1-x86_64.pkg.tar.zst` na prévia do projeto. [Versões e downloads](https://github.com/cliqueprojeto/CGP-Mail/releases).
2. Dê dois cliques no arquivo no gerenciador de arquivos quando a associação com o instalador local de pacotes Arch estiver ativa. Confirme a instalação na janela do sistema.
3. Abra **GCP-Mail** no menu de aplicativos. O assistente inicial oferece aparência, idioma, agrupamento, caixas e conexão de contas. A demonstração usa dados fictícios e está disponível sem credenciais.

Em instalações sem associação de arquivo, use `sudo pacman -U ./gcp-mail-0.1.0-1-x86_64.pkg.tar.zst`.

## O que você pode usar

- **Contas e espaços.** Conecte várias contas por sessão. Alterne entre a caixa unificada, um provedor, uma conta e espaços nomeados com as contas de cada projeto. O editor exibe a conta remetente.
- **Organização.** Agrupe por conversa ou veja mensagens individuais. Use busca, categorias, favoritos, arquivo local, adiamento e tags. Para buscar por uma tag, use `tag:nome`.
- **Neuro Mails.** Salve mensagens como nós, crie sinapses pelo painel da rede ou com Shift + arrastar, selecione uma mensagem e abra-a com duplo clique. O leitor também abre as mensagens ligadas.
- **Editor.** Digite `/` no início de uma linha para inserir títulos, listas, checklist, citação, divisor, link, código, assinatura e modelos. A prévia usa o mesmo HTML enviado com uma alternativa em texto simples.
- **IA configurável.** Use um serviço compatível com Chat Completions por HTTPS ou em localhost. Teste a conexão, salve o histórico local da conversa e extraia tarefas ou sugira tags a partir de um e-mail. Selecione um trecho no editor e use **Ajustar seleção com IA** para revisar antes de aplicar.
- **Envios programados.** Agende uma mensagem para endereços avulsos ou um segmento. O app precisa estar aberto e a conta conectada. A fila acompanha a resposta SMTP por destinatário e registra resultados incertos para revisão manual.
- **Aparência.** Tema Gestão Cultural Pro com violeta e Inter quando disponível, além de Sistema, Claro, Escuro e Retrô. Português, inglês e espanhol.

![Rede interativa Neuro Mails com uma mensagem selecionada](docs/screenshots/neuro-mails.webp)

## Conexão e dados

A prévia carrega até 30 mensagens recentes de cada conta conectada. A leitura IMAP usa `EXAMINE` e `BODY.PEEK`. A leitura POP3 mantém as mensagens no servidor. Favoritos, arquivo, tags, adiamento e sinapses são locais. A senha da conta e a chave de IA ficam na sessão. Rascunhos, espaços, histórico de IA, fila de envios e cópias das mensagens salvas no Neuro Mails ficam no armazenamento local da aplicação.

Use os perfis Gmail e Yahoo com uma senha de app, quando o provedor permitir. O perfil manual aceita IMAP ou POP3 com TLS e SMTP com TLS implícito ou STARTTLS. A tela de Microsoft Outlook informa a dependência de OAuth, que será entregue em versão posterior. As integrações foram exercitadas com serviços de teste locais. [Google](https://support.google.com/mail/answer/185833) · [Microsoft](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth).

## Continuar o desenvolvimento

```sh
git clone https://github.com/cliqueprojeto/CGP-Mail.git
cd CGP-Mail
./bin/build
./build/gcp-mail
./bin/test
./bin/package
```

A compilação usa C++17, Qt 6.10 ou posterior e qmake6. Os testes locais também usam Python 3 e OpenSSL. O pacote Arch sai em `build/package/`. [Notas da versão](docs/release-notes.md) · [Referências e próximos marcos](docs/roadmap.md) · [Licença](LICENSE).

| Tecla | Ação |
| --- | --- |
| Ctrl+N | Nova mensagem |
| Ctrl+K | Buscar |
| Ctrl+R | Atualizar as contas em exibição |
| Ctrl+Shift+I | Ajustar a seleção com IA |
| / | Inserir modelo ou elemento do editor |
| F1 | Abrir atalhos |

Desenvolvido por Bruno Albertini. [Gestão Cultural Pro](https://gestaoculturalpro.com.br/).
