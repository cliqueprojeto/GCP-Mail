# Sincronização do GCP-Mail 1.5

| Recurso | Origem e destino | Limites e comportamento |
| --- | --- | --- |
| Entrada e Enviados | IMAP → aplicativo | Carga inicial de até 200 por pasta na rotina normal ou 60 na individual. Os lotes seguintes avançam por UID. |
| Envio normal | SMTP → servidor, cópia → Enviados | O Gmail arquiva automaticamente. Outros IMAP recebem APPEND quando existe a pasta. Uma cópia local fica disponível até coincidir o Message-ID na mesma conta. Se o servidor rejeitar APPEND, a cópia permanece local. Não há reenvio SMTP automático. Campanhas e envios de teste podem desativar a cópia. |
| Responder e arquivar | Aplicativo → IMAP | Tenta gravar o estado de resposta. Move originais para Arquivo ou Todos os e-mails. Sem destino, registra o arquivamento localmente. |
| Rascunhos, Arquivo, Spam, Lixeira | IMAP → aplicativo | Até 50 por pasta na carga inicial. Os rascunhos do editor são locais. Spam e Lixeira ficam fora da busca geral. |
| Pastas personalizadas | IMAP → aplicativo | Até 25 por pasta na carga inicial. Pastas não selecionáveis são ignoradas. O Gmail pode expor a mesma mensagem em vários marcadores. |
| Lidos, favoritos e respondidos | IMAP ↔ aplicativo | Reconfere os 300 UIDs recentes por pasta. Favoritos são uma visão por estado. |
| Marcadores e adiados | Gmail, palavras-chave IMAP e nuvem opcional | Associa marcadores de mesmo nome, até 500 UIDs recentes por marcador do Gmail. Remoção externa e palavras-chave não suportadas podem divergir. |
| Filtros | Regras do aplicativo e nuvem opcional | As ações são aplicadas às mensagens. A sincronização das definições entre aparelhos usa a conta Google conectada. Não importa regras do webmail. |
| Busca histórica | Índice local + IMAP | Até 500 resultados por pasta por pesquisa. Com menos de cinco correspondências locais, tenta mais 250 mensagens em Todos os e-mails ou Entrada. Indexação de anexos em lotes, sem OCR. |
| Assinatura | Aplicativo ↔ Google Drive | Transferência manual por endereço em arquivo JSON no Drive conectado. Enviar substitui o arquivo remoto. Carregar abre a prévia para salvar. Não altera a assinatura do webmail. |
| POP3 | Servidor → Entrada | Deduplicação por UIDL. Pastas, estado e cópia enviada ficam no aparelho. |
