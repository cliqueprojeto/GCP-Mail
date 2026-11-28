# Rastreamento de aberturas e cliques (opcional)

O GCP-Mail envia campanhas direto pela sua conta de e-mail, sem servidor intermediário. Sem servidor, o app mede **envios, falhas, respostas e descadastros por e-mail**. Para medir **aberturas e cliques** e oferecer **descadastro com um clique**, publique este pequeno endpoint gratuito no Cloudflare Workers. Leva cerca de 5 minutos.

## Como publicar

1. Crie uma conta gratuita em [dash.cloudflare.com](https://dash.cloudflare.com).
2. Nesta pasta, rode:
   ```bash
   npx wrangler login
   npx wrangler kv namespace create GCP_TRACK
   ```
3. Copie o `id` exibido e cole em `wrangler.toml`, no lugar de `COLE_AQUI_O_ID_DO_KV`.
4. Publique: `npx wrangler deploy`. O comando mostra um endereço como `https://gcp-mail-tracking.SEU-USUARIO.workers.dev`.
5. No GCP-Mail, abra **Mail marketing → Rastreamento**, cole o endereço, clique em **Teste** e salve.

As estatísticas expõem apenas contadores e tokens aleatórios, sem nomes nem e-mails.

## O que é registrado

| Rota | Uso |
| --- | --- |
| `/o/<token>.gif` | Pixel de abertura (1×1). |
| `/c/<token>?u=<link>` | Conta o clique e redireciona para o link original. |
| `/u/<token>` | Página de descadastro (GET) e descadastro com um clique (POST, cabeçalho `List-Unsubscribe-Post`). |
| `/stats/<campanha>` | Totais e tokens descadastrados, lidos pelo app em **Atualizar estatísticas**. |
| `/health` | Verificação usada pelo botão **Teste**. |

O endpoint guarda apenas tokens aleatórios e contadores por campanha. Nomes e e-mails ficam somente no seu computador. O app cruza os tokens descadastrados com seus contatos e os marca como descadastrados.

**Limitações:** aberturas são aproximadas. Alguns aplicativos bloqueiam imagens (abertura não contada) e outros, como o Apple Mail com Proteção de Privacidade, baixam as imagens automaticamente (abertura contada sem leitura). Use cliques e respostas como sinais mais confiáveis.
