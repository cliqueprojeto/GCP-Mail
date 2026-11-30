# Política de Privacidade do GCP-Mail

*Última atualização: novembro de 2026*

O GCP-Mail (Gestão Cultural Pro Mail) é um aplicativo de e-mail desenvolvido por Bruno Albertini | Gestão Cultural Pro (gestaoculturalpro.com.br). Esta política explica quais dados o aplicativo acessa e como eles são tratados.

## 1. Onde ficam os seus dados
O GCP-Mail funciona **no seu dispositivo**. E-mails, contatos, eventos, tarefas, configurações e credenciais ficam armazenados localmente, no computador ou celular onde o app está instalado. **Não mantemos servidores que recebam, guardem ou analisem o conteúdo dos seus e-mails, agenda, tarefas ou contatos.**

## 2. Contas Google e Microsoft
Quando você escolhe "Entrar com Google" ou "Entrar com Microsoft", o próprio Google ou a Microsoft pedem a sua autorização. Com ela, o GCP-Mail acessa, **somente a partir do seu dispositivo**:
- **Agenda** (Google Agenda / Outlook Calendar): ler, criar, alterar e excluir eventos e lembretes, para sincronizar com o calendário do app;
- **Tarefas** (Google Tarefas / Microsoft To Do): ler, criar, alterar e excluir tarefas;
- **Contatos** (Google Contatos / Outlook): ler, criar e alterar contatos;
- **Google Drive** (permissão `drive.file`): criar, ler e apagar **somente os arquivos de backup que o próprio GCP-Mail criou**, na pasta “GCP-Mail Backups”. O app não vê nenhum outro arquivo do seu Drive;
- **E-mail** (somente contas Microsoft, quando você adiciona a caixa de entrada): ler e enviar mensagens por IMAP/SMTP;
- seu nome e endereço de e-mail, para identificar a conta conectada.

Esses dados são usados **apenas para exibir e sincronizar as informações dentro do GCP-Mail** a pedido do usuário. Eles não são vendidos, compartilhados com terceiros, usados para publicidade, nem usados para treinar modelos de inteligência artificial.

O uso de informações recebidas das APIs do Google segue a [Política de Dados do Usuário dos Serviços de API do Google](https://developers.google.com/terms/api-services-user-data-policy), incluindo os requisitos de Uso Limitado.

## 3. Credenciais
Senhas e tokens de acesso ficam guardados no cofre do sistema operacional (chaveiro) ou, quando ele não existe, em um arquivo local criptografado. Você pode desconectar uma conta a qualquer momento em **Configurações → Conexões**. Também pode revogar o acesso em https://myaccount.google.com/permissions (Google) ou https://account.live.com/consent/Manage (Microsoft).

## 4. Recursos opcionais que usam a internet
- **Inteligência artificial:** só quando você configura uma chave própria. Nesse caso, o texto escolhido é enviado diretamente ao provedor que você escolheu (por exemplo, Anthropic, OpenAI ou Google).
- **Fotos de contatos:** o app pode consultar o Gravatar (com o e-mail transformado em código, sem o endereço em texto) e o ícone público do site da empresa do remetente. Isso pode ser desligado nas configurações.
- **Rastreamento de campanhas de mail marketing:** vem ligado e pode ser desligado em **Mail marketing → Rastreamento**. Cada destinatário recebe um código aleatório; nomes, e-mails e o texto das mensagens não saem do seu dispositivo. O servidor comunitário (Google Cloud) guarda só esses códigos e a data de aberturas, cliques e descadastros, por até 180 dias.
- **Backup no Google Drive:** só se você ativar. As cópias vão para a pasta “GCP-Mail Backups” do **seu** Drive, e o app só tem acesso aos arquivos que ele mesmo criou (permissão `drive.file`). Com senha, o arquivo é criptografado no seu dispositivo antes do envio.
- **Atualizações:** o app consulta as versões publicadas no GitHub.
- **Sincronização entre aparelhos:** com uma conta Google conectada, adiados feitos no app, marcadores e categorias ficam iguais no computador e no celular. O servidor do GCP-Mail (Google Cloud) guarda só códigos que identificam as mensagens (um hash da conta com o identificador técnico do e-mail — sem conteúdo, assunto ou remetente), as datas de adiamento e os nomes e cores dos seus marcadores e categorias, ligados a um código da sua conta Google. A identidade é confirmada pelo Google sem dar ao app acesso extra. Desligar em **Configurações → Backup** apaga esses dados na hora.

## 5. Exclusão
Ao desinstalar o app e apagar sua pasta de dados, todas as informações locais são removidas. Os dados da sincronização entre aparelhos são apagados ao desligá-la nas configurações. Os códigos de rastreamento de campanhas são apagados automaticamente após 180 dias, e os backups no Drive ficam na sua conta Google até você apagá-los.

## 6. Contato
Dúvidas: contato pelo site https://gestaoculturalpro.com.br.
