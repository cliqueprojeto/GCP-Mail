# Notas de versão do GCP-Mail

## 1.5.0 — Enviados, busca histórica e assinaturas

- A sincronização individual começa pela Entrada e inclui Enviados e as pastas personalizadas. O app mantém uma cópia local após o envio normal até identificar a correspondente no servidor. O Gmail salva a própria cópia. Em outros servidores IMAP, o app tenta gravar em Enviados.
- Enviar e arquivar preserva as mensagens de Enviados. Ao responder, o app tenta marcar a original como respondida no servidor.
- A busca aceita palavras distribuídas entre assunto, mensagem e anexos. O carregamento de mensagens antigas preenche intervalos deixados por pesquisas anteriores.
- Em Assinaturas, envie a assinatura salva ao Google Drive conectado. No outro aparelho, use Carregar do Drive, confira a prévia e salve. A transferência inclui o logotipo e é manual por endereço.
- O chat interpreta respostas com HTML escapado e melhora a leitura de listas e tabelas.
- O aplicativo aberto volta a consultar atualizações a cada seis horas, respeitando a frequência configurada. No macOS, a instalação direta requer a versão 1.5.0 ou posterior já instalada e permissão de escrita na pasta do app. Versões anteriores podem exigir abrir o DMG nesta transição.

## 1.4.0 — Busca dentro de anexos, navegação entre anexos no modal, sincronização individual prioritária e app mais leve

### Busca dentro de anexos e e-mails mais antigos
- **Pesquisa dentro dos arquivos (estilo Gmail):** digite qualquer termo na barra de busca (ou na aba **Anexos**, ou com `anexo:termo`) para encontrar e-mails cujo conteúdo esteja dentro de anexos **PDF, Word (`.docx`), Excel (`.xlsx`), PowerPoint (`.pptx`), LibreOffice (`.odt`/`.ods`/`.odp`), RTF, HTML, CSV e texto**.
- **Busca no servidor e em e-mails antigos:** no Gmail, a busca no servidor usa `X-GM-RAW` (que já pesquisa dentro de anexos no histórico completo); se o termo ainda não estiver nos e-mails locais ou no servidor, o app busca e baixa automaticamente e-mails mais antigos e indexa o conteúdo dos anexos.

### Navegação entre vários anexos no mesmo modal
- **Carrossel de anexos (estilo Gmail):** em e-mails com vários anexos, abra qualquer um e passe para o anterior ou próximo pelas **setas laterais**, pelas teclas **`←` / `→`** ou pela **faixa de anexos** na parte inferior — sem precisar fechar e abrir um por um.
- **Troca instantânea e download direto:** os anexos vizinhos são pré-carregados em segundo plano, e você pode **salvar o anexo atual** ou **baixar todos em ZIP** direto do modal.

### Sincronização individual prioritária + automática de todas as contas
- **Verificação urgente de uma conta:** clique no botão de sincronização individual ao lado da conta na barra lateral ou escolha qualquer conta no menu do botão de atualizar no topo para verificar **apenas aquela conta na hora** (sem esperar a fila das outras contas).
- **Sincronização automática mais rápida:** a sincronização em segundo plano de todas as contas agora roda em paralelo (até 3 contas simultâneas), reduzindo drasticamente o tempo de espera para quem usa várias contas.

### Abertura em "Todas as contas"
- **Caixa unificada selecionada ao abrir:** ao carregar o aplicativo, o GCP-Mail sempre inicia com **Todas as contas** selecionado e claramente destacado no seletor da barra lateral.

### Remoção dos WebApps e mais leveza
- **Remoção do recurso WebApps:** a opção **WebApps** e os painéis externos embutidos foram removidos por completo, eliminando processos extras de webview e reduzindo o consumo de memória e o peso do aplicativo.
- **Mais fluidez geral:** atualização de flags em lote numa única transação SQLite durante a sincronização, comparação leve sem serialização na lista de mensagens, contadores de categorias em paralelo, agrupamento de atualizações de interface e otimização do modelo de escrita inteligente.

## 1.3.0 — Escrita inteligente com Tab e app mais rápido

### Escrita inteligente (novo)
- **Sugestões enquanto você escreve:** o editor mostra, em cinza, o resto da palavra ou da frase. **Tab** aceita tudo, **Ctrl+→** aceita só a próxima palavra e **Esc** dispensa.
- **Aprende o seu jeito de escrever:** as palavras, sequências e frases que você mais usa nos e-mails enviados viram sugestões — inclusive nomes próprios e termos do seu trabalho. Na primeira vez, o app lê seus últimos enviados nos momentos livres; depois, aprende a cada envio (sem a parte citada da resposta nem a assinatura). Tudo fica só no seu aparelho e entra no backup.
- **Minhas frases e atalhos (Premium):** salve textos que você digita sempre, organizados por categoria (Saudações, Encerramentos, Respostas rápidas, Assinatura e dados ou as suas), fixe as mais importantes e crie **atalhos** — digite, por exemplo, `att` + Tab e ele vira "Atenciosamente, …". Suas frases têm prioridade nas sugestões e mostram quantas vezes foram usadas. Importar/exportar em JSON.
- **Do jeito mais rápido:** selecione um trecho no editor e clique em **Salvar como frase**; no menu **/** o grupo **Minhas frases** insere qualquer uma.
- **Aprendidas com você:** veja as frases que você mais repete, salve as boas como suas ou esqueça as que não quer ver. Em **Configurações → Escrita inteligente**.

### Mais rapidez
- **Abertura do app ~46% mais leve:** o código lido ao abrir caiu de 1,47 MB para 0,80 MB (ícones e leitor de agenda passam a carregar só quando aparecem).
- **Editor mais ágil:** os botões da barra deixaram de simular comandos a cada tecla (desfazer/refazer e tabelas), e o editor e as sugestões são preparados em segundo plano depois da abertura — o primeiro "Escrever" abre na hora.

## 1.2.9 — Marcadores, pastas e regras iguais no app, no servidor e em todos os aparelhos

### Marcadores no servidor de origem
- **Marcadores aplicados no GCP-Mail também são aplicados no servidor:** no Gmail viram **marcadores do Gmail** (aparecem no Gmail web e no app do Gmail); nos demais provedores viram palavras-chave IMAP, lidas por clientes como o Thunderbird. Vale ao marcar à mão, ao tirar um marcador e quando uma regra marca a mensagem.
- **Caminho de volta:** marcadores do Gmail (ou palavras-chave IMAP) com o mesmo nome de um marcador do app, aplicados no webmail ou em outro aparelho, também aparecem aqui.

### Mover para pastas
- **Mover para pasta…** no menu do botão direito, na barra de seleção (várias mensagens), no leitor e pelo atalho **V**. Lista as pastas da conta, inclusive as criadas por você (no Gmail, os seus marcadores). A mudança acontece no servidor de origem, então vale no webmail e em todos os aparelhos.

### Regras e filtros
- **Regras aplicadas no servidor de origem:** além de valerem no app, os efeitos das regras (marcador, pasta, favorito, marcar como lido e arquivar) agora são gravados no Gmail ou no servidor IMAP. **Aplicar regras aos e-mails existentes** também leva o resultado ao servidor.
- **Regras sincronizadas entre aparelhos:** regras criadas ou editadas no computador aparecem no celular (e vice-versa) e são aplicadas lá automaticamente. A ação "mover para pasta" acompanha a conta pelo e-mail, então funciona mesmo com as contas adicionadas em outra ordem.

### Barra lateral
- **Mostrar ou ocultar pastas** do servidor e do sistema por conta, em **Configurações → Caixas e categorias → Pastas na barra lateral**, com atalhos para mostrar todas, ocultar as do sistema ou ocultar todas.
- **Neuro Mails, Calendário, Tarefas, Mail marketing, Modelos e WebApps** agora ficam logo abaixo das caixas, antes das contas.
- **Pastas do servidor** mostram o caminho completo e a conta, sem nomes repetidos.

### Idiomas
- Nomes de pastas de sistema vindos do servidor (como "Important", "Starred", "Sent Mail", "Labels") aparecem no idioma escolhido no app. Textos de exemplo e rótulos de acessibilidade que estavam fixos em português também foram traduzidos.

## 1.2.8 — E-mails que cabem na tela, Assistente mais inteligente e app mais leve

### Leitura de e-mails
- **E-mails largos ajustados à tela:** newsletters e e-mails com largura fixa (como os da OpenAI, bancos e lojas) não ficam mais cortados no celular. O app reduz o e-mail para caber, como no Gmail, e mostra **Tamanho real** para ver sem redução, deslizando para os lados.
- **Celular:** mais espaço para o texto do e-mail (sem molduras dentro de molduras) e **Responder, Todos e Encaminhar** numa linha só.

### Assistente GCP
- **Corrigido:** no celular, cada resposta do Assistente cobria a janela inteira e escondia o campo de texto. A janela foi reorganizada: atalhos compactos (**Contexto da tela**, **Arquivos**, **Importantes hoje**), campo que cresce ao digitar e botão **Copiar** nas respostas.
- **Mais inteligente:** lê a **conversa inteira** do e-mail aberto (não só a última mensagem), mais e-mails da lista com trechos e o histórico maior do chat. Prioriza o que exige ação, resume decisões e pendências com prazos e escreve no seu tom, com foco em projetos culturais (editais, leis de incentivo, patrocínio e prestação de contas).
- **Corrigido (Claude):** os modelos atuais da Anthropic (Opus 5.5, Sonnet 5.5, Haiku 5.5) recusavam a chamada do app. Agora funcionam, com respostas mais longas e recuperação automática quando um modelo recusa um pedido. O Claude Opus 5.5 aparece primeiro na lista de modelos.

### Desempenho
- **WebApps mais leves:** sites como o WhatsApp Web rodam com limite de memória e cache menor, e WebApps parados em segundo plano são descarregados após 20 minutos (ajustável em WebApps; as sessões continuam logadas).
- **Digitação mais fluida** no editor e janelas sem o efeito de desfoque, que pesava no WebKit do Linux.

### Linux
- **Texto mais nítido e encorpado** na interface, com a fonte Inter em tamanho óptico automático.

### Android
- **Atualização dentro do app:** a nova versão é baixada no próprio app, com **barra de progresso** e conferência do arquivo. Depois, **Instalar atualização** abre o instalador do Android (atualiza por cima, sem perder nada) e **Abrir** reinicia o GCP-Mail já atualizado. Na primeira vez, o Android pede para permitir que o GCP-Mail instale apps.
- **Corrigido:** salvar um anexo, baixar anexos em ZIP ou exportar a agenda dava erro de caminho. Agora o arquivo é gravado em **qualquer pasta** escolhida no gerenciador de arquivos do celular.

## 1.2.7 — Anexos em ZIP, detalhes dos contatos e Assistente contextual

- **Anexos em ZIP:** na caixa de e-mails ou em **Anexos**, selecione uma ou mais mensagens e baixe os arquivos juntos. No leitor, baixe os anexos da mensagem aberta. Arquivos com o mesmo nome são numerados.
- **Endereços:** clique no remetente ou na linha de destinatários para ver os endereços completos, incluindo Cc, Cco e Responder para quando presentes. Copie um endereço ou salve e edite o contato.
- **Assistente:** combine e-mail, caixa ou tela aberta com arquivos de texto, PDF pesquisável e DOCX. As respostas em HTML podem ir para o editor ou ser usadas como resposta ao e-mail de origem. Veja também a lista de e-mails importantes do dia.
- **Editor:** a prévia contextual combina a seleção, o rascunho, o e-mail e os arquivos escolhidos. Revise o resultado antes de inserir ou substituir texto.
- **Agendamentos e regras:** revise os destinatários e horários antes de agendar. Confirme regras com categorias, marcadores, favoritos, leitura, arquivamento ou pasta IMAP. O destino IMAP é associado à conta e vale para novas mensagens da Caixa de entrada.
- **Android:** o APK da release é assinado com a chave existente para atualizar por cima e manter os dados do app.

## 1.2.6 — WebApps sob demanda e sincronização mais leve

- **WebApps:** WhatsApp Web e os demais painéis abrem sob demanda. Essa mudança também se aplica a configurações antigas que guardavam o último painel aberto.
- **Linux:** **Fechar e descarregar** interrompe o carregamento do site. Ao fechar o último painel, o WebKit pode encerrar o processo de rede dedicado aos WebApps. Os dados persistentes dos sites continuam no perfil local.
- **Desempenho:** o monitoramento de layout roda enquanto há um painel aberto. Na sincronização IMAP, mensagens com o mesmo estado de leitura, favorito e resposta pulam a atualização no banco local.

## 1.2.5 — Modelos no editor, backups e respostas organizadas

- **Modelos no editor:** salve um e-mail com nome, ícone e assunto. Use `/` seguido do nome em uma mensagem ou resposta. Modelos com layout estruturado podem ser editados e aplicados ao e-mail pelo próprio editor.
- **Backups:** exportação e restauração em arquivo ou no Google Drive, com cópias em várias contas do Drive. Backups com senha incluem credenciais disponíveis, conexões OAuth e chaves de IA. A restauração mantém documentos locais mais recentes e inicia a sincronização das contas após recarregar o app.
- **Conversas agrupadas:** cópias com o mesmo identificador de mensagem, dentro da mesma conta, contam como uma única mensagem.
- **Respostas e adiados:** **Enviar** e **Enviar e arquivar** encerram o adiamento e arquivam a original quando a conversa está adiada. Na Caixa de entrada, **Enviar e arquivar** arquiva a original. A resposta aparece em **Enviados** após a sincronização da pasta.

## 1.2.4 — Assunto mais claro no editor e no leitor

- **Editor:** o campo de assunto mostra uma dica dentro do próprio campo e fica destacado enquanto estiver vazio. A dica desaparece ao digitar.
- **Leitor:** o título da conversa ocupa toda a largura acima dos detalhes e das ações. Títulos longos quebram linha, inclusive em telas estreitas.

## 1.2.3 — Mapas, respostas e eventos recorrentes

- **Neuro Mails:** trocar, criar, renomear e excluir mapas pelo seletor redesenhado, com área de toque maior em telas pequenas.
- **Editor:** correção pelo sistema quando disponível e sugestões locais de frases em português, inglês e espanhol. Pressione **Tab** para completar ou toque na sugestão no celular.
- **Respostas:** escolha **Enviar** ou **Enviar e arquivar**. O padrão começa em **Enviar** e pode ser alterado para todas as contas pelo menu do botão. O arquivamento acontece após o envio.
- **Calendário:** editor com ações que cabem em telas pequenas. Em séries locais e do Google Agenda, é possível editar a repetição e excluir uma ocorrência, esta e as próximas ou a série inteira. Alterações de calendários Google graváveis entram na fila de sincronização.
- **Instalação:** preserve a instalação existente ao atualizar. A distribuição Android usa a chave de assinatura da release.

## 1.2.2 — Contas organizadas, erros explicados e fonte padrão no editor

### Contas
- **Ordem personalizada:** em **Configurações → Contas**, arraste as contas (ou use as setas ↑↓ no celular). A ordem vale para a barra lateral, o seletor de contas e os atalhos Alt+1…9.
- **Detalhes da conta:** pare o mouse sobre uma conta (computador) ou **segure o dedo** (Android) para ver e-mail, servidores IMAP/SMTP, tipo de acesso, última sincronização e o atalho.
- **Atalhos das contas no painel:** os ícones abaixo do seletor agora aparecem **todos** (quebram linha em vez de sumir). Dá para **ocultar** ícones de contas específicas (olho em cada conta) ou desligar a faixa inteira.
- **Erros de sincronização explicados no seu idioma:** em vez de “dns”, aparece um aviso com o motivo (ex.: “Sem conexão com o servidor”), o que fazer e o botão **Tentar de novo**, em telas grandes e pequenas.

### Editor de e-mail
- **Corrigido:** tudo o que é escolhido em **Configurações → Aparência → Fonte padrão dos e-mails** — fonte (inclusive as da web), tamanho, entrelinha e cor — agora vale como padrão no editor e no e-mail enviado. A barra do editor mostra a fonte e o tamanho padrão, e a escolha é salva automaticamente. Em temas escuros, se a cor escolhida ficaria ilegível na tela, o editor usa a cor do tema (o e-mail enviado sai com a cor escolhida).

### Android
- **Marcar como lida / não lida no mesmo botão** da barra de seleção (e favoritar/desfavoritar também).
- **Corrigido:** abrir um WebApp prendia a tela. No celular, os WebApps abrem no navegador do aparelho e o “voltar” retorna direto ao GCP-Mail.

### Atualização
- Atualiza por cima em todos os sistemas, sem desinstalar e sem perder contas e configurações (no Android, a partir da 1.2.1).

## 1.2.1 — Adiados como no Gmail, espelhamento quase em tempo real e Android mais caprichado

### Adiados
- **Mensagens adiadas voltam no topo da caixa de entrada, como não lidas**, mostrando a hora em que voltaram (a data original continua no e-mail).
- **Adiados do Gmail espelhados:** o que você adia no Gmail (web ou celular) aparece em “Adiados” no GCP-Mail e, quando volta lá, sobe para o topo aqui. Esses adiados não aparecem mais por engano em “Arquivados”.

### macOS
- **Novo instalador para Mac:** um só `.dmg` universal, nativo em **Intel e Apple Silicon (série M)**. Na primeira abertura, botão direito no app → **Abrir** (o app ainda não tem assinatura da Apple).

### Computador e celular iguais
- **Nova: sincronização entre aparelhos.** Com a conta Google conectada (a mesma nos dois aparelhos), **adiados feitos no GCP-Mail, marcadores e categorias** — tanto as definições quanto o que foi marcado em cada mensagem — ficam iguais no computador e no celular, em segundos. Fica em **Configurações → Backup**, vem ligada e pode ser desligada (desligar apaga os dados da nuvem).
- Privacidade: a nuvem do GCP-Mail (Google Cloud) guarda só códigos que identificam as mensagens, sem conteúdo, assunto ou remetente. Lidos, favoritos, pastas e enviados continuam vindo do próprio servidor de e-mail.

### Prévia de anexos
- **Texto dos PDFs selecionável na prévia:** selecione e copie (Ctrl+C) trechos — número da nota, CNPJ, valores — e cole onde quiser, sem baixar o arquivo. PDFs que são só imagem escaneada não têm texto para selecionar.

### Sincronização
- **Quase em tempo real:** a caixa de entrada é conferida a cada 45 segundos — mensagens novas, lidas/não lidas, favoritas e apagadas em outro aparelho ou no webmail aparecem logo. A sincronização completa (Enviados, Arquivados, adiados do Gmail) segue o intervalo das configurações.
- **Enviados na hora:** depois de enviar, o e-mail aparece em “Itens enviados” em segundos (inclusive no Gmail).
- **Sem piscar:** a atualização automática não recria o e-mail aberto nem redesenha a lista inteira; só muda o que mudou.

### Responder
- **Responder e Responder a todos** preenchem os destinatários com mais precisão: respeitam o “Responder para” (Reply-To) de formulários, listas e sistemas, tratam e-mails enviados por você (inclusive de aliases e para você mesmo) e nunca deixam o campo vazio. **Outras contas sincronizadas no app** (de colegas do setor) agora entram normalmente nos destinatários: só sai o endereço que está respondendo.

### Android
- **Puxe a lista para baixo para atualizar** — sincroniza só a conta da caixa aberta (ou todas, na caixa unificada).
- **Notificações caprichadas:** ícone do GCP-Mail, logo colorido, remetente em destaque, assunto e o começo da mensagem; várias mensagens viram uma lista, com a conta no resumo.

### Imprimir e exportar
- O cabeçalho do PDF, da impressão e do Word traz a **logo do GCP-Mail**, e saiu a frase “Documento gerado pelo GCP-Mail…” do final.

## 1.2.0 — Assistente em todo o app, Gmail sem senha de app e links que abrem

### Assistente de IA
- O assistente agora **acompanha a tela aberta**: e-mails, Tarefas, Calendário, Contatos, Neuro Mails, Mail marketing, Modelos e Configurações. Ele recebe o contexto da tela (tarefas pendentes e prazos, compromissos da agenda, contatos, nós do mapa, resultados das campanhas, ajustes atuais…) e prioriza esse contexto nas respostas.
- **Sugestões próprias de cada tela** (ex.: “Monte meu plano de hoje”, “Quais horários livres tenho?”, “Analise os resultados das campanhas”).
- Novas ações: **criar tarefas** e **criar eventos** na agenda direto pela conversa.

### Gmail
- **Contas Gmail que não permitem senha de app** agora entram com **Entrar com Google**, como já acontecia no Outlook: o app acessa o e-mail (IMAP/SMTP) pelo login do Google, sem senha. O acesso ao e-mail é pedido só ao adicionar a conta.

### Links
- **Corrigido (Linux):** links e botões dentro dos e-mails ficavam “travados” e não abriam. Agora abrem no navegador padrão do sistema; links de e-mail (mailto) abrem o editor do próprio GCP-Mail.

## 1.1.9 — Leitor sem piscar

- **Corrigido:** em certas larguras de janela, o corpo do e-mail aberto ficava piscando — uma barra de rolagem aparecia e sumia sem parar, mudando a quebra do texto. O quadro do e-mail agora cresce até caber todo o conteúdo, sem rolagem interna, e ignora variações mínimas de altura.

## 1.1.8 — Android afinado, gestos e tarefas mais completas

### Android
- **Corrigido:** imprimir e exportar e-mails (PDF, Word e .eml) falhava com “Caminho inválido”. Agora os arquivos são salvos onde você escolher, e “Imprimir” gera o PDF.
- **Gestos de voltar e avançar:** o gesto/botão “voltar” do sistema volta passo a passo dentro do app (e-mail aberto, pasta, tela); deslizar da borda esquerda volta e da borda direita (no meio da tela) avança, com indicador e um limiar para não disparar sem querer.
- Barra de **e-mails selecionados** compacta, sem sobrepor os botões, e com **exportar/imprimir os selecionados** num documento só.
- **Aparência:** cartões como “Fonte padrão dos e-mails” não espremem mais o título.
- **Construtor de e-mails** adaptado: barra de visualização numa linha e tabelas que cabem no modo celular.
- PDFs longos gerados página por página (sem estourar a memória do celular).

### Tarefas
- Tarefa criada a partir de um e-mail mostra o **e-mail formatado** nos detalhes, como no leitor.
- **Tarefas repetidas:** editar só esta ou **toda a série**, **excluir a série inteira** e **parar de repetir** — sincronizado com Google Tarefas/Microsoft To Do.

### E-mails
- **Exportar/imprimir os e-mails selecionados** na lista (também no computador).

## 1.1.7 — Imprimir e exportar e-mails para comprovação

### Imprimir e exportar (estilo Gmail)
- No título da conversa: **Imprimir tudo** (impressora) e **Exportar**, com a conversa inteira em **PDF** ou **Word (.docx)**.
- Em cada mensagem, o menu **⋮** traz Responder, Responder a todos, Encaminhar, **Imprimir**, **Exportar em PDF**, **Exportar em Word** e **Baixar mensagem (.eml)** — o original, com todos os cabeçalhos.
- Documento pronto para **comprovação e prestação de contas**: cada mensagem com De, Para, Cc, data completa, assunto, lista de anexos e **Message-ID**, rodapé com a data da exportação e numeração de páginas.
- **PDF A4 fiel à tela**, com o texto pesquisável e copiável; as quebras de página não cortam linhas ao meio.
- **Word editável** de verdade (abre no Word, LibreOffice e Google Docs), com cabeçalhos em tabela e o corpo formatado.
- Imagens remotas do e-mail entram no documento; no celular, “Imprimir” gera o PDF.

### Conversas
- Botão **Expandir/Recolher todas as mensagens** no título da conversa.

### Caixas
- **Buscar mais antigas no servidor:** no fim da lista (ou com a pasta vazia) o app baixa as mensagens anteriores às que já estão no aparelho.
- Na busca, mesmo com resultados, **Não encontrou? Buscar no servidor**.

### Menus
- **Corrigido:** menus e seletores ficavam abertos ao clicar sobre o corpo do e-mail. Agora fecham ao clicar em qualquer lugar fora, com **Esc** ou ao trocar de janela.

## 1.1.6 — Soltar arquivos na conversa aberta do WhatsApp

- **Corrigido (Linux):** arquivos soltos na conversa aberta do WhatsApp Web (e de outros WebApps que mostram uma área “solte aqui”) não eram recebidos — só funcionava soltando sobre o nome da conversa na lista. Agora funciona nos dois lugares: na lista de conversas e na área grande da conversa aberta.

## 1.1.5 — Arquivados do Gmail aparecem

- **Corrigido:** a pasta **Arquivados** ficava vazia em contas Gmail. O Gmail não tem uma pasta "Arquivo" — os arquivados ficam em "Todos os e-mails" — e o app só baixava as mensagens mais novas dali, que quase sempre eram as mesmas da Caixa de entrada. Agora o GCP-Mail pede ao próprio Gmail os e-mails arquivados de verdade e baixa os mais recentes (até 300 na primeira vez e os novos a cada sincronização), sem repetir os que já tem.
- O contador de **Arquivados** na barra lateral passa a mostrar esses e-mails.

## 1.1.4 — Assinaturas fiéis, conversas mais claras e Android mais confortável

### Assinaturas
- **Corrigido:** ao salvar, a assinatura perdia a formatação e o texto voltava para a esquerda. Agora alinhamento, cores, linhas em branco e os espaços usados para posicionar o texto ficam exatamente como foram salvos — no editor, na prévia e no e-mail enviado.
- A assinatura entra no e-mail como um bloco **editável**: dá para escrever nos espaços entre a logo e o texto para personalizar cada mensagem.
- Imagens da assinatura podem ser redimensionadas e alinhadas, como no editor de e-mail.
- **Corrigido:** o texto de exemplo ficava por cima da barra de ferramentas.

### Conversas
- **Responder, Responder a todos e Encaminhar em cada mensagem** da conversa, no topo, com cores diferentes.
- **Favoritar uma mensagem** específica ou a **conversa inteira** (estrela do título e do card).
- **Cor pela idade:** a mensagem mais recente fica em verde, com o selo "Mais recente", e as antigas vão ficando neutras — legível em todos os temas, claros e escuros.
- Nos cards, um **selo com o número de mensagens** da conversa, com as não lidas em verde.

### Caixas
- **Contadores em todas as pastas:** Favoritos, Enviados, Arquivados, Anexos e Lixeira mostram quantos e-mails têm, em tom discreto; os não lidos continuam destacados.

### Tarefas
- **Arquivar concluídas** por tarefa, por lista ou na coluna Concluído do Kanban, para limpar a visão. A nova visão **Arquivadas** permite desarquivar uma a uma ou todas.

### Android
- Ao começar a escrever, os campos De/Para/Assunto recolhem numa linha de resumo e o texto ganha a tela; um toque traz tudo de volta.
- Sugestões de destinatários numa faixa compacta e barra de formatação numa linha só.
- Listas longas de anexos mostram os primeiros e **Mostrar todos**; o título dos anexos recolhe e expande a lista.

## 1.1.3 — Campanhas rastreadas de verdade, backup no Google Drive e login com Google simplificado

### Mail marketing
- **Corrigido:** as campanhas saíam sem rastreamento, porque o servidor comunitário não respondia. Agora o rastreamento roda no **Google Cloud** (Cloud Run + Firestore) e já vem **ligado para todos**: aberturas, cliques por link e descadastro com um clique aparecem no relatório sem configurar nada.
- O descadastro feito pelo link do e-mail marca o contato como descadastrado automaticamente, e campanhas futuras não o incluem.
- Quem preferir continua podendo usar o próprio servidor gratuito na Cloudflare (**Rastreamento → Meu próprio servidor**).

### Backup no Google Drive
- Novo painel **Configurações → Backup e dados → Backup no Google Drive**: entre com a conta Google e o GCP-Mail guarda cópias na pasta **“GCP-Mail Backups”** do seu Drive.
- **Backup automático** diário ou semanal, escolha de quantas cópias guardar e **Fazer backup agora**.
- **Restaurar** qualquer cópia em outro computador ou depois de formatar, com contas, contatos, modelos, Neuro Mails, campanhas e configurações.
- Opção de **proteger com senha** (criptografia AES-256-GCM): aí o backup inclui também as senhas das contas de e-mail. A senha fica no cofre do sistema.
- O app só enxerga os arquivos que ele mesmo criou no Drive (permissão “drive.file”).

### Google
- **Entrar com Google** passa a usar o aplicativo oficial do GCP-Mail embutido na instalação, sem precisar criar projeto, copiar ID ou colar chave. Agenda, Tarefas, Contatos e o backup no Drive funcionam com um clique. A tela de conexões mostra só o botão Entrar com Google, sem instruções de configuração.
- **Tudo num clique:** ao entrar com Google, Agenda, Tarefas e Contatos já sincronizam e o backup diário no Drive é ligado automaticamente. Ao adicionar uma conta Gmail, o próprio app oferece essa conexão.
- Quem já tinha entrado com Google precisa entrar de novo uma vez para autorizar o Drive.

### Android
- **Corrigido:** a interface passava por baixo da barra de status, do entalhe da câmera e da barra de navegação. Agora fica sempre na área visível, e o teclado empurra a tela em vez de cobri-la.
- **Ícone do GCP-Mail** no celular (antes aparecia um ícone genérico).
- Telas adaptadas ao celular: leitor (nome do remetente completo), escrever, nova campanha, construtor de modelos, WebApps, contatos e configurações (a página não rola mais para o lado).
- Tabelas nos modelos de e-mail cabem na tela do celular, também para quem recebe a campanha.

## 1.1.2 — Arrastar e soltar de verdade, Envios Agendados e login próprio do Google

### Arrastar e soltar
- **Corrigido:** soltar um arquivo do gerenciador de arquivos (Dolphin, Nautilus, Thunar…) no editor fazia a janela inteira abrir o arquivo e era preciso fechar o e-mail. Agora o arquivo é **anexado** (imagens perguntam se vão no corpo) e, se nenhum e-mail estiver aberto, abre uma nova mensagem já com o anexo.
- **WhatsApp e outros WebApps:** arquivos soltos do computador — e anexos arrastados dos e-mails — chegam à conversa como arquivo. Testado no motor WebKit do Linux.
- A janela do app nunca mais sai do GCP-Mail ao soltar algo; links externos abrem no navegador.

### WebApps
- **Corrigido:** sites com largura mínima grande (como o WhatsApp Web) passavam por cima dos ícones fixados. Agora cada WebApp fica exatamente dentro do painel.
- O editor de e-mail aberto ao lado não esconde mais o WebApp; ele só some quando algo fica realmente por cima.

### Envios Agendados
- Nova caixa **Envios Agendados**, acima de Enviados, com contador: lista por dia e hora, **Enviar agora**, **Reagendar**, **Editar** (volta ao editor) e **Cancelar**, além do histórico do que já saiu.

### Google e Microsoft
- **Usar meu próprio aplicativo**: em Configurações → Google e Microsoft, um passo a passo com links diretos para criar o acesso gratuito no Google Cloud (ou Microsoft Entra) e colar o ID — assim Agenda, Tarefas e Contatos sincronizam sem esperar uma nova versão.

## 1.1.1 — E-mails viram tarefas na lista certa

### Tarefas
- **Corrigido:** tarefas criadas a partir de e-mails eram salvas sem lista e não apareciam em Tarefas. Agora aparecem na lista escolhida — e as que já tinham sido criadas assim são recuperadas automaticamente na lista principal.
- **Criar tarefa** (botão direito na lista de e-mails ou menu do leitor) pergunta **em qual lista salvar**, permite **criar uma lista nova** na hora, lembra a última lista usada e funciona com **vários e-mails selecionados** de uma vez.
- O aviso de confirmação traz o botão **Abrir**, que leva direto à lista em Tarefas.

### WebApps
- **Mais espaço:** o painel pode ficar bem mais largo (o e-mail mantém só uma coluna estreita) e há o modo **tela cheia**, que ocupa toda a área ao lado da barra — pelo botão do cabeçalho, pelo menu de tamanho ou com dois cliques na borda.
- **Estado lembrado:** largura e tela cheia de cada WebApp e o WebApp que estava aberto voltam do mesmo jeito quando você reabre o app.
- **Arraste anexos dos e-mails para o WhatsApp** (ou qualquer outro WebApp, como Drive e Telegram) e eles entram na conversa como arquivo — o mesmo vale para soltar numa pasta do computador. Arquivos do gerenciador de arquivos também podem ser soltos direto nos WebApps.

### Repositório
- O projeto agora se chama **GCP-Mail** também no GitHub: [github.com/cliqueprojeto/GCP-Mail](https://github.com/cliqueprojeto/GCP-Mail). O app busca atualizações no novo endereço.
- Página do projeto reescrita com todos os recursos, lista de comandos “/”, atalhos, telas claras, escuras e do Android.

## 1.1.0 — WebApps integrados, atualização no app e produtividade

### Atualização direto no app
- **Atualizar agora**: o app baixa o instalador certo para a sua instalação (pacote Arch/Omarchy, `.deb`, `.rpm`, AppImage ou Windows), confere tamanho e SHA-256 publicados pelo GitHub, instala pedindo a senha de administrador numa janela do sistema e reinicia na versão nova.
- Barra de progresso do download e opção de baixar manualmente.

### WebApps
- Painel encaixado exatamente ao lado da barra, sem cobrir os ícones nem o e-mail; limites responsivos ao redimensionar a janela.
- Clique no ícone para expandir ou recolher; abrir outro recolhe o atual. Os recolhidos continuam carregados (login e conversas preservados), com indicador sob o ícone.
- Tamanhos com encaixe magnético (compacto, padrão, metade, máximo), barra de carregamento, voltar/avançar/recarregar, copiar link, abrir no navegador ou em janela, fechar e descarregar, "fechar todos" e atalho Ctrl+Shift+E.
- **Reordene os ícones fixados arrastando**, na barra ou em "Meus WebApps".
- Sessões persistentes, links que abrem janela nova ficam no próprio painel e página amigável quando o site não carrega.
- Linux: corrigido o painel que abria "cruzado" embaixo do app.

### E-mail
- Arrastar arquivos do computador para o editor anexa (ou pergunta se deve incorporar imagens), inclusive no Linux; botão **Anexar** destacado com contador.
- Sugestões de destinatários: fechar, fixar, remover e criar sugestões personalizadas.
- **Arquivados** mostra os e-mails arquivados do Gmail (que ficam em "Todos os e-mails").
- Pesquisa avançada redesenhada com sugestões de contatos ao digitar, períodos e tamanhos prontos.
- Pastas do servidor com cores próprias, ajustadas a cada tema.

### Neuro Mails, tarefas e calendário
- Sinapses entre e-mails, **tarefas e modelos**.
- Seletor de hora próprio em tarefas, eventos, adiamento e agendamento (o do Linux mostrava só o calendário).
- Tarefas: escolha a visualização padrão (Listas, Kanban ou Tabela).

### Estabilidade e desempenho
- Galeria de modelos virtualizada e sem camadas de GPU: abre na hora e usa pouca memória.
- WebKit mais estável no Wayland/Hyprland (Omarchy) e recuperação automática se o processo da página cair.

## 1.0.0 — reconstrução completa

A versão 1.0 substitui a prévia 0.1 (Qt/QML) por uma base nova em **Tauri 2 + React + Rust**, com a mesma aparência no Linux, no Windows e no Android.

### Contas e conexão
- Assistente de conexão com ícones dos provedores: Gmail, Outlook/Hotmail, Microsoft 365, Yahoo, iCloud, Zoho, Proton Bridge, UOL, BOL, Terra, Locaweb, Hostinger, KingHost, GMX, AOL, Yandex, Fastmail, IMAP e POP3 próprios.
- Detecção automática pelo endereço (base de provedores + autoconfiguração do Thunderbird/ISPDB).
- Teste de conexão em etapas (servidor, conexão, TLS, autenticação, pastas, envio SMTP) com mensagens de erro acionáveis — por exemplo, o Gmail recusando a senha normal agora mostra como gerar a **senha de app** com um botão direto para a página do Google.
- IMAP (TLS e STARTTLS), POP3 (mantém cópia no servidor) e SMTP (465/587). Senhas no chaveiro do sistema, com alternativa criptografada local.
- Sincronização incremental em segundo plano, somente leitura no servidor até você agir.

### Caixa de entrada
- Caixa unificada, por conta, por pasta e por **espaços** (grupos de contas).
- Abas de categorias no estilo Gmail (Principal, Promoções, Atualizações, Social, Fóruns) **configuráveis**, com direcionamento automático e regras.
- Conversas agrupadas com contador, ícones contextuais por tipo de e-mail, favoritos, marcadores com cor e ícone, arquivo, spam, lixeira.
- **Adiar** com atalhos (hoje mais tarde, amanhã, fim de semana, próxima semana, daqui a um mês) ou data e hora à escolha; o e-mail volta com notificação.
- Busca local com operadores (`from:`, `to:`, `subject:`, `tag:`, `has:attachment`, `is:unread`, `is:starred`, `category:`) e busca no servidor.
- Leitor seguro: HTML isolado, imagens externas bloqueadas até você permitir, anexos, descadastro com um clique.
- Atalhos estilo Gmail (C, /, J, K, E, #, S, R, U).

### Neuro Mails
- Ambiente separado em rede: busque e-mails, selecione um ou vários e crie **sinapses** (em cadeia, todos com todos ou ligados a um nó central).
- Detalhes de cada nó: remetente e endereço, destinatários, assunto, data, conta, marcadores e sinapses.
- **Grupos dinâmicos** por conversa, remetente, domínio, marcador, assunto ou conta, com contadores de e-mails e não lidos que se atualizam sozinhos.
- Vários mapas, layouts (força, radial, linha do tempo), exportação em imagem.

### Editor
- Comandos com **“/”**: títulos, listas, checklist, citação, destaques, divisor, código, tabela, imagem, botão, colunas, link, emoji, data, menção, variáveis, assinatura, modelos, enquete, reunião, anexo e ações de IA.
- Ajuste da seleção com IA (reescrever, corrigir, encurtar, detalhar, simplificar, mudar o tom, traduzir), assinaturas por conta com logo, rascunhos automáticos, desfazer envio, agendamento e prévia desktop/celular.

### Mail marketing e modelos
- Construtor de templates por blocos no estilo Mailchimp/Brevo, com galeria de modelos para produção cultural.
- Campanhas com público por segmento, personalização, descadastro, envio com limite de ritmo, agendamento e relatório. Rastreamento opcional de aberturas e cliques com um endpoint próprio (`tracking/`).

### Calendário e contatos
- Calendário (mês, semana, dia, agenda), lembretes por notificação e por e-mail, convites `.ics`, assinatura de calendários do Google/Outlook/iCloud por endereço ICS.
- Contatos coletados dos e-mails, importação/exportação CSV e vCard, segmentos por regras.

### IA embarcada
- Perfis com sua própria chave: Anthropic Claude, OpenAI, Google Gemini, OpenRouter, Groq, Ollama local ou qualquer API compatível, com teste da chave.
- Resumo, tarefas, marcadores sugeridos, classificação, resposta, tradução e um **assistente** que também age no app (buscar, criar marcador, trocar tema, abrir telas, começar um e-mail).

### Aparência, segurança e manutenção
- 38 temas (marca Gestão Cultural Pro, premium claros e escuros, editores estilo Omarchy, retrôs) mais tema personalizado e acompanhamento do tema do sistema. **O contraste do texto é calculado automaticamente** e verificado por testes em todos os temas.
- Português, inglês e espanhol.
- Senha ao abrir o app (e digital no Android), backup e restauração criptografados, verificação de novas versões no GitHub ao abrir, semanal, mensal ou desativada.
- Instaladores: `.deb`, `.rpm`, `.AppImage`, `.pkg.tar.zst` (Arch, Manjaro, BigLinux, Omarchy), Windows (`.exe` e `.msi`) e Android (`.apk`).

### Limitações conhecidas
- **Outlook/Hotmail e Microsoft 365:** a Microsoft exige login OAuth para IMAP/SMTP. O núcleo já suporta XOAUTH2, mas o login pelo navegador ainda não está disponível; até lá, encaminhe o Outlook para outra conta conectada.
- Calendários do Google/Outlook são sincronizados em modo leitura (endereço ICS). Sincronização bidirecional (CalDAV/CardDAV) está planejada.
- Envios agendados, lembretes e campanhas rodam enquanto o app está aberto.
