# Módulo Leitor de IFC

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | IFC no menu, sem selo beta; ver, buscar e cortar; "IFCs da obra" (servidor, com conta) e "Modelos da obra" (Google Drive); `.obra3d` versão 2 |
| Na main e no app de testes (28/11/2026) | o mesmo; botão "Importar IFC" amarelo da marca VIGA; textos curtos nas telas vazias |
| Parado / falta | modelo grande em Android de verdade; envio com conta de verdade; modelos de ~1 GB não ficam guardados no aparelho; DXF não aberto no AutoCAD |

Próximo passo: testar com conta de verdade (enviar um IFC fictício da EXE pelo PC e baixar no tablet) e ver se dá para guardar os modelos de ~1 GB no aparelho.

Histórico (o que foi feito por data, medições e testes de dias passados): [docs/historico/5_leitor_ifc.md](../historico/5_leitor_ifc.md).

Dono do pedido: Nicolas, 06/11/2026.

## O que ele faz

1. **Ver IFCs, vários um por cima do outro.** Cada modelo liga e desliga, tem régua de opacidade e fica guardado no aparelho.
2. **Buscar elementos.** Busca por texto (nome, tag, GUID, tipo, material, camada e valor de propriedade) e lista de filtros por pavimento, categoria, camada, material, tipo, classe IFC e modelo. O resultado pode destacar (o resto fica transparente), isolar (o resto some) ou só listar. Tocar numa peça abre a ficha com todas as propriedades.
3. **Gerar cortes.** Planta de um pavimento (altura acima do piso à escolha), corte longitudinal, corte transversal, ou corte pela face tocada. O plano se move por régua ou em passos de 10 cm e 1 m. O corte tampa as peças no 3D e abre um desenho 2D sem perspectiva, com os níveis dos pavimentos. Sai em DXF (1 unidade = 1 metro), SVG e imagem.

As cores têm quatro modos: por categoria (padrão), por modelo, por pavimento e cores do arquivo.

## Como abrir

No PC:

```bash
cd app
npm install
npm run dev
```

Depois abrir `http://localhost:5173/dev/ifc.html`.

No celular ou tablet, na mesma rede: `npm run dev -- --host` e abrir `http://<ip do PC>:5173/dev/ifc.html`. Sem https o aparelho não guarda os modelos (o navegador só libera essa área em página segura), o resto funciona.

## Decisões

- **Motor:** `web-ifc` (MPL-2.0) para ler o IFC e `three` (MIT) para desenhar. Não usei o pacote pronto da That Open porque as telas e os cortes precisam ser nossos, e porque ele muda muito de versão.
- **Tudo no aparelho.** O IFC é lido no próprio navegador, numa thread separada. Nada sobe para o servidor. Por isso nenhuma tabela nova no banco, por enquanto.
- **Modelo guardado (`.obra3d`).** Depois da primeira leitura, o modelo convertido fica na área privada do navegador (OPFS) e reabre em segundos. "Levar para outro aparelho" gera um arquivo comprimido: converte no PC e abre no tablet sem ler o IFC de novo. É o caminho previsto para IFC grande em celular.
- **Categoria não vem só da classe IFC.** A torre da obra piloto exporta quase tudo como `IfcBuildingElementProxy` ou `IfcBuildingElementPart`. A categoria sai da classe, do nome da peça e do pai, da camada e do material, nessa ordem (`motor/categorias.ts`).
- **Arquivo fora de coordenada: a pessoa decide.** O ARQ e o EST de outra obra ficam a mais de cem metros um do outro. O app avisa e oferece marcar pontos (corrige deslocamento e giro), encaixar pelo centro (aproximado) ou deixar assim. Não move sozinho, para não esconder erro de projeto. O ajuste fica guardado por modelo no aparelho.
- **Sem IfcSpace e sem abertura no desenho:** os dois tapariam o modelo.

## Como está organizado (`app/src/ifc/`)

- `motor/leitor.ts` e `leitor.worker.ts`: IFC → modelo em memória.
- `motor/tipos.ts`, `pacote.ts`, `guardados.ts`: formato, arquivo `.obra3d`, área do aparelho.
- `motor/visor.ts`, `materiais.ts`: cena 3D. Um desenho por bloco, com o estado de cada peça em textura: filtrar 40 mil peças é atualizar uma textura.
- `motor/corte.ts`, `exportar.ts`: plano × triângulos, laços fechados, preenchimento, DXF e SVG.
- `motor/indice.ts`, `categorias.ts`: busca e paleta.
- `motor/alinhamento.ts`: ajuste de posição entre modelos.
- `sessao.ts`: o que está aberto e o que cada botão faz.
- `telas/`: as telas. `ifc.css`: tudo com prefixo `.ifc`.

## Testes

- `testes/ifc_leitor.test.ts` e `testes/ifc_motor.test.ts`: leitura com web-ifc de verdade (`testes/ifc/amostra.ts`, IFC escrito à mão, sem dado de obra), cortes, busca, categorias, alinhamento, pacote.
- `testes/ifc_bancada.e2e.test.ts`: tela no Chrome, tablet e 375 px, com o 3D rodando por software. No PC do Nicolas:
  `SO_BANCADA=1 SO_PLAYWRIGHT=<pasta>/node_modules/playwright SO_CHROME=chrome npx vitest run testes/ifc_bancada.e2e.test.ts`
- Outros testes do módulo em `app/testes/`: `ifc_enquadramento`, `ifc_vidro`, `ifc_obra`, `ifc_modelos_drive`, `ifc_erro_leitura`.

## O que ainda não foi testado

- **Celular e tablet de verdade.** O layout foi conferido em 375 px e 1280 x 800, mas no Chrome do PC. Falta ver memória e fluidez num Android. A obra piloto guardada pesa uns 300 MB: é o teste que decide.
- **DXF no AutoCAD.** O arquivo foi conferido por teste automático, não aberto no AutoCAD.
- **Marcar pontos com o dedo.** Testado com toques simulados na amostra e por conta (giro e deslocamento). Falta alinhar de verdade o ARQ com o EST do outra obra, marcando cantos.

## IFCs da obra, pelo servidor (com conta)

**Como funciona**
- **Onde fica no servidor:** no bucket `obras` e na tabela `arquivos`, que já existem, pelo `registrarArquivo` do núcleo (módulo `ifc`, caminho `{obra}/ifc/{id}`).
- **Tamanho:** o plano gratuito aceita no máximo 50 MB por arquivo. Por isso o IFC sobe comprimido (gzip) e cortado em partes de até 40 MB, com no máximo 10 partes.
  - Um IFC grande (~300 MB) vira uns 50 MB, em 2 partes.
  - O `nome_original` de cada parte diz o envio e a parte, por exemplo "Torre.ifc (parte 1 de 2, envio 3f2a9c1e)".
- **Quem envia:** gestor e admin, com conta, pelo botão "Enviar IFC para a obra" (Modelos, ou a tela inicial do IFC). As partes entram na fila e sobem na próxima sincronização.
- **Quem baixa:** todos com conta. A lista "IFCs da obra" mostra nome, tamanho, data e "Baixar para usar offline" com a barra de progresso.
  - Cada parte é conferida pelo tamanho e pelo SHA-256 registrados.
  - As partes se juntam, o gzip abre e o IFC passa pelo leitor de sempre.
  - O modelo convertido fica guardado no aparelho (OPFS), o mesmo lugar do "Importar".
  - Depois aparecem "Abrir" e "Apagar do aparelho". O aparelho lembra qual envio virou qual modelo (`localStorage`, `ifc.baixados.{obra}`).
- **Sem conta** (pacote da obra), a lista não aparece. O "Importar IFC" continua igual.
- **Versões:** arquivo do núcleo é imutável. De cada nome, a lista mostra só o envio completo mais novo, e mais o que ainda está subindo. O envio velho fica no servidor até alguém limpar pelo painel do Supabase.

**Arquivos**
- `app/src/ifc/obra.ts`: lista, partes, baixar, apagar, enviar.
- `obra_servidor.ts`: a fonte do servidor.
- `telas/IfcsDaObra.tsx`: a tela.
- `telas/ComObra.tsx`: a sincronização do módulo e a decisão "com conta / sem conta".
- `ModuloIfc.tsx` e `PainelModelos.tsx`: onde a lista aparece.
- `ifc.css`: a aparência.
- **Bancada:** `dev/ifc.html?obra=exe` mostra a lista com uma fonte de mentira na memória (obra EXE, a amostra escrita à mão).

## Modelos da obra no Google Drive

**Como funciona**
- A lista de modelos é **dado da obra, fora do repositório**: um JSON pequeno (`modelos_drive.json`) com nome, disciplina, tamanho, situação e o id do arquivo no Drive de cada modelo, mais a pasta.
- **Com conta:** gestor e admin carregam o JSON no leitor ("Carregar a lista de modelos"). Ele vira um arquivo do núcleo (módulo `ifc`) e desce para todos os aparelhos. Sem tabela nova.
- **Sem conta:** o JSON fica só no aparelho.
- **Obra EXE:** sem lista, aparece uma de exemplo (`modelos_drive.ts`).
- Tocar em "Baixar" mostra o tamanho e os avisos. Acima de 20 MB, pede Wi-Fi, ou "Conecte no Wi-Fi" se o navegador disser que está nos dados móveis. Acima de 300 MB, "pode travar no celular e no tablet, prefira o PC ou o IFC por pavimento".
- "Abrir no Drive para baixar" usa o link de baixar direto do Drive (`drive.usercontent.google.com/download?id=…&export=download&confirm=t`, desde 22/11). O link é montado pelo app, só para endereços do Google Drive, e nunca copiado do JSON. Arquivo pequeno começa a baixar na hora. Arquivo grande (acima de uns 100 MB) passa antes por uma página do Drive avisando que ele não verificou vírus; a pessoa toca em "Baixar assim mesmo".
- Depois, "Importar IFC" abre o arquivo baixado. O modelo importado com o mesmo nome aparece como "neste aparelho", com "Abrir".
- Para baixar, a pessoa precisa ter acesso à pasta do Drive.
- Formato do JSON e regras: `app/src/ifc/modelos_drive.ts`.

**Arquivos:** `modelos_drive.ts`, `telas/ModelosDaObra.tsx`, `obra_servidor.ts` (`fonteListaDoServidor`), `telas/ComObra.tsx`, `ModuloIfc.tsx`, `ifc.css`. Bancada: `dev/ifc.html?obra=exe`.

**Por que o app não lista a pasta sozinho, só com o id dela:** listar uma pasta do Drive exige a Drive API, que pede uma chave do Google e a liberação de `https://www.googleapis.com` no app. É a proposta abaixo. Sem isso, a lista vem do JSON.

## Propostas, não feitas

**Ideias para a leitura ficar mais rápida (não feitas, precisam de decisão):**
1. Converter no PC e levar o `.obra3d` para o tablet (já existe "Levar para outro aparelho"): é o caminho mais rápido hoje para a torre.
2. No tablet, usar os IFCs por pavimento em vez da torre inteira.
3. `web-ifc` com várias threads: exige os cabeçalhos COOP/COEP no site (mexe na hospedagem e no núcleo).
4. Ler o arquivo em mais de um worker, dividindo as peças.

**Proposta, não feita: baixar dentro do app, com barra de progresso, sem abrir o Drive.** Precisa de três coisas:
1. A pasta compartilhada como "qualquer pessoa com o link" (feito em 21/11).
2. Uma chave de API do Google (Drive API) restrita ao endereço do site.
3. Acrescentar `https://www.googleapis.com` na lista de permissões do navegador (`app/vite.config.ts`).

## Pendências

- Licença do `web-ifc` (MPL-2.0): pode usar em projeto fechado; se alterar os arquivos dele, a alteração tem que ser aberta. Não alteramos nada. Entra na conversa sobre de quem é o código (acordo com a empresa, em `docs/01_ARQUITETURA.md`).
- Testar com conta de verdade: enviar um IFC fictício da EXE pelo PC e baixar no tablet.
- A torre inteira no tablet ainda converte no próprio aparelho: deve levar alguns minutos e pede cerca de 1,2 GB de memória. Para o tablet, o melhor é enviar os IFCs por pavimento.
- Se o Storage encher: o IFC grande vem do PC por .zip ou pasta, ou por `.obra3d` pelo "Importar".
- Pendente: ver se dá para guardar os modelos de ~1 GB (tamanho do .obra3d e cota real no celular); teste no site.
