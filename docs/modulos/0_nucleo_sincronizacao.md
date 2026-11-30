# Núcleo: sincronização sólida (prioridade 1)

Pedido do Nicolas, 18/11/2026: "antes de qualquer função nova, garantir que marcar, salvar e sincronizar entre os aparelhos não perca nada". Frente "01 · NUC-SINC · Salvamento e sincronização" (dona do núcleo desde 18/11).

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | C1 (fila sem conta sobe em nome de quem entra); C2 (prazo de 60 s por pedido); C3 (hora do futuro vira a de chegada; migração `20261118120000`); C4 e C5 (aviso de instalar; registros de outra pessoa) |
| Na main e no app de testes (28/11/2026) | o mesmo, mais `registrarVarios` (vários registros numa transação só, 24/11); testes de duas telas E1 a E4 estáveis (os commits d14525c e 9b6a7a0 já estão na main) |
| Parado / falta | C6 (item recusado sem saída); roteiro com cabo (seção 3): não sei se foi feito (conferir) |
| Levantamento e consertos de 29/11/2026 (etapa 8 da Fase 0), na branch `nucleo/sinc-solida-29-11` | seção 5: 13 casos (S1 a S13). Consertados: S3, S5, S1 e S2, S9, S7, S12, S6 e S4 (este com a migração `20261129200000`, ainda não aplicada em servidor nenhum). S8, S10 e S11 passados às frentes FVS, Front end e Projetos |

Próximo passo: o Professor aplica a migração do S4 no servidor de testes e confere no app de testes que o envio passa com o cabeçalho novo (`x-relogio-aparelho`); depois, o roteiro da seção 3 nos dois aparelhos, incluindo o relógio atrasado (passo 6, agora também para trás). No oficial, só com a aprovação do Nicolas.

Histórico (estado de 18/11, testes que faltavam, correções C1 a C5 e a proposta original de cada uma): docs/historico/0_nucleo_sincronizacao.md.

## 1. Auditoria do caminho marcar → aparelho → fila → envio → outro aparelho

O que já está bem feito (e tem teste):
- O registro e o item da fila são gravados juntos, numa transação só (`gravarPendente`). Ou entram os dois, ou nenhum.
- Reenvio não duplica (`upsert ... ignoreDuplicates`). Se o app fechar depois do envio e antes de limpar a fila, a próxima rodada reenvia sem duplicar (teste "reenviar o mesmo item").
- Foto: se o app fechar entre o envio do arquivo e o registro, o "já existe" do armazenamento é tratado como enviado (teste "reenvio não duplica").
- Token vencido, sem internet ou servidor fora: a fila para e tenta de novo, sem marcar erro (testes).
- Erro permanente marca só aquele item e a fila segue (teste).
- Sair, trocar de pessoa ou perder acesso nunca apaga o que ainda não foi enviado (`esquecerObra` e `esquecerTudoBaixado` só apagam `pendente = 0`; teste "outra pessoa entra").
- Recarregar no instante do toque: o diário em localStorage (`fvs/toques.ts`) refaz o toque (S3).
- Não há conflito de versão no sentido clássico: tudo é evento só de inclusão, e a situação sai do último evento.

Riscos encontrados, do mais grave para o menos grave:

| # | Risco | Onde | O que acontece | Gravidade |
|---|---|---|---|---|
| R1 | **Fila do modo sem conta nunca sobe** | `local.ts` cria um `usuario_local_id`; a fila é por `usuario_id` | Tudo o que foi marcado nos tablets com o .zip fica com o usuário local. Ao entrar com e-mail, `enviar(usuario real)` não acha esses itens. E, se achasse, o servidor recusaria, porque `usuario_id` tem que ser o logado. Já anotado em docs/03_APP_LOCAL.md como "para depois". | **Alta**: é exatamente a passagem do .zip para o servidor |
| R2 | **Envio travado prende tudo** | `inserir()` e `upload()` não têm prazo; `sincronizar()` roda numa cadeia, uma rodada depois da outra | Num 3G fraco, uma conexão que fica pendurada (sem erro e sem resposta) segura a rodada. Todas as seguintes ficam esperando até fechar o app. Na tela aparece "Sincronizando…" para sempre. | **Alta** em campo |
| R3 | **Relógio errado decide quem ganha** | `maisNovo()` compara `criado_em_dispositivo` | Dois aparelhos marcam o mesmo item: ganha o de hora mais tarde. Um tablet com o relógio adiantado 1 h "ganha" de uma correção feita depois em outro aparelho. Os dois mostram o mesmo resultado (não diverge), mas pode ser o resultado errado. Hoje existe só um aviso (`relogioAtrasado`, `horaNaFrente`). | Média |
| R4 | **Banco do aparelho apagado pelo Chrome** | `navigator.storage.persist()` | Sem o app instalado, o Chrome do Android pode apagar o IndexedDB quando falta espaço, e com ele a fila. O pedido só é feito quando o menu abre, e o Chrome pode negar sem avisar. A tela mostra "não (instale o app)", mas fica escondida no bloco "Este aparelho". | Média (alta se ninguém instalar) |
| R5 | **Fila de outra pessoa presa no aparelho** | a fila é por pessoa | A pessoa A marca sem internet e a pessoa B entra no mesmo tablet. A fila de A fica guardada, mas só sobe quando A entrar de novo, e ninguém vê que há itens dela parados. | Média |
| R6 | **Item recusado sem saída** | `marcarErro` | Acesso tirado ou valor inválido: o item fica "recusado" e só o botão "Tentar enviar de novo" o mexe. Se for permanente de verdade, fica para sempre na lista, sem um caminho de exportar ou descartar com registro. | Baixa (já aparece na tela) |
| R7 | **Foto grande** | a foto inteira vai num pedido só | `reduzirFoto` limita a 1600 px, então costuma ficar em uns 0,3 a 1 MB. Sem prazo (R2), uma foto num 3G pode travar a fila. Sem espaço no aparelho, `registrarArquivo` falha: a tela mostra o erro, mas a foto não fica guardada. | Média (junto com R2) |
| R8 | **Sessão vencida há dias** | refresh token | Se o refresh token for revogado (sair em outro lugar, conta desligada), a fila espera "Entrar de novo". Não perde nada, mas só avisa quando há internet. | Baixa |
| R9 | **Transação de mais de 5 min no servidor** | margem do cursor | Um registro gravado numa transação que durou mais de 5 min não chega aos outros aparelhos. No uso normal não acontece; um import grande pelo editor SQL pode causar. | Baixa |
| R10 | **Trocar o pacote (.zip) com fila pendente** | `gravarComoBaixado` | Só apaga linhas baixadas (`pendente = 0`), e a fila fica. Ficha que sai do pacote mas está em uso também fica. Não achei perda. | Baixa (conferir no teste) |
| R11 | **Duas abas no mesmo aparelho** | `navigator.locks` | A sincronização é uma por vez entre as abas; o registrar das duas abas vai para o mesmo IndexedDB. Não achei perda. | Baixa (conferir) |

## 3. Roteiro do fim de semana (celular e tablet no cabo)

Preparar (uma vez, no PC):
1. No celular e no tablet: Configurações > Sobre > tocar 7 vezes em "Número da versão". Depois, Opções do desenvolvedor > ligar a **Depuração USB**.
2. Ligar os dois no PC pelo cabo e aceitar "Permitir depuração".
3. No Chrome do PC, abrir `chrome://inspect/#devices`. Os dois aparelhos aparecem. "Inspect" abre o DevTools de cada um, com a aba **Application > IndexedDB > sistema-obra** (tabelas `fila` e `registros`) e a aba **Network**, onde dá para pôr "Offline" sem mexer no Wi-Fi.
4. Nos dois aparelhos: abrir o site (https://sistema-obra-1po.pages.dev), passar pelo Access, **instalar o app** e entrar com e-mail. Um aparelho com o Nicolas; o outro com um segundo e-mail liberado na Obra Exemplo (EXE) pela tela Pessoas da obra (papel campo).
   - Antes: as plantas de teste da EXE precisam estar publicadas (terminal "plantas de teste EXE": e-mail e código do Nicolas). Sem elas a FVS não tem onde marcar. No menu, "Plantas no aparelho: X de Y" tem de chegar a Y de Y nos dois aparelhos antes de começar.
5. Planilha de registro, uma linha por passo: `passo | aparelho | hora | fiz | esperava | aconteceu | print | ok/falha`. Na falha: print da tela e, no DevTools, o número de itens da `fila` e o texto do erro do Console.

Passos (o que conferir em cada um):
1. **Básico**: no celular, com internet, marcar C no item 1 de P1. Conferir: em até 1 min aparece "Sincronizado" e a fila fica em 0. No tablet, "Sincronizar agora": P1 item 1 em C.
2. **Sem internet**: no celular, Network > Offline. Marcar 10 itens em peças diferentes e 1 NC com foto. Conferir: a fila mostra 11 ou mais itens, nada some da tela, e a barra diz "Sem internet".
3. **App fechado**: com o celular ainda offline, fechar o app de verdade (arrastar para fora dos recentes) e abrir de novo. Conferir: as 11 marcações continuam na tela e a fila tem o mesmo número.
4. **Volta da internet**: tirar o Offline. Conferir: em até 1 min a fila zera; no tablet, os 11 aparecem, com a foto.
5. **Mesma peça nos dois**: celular e tablet offline, os dois marcam o item 3 de P2 (celular NC, tablet C, um minuto depois). Ligar o celular primeiro, depois o tablet. Conferir: os dois aparelhos mostram o **mesmo** resultado (o mais recente, C) e o histórico do item mostra os dois.
6. **Relógio errado** (R3): no tablet, pôr a hora 1 h para frente. Marcar NC no item 4 de P2. No celular, marcar C depois. Sincronizar os dois. Conferir: vence o C do celular, que foi marcado depois (correção C3: o servidor troca a hora do futuro pela de chegada). No histórico do item, o NC do tablet aparece com a hora em que chegou ao servidor, não com a hora adiantada. Ao terminar, voltar o relógio do tablet para automático.
7. **Recarregar no toque**: no celular, tocar num item e logo em seguida puxar para recarregar. Conferir: a marcação está lá.
8. **Foto grande sem internet**: celular offline, 3 NC com foto da câmera. Ligar a internet com sinal fraco (Network > "Slow 3G"). Conferir: sobe sem travar. Com o prazo (C2), um pedido que não responde desiste em 60 s (foto: mais 1 s a cada 16 kB) e a barra mostra "Não foi possível sincronizar agora…", tentando de novo sozinha. "Sincronizando…" por mais de 3 min é falha: anotar.
9. **Login vencido**: no DevTools, Application > Local Storage > apagar a chave `sistema-obra-sessao`, marcar algo e recarregar. Conferir: aparece "Entrar de novo", nada some, e depois de entrar a fila sobe.
10. **Outra pessoa no mesmo aparelho**: no tablet, offline, marcar 2 itens; sair; entrar com o outro e-mail; voltar ao primeiro. Conferir: os 2 itens do primeiro sobem.
11. **Do .zip para o login** (R1): num aparelho no modo sem conta (com o .zip), marcar 3 itens e depois entrar com e-mail. Sincronizar. Conferir: os 3 chegam ao outro aparelho em nome de quem entrou (correção C1) e a fila do aparelho zera. Só vale se a obra do .zip for a mesma do servidor (EXE); de outra obra, o servidor recusa e os 3 aparecem na lista de recusados, sem sumir.
12. **Sem instalar** (R4): no Chrome comum, sem instalar, abrir "Este aparelho" no menu e anotar "Dados protegidos: sim ou não".

## 4. Correção que falta (núcleo: precisa do ok do Nicolas)

6. **C6 (R6)** Para item recusado: "Salvar para o administrador" (gera um arquivo) antes de qualquer descarte. Baixa prioridade.

As correções C1 a C5 estão feitas e na main (texto completo no histórico). Testes: `app/testes/sincronizacao_solida.test.ts`, `app/testes/sincronizacao_duas_telas.e2e.test.ts` e `app/testes/guarda_integracao.test.ts`.

## 5. Levantamento de 29/11/2026 (etapa 8 da Fase 0: "fila, conflito entre dois aparelhos, nada some")

Pedido do Nicolas pelo Professor, 29/11: "sincronização sólida". Parte 1: só levantamento e testes; nenhum comportamento mudou. Lido em `app/src/nucleo/` (sincronizacao, banco_local, conta, usarSincronizacao, erros, tabelas, plantas_offline), `fvs/dados.ts`, `fvs/toques.ts`, `fvs/telas/ModuloFvs.tsx` e `TelaPlanta.tsx`, `projetos/pedido_autodoc.ts` e `PedidoAutodoc.tsx`, `vite.config.ts`. Nenhuma consulta a servidor.

Testes novos (`it.fails` = falha hoje, de propósito; quando o conserto entrar, vira `it`):
- `app/src/nucleo/sincronizacao_casos.test.ts` (servidor falso, roda no PC): S1, S2, S3.
- `app/src/nucleo/plantas_offline_casos.test.ts` (roda no PC): S5.
- `app/testes/sincronizacao_solida.test.ts` (PostgREST de verdade, roda no GitHub): S4 e S1.

Classes: **perde** (o registro some), **errado** (nada some, mas vale o registro errado), **trava** (um problema segura o que vem depois), **recusado** (fica parado sem precisar, até alguém mexer), **atrasa**, **aviso** (a tela diz algo errado), **ok**.

| Caso | O que acontece hoje | Avisa? | Teste | Classe | Conserto proposto | Mexe em |
|---|---|---|---|---|---|---|
| S3. Registro que dá erro 500 em toda rodada (gatilho com defeito, consulta que estoura o tempo do banco) | 5xx é "transitório": a fila para nele e tenta de novo para sempre. Tudo o que foi marcado depois, em todas as obras da pessoa, nunca sobe | "Não foi possível sincronizar agora", sem dizer qual registro | `sincronizacao_casos` S3 | **trava** | Contar as rodadas com 5xx no mesmo lote. Depois de 5 seguidas, mandar um por um; o que continuar falhando fica recusado, com o motivo ("o servidor falhou 5 vezes neste registro"), e a fila segue. Sem internet e sem resposta (prazo) não contam | núcleo; contrato (regra do erro transitório) |
| S5. Planta com linha em `arquivos` e sem o arquivo no armazenamento (o servidor responde 400 "Object not found") | O download das plantas para nessa planta, e as seguintes não baixam. Depois de um erro o menu não tenta de novo sozinho. O texto diz "Confira a internet", que não é o motivo | sim, com o motivo errado | `plantas_offline_casos` S5 | **trava** (as plantas seguintes ficam sem uso offline) | Pular a planta que falta e seguir com as outras. Para 400/404 do armazenamento: "Esta planta não está no servidor. Avise o escritório." | núcleo (`plantas_offline.ts`) e FVS (`baixarArquivo` em `fvs/dados.ts`) |
| S4. Relógio do aparelho **atrasado** | O C3 só trata o adiantado. Hora do passado fica como veio (parece marcação feita sem internet): uma correção feita depois num aparelho 1 h atrasado perde para a marcação de antes. Os dois aparelhos mostram o mesmo, mas o errado. O histórico tem os dois | só o aviso de relógio que já existe | `sincronizacao_solida` S4 (GitHub) | **errado** | No envio, o app manda num cabeçalho a hora do aparelho naquele instante. O gatilho soma a diferença (hora do servidor menos hora do aparelho) a `criado_em_dispositivo` quando ela passar de 2 min. Cobre atrasado e adiantado, mesmo com marcação feita sem internet, desde que o relógio não seja acertado entre marcar e enviar | núcleo, **migração** (gatilho do núcleo), contrato. É regra de quem vence: pede o ok do Nicolas, como o C3 |
| S1. Registro numa tabela que o servidor ainda não tem (migração não aplicada; tabela atrás de chave, como `fvs_nomes_recinto` e os cadastros do Projetos, ligada antes da hora) | 404 vira "permanente": o registro fica recusado. Mesmo depois da migração, só sobe se alguém tocar em "Tentar enviar de novo". As outras tabelas seguem | sim, como recusado, com a mensagem em inglês | `sincronizacao_casos` S1 (2 testes) e `sincronizacao_solida` S1 | **recusado** | 404 de tabela (PGRST205, 42P01) e coluna desconhecida (PGRST204, que também aparece nos segundos depois de uma migração, antes de o PostgREST reler o esquema) passam a "esperar": a tabela é pulada nesta rodada, o registro fica pendente e as outras seguem. Não pode virar "transitório", porque aí pararia a fila inteira. A tela diz "N registro(s) esperando o servidor ser atualizado" | núcleo; contrato |
| S2. Baixa de tabela que o servidor não tem | Cada rodada termina com erro: a barra nunca chega a "Sincronizado" (a última sincronização não é gravada), mesmo com o resto em dia | sim, aviso falso permanente | `sincronizacao_casos` S2 | **aviso** | Na baixa, o 404 de tabela não conta como erro da rodada. Fica anotado no aparelho, para o menu "Este aparelho" | núcleo |
| S12. App antigo (não atualizado) com servidor novo | O app só se atualiza quando a pessoa toca em "Atualizar" (`registerType: 'prompt'`). Se uma migração tirar ou renomear uma coluna, ou criar coluna obrigatória sem valor padrão, o envio do app antigo é recusado para sempre | recusado, sem dizer "atualize o app" | não (é regra de migração) | **recusado** | Regra no contrato: em tabela sincronizada a migração só acrescenta (coluna nova com valor padrão ou que aceita vazio; nunca apagar nem renomear). Recusa por coluna (PGRST204, 23502) mostra "Atualize o app" | contrato; núcleo (texto) |
| S7. Foto (e assinatura, laudo, IFC) gravada numa transação e a linha que a liga gravada em outra (`registrarArquivo` e depois `registrar`, em todos os módulos) | Se o app fechar entre as duas (milissegundos), a foto sobe sem ligação: a NC fica sem foto | não | não (precisa da função nova) | **perde** (a ligação da foto; raro) | `registrarArquivo` aceita junto as linhas que dependem do arquivo, na mesma transação | núcleo; contrato (biblioteca); os módulos passam a usar |
| S6. Dados do navegador apagados (pela pessoa, ou pelo Chrome sem o app instalado e com o aparelho sem espaço) | A fila inteira some | só o C4 (instale o app) | não dá (fora do app) | **perde** | Com fila parada há mais de 1 dia, oferecer "Guardar uma cópia" na pasta do aparelho (o mesmo caminho do modo sem conta, `pasta_salvamento.ts`) | núcleo; contrato |
| S8. Toque anotado no diário (`fvs/toques.ts`) que não pôde ser refeito ao reabrir | A anotação é apagada do mesmo jeito; só fica um erro no console | não | não | **perde** (raro: só quando a regravação falha) | Manter a anotação até dar certo e avisar na tela | FVS |
| S9. Achado de campo: "1 registro(s) esperando envio" por uns 2 min | A FVS não pede envio depois do toque (o Concreto pede). O contador só muda no fim de cada rodada, e a rodada roda a cada 1 min na planta e a cada 5 min fora dela (1 min com fila). O outro aparelho só vê depois de 1 a 5 min, mais a baixa dele | sim | não (precisa de tela; fica para o teste de duas telas) | **atrasa** | O núcleo avisa a cada `registrar`. `usarSincronizacao` reconta na hora e roda uma rodada 3 s depois do último toque (junta toques seguidos). Vale para todos os módulos | núcleo; contrato (quando a sincronização roda) |
| S10. Achado de campo: aviso "sem internet" grudado no contador (bancada da FVS) | Sem internet, a faixa curta da planta mostra só "sem internet" e esconde "N a enviar". "Online" vem do navegador e só muda nos eventos de rede e no começo de cada rodada. Não reproduzi na bancada (sem teste de tela nesta parte) | — | não | **aviso** | Mostrar os dois juntos ("sem internet · 3 a enviar"). Conferir na bancada o que o testador viu | FVS / Front end |
| S11. Achado de campo: Projetos "Não consegui ver o último pedido" | Leitura direta no servidor, uma vez ao abrir, sem tentar de novo. Provável: pedido feito antes de o login ser conferido, ou com o token vencido quando o app volta do segundo plano (não confirmado sem servidor). O pedido em si não se perde | sim, aviso falso | não | **aviso** | Tentar de novo quando a sessão ficar ok, quando o app volta para a frente e em erro 401 ou de rede | Projetos |
| S13. Sair com fila cheia e a pessoa não voltar mais ao aparelho | A fila fica guardada e o C5 mostra "de outra pessoa", mas só sobe se ela entrar ali de novo | sim (C5) | `fila_de_outros`, R5 | **atrasa** | É o C6 (exportar para o administrador) | núcleo |

Conferidos e **ok** (com teste): gravação do registro e da fila juntos; reenvio sem duplicar (app fechado entre o envio e a confirmação); foto já enviada ("já existe" = enviada); erro no meio do lote (só o inválido fica recusado); token vencido e sem internet (para e tenta depois); pedido pendurado (C2); dois aparelhos na mesma peça terminam iguais (R3); relógio adiantado (C3); troca de obra (o envio manda a fila de todas as obras da pessoa); sair e outra pessoa entrar (R5, C5); fila sem conta ao entrar (C1); "Confirmar OK em todos" recarregado no meio (refeito só nos vazios, sem duplicar); acesso tirado com fila (recusado com motivo; C6 aberto); duas abas (uma sincronização por vez).

Ordem dos consertos (parte 2, um por commit, cada um com o teste virando `it`): S3, S5, S1 com S2, S4 (depois do ok do Nicolas), S9, S7, S12, S6. S8, S10 e S11 são das frentes FVS, Front end e Projetos (o núcleo só avisa).

### Consertos de 29/11/2026 (parte 2, liberada pelo Professor)

| Caso | Commit | O que mudou | Teste |
|---|---|---|---|
| S3 | 353bca7 | 5xx no mesmo registro por 5 rodadas seguidas: o lote vai um por um, o que falha fica recusado com motivo, o resto segue | `sincronizacao_casos` (3) |
| S5 | 4493529 | planta sem arquivo no servidor é pulada; mensagem "não está no servidor, avise o escritório" | `plantas_offline_casos`, `erros` |
| S1, S2 | ae064d6 | tabela ou coluna que o servidor não tem: espera na fila, sobe sozinha depois da migração; a baixa não acusa erro; o menu mostra quantos esperam | `sincronizacao_casos` (5), `sincronizacao_solida` S1 |
| S9 | a836b6f | o núcleo avisa a cada registro; rodada 3 s depois do último toque, contador na hora | `depois_do_toque` |
| S7 | b841bff | `registrarArquivoCom`: arquivo e linhas ligadas numa transação (foto de NC da FVS já usa; os outros módulos ficam com as frentes) | `arquivo_com_ligadas` |
| S12 | 68e14d0 | contrato: migração de tabela sincronizada só acrescenta | `migracoes_so_acrescentam` |
| S6 | e006820 | aviso de fila parada há mais de 1 dia, "Guardar uma cópia" e "Restaurar uma cópia" | `copia_fila` |
| S4 | (este) | cabeçalho `x-relogio-aparelho` no envio; o gatilho corrige o erro do relógio acima de 2 min (migração `20261129200000`, não aplicada) | `testes_nucleo_relogio_envio.sql` (7), `sincronizacao_solida` S4, `sincronizacao_casos` |

Não conferido aqui: as telas novas do menu com conta (aviso de fila parada, "Restaurar uma cópia", "esperam o servidor") não foram abertas no navegador, porque precisam do servidor; e os testes de integração (S1 e S4 com PostgREST) só rodam no GitHub.

### S4: regra da correção do relógio (reforço de 29/11, pedido do Professor)

- **Quando corrige:** o erro do relógio, medido no envio (hora do servidor menos o cabeçalho `x-relogio-aparelho`), passa de 2 min e fica abaixo de 5 anos.
- **De quanto:** exatamente esse erro, somado a `criado_em_dispositivo`. Uma marcação feita sem internet também volta à hora real, se o relógio não foi acertado entre marcar e enviar.
- **Limite de 5 anos, por quê:** relógio desacertado no uso (fuso, hora de verão, bateria que voltou dias ou meses, ano digitado errado) fica muito abaixo disso. Erro de décadas é relógio zerado (1970) ou cabeçalho estranho: aí a hora da própria marcação já não presta, e somar décadas não dá uma hora em que se possa confiar. Nesses casos vale a regra de antes (hora do passado fica; a do futuro vira a chegada). O custo do limite: um aparelho zerado em 1970 continua perdendo para os outros, como hoje.
- **Nunca recusa:** cabeçalho torto (data que não existe, como 31/02; texto; vazio; JSON torto) é ignorado, num bloco de exceção à parte, e o registro entra sem correção. O bloco só roda quando o cabeçalho veio.
- **O que não muda:** tabela sem `criado_em_dispositivo` (obras); restauração do backup (gatilhos desligados, horas como estão); app antigo e editor SQL (sem cabeçalho).
- **No aparelho que marcou,** a tela mostra a hora dele até a próxima baixa, quando chega a corrigida; os outros aparelhos já recebem a corrigida.
- Testes: `supabase/testes/testes_nucleo_relogio_envio.sql` (18 checagens).

**Auditoria (feita em 30/11, decisão do Nicolas: "o servidor guarda a hora original quando corrige. Pode ser."; migração `20261130090000_nucleo_correcoes_relogio.sql`, testes em `supabase/testes/testes_nucleo_relogio_auditoria.sql`):** como proposto abaixo, com a hora que ficou no registro (`hora_corrigida`) a mais. A gravação fica num bloco de exceção próprio (falha nunca recusa o registro), passa pela função `nucleo.anotar_correcao_relogio` (security definer: quem envia não tem acesso à tabela) e o backup lê pela `correcoes_relogio_para_backup` (só admin), que vai para `correcoes_relogio/` do zip e volta na restauração. A proposta, como foi:

**Proposta de auditoria (de 29/11):** hoje a hora original que o aparelho mandou se perde quando há correção. Jeito barato: uma tabela só do servidor, `nucleo.correcoes_relogio` (tabela, registro_id, obra_id, usuario_id, dispositivo_id, hora_do_aparelho, desvio, recebido_em), preenchida pelo mesmo gatilho só quando corrige. Ela não desce aos aparelhos, não tem acesso pela API, e só o admin lê pelo editor SQL ou pela exportação.
- **Custo:** uma inclusão a mais por registro corrigido, e só de aparelho com relógio errado (a maioria não paga nada). Uns 150 bytes por linha: um tablet 1 h atrasado que marca 2.000 itens num dia gera cerca de 300 kB por dia no banco.
- **Sem mudança no app** e sem mudar o formato das tabelas dos módulos. Uma migração do núcleo; a exportação e o backup passam a levar a tabela se o Nicolas quiser.
- **Alternativa mais barata:** uma linha por aparelho e por dia (desvio mínimo e máximo, quantos registros). Mas aí não dá para dizer, registro por registro, qual era a hora original.

### Ajustes depois do CI do PR #84 (29/11)

- **S9, contador "a enviar":** com conta, aparece logo depois do toque e fica até o envio, mesmo com o servidor fora do alcance (é o que espera de verdade). Sem conta não aparece: as telas já escondiam o aviso quando `local` é verdadeiro, e agora a contagem lê o modo sem conta junto, para o toque não chegar antes da primeira rodada. A bancada da FVS é uma pessoa com conta e servidor fora do alcance (como a do Concreto, que já esperava "esperando envio"): o teste lê o avanço sem a linha do envio e confere o "1 a enviar" na hora. O `local.e2e` confere que, sem conta, a planta não mostra "a enviar" depois do toque.
- **S2, tabela que falta na baixa:** a rodada termina sem erro, as outras tabelas baixam e a que falta fica em `tabelasAusentes`. O hook guarda em `servidorSemTabelas` e o menu mostra a linha `baixa-tabelas-ausentes` ("parte do app ainda não está no servidor"). O teste contra o PostgREST foi atualizado para essa regra.

### Achados do revisor no PR #84 (30/11)

- **Restaurar a cópia com conta** (`copia_fila.ts`, `restaurarCopiaComConta`): o .obra é JSON compactado e editável. O aparelho aceita só obra que já está na lista do login, e a obra entra como o login a conhece (o `papel` do arquivo não vale). As `fichas_modelo` do arquivo não entram (com conta, a ficha vem do servidor). Cada registro tem de ser da mesma pessoa do arquivo, e todos entram em nome de quem está logado. Registro de outra obra escondido no arquivo fica de fora (vale também no modo sem conta). Testes com arquivo montado à mão: `copia_fila_restaurar.test.ts`.
- **"Guardar uma cópia"**: aviso de que o arquivo leva as fotos e o e-mail e não deve ir por grupo.
- **CI**: `baixar_postgrest.py` fixa o sha256 do v13.0.7 (o mesmo pelas duas fontes) e confere antes de gravar e antes de usar o cache; versão sem sha fixado para. O segredo `NOMES_PROIBIDOS` sai do job inteiro e fica só nos passos que compilam ou conferem o site (compilação, sem integrações, telas).

