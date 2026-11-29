# FVS no computador (desenho de 29/11/2026, para o Nicolas aprovar)

**É proposta, não decisão.** Pedido do Nicolas (29/11, pelo Professor): no PC, mudar as fichas (texto, incluir e tirar item), aprovar em lote, ver por ambiente e por local, selecionar uma área inteira, "mais controle", tudo com log; e uma parte de extrair PDF, "organizados em lista, com abas", num "esquema de pastas".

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
| **B. Conferir em lote** | `marcarLote` e `desfazerLote` (pincel e etapa inteira da planta), `lote_id` em `fvs_eventos` | **tudo** (protótipo pronto) | não |
| **A. Editor de fichas** | `fichas_modelo` com revisão (linha nova por revisão); peça marcada fica na revisão dela (`fichaDaPeca`); editor de ficha da Nova obra (antes de publicar) | quase tudo: gravar a revisão nova é uma linha nova em `fichas_modelo` | só o **motivo** da mudança (uma coluna); proposta abaixo |
| **D. Documentos emitidos** | PDF pela folha padrão (`telas/folha_pdf.ts`, `ExportarPdf.tsx`), PDF da FVS (`fvs/pdf.ts`), planilha .csv | a árvore de pastas e gerar os PDFs | **sim**: a lista do que foi emitido, quando e por quem precisa de tabela; proposta abaixo |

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
- **Só o conforme (C)**, só nos itens ainda sem marcação. Item já marcado (C, NA ou NC) fica como está. **Reprovação continua uma a uma**, na planta, com o motivo.
- **Confirmação antes:** quantas marcações, em quantos locais, a lista dos itens e dos locais.
  - Também diz os que ficam de fora: local com ficha aberta do sistema oficial (a marcação dele vai na ficha aberta, pela planta) e local que já tem tudo marcado.
- **Cada local ganha o seu registro normal** em `fvs_eventos`, como o pincel da planta: quem, aparelho e hora pelo núcleo, e o mesmo `lote_id` em todos.
  - A marca "em lote por <pessoa>, hh:mm" sai daí, sem coluna nova.
  - O sistema oficial vê marcações comuns: a lista de lançamento e o CSV não mudam.
- **Lotes da obra:** a lista dos lotes, do mais novo para o mais velho (quem, quando, ficha, locais e marcações).
  - "Desfazer o lote" grava um registro novo vazio em cada item que ainda está como o lote deixou (`desfazerLote`). Nada se apaga.
  - Item que alguém mudou depois do lote fica como está. O lote desfeito continua na lista com "desfeito".
- Vale também para os lotes do pincel e da etapa inteira, feitos na planta.

## A. Editor de fichas (proposta; protótipo depois do ok)

**Onde as fichas moram hoje:**
- Tabela `fichas_modelo` (`supabase/migrations/20261104100000_fvs.sql`): `codigo`, `titulo`, `revisao`, `aplica_a`, `itens` (jsonb: `n`, `etapa`, `titulo`, `descricao`, `dispositivo`, `tolerancia` e marcas do app). Uma linha por revisão (único por obra + código + revisão).
- No modo sem conta, elas vêm do pacote da obra (`nucleo/pacote_obra.ts`), com id fixo por código e revisão.
- Os registros apontam para a linha da revisão (`fvs_eventos.ficha_id`) e para o número do item (`item` = `n`). O banco recusa item que não está na ficha.
- Hoje só se cria ficha na Nova obra (antes de publicar) ou pelo script do PC (`pipeline/fvs/publicar_fichas.py`). Não há edição de ficha publicada.

**Como fica (segue a diretriz do Professor):**
- **Ficha editada vira revisão nova** (linha nova, `revisao` + 1). A anterior fica inteira.
- **O que já foi conferido continua preso à revisão em que foi conferido:** a regra de hoje (`fichaDaPeca`) já faz isso. Local novo, ou sem marcação, abre na revisão nova.
- **Número de item nunca se reaproveita:**
  - item tirado sai da revisão nova, e o número dele não volta;
  - item novo ganha o próximo número livre (maior `n` de todas as revisões + 1);
  - texto mudado mantém o número.
  
  Assim "item 4" quer dizer a mesma coisa em todas as revisões.
- **Quem, quando e o quê:** quem e quando já vêm na linha nova (núcleo). "O quê" é a diferença entre as duas revisões, calculada na tela: item incluído, tirado, texto antes/depois.
- **Tela (PC):** a ficha à esquerda, os itens em lista editável no meio (texto, etapa, incluir, tirar, ordem), e à direita a diferença para a revisão vigente e "Publicar revisão N". Antes de publicar, a confirmação mostra quantos locais estão em andamento na revisão atual.
- **Pede migração só para o motivo:** uma coluna `motivo text` em `fichas_modelo` (ou `alterada_por_motivo`), obrigatória na revisão feita pelo app.
  - Sem ela, o motivo não tem onde ficar.
  - A gravação da revisão nova em si é linha nova numa tabela que já existe (RLS de gestor).
- **Dois cuidados:**
  1. `fichas_modelo` é baixada por todos os aparelhos: a revisão nova chega no próximo sincronizar.
  2. O script do PC hoje pula ficha com código e revisão que já existem: precisa saber que a revisão do app conta.

## D. Documentos emitidos (proposta; pede migração)

**A árvore de pastas (o esquema que ele gosta):** Obra → Pavimento → Ficha (com o setor quando houver, ver C). Em cada pasta, os documentos que dá para tirar e os já emitidos:

| Documento | De onde sai hoje |
|---|---|
| Ficha de um local (todos os itens, quem marcou, quando, rodadas, fotos em miniatura) | novo, na folha padrão |
| Relatório de um pavimento (situação por ficha e local) | `fvs/pdf.ts` (já existe por pavimento) |
| Reprovações em aberto (com a tratativa) | `fvs/pdf.ts` / lista de NC |
| Histórico de um local (todas as marcações, inclusive desfeitas e lotes) | novo |
| Lotes de um período | novo |

- **PDF limpo:** a folha padrão (`folha_pdf.ts`) já tem cabeçalho (obra, quem gerou, quando) e rodapé "VIGA · módulo". O logo para fundo claro (`public/marca/logo-fundo-claro.svg`) entra no cabeçalho.
- **Abas no topo:** Pastas (a árvore) · Emitidos (a lista de tudo o que saiu, com filtro por tipo, pessoa e data) · Modelos (que documentos existem).
- **Pede migração:** a lista do que foi emitido precisa ficar no servidor, para todos verem. Proposta de tabela `fvs_documentos_emitidos`, só inclusão:
  - `id`, `obra_id`, `tipo` (ficha_local, pavimento, reprovacoes, historico, lotes)
  - `titulo`, `filtro jsonb` (pavimento, ficha, local, período)
  - `ate timestamptz`: o "retrato" foi tirado até esta hora
  - `paginas int`, `arquivo_id uuid null`, colunas do núcleo (quem, aparelho, quando)
- **Guardar o PDF ou não:** proposta de não guardar o arquivo (limite de tráfego do Supabase).
  - Como os registros nunca se apagam, "Gerar de novo" refaz o mesmo documento com o filtro e o `ate`.
  - Guardar só se ele quiser o PDF assinado ou mandado a alguém.
- **Pode ser genérica do núcleo** (Concreto e Projetos também emitem): aí é `documentos_emitidos` com a coluna `modulo`, e a decisão é do Professor.

## Testes do protótipo

- `app/src/fvs/pc/arvore.test.ts`: árvore, revisão antiga, lote só nos vazios, ficha aberta de fora, lotes e desfazer, quem vê.
- `app/testes/fvs_pc.e2e.test.ts`, na bancada em 1280 com mouse: abrir, escolher o pavimento, confirmar (cancelar não grava), gravar, ver "em lote" e o lote, desfazer.
  - Sem a entrada: chave desligada, celular 375 e tablet de toque 1280.
- Prints fora do repositório (pasta Frontend do PC do Nicolas, `fvs_pc_2026-11-29`).

## Perguntas de engenharia (só o Nicolas responde)

1. **Lote só de C?** Reprovação fica uma a uma, com motivo, como diz a diretriz. NA em lote (ex.: "não se aplica a este pavimento") também pode, ou só C?
2. **Quem pode conferir em lote:** só gestor (engenheiro), ou também o estagiário/campo pelo PC? A conferência em lote vale como inspeção feita, sem ter ido a cada local?
3. **Ficha editada no app:** é a mesma PVS do PBQP-H (documento controlado, com revisão aprovada na lista mestra) ou uma cópia de trabalho da obra?
   - Se for a PVS, quem aprova a revisão e se ela precisa ir para a lista mestra do módulo Documentos antes de valer.
4. **Local em andamento quando a ficha muda:** continua na revisão antiga até liberar (regra de hoje), ou passa para a nova nos itens que faltam?
5. **Árvore por setor:** os setores que ele quer são os trechos de prancha (como estão no banco) ou os "locais" do sistema oficial (Construpoint)? Isso decide de onde vem o nível setor.
6. **PDF emitido:** basta a lista (quem, quando, o quê, e gerar de novo igual) ou ele quer o arquivo guardado (ex.: para mandar ao cliente ou assinar)?
