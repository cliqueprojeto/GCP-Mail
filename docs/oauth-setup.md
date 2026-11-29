# Login com Google e Microsoft — configuração do desenvolvedor

> **Sem recompilar:** qualquer pessoa pode criar o próprio cliente OAuth e colar o ID em **Configurações → Google e Microsoft → Usar meu próprio aplicativo**. O app guarda o ID só naquele computador e mostra o passo a passo com links diretos.

Os usuários do GCP-Mail só clicam em **Entrar com Google** ou **Entrar com Microsoft**. Para isso funcionar, você (desenvolvedor) registra **uma vez** um aplicativo em cada empresa e cola os códigos em um único arquivo: `src-tauri/src/core/oauth_config.rs`. Tudo é gratuito.

O que cada login libera:

| Conta | Agenda | Tarefas | Contatos | E-mail |
| --- | --- | --- | --- | --- |
| Google | Google Agenda (2 sentidos, com lembretes) | Google Tarefas | Google Contatos | Continua com **senha de app** (veja o motivo no fim) |
| Microsoft (Outlook, Hotmail, Microsoft 365) | Outlook Calendar | Microsoft To Do | Contatos do Outlook | **Sim** — resolve o Outlook/Hotmail que hoje não conecta |

---

## Parte 1 — Google (cerca de 20 minutos)

### 1. Criar o projeto
1. Acesse https://console.cloud.google.com e entre com a conta Google da Gestão Cultural Pro.
2. No topo, clique no seletor de projetos → **Novo projeto** → nome `GCP-Mail` → **Criar**.

### 2. Ativar as APIs
Em **APIs e serviços → Biblioteca**, procure e clique em **Ativar** em cada uma:
- **Google Calendar API**
- **Google Tasks API**
- **People API** (contatos)

### 3. Tela de consentimento (o que o usuário vê ao entrar)
1. **APIs e serviços → Tela de consentimento OAuth** (em versões novas: **Google Auth Platform → Branding**).
2. Tipo de usuário: **Externo**.
3. Preencha:
   - Nome do app: `GCP-Mail`
   - E-mail de suporte: o seu
   - Logotipo: `src-tauri/icons/icon.png` (120×120 px ou maior)
   - Página inicial: `https://gestaoculturalpro.com.br`
   - **Política de privacidade**: publique o texto de `docs/privacidade.md` numa página do seu site (ex.: `https://gestaoculturalpro.com.br/gcp-mail/privacidade`) e cole o endereço aqui. O Google exige essa página.
   - Domínios autorizados: `gestaoculturalpro.com.br`
4. Em **Escopos** (Data access), adicione:
   - `.../auth/calendar`
   - `.../auth/tasks`
   - `.../auth/contacts`
   - `openid`, `email`, `profile`

### 4. Criar o cliente OAuth
1. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**.
2. Tipo de aplicativo: **App para computador** (Desktop app). Nome: `GCP-Mail Desktop`.
3. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`) e a **Chave secreta do cliente**.

> Em aplicativos instalados, o Google trata essa chave como **não confidencial** — ela pode ficar no código aberto. A segurança vem do PKCE e do login no navegador.

### 5. Teste e publicação
- Enquanto o app estiver **Em teste**, só os e-mails cadastrados em **Usuários de teste** (até 100) conseguem entrar. Adicione o seu e de quem for testar.
- Para liberar para todos: **Publicar app**. Como Agenda, Tarefas e Contatos são escopos **sensíveis**, o Google pede uma **verificação gratuita**: você informa a página de privacidade, explica o uso dos dados e grava um vídeo curto (YouTube não listado) mostrando o login e a sincronização no app. Costuma levar de alguns dias a algumas semanas.
- Até a verificação sair, usuários comuns veem o aviso "O Google não verificou este app" e podem continuar em **Avançado → Acessar GCP-Mail**.

### Por que o e-mail do Gmail continua com senha de app
O acesso completo ao Gmail (`https://mail.google.com/`) é um escopo **restrito**: para publicá-lo, o Google exige uma avaliação de segurança anual feita por empresa credenciada, que é **paga** (centenas a milhares de dólares). Por isso o GCP-Mail mantém o Gmail com senha de app, que é gratuita e funciona bem. Se um dia quiser ativar, mude `GOOGLE_MAIL_SCOPE` para `true` e adicione o escopo na tela de consentimento.

---

## Parte 2 — Microsoft (cerca de 10 minutos)

1. Acesse https://entra.microsoft.com (ou https://portal.azure.com) com uma conta Microsoft. Uma conta pessoal gratuita serve.
2. **Identidade → Aplicativos → Registros de aplicativo → Novo registro**.
3. Preencha:
   - Nome: `GCP-Mail`
   - Tipos de conta: **Contas em qualquer diretório organizacional e contas Microsoft pessoais** (pessoal + trabalho).
   - URI de redirecionamento: plataforma **Cliente público/nativo (móvel e desktop)** → `http://localhost`
4. Clique em **Registrar** e copie o **ID do aplicativo (cliente)**.
5. Em **Autenticação**:
   - confirme que `http://localhost` está na lista;
   - em **Configurações avançadas**, ative **Permitir fluxos de cliente público** → **Salvar**.
6. Em **Permissões de API → Adicionar uma permissão**:
   - **Microsoft Graph → Permissões delegadas**: `offline_access`, `openid`, `email`, `profile`, `User.Read`, `Calendars.ReadWrite`, `Tasks.ReadWrite`, `Contacts.ReadWrite`.
   - **APIs que minha organização usa** → procure **Office 365 Exchange Online** → **Permissões delegadas**: `IMAP.AccessAsUser.All` e `SMTP.Send`.
   - Não é preciso "consentimento do administrador": cada usuário aprova no próprio login.
7. Não crie segredo (client secret): o GCP-Mail é um cliente público e usa PKCE.

> Contas corporativas (Microsoft 365): o administrador da empresa pode ter bloqueado apps de terceiros ou o SMTP AUTH. Nesse caso, o login mostra um aviso da própria Microsoft pedindo aprovação do administrador.

---

## Parte 3 — Colar os códigos e gerar o app

1. Abra `src-tauri/src/core/oauth_config.rs` e preencha:

```rust
pub const GOOGLE_CLIENT_ID: &str = "1234567890-abc...apps.googleusercontent.com";
pub const GOOGLE_CLIENT_SECRET: &str = "GOCSPX-...";
pub const GOOGLE_MAIL_SCOPE: bool = false;
pub const MICROSOFT_CLIENT_ID: &str = "00000000-0000-0000-0000-000000000000";
```

2. Gere o app como de costume (`npm run tauri build`) ou faça commit e crie a tag de versão para o GitHub Actions publicar os instaladores.
3. Teste: **Configurações → Conexões** → **Entrar com Google** / **Entrar com Microsoft**. Para o Outlook: **Adicionar conta → Outlook/Hotmail → Entrar com Microsoft**.

## Como funciona (resumo técnico)
- Login pelo navegador do sistema com **PKCE** e retorno para `http://127.0.0.1:<porta aleatória>`. Nenhuma senha passa pelo app.
- O **refresh token** fica no cofre do sistema (chaveiro) e os access tokens são renovados automaticamente.
- As chamadas às APIs saem do núcleo nativo e só para os endereços oficiais (`googleapis.com`, `graph.microsoft.com`). O token nunca chega à interface.
- Sincronização ao abrir o app e a cada 10 minutos; alterações feitas no GCP-Mail (eventos, lembretes, tarefas e contatos) são enviadas em seguida.
- Desconectar em **Configurações → Conexões** apaga o token deste computador. O usuário também pode revogar o acesso em https://myaccount.google.com/permissions ou https://account.live.com/consent/Manage.
