# FVS no computador (desenho de 29/11/2026; respostas do Nicolas no mesmo dia)

Pedido do Nicolas (29/11, pelo Professor): no PC, mudar as fichas (texto, incluir e tirar item), aprovar em lote, ver por ambiente e por local, selecionar uma área inteira, "mais controle", tudo com log; e uma parte de extrair PDF, "organizados em lista, com abas", num "esquema de pastas".

Regras do protótipo:
- Só em tela de PC (1100 px ou mais **e** mouse, a mesma consulta da versão PC, `pc/versao_pc.ts`) e só para gestor ou admin da obra.
- Celular e tablet ficam como estão. O tablet deitado tem 1280 px, mas é de toque: não vê a entrada.
- Atrás da chave `FVS_PC_LIGADO` (`app/src/fvs/pc/ligado.ts`), ligada só no build de testes (`VITE_TESTE_MODULOS_FORA_DO_MENU=1`). Desligada, a entrada some e a tela não abre.
- Sem migração, sem mexer no núcleo nem na sincronização.
- Entrada: "FVS no computador" no início da FVS (`fvs-entra-pc`).

## Resumo dos quatro pedaços

| Pedaço | O que já existe | Só com tela | Pede migração |
|---|---|---|---|
| **C. Visão por local** | situação por peça (`situacao.ts`), lista de NC, planilha da situação, indicadores do PC | **tudo** (protótipo pronto) | não; o nível "setor" na árvore pede ligar peça a setor (ver abaixo) |
| **B. Conferir em lote** | `marcarLote` e `desfazerLote` (pincel e etapa inteira da planta), `lote_id` em `fvs_eventos` | **tudo** (gravando; C ou NA, só o engenheiro) | não |
| **A. Editor de fichas** | `fichas_modelo` com revisão (linha nova por revisão); peça marcada fica na revisão dela (`fichaDaPeca`); editor de ficha da Nova obra (antes de publicar) | quase tudo: gravar a revisão nova é uma linha nova em `fichas_modelo` (**gravando**) | só o **motivo** (coluna; migração 20261129170000, não aplicada) |
| **D. Documentos emitidos** | PDF pela folha padrão (`telas/folha_pdf.ts`, `ExportarPdf.tsx`), PDF da FVS (`fvs/pdf.ts`), planilha .csv | a árvore de pastas e gerar os PDFs (**gravando**) | **sim**: `fvs_documentos_emitidos` (migração 20261129180000, não aplicada) |

## C. Visão por local (protótipo pronto)

- **Árvore à esquerda:** pavimento → grupo → local. Na estrutura, o grupo é o tipo de peça (Pilares, Vigas, Lajes); nos ambientes, o apartamento ou a área comum.
  - Cada nível mostra "liberados/total", as NC e uma barra com as cores da planta (vermelho, laranja, azul, verde, cinza).
  - A situação é a da ficha escolhida no topo, com as mesmas contas da planta (`situacaoDaPeca`, com a concretagem para pilar, viga e laje).
- **Meio:** a tabela do pavimento ou grupo em foco, com as colunas local, grupo, situação, itens sem marcação e última marcação (quem e quando).
  - Marcação feita em lote leva a etiqueta "em lote".
  - Local numa revisão antiga da ficha mostra "rev. N". Local com ficha aberta do sistema oficial mostra "ficha aberta".
- **Ficha:** abre na última escolhida nesta obra (`ficha_lembrada.ts`, a mesma da planta de ambientes).
- **Código:** `app/src/fvs/pc/arvore.ts` (contas, com teste) e `TelaFvsPc.tsx` (tela).
- **Falta para o nível "setor":** a peça não tem setor no banco (`elementos` não tem `setor_id`). Ela só aparece num trecho de prancha pelo pacote da planta. Hoje a árvore pula o setor.
  - Para pôr o setor: ler o trecho de cada peça pelos pacotes no aparelho (só tela, mas só funciona com as plantas baixadas)...
  - ...ou gravar o setor na peça ao publicar a planta (pipeline + migração do núcleo, decisão do Professor).

## B. Conferir em lote (protótipo pronto)

- Escolher na árvore um pavimento, um grupo ou locais soltos (caixas de marcar em cada nível) e os itens da ficha (por etapa ou um a um).
- **Conforme (C) ou não se aplica (NA)**, escolhido na confirmação: um dos dois por lote, nunca os dois no mesmo item. Só nos itens ainda sem marcação; item já marcado (C, NA ou NC) fica como está. **Reprovação nunca em lote**: uma a uma, na planta, com o motivo.
- **Só o engenheiro** (gestor ou admin da obra) confere em lote (`podeConferirEmLote`, `pc/ligado.ts`). A tela só abre para ele e confere de novo antes de gravar. O banco não distingue: o pincel da planta também grava `lote_id` e é de campo.
- **Confirmação antes:** quantas marcações, em quantos locais, a lista dos itens e dos locais.
  - Também diz os que ficam de fora: local com ficha aberta do sistema oficial (a marcação dele vai na ficha aberta, pela planta) e local que já tem tudo marcado.
- **Cada local ganha o seu registro normal** em `fvs_eventos`, como o pincel da planta: quem, aparelho e hora pelo núcleo, e o mesmo `lote_id` em todos.
  - A marca "em lote por <pessoa>, hh:mm" sai daí, sem coluna nova.
  - O sistema oficial vê marcações comuns: a lista de lançamento e o CSV não mudam.
- **Lotes da obra:** a lista dos lotes, do mais novo para o mais velho (quem, quando, ficha, locais e marcações).
  - "Desfazer o lote" grava um registro novo vazio em cada item que ainda está como o lote deixou (`desfazerLote`). Nada se apaga.
  - Item que alguém mudou depois do lote fica como está. O lote desfeito continua na lista com "desfeito".
- Vale também para os lotes do pincel e da etapa inteira, feitos na planta.

## A. Editor de fichas (gravando, aba "Fichas")

**Onde as fichas moram:**
- Tabela `fichas_modelo` (`supabase/migrations/20261104100000_fvs.sql`): `codigo`, `titulo`, `revisao`, `aplica_a`, `itens` (jsonb: `n`, `etapa`, `titulo`, `descricao`, `dispositivo`, `tolerancia` e marcas do app). Uma linha por revisão (único por obra + código + revisão). Só gestor inclui.
- No modo sem conta, elas vêm do pacote da obra (`nucleo/pacote_obra.ts`), com id fixo por código e revisão.
- Os registros apontam para a linha da revisão (`fvs_eventos.ficha_id`) e para o número do item (`item` = `n`).

**Como funciona (respostas de 29/11):**
- **É cópia de trabalho da obra.** A PVS oficial do PBQP-H continua na lista mestra (módulo Documentos). A aba diz isso no topo e na confirmação.
- **Ficha editada vira revisão nova:** linha nova em `fichas_modelo` (`revisao` + 1: "0" → "1", "R03" → "R04"), `origem = 'app'` e o `motivo`. A anterior fica inteira.
- **O local já começado termina na revisão antiga** (regra de hoje, `fichaDaPeca`). Local novo, ou sem marcação, abre na nova. A confirmação diz quantos locais já começaram na revisão atual.
- **Número de item nunca se reaproveita:**
  - item tirado sai da revisão nova, e o número dele não volta ("Pôr de volta" só antes de publicar);
  - item novo ganha o próximo número livre (maior `n` de todas as revisões + 1);
  - texto mudado mantém o número.
- **O que se edita:** título da ficha; de cada item, etapa, texto e descrição; incluir, tirar e mudar a ordem. As marcas do app (concretagem, rastreio, parte) seguem com o item. `aplica_a` não muda aqui.
- **Quem, quando e o quê:** quem e quando vêm na linha (núcleo). O motivo é obrigatório (3 a 500 letras). "O quê" é a diferença entre duas revisões, calculada na tela (`diferenca`, `editor_ficha.ts`): título, item incluído, tirado, texto antes/depois, ordem. A lista "Revisões" mostra tudo isso de cada revisão.
- **Só o engenheiro** (gestor ou admin) publica: a tela confere e o banco também (só gestor inclui em `fichas_modelo`).
- **Migração** `20261129170000_fvs_fichas_motivo.sql`: só a coluna `motivo`, com o check (obrigatório quando `origem = 'app'`). Teste SQL `supabase/testes/testes_x_fvs_fichas_motivo.sql`. **Não aplicada em servidor nenhum.**
- **Sincronização:** `fichas_modelo` já sincroniza; nada muda em `app/src/nucleo/`. A revisão nova chega aos aparelhos no próximo sincronizar. Num servidor sem a migração, a linha com `motivo` volta com erro: por isso a aba fica atrás da chave.
- **Cuidado que fica:** o script do PC (`pipeline/fvs/publicar_fichas.py`) pula ficha com código e revisão que já existem. Se ele publicar depois uma revisão com o mesmo nome de uma feita no app, a do script não entra.
- **Código:** `app/src/fvs/pc/editor_ficha.ts` (contas, com teste) e `EditorFichas.tsx` (tela).

## D. Documentos emitidos (gravando, aba "Documentos")

**Resposta 6 do Nicolas:** guardar a lista (o quê, filtro, até quando, quem, quando) e gerar de novo igual; **não guardar o arquivo**.

- **Pastas** (o esquema de que ele gosta): obra → pavimento → grupo → ficha. O nível setor espera a resposta 5.
  - Pavimento: o relatório do pavimento em cada ficha que vale nele.
  - Grupo: o relatório do grupo em cada ficha.
  - Ficha do grupo: o relatório do grupo nessa ficha e, de cada local, a **ficha do local** (itens, resultado, rodada, quem, quando, observação, "em lote") e o **histórico do local** (todos os registros, inclusive os desmarcados e os lotes).
  - Cada pasta mostra também os documentos já emitidos nela.
- **Emitidos:** a lista de tudo o que saiu, do mais novo para o mais velho, com filtro por tipo, pessoa e dia, e "Gerar de novo" em cada um.
- **Retrato:** o documento entra com as marcações feitas até a hora da emissão (`ate`) e com a revisão da ficha (`ficha_id`, não o código). Como os registros da FVS nunca se apagam, o mesmo filtro e o mesmo `ate` dão o mesmo documento. O cabeçalho sai com a mesma hora e a mesma pessoa.
  - **Limite:** a hora é a do aparelho em que a marcação foi feita. Marcação feita antes da emissão, num aparelho que só sincronizou depois, entra no "gerar de novo" (ela existia, só não tinha chegado).
  - A concretagem (verde de pilar, viga e laje) é a de agora, não a da hora do retrato.
- **PDF:** a folha padrão (`telas/folha_pdf.ts`, `ExportarPdf.tsx`) pelo Imprimir do navegador ("Salvar como PDF"), com o cabeçalho da obra, quem gerou e quando, e o rodapé "VIGA · FVS". O logo VIGA no cabeçalho é mudança no componente comum da folha (frente Front end): fica como pedido, não mexi.
- **Migração** `20261129180000_fvs_documentos_emitidos.sql`: tabela `fvs_documentos_emitidos`, só inclusão (`preparar_tabela(..., 'campo', 'nenhuma')`): `tipo` (pavimento, grupo, ficha_local, historico_local; reprovacoes e lotes já aceitos para depois), `titulo`, `filtro` jsonb (objeto), `ate`, e as colunas do núcleo (quem, aparelho, quando). Teste SQL `supabase/testes/testes_x_fvs_documentos_emitidos.sql`. **Não aplicada em servidor nenhum.**
- **Sincronização (só com a chave):** `app/src/fvs/tabelas.ts` ganhou `DOCUMENTOS_EMITIDOS_LIGADO` (= `FVS_PC_LIGADO`) e `TABELAS_FVS_DOCUMENTOS`. Em `app/src/nucleo/tabelas.ts` mudam três linhas: o import (linha 9) e um bloco `...(DOCUMENTOS_EMITIDOS_LIGADO ? ...)` em `TABELAS_SINCRONIZADAS` e em `BLOCOS_SINCRONIZADOS`, logo depois do bloco dos cadastros do Projetos (o nome de recinto continua por último). Desligada, a tabela fica fora.
- **Pode virar genérica do núcleo** (Concreto e Projetos também emitem): `documentos_emitidos` com a coluna `modulo`. Decisão do Professor.
- **Código:** `app/src/fvs/pc/documentos.ts` (pastas, retrato, folhas, com teste) e `DocumentosFvs.tsx` (tela).
- **Falta:** os tipos "reprovações em aberto" e "lotes de um período" (a tabela já aceita).

## Testes do protótipo

- `app/src/fvs/pc/arvore.test.ts`: árvore, revisão antiga, lote só nos vazios, ficha aberta de fora, lotes e desfazer, lote de NA, quem confere em lote, quem vê.
- `app/src/fvs/pc/editor_ficha.test.ts`: nome da revisão nova, número de item que não volta, diferença, o que impede publicar, a linha nova.
- `app/src/fvs/pc/documentos.test.ts`: pastas, retrato (gerar de novo igual), relatório do pavimento e do grupo, histórico, lista por pasta, a tabela só com a chave.
- `supabase/testes/testes_x_fvs_documentos_emitidos.sql`: quem emite, só inclusão, tipos, filtro objeto, "até quando" obrigatório, leitura não emite.
- `supabase/testes/testes_x_fvs_fichas_motivo.sql`: motivo obrigatório na revisão do app, limites, mesma revisão duas vezes, campo e leitura não publicam.
- `app/testes/fvs_pc.e2e.test.ts`, na bancada em 1280 com mouse: abrir, escolher o pavimento, confirmar (cancelar não grava), gravar C, ver "em lote" e o lote, desfazer, gravar NA; editar a ficha (texto, tirar, incluir, motivo), publicar a revisão nova e ver o histórico; documentos em pastas (ficha do local e relatório do pavimento), a lista com filtro e "gerar de novo" saindo igual.
  - Sem a entrada: chave desligada, celular 375 e tablet de toque 1280.
- Prints fora do repositório (pasta Frontend do PC do Nicolas, `fvs_pc_2026-11-29`).

## Respostas do Nicolas (29/11/2026, "Segue as sugestões", pelo Professor)

1. Lote: C e NA (um dos dois por lote). Reprovação nunca em lote.
2. Em lote só o engenheiro (gestor); o registro diz que foi em lote.
3. A ficha editada no app é **cópia de trabalho da obra**; a PVS oficial do PBQP-H continua na lista mestra (módulo Documentos). O editor diz isso na tela.
4. Ficha mudou no meio: o local já começado termina na revisão antiga (regra de hoje).
5. Setores: **ainda sem resposta**. A árvore fica como está (sem o nível setor).
6. PDF emitido: guarda a lista (o quê, filtro, até quando, quem, quando) e gera de novo igual; não guarda o arquivo.

## Perguntas como foram feitas

1. **Lote só de C?** Reprovação fica uma a uma, com motivo, como diz a diretriz. NA em lote (ex.: "não se aplica a este pavimento") também pode, ou só C?
2. **Quem pode conferir em lote:** só gestor (engenheiro), ou também o estagiário/campo pelo PC? A conferência em lote vale como inspeção feita, sem ter ido a cada local?
3. **Ficha editada no app:** é a mesma PVS do PBQP-H (documento controlado, com revisão aprovada na lista mestra) ou uma cópia de trabalho da obra?
   - Se for a PVS, quem aprova a revisão e se ela precisa ir para a lista mestra do módulo Documentos antes de valer.
4. **Local em andamento quando a ficha muda:** continua na revisão antiga até liberar (regra de hoje), ou passa para a nova nos itens que faltam?
5. **Árvore por setor:** os setores que ele quer são os trechos de prancha (como estão no banco) ou os "locais" do sistema oficial (Construpoint)? Isso decide de onde vem o nível setor.
6. **PDF emitido:** basta a lista (quem, quando, o quê, e gerar de novo igual) ou ele quer o arquivo guardado (ex.: para mandar ao cliente ou assinar)?
