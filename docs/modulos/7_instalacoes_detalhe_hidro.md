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

## Como recortar (pipeline)

1. **Títulos:** textos grandes (corpo maior que 23 pt) que começam com "ÁREA COMUM", "CASA" ou "DET". O cômodo é o
   pedaço depois do pavimento ("PNE 1"), e o "H01" sai do nome.
2. **Planta ou isométrico:** a planta ampliada tem "1 : 25" logo abaixo do título; o isométrico não tem.
3. **Região:** o grupo de desenho (vetores) colado acima do título, juntando o que está a até ~20 pt. É a mesma ideia
   do detalhe do pilar, que junta os desenhos embaixo e à direita do título (`gerador_fvs`, recorte do pilar).
   - Fica fora a coluna da direita, achada pelos cabeçalhos "LEGENDA", "NOTAS", "PLANTA-CHAVE" e "LEGENDA DE ALTURAS",
     com o carimbo.
   - O recorte de teste, feito por filas, pegou pedaço da vista vizinha em algumas pranchas. O recorte por grupo de
     desenho resolve isso.
4. **Imagem:** WebP com qualidade 80, a 2,4 px por ponto do PDF (a mesma do detalhe do pilar, `ESCALA_IMG`). A 1:25,
   isso dá uns 270 px por metro de obra, e as siglas ficam legíveis.
5. **A legenda de cores** sai uma vez por prancha, como recorte à parte (opcional), para quem não sabe as cores.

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
   - Liga pela posição: a planta ampliada é casada com a prancha de arquitetura do pavimento pelo desenho das paredes.
     É o mesmo casamento por imagem que a modulação já faz (`modulacao.py`, por correlação).
   - A busca fica só dentro do setor hachurado da planta-chave, o que diminui o chute.
   - Liga só se o melhor lugar for claramente melhor que o segundo (a regra `DESTAQUE_MINIMO` da modulação).
3. **O que sobra vira pendência.** Exemplo: "GOURMET 1" e "GOURMET 2", com um "Gourmet" só, ou cômodo que a planta de
   ambientes não tem (DML e Copa do pilotis).
   - Vai para o relatório do `--so-gerar`.
   - A ligação à mão fica num dado do pavimento.json, fora do repositório: `"detalhes_hidro": {"WC 1": "AC-nn"}`.
4. **Casas:** "Casa 003" liga ao ambiente da casa (`UN-nn`, cômodo "Casa 3", grupo Casa) do pavimento.

**Um desenho para vários cômodos:** o recorte entra uma vez no pacote, e cada cômodo igual aponta para ele.

## Onde fica no pacote (sem formato novo para ver o desenho)

Na **planta de ambientes do pavimento**, reaproveitando o que já existe para paginação e impermeabilização (formato
em `pipeline/fvs/pacote.py`):

- `"detalhes"`: uma chave por vista:
  - `"H_PNE1_planta"` e `"H_PNE1_iso"`, com `"titulo": "Hidráulica · PNE 1 · planta"`, `"prancha"`, `"aco": false`;
  - `"fichas"`: os códigos das fichas de instalação hidráulica e de esgoto do ambiente. Só nelas o app mostra o
    recorte.
- No ambiente: `"projetos": ["H_PNE1_planta", "H_PNE1_iso"]`.
- Com isso, **ver o detalhe não precisa de código novo de tela**. O app já mostra os projetos do cômodo na ficha que
  está em `"fichas"`, como faz com a paginação.

## Os cliques (precisa de tela nova; sem migração)

- **Onde:** na planta ampliada. Um ponto por peça, na sigla da ponta do tubo (VS, LV, PIA, CH, RG...).
  - A planta ampliada não tem a ambiguidade do isométrico, onde a mesma peça aparece de novo e os tubos se cruzam.
  - O isométrico fica só para ver (a decisão é do Nicolas: pergunta 2).
- **No pacote:** cada detalhe ganha `"pontos"`, nas coordenadas do recorte:
  `{"<id do ponto no detalhe>": {"tipo": "ponto_agua" | "registro" | ..., "nome": "LV · Lavatório",
  "ponto": [x, y], "altura_cm": 60}}`. O nome e a altura padrão saem da "Legenda de alturas" da prancha, e o
  "h =" escrito perto, quando há, vence.
- **O registro:** em `fvs_eventos`, como o ponto da planta de instalações hoje. Não precisa de migração.
  - O ponto do detalhe vai em `barra_id`, com `planta_id` = a planta de ambientes.
  - Grava no item da ficha de ambiente com `"pontos": "hidro"` ou `"sanitario"`.
  - O banco aceita um lugar só por registro (peça, área ou barra/ponto). Então o **registro de cada cômodo** usa um id
    próprio: `barra_id = uuid5(id do ambiente + ":" + id do ponto no detalhe)`.
  - O desenho é compartilhado, mas o OK do WC 1 não marca o WC 2.
  - O id é calculado (no pipeline, depois da troca dos ids do envio; ou no app, função pura com teste) e não muda
    entre republicações, porque o id do ambiente e o do ponto não mudam.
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

## Tamanho (limite de download)

Medido nas 6 pranchas de água da área comum (2,4 px/pt, WebP 80):

- Pilotis: 37 vistas, cerca de **1,0 MB**. Mezanino: 18 vistas, cerca de **0,7 MB**.
- Com o esgoto (mais ou menos o mesmo número de pranchas):
  - **cerca de 2 MB no pilotis e 1,5 MB no mezanino**, a mais na planta de ambientes;
  - a do pilotis hoje tem 2,1 MB e iria para uns 4 MB.
- Casas (2º lote, 34 pranchas de água e esgoto): estimativa de 8 a 10 MB no total, dividido pelos pavimentos das
  casas. Mede-se quando o lote chegar.
- Para aliviar, se precisar:
  - 1,6 px/pt, uns 45% menor (as siglas ainda se leem, a conferir na tela);
  - ou o isométrico com menos resolução que a planta ampliada;
  - ou os detalhes numa planta própria do pavimento ("Detalhes hidrossanitários"), baixada só quando abrir. Esta
    opção pede o app achar o detalhe em outro pacote: muda tela e formato.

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

## Próximos passos (depois do ok do Professor e das respostas)

1. **Pipeline (frente 20):**
   - recorte, ligação pelo nome e pela posição, pontos do detalhe e relatório de pendências;
   - testes com um PDF de mentira da obra EXE, feito no próprio teste;
   - `--so-gerar` do pilotis e do mezanino para conferir os recortes e as ligações.
2. **App (frente das telas da FVS):** a planta pequena do detalhe com os pontos, gravando como o ponto de instalação.
3. **Envio:** a planta de ambientes do pavimento, de novo, pelo `enviar_pacote`, numa janela com o vigia desligado.
