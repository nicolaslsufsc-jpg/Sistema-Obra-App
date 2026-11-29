# Front end: aparência e componentes comuns (frente 06)

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | tema claro e escuro; menu pelas heurísticas e faixa "Instale o app"; cabeçalho e tabela comuns; "Exportar PDF" e FVS em 3 níveis |
| Na main e no app de testes (28/11/2026) | o mesmo; guia fechado (tabelas, textos, "?" de ajuda, botão de arquivo, ícones); marca VIGA (logo, fonte Archivo, fundo bege, nome VIGA); versão PC desligada, só por "Experimentar a versão PC" |
| Parado / falta | barra azul em todas as telas e botão principal amarelo (casca); telas dos módulos no estilo VIGA (cada frente); versão PC esperando o "pode" do Nicolas; mensagens do banco ainda com "Sistema Obra:" (migração) |

Próximo passo: a casca que falta do estilo VIGA (ver o último item de "O que cada módulo precisa trocar"), combinada com o Professor.

Histórico (o que foi feito por data, rodadas da versão PC, prints e testes de dias passados): [docs/historico/6_frontend.md](../historico/6_frontend.md).

**O que esta frente cuida:** casca do app, menu, entrada, tema (claro e escuro), estilos comuns em `app/src/style.css` e `app/src/tema.css`, e a regra de 375 px e tablet.
- Cada tela de módulo nasce e muda na frente do próprio módulo. A 06 só aponta o problema para a frente dona.
- O texto das telas de entrada (`Entrar.tsx`, `Codigo.tsx`, `Obras.tsx`) é da 07 · LOGIN. O estilo dessas telas é da 06.

## Guia de estilo VIGA (28/11/2026)

Decisão do Nicolas (28/11), pelo Professor: "a parte da logo vai ser essa. A gente vai só fazer uma modificação depois, mas mantém essa. A parte do design do aplicativo vai ser a ideia do design seguindo essa. Esquema de cores, como funciona, isso aí vai ficar no formato ali". O PDF do designer é a referência de estilo do app inteiro. Onde `docs/DESIGN.md` discordar, vale este guia.

### No app inteiro (segunda rodada, 28/11/2026)
O Nicolas respondeu "sim" às 5 dúvidas da primeira rodada. Por isso, valem no app inteiro, pelos tokens globais, sem editar nenhum arquivo de módulo:
- **Fonte:** Archivo (`--fonte-app` em `style.css`).
- **Fundo:** bege no claro e noite no escuro (`--fundo` = `--viga-fundo`).
- **Textos:** cinza, verde, vermelho, azul e marrons de texto do tema claro um pouco mais escuros, para dar 4,5:1 no bege.
- **Nome:** "Sistema Obra" virou VIGA no que o usuário lê, com o logo como título nas telas de entrar e de preparar a obra, o título da aba da Nova obra e o rodapé do PDF.
- **"Experimentar a versão PC":** saiu do canto (cobria o último cartão) e foi para o fim do menu.
- **"Instale o app":** o "?" fica na mesma linha do texto.

### Sobras (terceira rodada, 28/11/2026)
- **"Importar IFC":** no estilo VIGA, amarelo com texto azul (no escuro dava 1,4:1).
- **"Sistema Obra" virou VIGA:** no erro do salvamento, na planilha do Concreto (a planilha já gerada com o título antigo continua reconhecida) e no PDF do Mapa do canteiro.
- **Trava do build:** lê os SVG e os TXT na procura de nomes proibidos e, em `marca/`, só aceita os 8 arquivos da lista.
- **Licença da fonte:** a SIL OFL 1.1 vai no site em `licencas.txt`.
- **Fica para uma migração:** as mensagens que vêm do banco (`raise exception 'Sistema Obra: ...'`, em 14 migrações).

### Logo e ícone
- Arquivos próprios, para trocar sem mexer em tela: `app/public/marca/logo.svg` (fundo escuro, usado na barra nos dois temas), `logo-fundo-claro.svg` (ainda sem uso), `modulo-<id>.svg` (ícones dos módulos) e `modulo-medicao.svg`. Quem carrega é `app/src/telas/marca.tsx`.
- Ícone do app: `app/public/icone.svg` (favicon), `icone-192.png`, `icone-512.png`, `icone-maskable-512.png` (desenho na zona segura de 80 %) e `apple-touch-icon.png`. Fundo azul-noite #14222f, cantos de 22 em 218 (como no PDF).
- O ajuste do logo que o Nicolas vai fazer: trocar os `.svg` de `public/marca/` e gerar de novo os `icone*` (mesmos nomes).

### Cores (variáveis em `app/src/tema.css`)
| Uso | Código | Variável |
| --- | --- | --- |
| Barra do topo, quadrado dos ícones, títulos e texto dos cartões | #183951 | `--viga-azul` (= `--cor-marinho`) |
| Caixa da obra no celular, fundo do ícone do app, fundo no tema escuro | #14222f | `--viga-noite` |
| Fundo do menu | #e2d9c6 | `--viga-bege` (= `--cor-areia`) |
| Letras do logo, texto sobre o azul | #f7f0e1 | `--viga-creme` (= `--cor-creme`) |
| Destaque: botão principal da barra ("Instalar"), rótulo "MÓDULO DA OBRA", detalhe dos ícones | #e8a317 | `--viga-amarelo` (= `--cor-amarelo`) |
| Cartão "em breve": nome e régua / texto / quadrado / selo | #5e5440 / #827867 / #e9dfc8 / #efe8da | `--viga-marrom`, `--viga-marrom-claro`, `--viga-bege-escuro`, `--viga-borda-selo` |
| Cartões | #ffffff | `--viga-cartao` |

**Texto no bege, ajuste ao PDF (contraste mínimo de 4,5:1, regra do app no sol):** o amarelo #e8a317 como texto no bege dá 1,5:1. No tema claro, o rótulo "MÓDULO DA OBRA" usa o mesmo tom escurecido, #7a5200 (`--viga-rotulo-texto`, 4,9:1); o amarelo puro fica nos botões, nos ícones e no tema escuro. O texto do "em breve" (#827867 do PDF, 3,1:1) usa o marrom #5e5440 (`--viga-futuro-texto`). No escuro, o "em breve" clareia (#c9bfa9 e #b3a88f).

As cores de status (liberado, pendente, NC, sem dado) não mudaram: o PDF não mostra status.

### Fonte
- Archivo (licença SIL Open Font License 1.1: pode embutir no app), pacote `@fontsource/archivo`, pesos 500 (texto), 700 (botões e rótulos) e 900 (títulos e nomes dos cartões). Vai junto com o app, sem internet. Variáveis `--fonte-viga` e `--fonte-app`.
- O logo usa outra fonte (Poppins), mas já vem desenhado no SVG: não precisa da fonte.

### Componentes (medidas do PDF, numa tela de 1920 px)
- **Barra do topo:** azul, 156 px de altura no PC; logo com 48 px de altura; a obra em duas linhas ("OBRA" e o nome, 25 px, peso 500, creme) com a seta para baixo; à direita "Sincronizar agora" (contorno bege de 2 px), "Instalar" (amarelo, texto azul, peso 700) e o tema (contorno bege, lua em contorno). Botões com 54 px de altura e cantos de 12 px. No celular: logo e botões na 1ª linha, a obra numa caixa azul-noite de cantos 22 px, "Sincronizar agora" embaixo à direita.
- **Rótulo e título:** "MÓDULO DA OBRA" em amarelo, 32 px, peso 700, maiúsculas; título em azul, 50 px, peso 900. No celular só o rótulo.
- **Cartão:** branco, cantos de 12 px, sem sombra; ícone num quadrado azul de 78 px com cantos de 13,6 px; nome em 40 px peso 900; descrição em 15 px peso 500; "Abrir →" embaixo à direita (no celular, só ">" à direita). PC: 3 colunas, 73 px entre colunas e 37 px entre linhas. Tablet em pé: 2 colunas. Celular: 1 coluna.
- **Cartão desativado ("em breve"):** sem fundo, contorno branco de 2 px, texto marrom e selo "EM BREVE" em contorno.
- **Botões:** principal amarelo com texto azul; secundário em contorno. Cantos de 12 px.
- **Tema escuro (proposta, o PDF só mostra o claro):** fundo azul-noite, cartões azuis, texto creme, quadrado do ícone azul-noite; a barra e o amarelo iguais.

### O que cada módulo precisa trocar para seguir o estilo (pelo chat dono; esta rodada não mexeu nos arquivos deles)
- **Todos:** fonte Archivo (`font-family: var(--fonte-app)` no módulo); fundo bege nas listas; cartões e seções brancos com cantos de 12 px (hoje 4 px e borda); botão principal amarelo com texto azul (hoje azul com texto creme) e secundário em contorno; o cabeçalho de cada tela passa a ser a barra azul (proposta abaixo).
- **FVS** (`fvs.css`, `TelaInicio`, `TelaPlanta`): a lista de pavimentos vira cartões brancos; o topo da planta vira barra azul com a seta e o título creme; botões da planta no estilo novo. As cores da planta (cinza, laranja, azul, verde, vermelho) ficam como estão.
- **Concreto** (`concreto.css`, `TelaInicio`, `TelaMapa`): as seções (`.cartao`) com cantos de 12 px no fundo bege; o topo do mapa vira barra azul; as tabelas seguem como estão (o guia de tabela continua).
- **Projetos** (`projetos.css`, `baseComum.tsx`): as abas do painel (aba selecionada em bege, texto azul), os selos e os cartões do painel; botões.
- **Documentos** (`documentos.css`, `Topo` de `relatorios/telas/comum`): os chips de situação e os botões; o topo vira o cabeçalho comum.
- **IFC** (`ifc.css`): os botões próprios (`.ifc-botao`) e os painéis por cima do modelo, com cantos de 12 px.
- **Mapa do canteiro** (`canteiro.css`): botões e painéis; ganhar um ícone desenhado no estilo dos outros (o PDF não tem).
- **Nova obra** (`nova_obra.css`): abas dos passos e botões.
- **Casca que falta** (é do 06, fica para a próxima rodada, com o Professor): o cabeçalho comum (`telas/Cabecalho.tsx`) virar a barra azul em todas as telas; os botões globais (`.principal` em `style.css`) virarem amarelos; as telas de entrar e de escolher a obra com o logo; o nome "Sistema Obra" que ainda aparece nelas, nos PDFs e nas planilhas.

## Pendências
1. **Um estilo só para aviso, toast e tela vazia.**
   - As telas comuns já não têm cor solta.
   - As repetições estão em `fvs.css` e `concreto.css`.
   - Fica para quando as frentes 03 a 05 fecharem.
2. **Abas dos passos da Nova obra.** No celular elas quebram em duas linhas (`nova_obra.css`). Fica junto com o item 1.

## Onde ficam os prints
Ficam fora do git, na pasta "Frontend" do PC do Nicolas: o levantamento de 18/11, os prints de `menu_pr1`, `menu_ifc_doc_2026-11-20` e `menu_heuristicas_2026-11-20` (com a proposta) `fvs_niveis_2026-11-21` (os 3 níveis da FVS em 375 px e tablet) e `exportar_pdf_2026-11-21` (os PDFs gerados e os botões no celular), `guia_estilo_2026-11-21`, `cabecalho_2026-11-22` e `guia_fechar_2026-11-23` (o guia de estilo nos dois temas; no último, `*_antes`, `*_passo1` e `*_final`) e `viga_2026-11-28` (o menu na marca VIGA).

## Versão PC (proposta de 23/11/2026, esperando a aprovação do Nicolas)

**É proposta, não decisão.** Muda a arquitetura de tela, então só vale depois do "pode" do Nicolas. O protótipo está na branch `claude/front-versao-pc-3d2069` (sai do `trabalho`), com commit local. Ele fica **desligado**: só aparece para quem clica em "Experimentar a versão PC", no fim do menu, num PC.

Pedido dele: "uma versão no pc que tenha mais abas, meio que um núcleo sendo o pc e no mobile simplificado (como está hoje)", com acesso fácil ao conteúdo, aos PDFs e aos relatórios.

### A ideia em uma frase
O celular e o tablet continuam a tela de campo de hoje. O PC vira o escritório: uma barra lateral sempre à vista, três páginas que só ele tem (painel, relatórios, pranchas e PDFs) e as telas dos módulos ao lado.

### O que muda acima de 1100 px
- **Quando vale:** janela com 1100 px ou mais **e** com mouse (`hover` e ponteiro fino). O tablet deitado tem 1280 px, mas é de toque: fica como hoje. Estreitar a janela do PC volta à tela de hoje na hora.
- **Barra lateral fixa** (à esquerda, na cor principal do tema): a obra, se há internet, "Início", o grupo "Escritório" (Painel da obra, Relatórios, Pranchas e PDFs) e o grupo "Módulos" (os mesmos do menu, vindos de `modulos.ts`; o Instalações entra sozinho quando virar módulo). Embaixo, o tema e "Voltar à versão de hoje".
- **Conteúdo à direita:** a tela de sempre do módulo, sem mudança. O que o módulo prende na tela (topo da planta, avisos, painéis) fica preso à área do conteúdo e não cobre a barra.
- **Abas no topo:** já na página de Relatórios (uma aba por módulo). Dentro de cada módulo, as abas são trabalho da frente dona (ver "O que falta").
- **Tabelas largas:** a tabela comum do guia (`telas/Tabela.tsx`) em toda página do PC, com os números à direita.
- **Painel lateral de detalhe:** na página de pranchas, clicar na linha abre o detalhe à direita, sem sair da lista.
- **Voltar do navegador:** igual ao celular. O histórico fica "início + uma tela"; trocar de tela pela barra troca a de cima.

### O que o PC tem a mais
1. **Painel da obra.** Os números de cada módulo numa tela: fichas da FVS e NCs abertas, concretagens, caminhões e volume, pranchas e cópias em campo, documentos e validades. Cada bloco abre o módulo.
2. **Central de relatórios.** Uma aba por módulo e os mesmos filtros em todas (pavimento, de, até), com a prévia em tabela. Usa só as exportações que já existem:
   - FVS: o PDF das fichas e NCs (`fvs/pdf.ts`) e a planilha da situação (.csv), agora por pavimento e por período;
   - Concreto: a planilha de controle (.xlsx, no modelo da obra ou no de exemplo) e um PDF das concretagens;
   - Projetos: o PDF das entregas do período e a ficha de entrega (ou o comprovante) da entrega escolhida na tabela;
   - Documentos: o PDF da lista mestra.
3. **Pranchas e PDFs.** Uma busca só (código, título, disciplina, revisão; sem acento) nas pranchas do Projetos, nos documentos da lista mestra e nas plantas da FVS. O detalhe abre o PDF guardado, a pasta da prancha (com internet) ou o módulo.

### O que continua só no celular (e não pode piorar)
- A tela de campo: menu em cartões, FVS em 3 níveis, planta tocável, Concreto com as canetas. Nada disso mudou.
- O código das páginas do PC fica num arquivo separado, carregado só quando a pessoa abre uma delas: o celular não gasta memória com ele.
- Conferido: os prints do menu e da FVS em 375 px e em 768 px saíram **iguais, ponto a ponto**, antes e depois.

### Como foi feito
- Tudo novo em `app/src/pc/`: `versao_pc.ts` (quando vale), `CascaPc.tsx` e `pc.css` (barra e área do conteúdo), `PaginaPainel.tsx`, `PaginaRelatorios.tsx`, `PaginaPranchas.tsx`, `busca.ts`, `dados_pc.ts` e o teste `pc.test.ts`.
- Em `app.tsx`: uma tela nova (`pc`) e o trecho que envolve o início, os módulos e as páginas do PC na casca. Menu, estilos comuns e módulos não mudaram. O núcleo não mudou.
- As páginas leem o banco do aparelho pelos mesmos `carregar` dos módulos. Só leitura: nada grava na obra. Se um módulo falha, só o bloco dele avisa.
- Cores só pelas variáveis do `tema.css` (claro e escuro).

### O que falta e o que o Nicolas decide
1. **Aprovar ou não a ideia** (barra lateral no PC, três páginas de escritório).
2. **Ligada por padrão no PC?** Hoje é só para quem clica em "Experimentar".
3. **Abas dentro de cada módulo** (FVS: Pavimentos, Reprovações, Avisos; Concreto: Concretagens, Peças, Laudos; Projetos já tem). É da frente de cada módulo, depois da aprovação.
4. **Relatórios (Diário) e Instalações na barra:** entram quando voltarem ao menu.
5. **Abrir a prancha em PDF direto da busca:** hoje só os documentos têm o arquivo no app. As pranchas do Projetos ficam na pasta da obra; ligar uma coisa à outra é com a frente dos Projetos.
6. **Não testado:** obra grande de verdade (a prévia da FVS corta em 300 linhas), com conta e servidor, tema escuro nas páginas novas (usa as variáveis, mas não tirei print), Opera GX, e a memória de "onde eu estava" dos módulos, que no PC passa a rolar dentro da área do conteúdo.
7. **Teste de tela automático** (`*.e2e`) para a versão PC: fica para depois da aprovação; por ora há o teste de unidade e o roteiro de prints.

### Páginas do PC hoje (main de 28/11/2026, `app/src/pc/CascaPc.tsx`)
- Escritório: Avanço da obra (abre nele), Qualidade, Relatórios, Pranchas e PDFs e Como conferir (só administrador, ver `docs/modulos/nova_obra.md`). O "Menu da obra" é o menu de sempre.
- O "Painel da obra" do item 1 acima virou o Avanço da obra (3ª volta, no histórico).

### Regras que valem nas páginas do PC (texto das voltas, no histórico)

- **O que mudou:** desde o `13b4921` (achado #2, decisão do Nicolas), pilar, viga e laje só ficam verdes na planta com 90% da peça ou da área numa concretagem cadastrada no Concreto. O Avanço usava a regra antiga (ficha toda marcada = pronto) e por isso mostrava mais peças prontas do que a planta. Agora usa a mesma conta (`d.concretadas` da FVS, `concretadaDe`): **pronto = conferido e concretado**. A ficha toda marcada sem concretagem conta como "liberada para concretar". A linha embaixo dos indicadores explica isso, e o subtítulo dos indicadores de pilares e vigas separa "liberados p/ concretar" de "em andamento".
- **Decidido pelo Nicolas (25/11, "1 verde"):** "pronto" no Avanço é o verde da planta (conferido e concretado), como ficou. Não há mais dúvida aqui.
- **Onde fica:** na linha de regras da FVS da obra (`fvs_regras`), numa chave nova `apoios`. **Sem migração e sem mexer no núcleo:** a tabela já existe, já é sincronizada e aceita chave nova (o gatilho só confere `prazos` e `ligacoes`). Sem conta, vai no `config_fvs.json` do pacote, que o app já grava inteiro como as regras.
- **Formato:** `"apoios": {"gerado_em": "...", "pavimentos": {"2º Pavimento": {"V:V1": [["P1","P2"], []], "L:L1": [["P1","P2"], ["V1"]]}}}`. Cada peça: [pilares, vigas]. O residencial de cada viga e laje sai daí e da lista `residenciais`, pela mesma regra de antes.
- **Como o app usa:** a planta guardada no aparelho, se houver, passa na frente (é a medida de agora); o índice cobre as peças sem planta aqui. Tudo lido do banco do aparelho: a tela não baixa nada. Sem planta e sem índice, vigas e lajes ficam fora dos residenciais e a tabela das lajes avisa.
- **Como gerar:** num aparelho que já tem as plantas, o Avanço mostra em "Ações" o botão **"Baixar índice de apoios (.json)"**. O arquivo sai pronto para juntar às regras da obra. Quem publica as regras (hoje o Professor) põe a chave `apoios` na linha de `fvs_regras`. Tem que gerar de novo quando a forma de um pavimento mudar.
- **Gerador:** `pipeline/fvs/indice_apoios.py`. Lê os `manifest.json` dos pacotes de planta que já estão no PC (a pasta dos pacotes da obra, a da bancada ou um `dados_obra/`), sem o `pacote.bin` e sem entrar em servidor. Grava `{"apoios": {...}}`, igual ao arquivo do botão do app. Com `--juntar-em config_fvs.json`, grava as regras com a chave `apoios` trocada e o resto igual. Recusa saída dentro do repositório. Não publica nada.
  - `py pipeline/fvs/indice_apoios.py "PASTA_DOS_PACOTES" --saida "FORA_DO_REPOSITORIO\apoios.json"`
- **A conta é a mesma do app** (`fvs/escoramento_residencial.ts`), escrita de novo em Python: viga pelos pilares e vigas que toca, laje do pacote pelos centros de dentro, a planta com mais pilares e vigas por pavimento, peça só de detalhe fora. Mudou num lado, tem que mudar no outro.
- **Teste cruzado:** os manifests da obra EXE em `pipeline/testes/exemplos/apoios_exe/` e o `apoios_esperado.json` são lidos pelos dois lados: `pipeline/testes/test_fvs_indice_apoios.py` (o pipeline) e `app/src/pc/apoios_pipeline.test.ts` (a conta do botão do app). Os dois têm que dar o mesmo arquivo. O exemplo tem viga que para antes da face do pilar, viga que só apoia em viga, pilar só de detalhe, laje e uma planta de armadura que tem que ser ignorada.
- **O que é:** o índice ganhou a chave `centros`: por pavimento, a planta escolhida (a forma, a mesma dos apoios) e o centro de cada pilar e viga, pelo nome, em px da planta, arredondado ao inteiro. Formato: `"centros": {"2º Pavimento": {"planta": "<planta_id>", "pecas": {"P:P1": [x, y], "V:V1": [x, y]}}}`. Nome repetido no pavimento leva os centros um atrás do outro (`[x1, y1, x2, y2]`).
- **Como o app usa:** para cada área de laje desenhada (`fvs_areas`, que já é sincronizada e é leve), os pilares e as vigas com o centro dentro do contorno. É a regra da laje do pacote (`apoiosDoManifest`). Vale a forma do pavimento da área, como quando a planta da área não está no aparelho. A planta no aparelho continua passando na frente. Com um índice antigo, sem centros, a área continua avisando "sem a planta".
- Regras das contas (decididas pelo jeito mais conservador, para o Nicolas conferir):
  - **Conformidade:** cada inspeção de item conta uma vez: a última marcação do item na peça, por ficha, ficha aberta e rodada. Corrigir não conta duas vezes; a reinspeção depois de um NC (outra rodada) conta. NA e marcação desfeita ficam fora. O item que o Concreto marca sozinho também fica fora. O período corta pela data da marcação.
  - **NC abertas:** a mesma lista da tela de reprovações (último registro do item ainda NC). O período não corta: é a situação de hoje.
  - **Começar até liberar:** da primeira marcação da ficha na peça até a última marcação dos itens de antes da concretagem (ficha sem etapa de concretagem: a última marcação da ficha). Só conta ficha liberada ou liberada para concretar (regra do verde de 24/11).
  - **Laudo:** pela idade de controle (a maior, em geral 28 dias) de cada caminhão. Com laudo = todos os caminhões com resultado; abaixo do fck e atrasado (3 dias depois da data de romper) passam na frente. Concretagem de exemplo fica fora.
  - **Apartamento:** cômodos (tipo A da planta) agrupados como na tela da FVS (grupo do pacote da planta, ou o número antes do hífen).

### Para o Nicolas decidir

- **Ponto para o Nicolas decidir:** o guia (`docs/DESIGN.md` › Layout) diz "Sem grade de cards com número grande (KPI)". O Painel é exatamente isso, e ele pediu as caixas. Ficou como ele pediu, com o número menor que antes (27 px). Falta ele dizer se o Painel da obra é a exceção do guia ou se prefere outro formato (tabela, por exemplo).
- **Para o Nicolas decidir:** (1) o item de armadura sai pelo texto da ficha; se as fichas da obra usarem outra palavra, o certo é marcar o item na ficha; (2) continua valendo a pergunta do guia sobre caixas com número grande.
