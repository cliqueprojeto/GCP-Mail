# Rastreamento gratuito do GCP-Mail

Este servidor mostra, nas campanhas de mail marketing do GCP-Mail, **quem abriu**, **quais links receberam cliques** e **quem pediu para sair da lista** (descadastro com um clique). O servidor comunitário roda no Google Cloud e, se você preferir um só seu, dá para publicá-lo na Cloudflare, no **plano gratuito**. Você não paga nada.

## Privacidade, em poucas palavras

- **Nenhum e-mail, nome ou texto das mensagens vai para o servidor.** Cada destinatário recebe um código aleatório. Só o GCP-Mail, no seu computador, sabe a quem cada código pertence.
- Cada computador com GCP-Mail tem um **espaço isolado**, protegido por uma chave secreta que fica no cofre do sistema. Ninguém mais consegue ler os seus números.
- Os registros são apagados automaticamente depois de **180 dias**.
- Aberturas são **aproximadas**: alguns aplicativos (como o Apple Mail) carregam imagens sozinhos e outros bloqueiam.

## Opção A — Servidor comunitário (já vem ligado)

Não precisa fazer nada: desde a versão 1.1.3, o GCP-Mail já usa o **servidor comunitário**, que roda no **Google Cloud** (Cloud Run + Firestore). Para conferir, abra **Mail marketing → Rastreamento**: a opção **Servidor comunitário GCP-Mail** aparece marcada e o teste mostra “Conectado”.

O servidor comunitário é mantido pelo desenvolvedor e compartilhado por todos, com um limite diário por usuário (20 mil eventos e 50 campanhas por dia) para continuar gratuito.

## Opção B — Seu próprio servidor grátis (cerca de 3 minutos)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cliqueprojeto/GCP-Mail/tree/main/tracking)

1. Crie uma conta gratuita em [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) (pule se já tiver).
2. Clique no botão **Deploy to Cloudflare** acima (o mesmo botão existe dentro do app, em **Rastreamento → Meu próprio servidor**).
3. Entre na Cloudflare e, se pedir, autorize o GitHub. Não precisa mudar nenhuma opção: clique em **Create and deploy** / **Implantar**. O banco de dados é criado sozinho.
4. Ao terminar, a Cloudflare mostra um endereço parecido com `https://gcp-mail-tracking.seu-nome.workers.dev`. Copie esse endereço.
5. No GCP-Mail, em **Rastreamento → Meu próprio servidor**, cole o endereço, clique em **Testar** e depois em **Salvar**.

Se o teste falhar, confira se o endereço termina em `.workers.dev` e se abrir `…workers.dev/v1/health` no navegador mostra `"ok": true`.

## Quanto custa?

Nada. O plano gratuito da Cloudflare inclui, por dia, **100 mil acessos** ao servidor e **100 mil gravações** no banco de dados (D1), além de 5 GB de armazenamento. Uma campanha para 2.000 pessoas usa, em geral, menos de 5 mil acessos. Se o limite do dia acabar, os e-mails continuam funcionando normalmente (links e imagens abrem); só deixam de ser contados até o dia seguinte.

---

## Para o desenvolvedor: publicar o servidor comunitário (Google Cloud Run + Firestore)

O mesmo código (`src/core.js`) roda nos dois lugares: `src/server.js` + `src/store-firestore.js` no Google Cloud e `src/index.js` + `src/store-d1.js` na Cloudflare.

Requisitos: [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) e um projeto com faturamento ativo (o uso fica dentro da cota gratuita).

```sh
gcloud config set project gcp-mail-app
gcloud services enable run.googleapis.com firestore.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
gcloud firestore databases create --location=us-central1 --type=firestore-native
cd tracking
gcloud run deploy gcp-mail-tracking --source . --region us-central1 --allow-unauthenticated --max-instances 3 --memory 256Mi --set-env-vars NODE_ENV=production
```

O `deploy` mostra o endereço do serviço; ele vai na constante `COMMUNITY_TRACKING_URL` de `src/lib/tracking.ts`. Não é preciso criar índices no Firestore, e a limpeza de dados com mais de 180 dias roda sozinha uma vez por dia. Para atualizar o servidor, basta repetir o último comando.

## Para o desenvolvedor: servidor na Cloudflare (opcional)

Requisitos: Node 20+ e uma conta Cloudflare (gratuita).

```sh
cd tracking
npm install
npx wrangler login
npx wrangler d1 create gcp_mail_tracking
```

O comando `d1 create` imprime um `database_id`. Copie-o para `tracking/wrangler.jsonc`, dentro de `d1_databases`, como `"database_id": "…"` (o botão de implantação da Opção B faz isso sozinho).

```sh
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

(As tabelas também são criadas automaticamente na primeira requisição, então a migração é uma garantia extra.)

O `deploy` mostra o endereço publicado (ex.: `https://gcp-mail-tracking.SEU-USUARIO.workers.dev`), que pode ser usado em **Rastreamento → Meu próprio servidor**.

Limites por usuário do servidor comunitário (ajustáveis em `wrangler.jsonc → vars`): `MAX_EVENTS_PER_DAY` (20000), `MAX_CAMPAIGNS_PER_DAY` (50), `MAX_REGISTRATIONS_PER_DAY` (2000 novos espaços por dia) e `RETENTION_DAYS` (180). A limpeza roda todo dia às 03:17 UTC (gatilho agendado, gratuito).

### Como funciona (técnico)

| Rota | Uso |
| --- | --- |
| `GET /v1/health` | Teste de conexão |
| `POST /v1/register` | Registra o espaço: `{workspaceId, secretHash}` (SHA-256 do segredo; o segredo nunca sai do app) |
| `POST /v1/campaigns` | Registra os links da campanha (com `Authorization: Bearer <segredo>`) |
| `GET /o/<código>.gif` | Imagem invisível de abertura (repetições na mesma hora são ignoradas) |
| `GET /c/<código>/<n>` | Clique: redireciona **apenas** para o link nº *n* registrado na campanha |
| `GET` / `POST /u/<código>` | Página de descadastro (PT/EN/ES) e descadastro com um clique (RFC 8058) |
| `GET /v1/stats` · `GET /v1/unsubscribes` · `DELETE /v1/campaigns/<id>` | Consultas e exclusão, somente com o segredo do espaço |

Código do destinatário: `<workspaceId>.<campaignId>.<aleatório>`. O servidor recusa códigos de espaços ou campanhas não registrados. Testes: `npx vitest run tests/unit/tracking-worker.test.ts` na raiz do repositório.
