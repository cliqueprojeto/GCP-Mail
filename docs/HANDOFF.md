# GCP-Mail — Handoff para continuar o desenvolvimento

Documento para outro agente/desenvolvedor assumir o projeto. Não contém senhas, chaves nem segredos: só onde ficam.
Atualizado na versão **1.2.9**.

## 1. Regras do dono do projeto (obrigatórias)

- **Autoria no Git:** todo commit sai como `Bruno Albertini | Gestão Cultural Pro` (e-mail do dono no GitHub). **Não** mencionar IA (Claude etc.) em commits, PRs, código ou notas — sem `Co-Authored-By` de IA.
- **Nunca** salvar chaves, senhas, client secret ou o keystore do Android no Git.
- **Não mexer no projeto/infra de produção do Gestão Cultural Pro** (tem clientes). O GCP-Mail usa só o projeto Google Cloud **`gcp-mail-app`**.
- Comunicação com o dono em **português**; interface sempre em PT/EN/ES.
- Toda versão: atualizar `docs/release-notes.md`, a tabela de versões do `README.md` e publicar **todos** os instaladores (Linux, Windows, macOS, Android).
- Atualizações precisam instalar **por cima**, sem perder contas/configurações.

## 2. Repositório e versões

- GitHub: `cliqueprojeto/GCP-Mail` (branch principal `main`).
- Versão atual: 1.2.9. A versão fica em 5 lugares: `package.json`, `package-lock.json` (via `npm install --package-lock-only`), `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` (entrada `gcp-mail`), `src-tauri/tauri.conf.json`, `packaging/arch/PKGBUILD` (`pkgver`).

## 3. Arquitetura

- **App:** Tauri 2 (núcleo Rust em `src-tauri/src/core/*`) + React/TypeScript/Vite (`src/`), estado com zustand, editor TipTap.
- **Sem servidor próprio para e-mail:** IMAP/SMTP/POP3 direto do aparelho; banco SQLite local; senhas no chaveiro do sistema.
- **Modo navegador** (`npm run dev`): usa o backend falso `src/lib/mock.ts` (dados em `localStorage`, chaves `gcp-mock:*`) — bom para testar a interface com Playwright.
- Pontos principais:
  - Sincronização de e-mail: `src-tauri/src/core/engine.rs` (`sync_imap_inner`), `imap.rs`. Loop em segundo plano em `src-tauri/src/lib.rs` (`start_background_sync`): caixa de entrada a cada 45 s, completa no intervalo das Configurações (mín. 2 min).
  - Gmail: arquivados via `X-GM-RAW`, **adiados do Gmail** espelhados (`in:snoozed`, valor sentinela `9999-12-31T23:59:59+00:00` em `snoozed_until`). Adiados do app voltam ao topo (`resurfaced_at`/`bump_ts`).
  - OAuth Google/Microsoft: `oauth.rs` + `oauth_config.rs` (client ID/secret entram na compilação por `option_env!`, vindos dos Secrets do GitHub). Escopo do Gmail (`https://mail.google.com/`) só para contas Gmail adicionadas por "Entrar com Google".
  - Backup no Google Drive: `src/lib/driveBackup.ts`, `core/drive.rs` (escopo `drive.file`).
  - **Sincronização entre aparelhos** (adiados, marcadores, categorias): `src/lib/cloudSync.ts` + `core/cloud.rs` + servidor `tracking/src/sync.js` (rota `POST /v2/sync`). Identidade = ID token do Google (verificado no `tokeninfo`); mensagens identificadas por SHA-256("conta|Message-ID").
  - Mail marketing / rastreamento: `tracking/src/core.js` (rotas), `store-firestore.js`, `server.js`; URL em `src/lib/tracking.ts` (`COMMUNITY_TRACKING_URL`).
  - Exportar/imprimir e-mails: `src/lib/exportMail.ts` (PDF com jsPDF + html2canvas-pro, DOCX com @turbodocx/html-to-docx).
  - Assistente de IA por tela: `src/lib/assistantContext.ts`, `src/shell/AssistantPanel.tsx`.
  - Corpo do e-mail: `src/views/mail/MessageBody.tsx` (iframe isolado; e-mails largos reduzidos com `zoom` para caber, opção "Tamanho real").
  - Salvar arquivos escolhidos no diálogo do sistema: `src/lib/saveAs.ts` (no Android o diálogo devolve `content://`, gravado pelo plugin fs).
  - Atualização no Android: `src-tauri/src/updater.rs` baixa o APK (devolve `android-ready:<caminho>`), e a interface chama a ponte nativa `window.GcpAndroid.installApk` criada em `packaging/android/prepare.sh` (FileProvider `${applicationId}.gcpupdates` + permissão `REQUEST_INSTALL_PACKAGES`).
  - WebApps no Linux: `src-tauri/src/webpanel.rs` (limite de memória do WebKit, cache de documento); descarregar parados em `src/views/webapps/store.ts`.
  - Marcadores no servidor: `imap::store_labels` (Gmail: `X-GM-LABELS`; outros: palavras-chave IMAP via `keyword_for`), chamados por `Core::update_local_tag_diff` + `push_labels_server` (marcação manual), pelo laço de sincronização (regras em e-mails novos) e por `reapply_rules_mirrored`. Volta do servidor: palavras-chave em `fetch_flags_kw` e marcadores do Gmail via busca `label:` (`gmail_label_uids`).
  - Mover para pasta: `src/views/mail/MoveFolder.tsx` (usa `message_move` com o caminho da pasta). Nomes de pastas traduzidos: `src/views/mail/folderNames.ts`.
  - Regras entre aparelhos: `src/lib/cloudSync.ts` (`toPortable`/`fromPortable` trocam o id da conta pelo e-mail) e campo `rules` em `tracking/src/sync.js`.
  - Pastas ocultas na barra lateral: `settings.hiddenFolders` ("contaId:caminho"), tela em `SidebarFoldersSection` (`Organize.tsx`).
  - Contas (ordem, detalhes, erros traduzidos): `src/shell/AccountInfo.tsx`, `src/views/settings/sections/Accounts.tsx`.

## 4. Google Cloud (`gcp-mail-app`)

- Conta de faturamento vinculada: "Gestão_Cultural_Pro" (só a este projeto).
- **Cloud Run** `gcp-mail-tracking`, região `us-central1`: https://gcp-mail-tracking-230618927284.us-central1.run.app — rastreamento de campanhas + `/v2/sync`.
- **Firestore** (nativo, us-central1): coleções `workspaces`, `campaigns`, `events`, `meta` (rastreamento) e `syncUsers/{hash}/items` (sincronização entre aparelhos).
- Publicar o servidor (dentro de `tracking/`):
  `gcloud run deploy gcp-mail-tracking --source . --region us-central1 --project gcp-mail-app --allow-unauthenticated --max-instances 3 --memory 256Mi --set-env-vars NODE_ENV=production`
  (em ambientes onde a variável `CLOUDSDK_AUTH_ACCESS_TOKEN` existir, desfazer com `unset` antes do gcloud).
- **OAuth (Google Auth Platform):** app "Gestão Cultural Pro Mail", domínio verificado `gestaoculturalpro.com.br`. Client ID público: `230618927284-9m8p2jtutsup99mrt6g573umrelv4ak9.apps.googleusercontent.com` (o secret fica só nos Secrets do GitHub).
  - Pendências do dono: adicionar o escopo `https://mail.google.com/` em "Acesso a dados" e gravar o **vídeo de verificação** pedido pelo Google.
  - Política de privacidade: `docs/privacidade.md` e `docs/site/gcp-mail/privacidade/index.html` — a cópia publicada no domínio precisa acompanhar as mudanças (o Google confere).

## 5. Publicar uma versão

1. Atualizar a versão nos arquivos da seção 2, escrever `docs/release-notes.md` (seção `## X.Y.Z — título`) e o README.
2. Commit (autoria da seção 1) e push para `main`.
3. Disparar o workflow (push de tags pode ser bloqueado em alguns ambientes):
   `gh api -X POST repos/cliqueprojeto/GCP-Mail/actions/workflows/release.yml/dispatches -f ref=main -f 'inputs[tag]=vX.Y.Z'`
   - Só Android numa release existente: acrescentar `-F 'inputs[only_android]=true'`.
   - Só macOS numa release existente: `-F 'inputs[only_macos]=true'`.
4. O `release.yml` gera: `.deb`, `.rpm`, `.AppImage` (Ubuntu), `.exe`/`.msi` (Windows), `.dmg` universal Intel + Apple Silicon (macOS, sem assinatura Apple), `.pkg.tar.zst` (Arch/BigLinux) e `.apk` (Android). As notas da release saem de `docs/release-notes.md`.
5. Acompanhar: `gh api repos/cliqueprojeto/GCP-Mail/actions/runs?per_page=1`.

### Secrets do GitHub (nomes; valores só com o dono)
`GCP_MAIL_GOOGLE_CLIENT_ID`, `GCP_MAIL_GOOGLE_CLIENT_SECRET`, `GCP_MAIL_MICROSOFT_CLIENT_ID`, `ANDROID_KEYSTORE_B64`, `ANDROID_KEY_PASSWORD`.

### Android
- Assinatura fixa desde a 1.2.1 (alias `gcpmail`, JKS) — por isso atualiza por cima. O arquivo `.jks` está **com o dono**, nunca no Git; perder a chave obriga todos a desinstalar.
- Projeto Android gerado na CI (`npx tauri android init`) e ajustado por `packaging/android/prepare.sh` (ícones, barras do sistema/entalhe, faixa do gesto "avançar", ícones de notificação `ic_stat_gcpmail`/`ic_large_gcpmail`) e `build.sh`.
- No Android não há painel/janela de WebApps: eles abrem no navegador do aparelho.

## 6. Testes

- Rust: `cd src-tauri && cargo test` (inclui um fluxo IMAP/SMTP completo com servidor falso).
- Front: `npx vitest run` e `npx tsc --noEmit -p .`.
- Interface: `npx vite --port 5179` + Playwright (veja `tests/shot.cjs`). O Chromium já vem instalado em ambientes Claude Code na nuvem.

## 7. Ideias e pendências

- Assinar o app no macOS (conta Apple Developer) e no Windows (certificado de código) para tirar os avisos de primeira abertura.
- iOS (exige conta Apple Developer / TestFlight).
- Sincronização entre aparelhos: só envia mudanças a partir da ativação; um "enviar tudo agora" poderia ajudar quem já tem muitos adiados/marcadores.
- Adiar no GCP-Mail não aparece no Gmail web (o Gmail não permite adiar por IMAP).
- Testar em aparelhos reais: notificações do Android, puxar para atualizar, cartão de conta ao segurar o dedo, `.dmg` no Mac.
