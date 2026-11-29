# Módulo 3: Concreto

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | Rastreio para a FVS; laudos por lote e laje pela área desenhada; FVM (recebimento de materiais); planilha de controle |
| Na main e no app de testes (28/11/2026) | O mesmo, mais: estaca e bloco (S e K); planilha em um clique e FVM com editor de material e "onde foi usado"; seis canetas, desenho unido, Retas, Borracha, recorte, Desfazer e figuras prontas; PDF com o desenho dos caminhões |
| Parado / falta | Fora do servidor oficial (decisão do Nicolas, 28/11); figuras e desenho não testados no tablet de verdade; migrações S/K, `recebimento_usos` e canetas: pelo texto, só no servidor de testes (não conferi servidor); leitor de laudo |

Próximo passo: teste das figuras prontas no tablet de verdade, com o dedo e a caneta reais.

Branch: `app/concreto` (desde 08/11/2026: um chat só para o Concreto; núcleo e migrações pelo chat da FVS)

Histórico e detalhe: docs/historico/3_concreto.md
Histórico movido em 29/11/2026 (status por data, o que foi feito, testes de dias passados): fim de `docs/historico/3_concreto.md`, seção "Movido de docs/modulos/3_concreto.md em 29/11/2026".

## Objetivo
Rastreabilidade do concreto por peça. Para cada concretagem: os caminhões (nota fiscal, volume, horários, slump, água, CPs moldados) e **onde cada caminhão foi**, desenhado na planta com a caneta do tablet. A partir do desenho o app gera o relatório das peças concretadas. Tocando no caminhão: os corpos de prova, as datas de rompimento e se o laudo está atrasado ou abaixo do fck.

## Status (29/11/2026)
- **Servidor oficial:** o Concreto **não** vai ao servidor oficial por enquanto (decisão do Nicolas, 28/11). Fica no app de testes.

## Próximo passo

0. Figuras: teste no tablet de verdade, com o dedo e a caneta reais (retângulo, triângulo e círculo; mover, tamanho e giro com encaixe de 15°). O Concreto segue fora do servidor oficial até o Nicolas decidir (28/11).
0. Canetas: a migração `20261126120000_concreto_canetas_combinadas.sql` já está no servidor de testes; no da obra, com o "pode" do Nicolas, e só depois de os aparelhos terem a versão nova.
0. FVM: "pode" do Nicolas no PR para a migração `recebimento_usos` no servidor da obra (no de testes já está).
1. Professor: PR da `concreto/fvm-migracao` e, depois do merge, a migração do FVM no servidor (sem ela, o FVM dá erro na baixa com login).
2. Laudo lido sozinho (pendência 4): falta o laudo de exemplo de 20/11 chegar a esta frente (pasta e nome do arquivo) e a decisão da fonte. Com isso, montar o leitor com teste de dado fictício (EXE), sem copiar o PDF nem citar laboratório.
3. A FVS liga o rastreio na ficha (03 · FVS-EST) e o Nicolas marca `rastreio_concreto` nas fichas da obra piloto (pendência 8).
4. Depois: o `.xlsx` da ficha pelo modelo da empresa (o Nicolas disse "pode ser depois").
5. Quando o app abrir no tablet (pendência 1): Nicolas testa no tablet com a caneta, sem internet.

## Como testar
- Banco: `python supabase/testes/rodar_testes_windows.py` (no PC do Nicolas) ou `bash supabase/testes/rodar_testes.sh`. Testes do módulo: `supabase/testes/testes_x_concreto.sql` e `testes_x_concreto_fvm.sql`.
- App: `cd app && npm run build` e `npx vitest run` (testes do Concreto em `app/src/concreto/*.test.ts`).
- Bancada no navegador (só no `npm run dev`): `app/dev/concreto.html` abre o módulo com peças de teste, sem login nem servidor. Opções: `?papel=campo`, `?exemplo=1`, `?obra=<id>` (a mesma obra que a bancada da FVS guardou). Teste de tela: `app/testes/concreto_bancada.e2e.test.ts` (375 px e 1280 px).
- Contra o PostgREST: `E2E=1 bash supabase/testes/rodar_integracao.sh` (não roda no Windows; fica para o GitHub).

## Decisões que valem (resumo)
- **Local por peça, desenhado** com a caneta do tablet, uma ou mais áreas por caminhão. O app acha as peças dentro da área: 90% ou mais = inteira, 10% a 90% = parcial (o relatório avisa), menos de 10% = ignorada. Toque com o dedo inclui ou tira a peça e vale mais que o desenho.
- **Seis canetas** (26/11; eram duas desde 07/11): Pilares, Vigas, Lajes, Pilares e vigas, Vigas e lajes, Pilares, vigas e lajes. Cada área vale só nas peças da caneta dela; as com laje põem a laje do trecho junto, gravada como `desenho` (Desfazer, Borracha e Apagar áreas tiram a laje junto). Caneta desconhecida (versão mais nova) não vale em peça nenhuma e não tira peça nem laje.
- **Desenho** (26/11): traço livre ou linhas retas ("Retas"); áreas do mesmo caminhão que se tocam aparecem como um desenho só, com o número do caminhão; Borracha apaga a área tocada; arrastar um canto move (áreas de até 40 cantos). Tudo gravado como linha nova (inclusão, cancelamento ou correção).
- **Laje concretada no mapa** (22/11): a área de "vigas e laje" desenhada no caminhão é a laje que ele encheu; aparece cheia no mapa e como "Laje (área desenhada)" no relatório, sem gravar peça nova.
- **Laje**: uma por trecho, marcada no toque, sem contorno; quem cria é a pessoa no app (só gestor e admin), linha de `elementos` tipo `L`, nome `Laje_Trecho_N`, id fixo UUID v5 (`concreto/lajes.ts`). Na obra, o rastreio e o relatório usam as áreas de laje da FVS (`fvs_areas`), só por cálculo.
- **Construpoint continua sendo o registro oficial** das fichas de rastreabilidade. Laudos: fonte a decidir; o resultado de cada CP guarda a origem (`manual`, `lado37`, `construpoint`).
- **CPs** (provisório, a confirmar): 7 e 28 dias, 2 CPs por idade; rompimento = dia da concretagem + idade; atrasado = mais de 3 dias sem resultado; exemplar = maior valor da idade; só o de 28 dias compara com o fck.
- **FVM** (recebimento de materiais, 5 decisões confirmadas em 20/11): fica dentro do Concreto, sincroniza com o servidor, "liberado com ressalva" exige texto, só gestor e admin tiram do retido; a lista de materiais por enquanto é importada (`materiais.json`).
- **Rastreio para a FVS** (`concreto/rastreio.ts`): peça com caminhão fica C, sem caminhão fica pendente (nunca NC), nada é gravado na FVS.
- **Tabelas** (todas só de inclusão, correção por `substitui_id`): `concretagens`, `caminhoes`, `caminhao_areas` (com `planta_ref` e `alvo`), `caminhao_elementos`, `cp_resultados`; FVM: `materiais_controlados`, `recebimentos`. Migrações: `20261103230000_concreto.sql`, `20261107210000_concreto_caneta.sql`, `20261120120000_concreto_fvm.sql`.
- **Planta**: vem do pacote da FVS (`fontePlantasFvs`, registrada em `telas/ModuloConcreto.tsx`); hoje uma folha por pavimento, da pasta `dados_obra`.
- Texto completo das decisões, do funcionamento, das tabelas, da planta e das ligações: no histórico.

## Pendências abertas (resumo; texto completo no histórico)
1. App no tablet sem internet (núcleo): precisa de https e de um jeito de pôr o pacote da obra piloto no tablet.
4. Ler o laudo sozinho: fonte a decidir; laudo de exemplo recebido em 20/11 (fora do repositório).
6. (fechada em 26/11) Laje que entrou com a área antes de 08/11 e ficou como toque: não existe dado assim.
7. Dados só no navegador do tablet: no Android não há salvamento automático em pasta (núcleo).
8. A FVS ligar o rastreio na ficha (03 · FVS-EST) e o Nicolas marcar `rastreio_concreto` nas fichas da obra piloto.
9. Desempenho no tablet: medido só no PC, com 560 peças (um pavimento grande da obra piloto tem mais); o desenho unido também só foi medido no PC (26/11).
11. FVM: falta o merge da `concreto/fvm-migracao` e a migração no servidor (Professor).
12. Figuras prontas (28/11): não testadas no tablet de verdade; a bancada inteira com `SO_CPU_LENTA=4` ainda não rodou (só os dois testes do CI).
13. Servidor oficial: o Concreto não vai para lá por enquanto (decisão do Nicolas, 28/11).
- Fundações (23/11): falta a carga das estacas e blocos da obra EXE no servidor de testes e, no servidor da obra, com o ok do Nicolas, a migração e a carga do chat 24 · FUND. Detalhe no histórico.
- Planilha em um clique (23/11): faltam as respostas do Nicolas às dúvidas de tradução (trecho → residencial, "Outro" sem área desenhada, fck vazio do Pilar na lista do modelo).
- PDF do relatório com o desenho (26/11): não conferido com o fundo de uma prancha de obra, nem impresso, nem em leitor de PDF e Excel de verdade.
- Entregas que faltam: trazer as fichas do Construpoint para o app (só depois do ok da empresa); empreiteira e testemunho.
- Pedidos abertos à FVS: blocos de fundação como peça. Ao núcleo: pendências 1 e 7.

## Perguntas abertas ao Nicolas
- Laje criada só por gestor e admin: basta assim, ou o campo precisa criar (pedido ao núcleo)?
- A coluna "CP" da ficha recebe os CPs moldados do caminhão (4 por padrão): é isso que "CP 4" quer dizer?
- O limite de 10% para peça parcial está bom?
- Quantos CPs por idade o laboratório molda por caminhão?
- Margem de 3 dias para laudo atrasado está boa?
- Procedimento de concreto (para conferir as regras de aceitação).

## Depende de
Núcleo (sincronização, `pavimentos`, `elementos`). FVS entrega 1 (pacote de planta) para desenhar em obra de verdade.
