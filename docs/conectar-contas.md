# Como conectar sua conta no GCP-Mail

Abra **Adicionar conta** (ou a etapa **Contas** do assistente inicial), escolha o provedor e preencha nome, e-mail e senha. Os servidores já vêm configurados. O teste mostra cada etapa e, se algo falhar, explica o motivo.

## Gmail
O Google não aceita a senha normal da conta em aplicativos de e-mail. Use uma **senha de app**:
1. Ative a [verificação em duas etapas](https://myaccount.google.com/signinoptions/twosv).
2. Abra [Senhas de app](https://myaccount.google.com/apppasswords), crie uma chamada `GCP-Mail` e copie as 16 letras.
3. Cole no campo **Senha de app** do GCP-Mail (os espaços são ignorados).

Servidores: IMAP `imap.gmail.com:993` (SSL/TLS) · SMTP `smtp.gmail.com:465` (SSL/TLS). O IMAP já vem ativo em todas as contas Gmail. Contas Google Workspace dependem de o administrador permitir senhas de app.

## Yahoo Mail
Em [Segurança da conta](https://login.yahoo.com/account/security), clique em **Gerar senha de app** e use-a no GCP-Mail. Servidores: `imap.mail.yahoo.com:993` · `smtp.mail.yahoo.com:465`.

## iCloud
Em [account.apple.com](https://account.apple.com) → **Entrar e segurança** → **Senhas de app**, gere uma senha. Use o endereço `@icloud.com`. Servidores: `imap.mail.me.com:993` · `smtp.mail.me.com:587` (STARTTLS).

## Outlook, Hotmail e Microsoft 365
A Microsoft desativou o acesso IMAP/SMTP por senha e exige login OAuth. O núcleo do GCP-Mail já suporta XOAUTH2, mas o login pelo navegador ainda não está disponível nesta versão. Enquanto isso:
- encaminhe o Outlook para outra conta conectada no GCP-Mail; ou
- em contas corporativas com **SMTP AUTH** liberado pelo administrador, use **Tentar com senha mesmo assim**.

## Provedores brasileiros e hospedagens
UOL, BOL, Terra, Locaweb, Hostinger e KingHost usam a senha da própria caixa. Para domínios próprios, digite o e-mail para detectar os servidores ou escolha **IMAP** / **POP3** e informe os dados do seu provedor.

## IMAP ou POP3?
- **IMAP** sincroniza pastas, lidos e favoritos entre todos os seus dispositivos. Recomendado.
- **POP3** baixa a caixa de entrada; o GCP-Mail **nunca apaga** mensagens do servidor.

## Erros comuns
| Mensagem | O que fazer |
| --- | --- |
| Exige senha de app | Gere a senha de app do provedor (passos acima). |
| Usuário ou senha incorretos | Confira o e-mail completo e a senha; em domínios próprios, o usuário costuma ser o e-mail completo. |
| Falha na conexão segura | Use 993 (SSL/TLS) para IMAP, 995 para POP3 e 465 (SSL/TLS) ou 587 (STARTTLS) para SMTP. |
| O servidor não respondeu | Verifique internet, firewall, antivírus ou VPN; algumas redes bloqueiam as portas de e-mail. |
| Servidor não encontrado | Confira o endereço do servidor em **Configurações do servidor**. |

O GCP-Mail lê o servidor sem alterar nada (usa `BODY.PEEK`); mensagens só são movidas, marcadas ou apagadas quando você pede.
