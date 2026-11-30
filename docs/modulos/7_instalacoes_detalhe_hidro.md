# Detalhe hidrossanitário do cômodo (desenho, 29/11/2026, frente 20)

Pedido do Nicolas (29/11, repassado pelo Professor): "da mesma forma como abre o detalhe de um pilar na ficha, quando
eu clicar no cômodo da ficha do hidrossanitário, eu tenha o detalhe do banheiro em isométrico; vou dar os cliques
nessa ficha ou no projeto da planta do detalhe".

Este arquivo é só o desenho: o que tem nas pranchas, como recortar, como ligar ao cômodo, onde ficam os cliques e o
que muda no pacote. Ainda não tem código. Os números são da obra piloto, medidos no PC; as pranchas ficam fora do
repositório. Os exemplos usam a obra fictícia EXE.

## O que tem numa prancha de detalhe (lido em 6 pranchas de água da área comum: pilotis e mezanino)

- **Uma prancha, vários cômodos.** Cada cômodo aparece duas vezes, com o mesmo título
  ("ÁREA COMUM - PILOTIS - PNE 1 - H01"):
  - a **planta ampliada**, com a escala "1 : 25" logo abaixo do título;
  - o **isométrico**, sem escala.
  - Variações: um cômodo pode ter mais de um isométrico ("H01-1", "H01-2"). Há também detalhes sem cômodo
    ("DETALHE DUCHA", "DET. BOILER VERTICAL - SETOR E", "DETALHE CHUVEIRO AF").
- **Dentro de cada vista:**
  - a sigla da peça na ponta do tubo: VS, LV, PIA, CH, DH, FIL, GEL, MLL, MLR, MM, TLR, AQ, RG 3/4", RP 3/4";
  - a altura ("h = 27 cm") e o diâmetro ("Ø25");
  - as cotas em vermelho na planta ampliada.
- **Coluna da direita, igual em todas:** legenda das cores dos tubos (água fria, quente, recirculação, pluvial...),
  notas, "Legenda de alturas - peças hidráulicas" (a sigla, a peça e a altura padrão), planta-chave (o setor
  hachurado) e o carimbo, com o nome da empresa.
- **A arrumação muda de prancha para prancha:**
  - as vistas nem sempre ficam em filas certas;
  - numa das pranchas a planta-chave está no meio da folha.
  - Por isso o recorte não pode ser por grade.
- **Cômodos por prancha:** 1 a 7. Nas casas, o título deve dizer "Casa 003" (a conferir no 2º lote, que ainda não
  chegou).

Exemplos recortados, sem carimbo: na pasta `Frontend\hidro_detalhe_2026-11-29` da gestão (fora do repositório).
São três imagens, cada uma com a planta ampliada e o isométrico.

## Como recortar (pipeline, feito em 29/11: `pipeline/fvs/detalhe_hidro.py`)

O esgoto (lido depois do desenho) segue o mesmo formato da água, com três diferenças:
- o título termina em "S01" (a água, em "H01");
- uma prancha de área comum pode trazer cômodo de outro pavimento ("TERREO COMERCIAL - GUARITA - S01");
- há mais detalhes sem cômodo ("Sem escala": ventilação, máquina de lavar, ralo linear).

1. **Títulos:** textos com corpo de 22 pt ou mais no formato "[ÁREA COMUM -] PAVIMENTO - CÔMODO - H01" (ou S01,
   ou "S01-02" para o segundo isométrico). O que começa com "DET" ou "DETALHE" é detalhe sem cômodo.
2. **Planta ou isométrico:** a planta ampliada tem "1 : 25" logo abaixo do título, o detalhe sem cômodo tem
   "Sem escala", e o isométrico não tem nada.
3. **Região, por grupo:** cada traço e cada palavra da folha vai para o título logo abaixo dele (o título fica
   embaixo e à esquerda da vista). O recorte é a caixa do grupo, com uma folga de 6% para não cortar as paredes, que
   são imagem. Duas caixas vizinhas que se cruzam são cortadas no meio da sobreposição.
4. **O que fica de fora** (achado pelos cabeçalhos "LEGENDA", "NOTAS", "PLANTA-CHAVE" e "LEGENDA DE ALTURAS"):
   - Nas pranchas, a faixa escura atrás de cada cabeçalho é imagem, e não traço. Por isso ela é medida nos pixels
     de uma imagem pequena da folha.
   - A coluna da faixa mais à direita sai inteira, de cima a baixo, com o carimbo.
   - Os painéis fora dela (a planta-chave fica no meio da folha em algumas pranchas) saem até a moldura deles.
5. **Imagem:** WebP com qualidade 80, a 2,4 px por ponto do PDF (a mesma do detalhe do pilar). A 1:25, isso dá uns
   270 px por metro de obra, e as siglas ficam legíveis.
6. **A legenda de cores** (fica para depois, se o Nicolas quiser): uma vez por prancha, como recorte à parte.

No pavimento.json, dentro de "ambientes" (fora do repositório):
`"detalhes_hidro": {"pranchas": [...HI..., ...SA...], "pavimento_no_titulo": ["PILOTIS"],
"fichas": {"H": [códigos], "S": [códigos]}, "ligar": {"WC 1": "AC-nn"}}`.

## Como ligar ao cômodo

Ordem de tentativa. O que não liga sozinho vira pendência, como o nome do recinto.

1. **Pelo nome.**
   - O pavimento do título ("PILOTIS", "MEZANINO") tem de ser o da planta de ambientes.
   - O cômodo do título é comparado com o `comodo` dos ambientes do pavimento, sem acento, ponto, espaço sobrando ou
     maiúscula: "COZ GOURMET" casa com "Coz.gourmet", e "SAUNA S" com "Sauna S".
   - Quando só um ambiente casa, liga.
   - Na obra piloto, isso liga sozinhos Coz. Festa, Coz. Gourmet, Sauna S, Sauna U, Massagem, Ducha, Festa e Work.
2. **Numerado ou repetido.** O título traz "WC 1", "WC 2", "WC 3" e "PNE 1", "PNE 2", mas a planta de ambientes tem
   três "Wc" e dois "Pne" sem número.
   - **Hoje (29/11):** vira pendência no relatório, com os ambientes candidatos. O candidato sai do nome sem o número
     ou sem o "SETOR X" do fim ("WC SETOR B" -> "Wc"); sem nenhum igual, os que começam com a mesma palavra
     ("VESTIÁRIO 1" -> "Vestiário Masc."). Quando há um só, a pendência pede para confirmar aquele. A ligação à mão
     vai em "ligar".
   - **Próximo passo (não feito):** ligar pela posição. A planta ampliada seria casada com a prancha de arquitetura
     do pavimento pelo desenho das paredes, o mesmo casamento por imagem que a modulação já faz (`modulacao.py`,
     por correlação). A busca ficaria só dentro do setor hachurado da planta-chave, e a ligação só valeria se o
     melhor lugar fosse claramente melhor que o segundo (`DESTAQUE_MINIMO`).
3. **O que sobra vira pendência.** Exemplo: "GOURMET 1" e "GOURMET 2", com um "Gourmet" só, ou cômodo que a planta de
   ambientes não tem (DML e Copa do pilotis).
   - Vai para o relatório do `--so-gerar`.
   - A ligação à mão fica num dado do pavimento.json, fora do repositório: `"ligar": {"WC 1": "AC-nn"}`.
4. **Casas:** o título é "PILOTIS - CASA 9 - S01" (sem "ÁREA COMUM"); cada casa é um ambiente só na planta
   (`UN-nn`, cômodo "Casa 9"), e liga pelo nome. O zero à esquerda não conta ("CASA 01" = "Casa 1"). Os códigos
   H01, H02... da mesma casa são cômodos diferentes da casa (banheiro, cozinha...), e todos vão para a casa.
   - As pranchas de esgoto das casas vêm com o desenho deitado e "/Rotate 90". O pipeline redesenha a página em pé
     (só na memória) antes de ler e de recortar (`detalhe_hidro.abrir`).

**Um desenho para vários cômodos:** o recorte entra uma vez no pacote, e cada cômodo igual aponta para ele.

## Formato no pacote (combinado com o FVS-3 em 29/11)

Na **planta de ambientes do pavimento**, reaproveitando o que já existe para paginação e impermeabilização (formato
em `pipeline/fvs/pacote.py`). Exemplo fictício completo, para os testes de tela:
`pipeline/testes/exemplos/detalhe_hidro_exe/Ambientes/` (gerado por `pipeline/fvs/exemplo_detalhe_hidro.py`; o teste
confere que o do repositório é o que o script gera hoje).

- `"detalhes"`: uma chave por vista (`"H_PILOTIS_PNE_1_planta1"`, `"H_PILOTIS_PNE_1_iso1"`...), com:
  - `"titulo": "Hidráulica · Pne 1 · planta"`, `"prancha"`, `"aco": false`;
  - `"fichas"`: os códigos das fichas em que o app mostra o recorte;
  - `"tamanho": [w, h]`: o tamanho da imagem em pixels. Os pontos estão nesses pixels; a tela não depende do tamanho
    natural da imagem;
  - `"pontos"` (só na planta ampliada), no formato do PontoPacote de hoje, mais `altura_cm` (só para mostrar):

    ```json
    "pontos": {
      "H-LV-1008-115": {"disciplina": "hidro", "tipo": "ponto_agua", "ponto": [370.0, 60.2],
                        "nome": "LV · Lavatório", "altura_cm": 60},
      "H-RG-834-197":  {"disciplina": "hidro", "tipo": "registro", "ponto": [108.8, 183.2],
                        "nome": "RG · Registro de gaveta"}
    }
    ```

    - disciplina: `hidro` (prancha HI) ou `sanitario` (prancha SA);
    - tipo, só entre os que já existem: na água RG e RP são `registro`, o resto `ponto_agua`; no esgoto, o que está
      na legenda é `ponto_esgoto`, e "CS100" vira `caixa_sifonada`, "RALO" e "RS" viram `ralo` (não estão na
      legenda; são escritos ao lado do símbolo);
    - a sigla vai no `nome` ("LV · Lavatório"), sem tipo novo;
    - `altura_cm` vem da "Legenda de alturas" da prancha. Sigla com duas alturas (RG alto 180 e baixo 40) fica sem
      altura. O "h = 295 cm" das plantas é a altura do tubo no forro, não a do ponto, e não é usado;
    - o id do ponto é letra, sigla e posição na prancha (`"H-LV-1008-115"`): fixo enquanto o desenho não muda.
- No ambiente:
  - `"projetos": [chaves]` (o painel do cômodo já mostra);
  - `"pontos_detalhe": {"<id do ponto no detalhe>": "<barra_id>"}`: o id do registro de cada ponto **neste** cômodo.

## Os cliques (tela do FVS-3; sem migração)

- **Onde:** na planta ampliada. Um ponto por peça, na sigla da ponta do tubo (VS, LV, PIA, CH, RG...).
  - A planta ampliada não tem a ambiguidade do isométrico, onde a mesma peça aparece de novo e os tubos se cruzam.
  - O isométrico fica só para ver (a decisão é do Nicolas: pergunta 2).
- **O registro:** em `fvs_eventos`, como o ponto da planta de instalações hoje. Não precisa de migração.
  - O ponto do detalhe vai em `barra_id` = `pontos_detalhe[id do ponto]`, com `planta_id` = a planta de ambientes.
  - Grava no item da ficha de ambiente com `"pontos": "hidro"` ou `"sanitario"` (dado da ficha; exemplo em
    `pipeline/fvs/fichas_detalhe_hidro.exemplo.json`).
  - O banco aceita um lugar só por registro (peça, área ou barra/ponto). Então o registro de cada cômodo tem id
    próprio, **calculado só no pipeline** (`detalhe_hidro.id_do_registro`, com teste):
    `uuid5(espaço fixo, "obra|pavimento|nome do ambiente|id do ponto")`.
  - O desenho é compartilhado, mas o OK do WC 1 não marca o WC 2.
  - Sai do nome do ambiente, não do id do banco: o `--so-gerar` (ids locais) e a publicação direta (ids do servidor)
    dão o mesmo id, e republicar não muda.
- **Na tela** (dona: a frente das telas da FVS, `TelaPlanta.tsx` é do FVS-3): abrir o recorte como uma planta
  pequena, com os pontos por cima. Ela usa o mesmo toque da planta de pontos: OK, 2º toque NC, Desmarcar, "+ Área".
  Mostra "x de y pontos OK" no cômodo.

## O que dá sem migração e o que pede

- **Sem migração:** tudo o que está acima.
  - Ver o detalhe: o pacote já suporta.
  - Os cliques: `barra_id` + `planta_id` já existem, e o check "um lugar só" continua valendo.
  - A pendência de ligação: relatório e pavimento.json.
- **Pede migração:** nada, no desenho acima.
  - Só pediria se a ligação à mão tivesse de ser feita no app (uma tabela como a `fvs_nomes_recinto`).
  - Proposta: começar pelo pavimento.json. São poucos casos por pavimento, e a ligação é feita uma vez.

## Tamanho e resultado na obra piloto (--so-gerar no PC, 29/11; nada enviado)

Medido com as 46 pranchas (12 da área comum e 34 das casas, água e esgoto): planta ampliada a 2,4 px/pt e
isométrico a 1,6 px/pt (`"escala_iso": 1.6`; o isométrico é só para ver), WebP 80.

| Pavimento | Ambientes com detalhe | Recortes | Pontos | Detalhes | Planta de ambientes |
| --- | --- | --- | --- | --- | --- |
| Pilotis | 17 (8 da área comum e as 9 casas) | 214 | 297 | 6,0 MB | 2,1 MB -> 8,4 MB |
| Mezanino | 11 (2 da área comum e as 9 casas) | 80 | 126 | 2,9 MB | 1,7 MB -> 4,7 MB |

- As casas pesam mais que a área comum: cerca de 10,8 MB com tudo a 2,4 px/pt, uns 7 MB com o isométrico a 1,6.
- Se 8,4 MB pesar no celular, a ordem para aliviar é: isométrico mais baixo (1,2), depois a planta ampliada (onde
  se clica, conferir se as siglas se leem), e por fim os detalhes numa planta própria do pavimento, baixada só
  quando abrir (pede o app achar o detalhe em outro pacote: muda tela e formato).
- **Pendências de ligação** (relatório do `--so-gerar`, fora do repositório): no pilotis, 9 cômodos (os WC e PNE
  numerados contra "Wc" e "Pne" repetidos, os Gourmet numerados contra um "Gourmet" só, e DML e Copa, que a planta
  de ambientes não tem); no mezanino, 7 (WC e DML por setor e os dois vestiários). Ligam com `"ligar"` à mão até a
  ligação pela posição existir.
- **Detalhes sem cômodo** (ducha, chuveiro, boiler, ralo linear, máquinas, ventilação): ficam só no relatório
  (pergunta 5).
- Vistas de outro pavimento (térreo comercial e as do outro andar das casas) são ignoradas e contadas.

## Perguntas de engenharia para o Nicolas

1. O clique no detalhe **substitui** os pontos da planta de instalações (do modelo) naquele cômodo, ou é **a mais**
   (os dois contam)?
   - Sugestão: no cômodo com detalhe, confere-se pelo detalhe. A planta do pavimento fica para o que está fora dos
     cômodos (prumadas, ramais na laje).
2. Os cliques ficam **só na planta ampliada** (cada peça uma vez), ou também no isométrico?
   - Sugestão: na planta ampliada, e o isométrico só para ver.
3. O que se confere em cada clique: a peça na posição certa, a altura ("h =") e o diâmetro?
   - Só OK ou NC, sem medida digitada (decisão de 18/11). Confirme.
4. Água e esgoto do mesmo cômodo: a mesma ficha ou fichas separadas?
   - As pranchas são separadas (HI e SA).
5. Detalhes sem cômodo (ducha, boiler, chuveiro): mostrar em todos os cômodos desse tipo, ou deixar só como consulta
   no pavimento?
6. Cômodo com dois isométricos ("H01-1" e "H01-2"): é tudo do mesmo cômodo?
   - Sugestão: sim; os dois aparecem nele.

## Próximos passos

1. **Pipeline (frente 20, feito em 29/11):** recorte, ligação pelo nome, pontos, `tamanho`, `pontos_detalhe`, casas
   deitadas, pacote de exemplo EXE e `--so-gerar` do pilotis e do mezanino. Falta: a ligação pela posição.
2. **App (feito em 30/11, atrás da chave `DETALHE_HIDRO_LIGADO`):** a planta ampliada do detalhe com os pontos, gravando
   como o ponto de instalação, e a troca dos pontos do modelo pelos do detalhe; testes de tela com o pacote de exemplo.
   Regra em [1_fvs.md](1_fvs.md).
3. **Fichas de verdade:** as do PC usam por enquanto, provisórias, a ficha de redes e a de alvenaria, à espera das
   respostas do Nicolas; o item com `"pontos": "hidro"` / `"sanitario"` entra na ficha.
4. **Envio:** a planta de ambientes do pavimento, de novo, pelo `enviar_pacote`, numa janela com o vigia desligado.
