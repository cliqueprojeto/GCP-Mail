//! IDs dos aplicativos OAuth do GCP-Mail. O desenvolvedor registra UM cliente por provedor
//! (veja docs/oauth-setup.md). Os valores NÃO ficam no repositório: entram na compilação pelas
//! variáveis de ambiente abaixo (no GitHub: Settings → Secrets and variables → Actions).
//! Vazios = login embutido desativado; o usuário ainda pode usar o próprio aplicativo (Configurações).

const fn or_empty(v: Option<&'static str>) -> &'static str {
    match v {
        Some(s) => s,
        None => "",
    }
}

/// Google Cloud → APIs e serviços → Credenciais → ID do cliente OAuth do tipo "App para computador".
/// Secret do GitHub: GCP_MAIL_GOOGLE_CLIENT_ID
pub const GOOGLE_CLIENT_ID: &str = or_empty(option_env!("GCP_MAIL_GOOGLE_CLIENT_ID"));
/// "Chave secreta" do mesmo cliente. Em apps instalados o Google não a considera confidencial,
/// mas fica fora do git mesmo assim. Secret do GitHub: GCP_MAIL_GOOGLE_CLIENT_SECRET
pub const GOOGLE_CLIENT_SECRET: &str = or_empty(option_env!("GCP_MAIL_GOOGLE_CLIENT_SECRET"));
/// Acesso ao Gmail por OAuth (escopo https://mail.google.com/), como no Outlook: contas que não permitem senha de
/// app entram com "Entrar com Google". O escopo é restrito: sem a avaliação de segurança do Google, quem entra vê o
/// aviso de app não verificado (limite de 100 usuários). Pedido só ao adicionar a conta de e-mail.
pub const GOOGLE_MAIL_SCOPE: bool = true;

/// Microsoft Entra (Azure) → Registros de aplicativo → ID do aplicativo (cliente). Cliente público, sem segredo.
/// Secret do GitHub: GCP_MAIL_MICROSOFT_CLIENT_ID
pub const MICROSOFT_CLIENT_ID: &str = or_empty(option_env!("GCP_MAIL_MICROSOFT_CLIENT_ID"));
