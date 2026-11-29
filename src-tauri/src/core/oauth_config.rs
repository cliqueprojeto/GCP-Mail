//! IDs dos aplicativos OAuth do GCP-Mail. O desenvolvedor registra UM cliente por provedor
//! (veja docs/oauth-setup.md) e cola os valores aqui. Vazios = login desativado ("oauth-not-configured").

/// Google Cloud → APIs e serviços → Credenciais → ID do cliente OAuth do tipo "App para computador".
pub const GOOGLE_CLIENT_ID: &str = "";
/// "Chave secreta" do mesmo cliente. Em apps instalados o Google não a considera confidencial.
pub const GOOGLE_CLIENT_SECRET: &str = "";
/// Liga o acesso ao Gmail por OAuth (escopo restrito https://mail.google.com/, exige avaliação de segurança paga
/// do Google para publicação). Mantido desligado: o e-mail do Gmail continua com senha de app.
pub const GOOGLE_MAIL_SCOPE: bool = false;

/// Microsoft Entra (Azure) → Registros de aplicativo → ID do aplicativo (cliente). Cliente público, sem segredo.
pub const MICROSOFT_CLIENT_ID: &str = "";
