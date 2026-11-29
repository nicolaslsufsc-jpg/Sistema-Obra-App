# Projetos: histórico e detalhe (movido de docs/modulos/2_projetos.md em 21/11/2026)

Referência, não leitura obrigatória. O estado atual está em docs/modulos/2_projetos.md.

Branch: `modulo/projetos`

## Referência normativa
Controle de informação documentada, ISO 9001:2015 item 7.5.3. Item equivalente do SiAC/PBQP-H: a confirmar.

## Origem
Rotina que o Nicolas roda hoje no claude.ai ("assistente de controle de revisões de projetos da obra nome da obra piloto"), colada nesta sessão em 03/11/2026. As regras abaixo são dela; o desenho do módulo foi aprovado pelo Nicolas em 03/11/2026.

## Entrada: o Autodoc por dentro (visto em 03/11/2026)
- Plataforma web (`plataforma.autodoc.com.br`), produto "Projetos". Login por e-mail e senha, feito pelo Nicolas; o módulo nunca guarda nem recebe senha.
- Pastas: obra > PROJETOS > disciplina (~40) > fase (`Liberado Obra`, `Projeto Executivo`) > tipo (Formas, Pilares, Vigas, Laje…) > arquivos. Cada prancha aparece duas vezes (`.dwg` e `.pdf`). A pasta mostra só a revisão vigente. Máscara do código: `obra piloto.LLL.LL.NNNN.CCCCCCCCCC-RNN`.
- **Página Relatórios** é a saída: filtros (Projeto, Disciplina, Fase, Data, Status, Tipo de arquivo, Extensão, Obsoletos), botão Pesquisar, **Exportar → CSV ou Excel**. Abre filtrada por "upload nos últimos 7 dias"; para a lista completa limpa-se a data.
- **CSV exportado:** UTF-8 com BOM, separador vírgula, campos entre aspas. Três linhas de cabeçalho ("… - Relatório de Arquivos", "Emissor: …", "Data de emissão: dd/mm/aaaa hh:mm") e depois as colunas: Código, Extensão, Revisão, Título, Tamanho, Data de Cadastro, Cadastrado por, Data de Última Atualização Geral, Data de Atualização do Status, Status, Obsoleto (Sim/Não), Data Obsoleto, Pasta, Link da Pasta, Projeto, Disciplina, Fase, Cor de Impressão, Observações. Datas `dd/mm/aaaa hh:mm`. Uma linha por arquivo. O site salva como `RelatorioDocumentos_AAAA_MM_DD_HH_MM_SS_mmm.csv`.
- Não há API pública nem chamadas de API visíveis no navegador: o script opera a tela.
- As pranchas em PDF para a FVS continuam sendo baixadas à mão do Autodoc por enquanto (download por pasta); não entram no repositório.

## Fluxo de um dia
1. **De manhã, à mão:** a pessoa exporta a lista do Autodoc com o login dela (Relatórios > Exportar CSV) e salva como `05_revisoes_vigentes_autodoc_AAAA-MM-DD.csv` numa pasta fora do repositório. O app não entra no Autodoc (desde 08/11/2026). Nunca se conclui "sem revisão nova" sem a lista do dia.
2. **Em seguida:** `importar_lista.py` lê o CSV e grava no banco o que mudou: documento novo, revisão nova, revisão que virou obsoleta. A comparação é com o banco, não com o CSV de ontem: o banco é a memória.
3. **Saída:** a lista de ações (regra 10). Para cada revisão nova: disciplina, código, título, anterior → nova, data de publicação, quem publicou, link da pasta; quem tem a antiga em campo (Recolher), quem já tem a vigente, se o escritório precisa atualizar. Vai para a tela e para `relatorio_AAAA-MM-DD.txt` ao lado do CSV.
4. **Durante o dia, no app:** entrega e recolhimento com um toque e a foto do formulário de entrega. Funciona no celular, sem internet; sobe pela fila do núcleo.
5. **Quando quiser:** exportação em planilha no formato da ficha de controle v2, para quem ainda abre no Excel.

Se um dia o site não cooperar, o Nicolas exporta à mão (como hoje), coloca o CSV na pasta e roda só a importação.

## Tabelas
Todas por obra, com as colunas obrigatórias do núcleo (`docs/02_CONTRATO_NUCLEO.md`), criadas com `nucleo.preparar_tabela`. Nada é apagado; correção é registro novo.

| Tabela | Colunas do módulo | Quem escreve (`preparar_tabela`) |
|---|---|---|
| `empresas` | nome, contato, ativa. Nome único por obra | gestor inclui e altera |
| `documentos` | codigo (chave: sem fase e sem revisão), disciplina_sigla, disciplina, numero, nome_curto, titulo, pasta_autodoc, link_pasta. Único por (obra_id, codigo); o banco confere a máscara do código | gestor inclui e altera (script e tela do escritório) |
| `revisoes` | documento_id, fase (EX/LO), numero ("04"), titulo, status_autodoc, obsoleta, data_obsoleta, cadastrada_em_autodoc, cadastrada_por, atualizada_em_autodoc, extensoes ("dwg,pdf"), vista_em (data da primeira lista em que apareceu). Único por (documento_id, fase, numero) | gestor inclui e altera (script) |
| `listas_autodoc` | data_lista, arquivo, emitida_em, linhas, documentos_novos, revisoes_novas, obsoletas_novas, conferir, resultado. Único por (obra_id, data_lista, arquivo) | gestor inclui; ninguém altera |
| `escritorio_eventos` | documento_id, revisao_id, data_evento, observacao: "a pasta do escritório passou a ter esta revisão". O último evento vale | gestor inclui; ninguém altera |
| `distribuicao_eventos` | tipo (entrega/devolucao), empresa_id, colaborador, documento_id, revisao_id, entrega_id (na devolução, aponta para a entrega, que tem que ser da mesma empresa e documento), data_evento (data do formulário), foto_id (`arquivos`), observacao, assinatura_id (`arquivos`, PNG de quem retirou; uma por entrega, desde 21/11/2026) | campo inclui; ninguém altera (evento, offline) |

Chaves estrangeiras compostas com `obra_id`, como manda o contrato; toda `revisao_id` tem que ser do `documento_id` da mesma linha (chave composta com `revisoes (id, documento_id)`). A revisão da pasta do escritório é um evento (`escritorio_eventos`) e não uma coluna em `documentos`, para não criar referência circular entre `documentos` e `revisoes` (quebraria a ordem de restauração da exportação). Pelo mesmo motivo, "a devolução aponta para uma entrega da mesma empresa e documento" é conferido por gatilho e não por chave estrangeira para a própria tabela: a restauração carrega as linhas em ordem de id, e uma devolução antes da sua entrega quebraria a carga. Tabelas que o celular precisa ler offline (`documentos`, `revisoes`, `empresas`, `distribuicao_eventos`, `escritorio_eventos`) entram em `app/src/nucleo/tabelas.ts` no PR 3.

## Regras calculadas pelo banco (views)
- **`revisoes_vigentes`**, uma por documento: entre as revisões não obsoletas, LO vence EX (e as duas vencem qualquer outra fase); na mesma fase, o maior número. Documento só com revisões obsoletas não tem vigente.
- **`documentos_escritorio`**: a revisão do último evento de escritório de cada documento e se ela é a vigente (`atualizado`).
- **`situacao_distribuicao`**, por empresa e documento, a partir das entregas abertas (entrega sem devolução):
  - **OK**: uma entrega aberta, na revisão vigente.
  - **RECOLHER**: uma entrega aberta, em revisão que não é a vigente.
  - **DEVOLVIDO**: nenhuma aberta e pelo menos uma devolução.
  - **CONFERIR**: duas ou mais entregas abertas da mesma prancha para a mesma empresa; entrega em revisão que o Autodoc não conhece; documento sem revisão vigente; código fora da máscara.
- A **lista de ações** sai dessas views: Imprimir e Entregar para quem tinha a antiga, Recolher para RECOLHER, Atualizar escritório quando a pasta não tem a vigente (ou não tem registro), Conferir para CONFERIR.
- A ficha v2 do Nicolas pode ter mais algum caso de Situação: conferir quando ele mandar o Excel (pendência).

## Script no PC (`pipeline/projetos/`)
Python, como `pipeline/exportar_obra.py`. Sem chave secreta: login do app (código por e-mail), com a sessão guardada num arquivo local fora do repositório para não pedir código todo dia.

- **Exportador automático do Autodoc:** existiu (`exportar_autodoc.py` e `rodar_revisoes.bat`, que entravam no Autodoc com o login do Nicolas) e saiu do repositório em 08/11/2026. Desde 21/11/2026 volta a existir **só no PC**, fora do repositório, e publica pelo `importar_lista.py` (ver o status de 21/11).
- **`importar_lista.py`**: confere as três linhas de cabeçalho e os nomes das colunas (relatório diferente → recusa e avisa); quebra o código pela máscara; junta `.dwg` e `.pdf` no mesmo documento; grava `documentos`, `revisoes`, `listas_autodoc`; imprime a lista de ações e salva o `relatorio_AAAA-MM-DD.txt`. Se o CSV do dia não existir, não conclui nada: avisa.

- **`exportar_ficha.py`**: planilha no formato da ficha de controle v2 (CSV para Excel pt-BR, como a exportação de obra faz).

## Telas no app
Item "Projetos" no menu da obra. Celular e tablet primeiro, depois o PC.
- **Lista de projetos**: por disciplina, com a revisão vigente e etiqueta "nova" nos últimos 7 dias. Busca por código ou título. Lê offline.
- **Prancha**: histórico de revisões, quem está com qual revisão, revisão na pasta do escritório, link para a pasta no Autodoc. Botões Entregar e Recolher.
- **Entregar**: empresa, colaborador, prancha (revisão vigente preenchida), foto do formulário de entrega. Confirmação. Offline.
- **Recolher**: escolhe a entrega aberta, foto, confirmação. Registra a devolução; a entrega continua lá.
- **Chegou revisão**: a lista de ações, viva. "Atualizar escritório" é um toque do gestor (grava `revisao_escritorio_id`).
- **Empresas**: cadastro simples por obra.
- **Exportar ficha**: no app ou pelo script.

## Testes
- Banco: regra de vigência (LO vence EX; maior número; obsoleta não concorre; só obsoletas = sem vigente) e as quatro situações, cada uma com um caso montado de propósito. RLS pelo `preparar_tabela`.
- Python: leitor de CSV com um arquivo de exemplo **inventado** (mesmo formato, códigos fictícios; nunca dados da obra piloto no repositório), máscara do código, junção dwg/pdf, detecção de novo/obsoleto, formato do relatório.
- App: unidade, PostgREST real e telas no Chromium em 375px e tablet, como o núcleo.


## Ordem de entrega (um PR por etapa)
1. Tabelas + importador + lista de ações. Já funciona com o CSV exportado à mão.
2. Exportador do Autodoc + agendamento. A rotina fica automática.
3. Telas de entrega e recolhimento + empresas + exportar ficha. O Excel se aposenta.
4. Tela "chegou revisão" e a ligação com a FVS (conferências contra revisão antiga), quando a FVS existir.

## Decisões do Nicolas
- 03/11/2026: hoje a lista é tirada à mão no site; quer automático. Autorizou o Claude (ou outra automação no PC dele) a acessar o Autodoc **só para ler**; o login é dele, senha nunca no chat.
- 03/11/2026: a ficha de entregas sai do Excel e passa a viver no app, com exportação no formato da ficha v2.
- 03/11/2026: desenho acima aprovado.

## Depende de
Núcleo (banco, sincronização, `arquivos` para as fotos).

## Status (20/11/2026): lista de distribuição e "A entregar" (branch `projetos/distribuicao`)
Proposta aprovada pelo Nicolas em 20/11 (pelo Professor). O Projetos volta ao menu, com o selo "beta", só no app sem conta (como o Documentos): a base e a lista ainda ficam no aparelho.
- **Decisões (dos dados da planilha real, analisada fora do repositório):**
  - A lista vai por **pasta do Autodoc**, e não só por disciplina. A disciplina Estrutural se divide em Formas, Pilares, Vigas, Laje etc., e quem recebe muda de uma pasta para outra. Não existe pasta "Armação". Uma regra vale para a disciplina inteira ou para uma pasta dela; **a da pasta vale mais**.
  - **Disparo da verificação do Autodoc:** um atalho na área de trabalho. Nada é registrado no Windows.
  - **Equipe:** o destinatário é um nome (empresa + colaborador), **sem conta**. O gestor vê o que entregar e continua entregando no papel. Uma conta de leitura para a equipe fica para depois.
- **Aba Distribuição** (só o gestor muda; os outros só leem):
  - adicionar quem recebe: disciplina, pasta (ou "disciplina inteira"), empresa, colaborador (vazio = qualquer pessoa da empresa) e cópias;
  - importar a lista (`disciplina;pasta;empresa;colaborador;copias;ativo`);
  - desativar ou reativar uma regra.
  - **Nada se apaga:** cada mudança é uma linha nova com `substitui_id` (`projetos/distribuicao.ts`), gravada em `meta` com a chave `projetos_destinatarios:<obra>`.
- **Aba A entregar e cartão no painel:** a lista é agrupada por pessoa. Para cada folha vigente e cada regra que vale para ela:
  - se a pessoa já tem a vigente em campo, não aparece nada;
  - se tem só uma cópia desatualizada, aparece **trocar** (entregar a nova e recolher a linha antiga);
  - se não tem nenhuma cópia e a revisão saiu depois que a regra passou a valer (`desde`), aparece **nova**.
- **Conversor da planilha, fora do repositório** (`fora_do_repo/pipeline/projetos/converter_planilha_distribuicao.py`):
  - lê a planilha de distribuição da empresa;
  - corrige o nome da prancha pela lista do Autodoc (LO > EX; chave = código sem etapa nem revisão);
  - gera, no pacote da obra: `distribuicao.csv` no formato do app, `destinatarios_sugeridos.csv` (quem recebeu cada pasta nos últimos 90 dias), `apelidos_sugeridos.csv` (grafias diferentes da mesma pessoa, para o Nicolas confirmar) e `pontos_a_conferir.csv`.
- **Migração `20261120130000_projetos_destinatarios.sql`** (tabela `distribuicao_destinatarios`, só inclusão, gestor inclui, mais a view `destinatarios_vigentes`) e o teste dela, `supabase/testes/testes_x_projetos_destinatarios.sql`.
  - **Não foi aplicada no servidor:** o Professor fala com o Nicolas antes.
  - **Desde 20/11/2026 o app grava na tabela** (núcleo, branch `nucleo/destinatarios-sync`): com conta, a lista sobe ao servidor e desce para os outros aparelhos da obra. Baixa num bloco à parte, no fim (servidor sem a migração só deixa esta tabela de fora). Só o gestor inclui (regra do servidor; a tela também esconde). A lista antiga do navegador passa para a tabela uma vez, com os mesmos ids, e sai do navegador.
  - *Suposições marcadas:* na passagem da lista antiga, a hora de cada regra vira a da passagem e o autor vira quem está no aparelho; regra gravada por outra pessoa aparece como "outra pessoa da obra" (o app ainda não tem os nomes dos usuários).
- **Testes:**
  - 10 de unidade em `distribuicao.test.ts`;
  - um teste de tela em 375 e 768, nos dois temas: formulário, regra repetida recusada, importar, a entregar, desativar, persistência e contraste;
  - os testes de tela antigos do Projetos voltaram a rodar (`itProjetos`).
- **Próximo:**
  - o Nicolas confere a lista sugerida e os apelidos;
  - o agente "Verificar pranchas" (fora do repositório, por atalho): exporta só o CSV da página Relatórios, nunca baixa prancha, e o login é feito pelo próprio Nicolas;
  - a sincronização da lista e das correções (NUC-SINC).

## Status (14/11/2026, etapa 3): painel de cópias desatualizadas
Branch `projetos/painel`, por cima da `projetos/menu-beta` (PR 1). Protótipo aprovado pelo Nicolas em 14/11.
- O módulo abre no **Painel**. Abas: Painel, Importar base, Empresas e entregas (as telas antigas).
- **Importar base** (só gestor): duas planilhas .csv, a lista das revisões vigentes e a distribuição de cópias. Aceita `;` ou `,`, com ou sem BOM, UTF-8 ou Windows-1252; pula cabeçalho repetido; arquivo sem as colunas é recusado com o nome do que falta. Grava direto no banco do navegador (atalho aprovado pelo Nicolas), em `meta` com a chave `projetos_base:<obra>`, sem fila e sem entrar no .obra. Reimportar troca a base. Nada do núcleo mudou.
  - Vigentes: `disciplina;pasta;numero_de;numero_ate;codigo_exemplo;revisao;data;status;titulo` (a fase sai do 3º pedaço de `codigo_exemplo`).
  - Distribuição: `linha;codigo;revisao;titulo;disciplina;copias;entrega;empresa;colaborador;devolucao`.
- **Regras do cruzamento** (`projetos/painel.ts`, decididas pelo Nicolas em 14/11):
  - revisão sem fase = EX; a LO tem revisão própria: EX com o mesmo número da LO vigente só é desatualizada se a LO saiu depois da entrega;
  - chave = disciplina + número sem os zeros da frente; número com várias folhas: escolhe pelo título (a nota entre parênteses não conta), senão pela folha com a mesma revisão, senão "conferir";
  - mesma disciplina + número + empresa + folha do Autodoc com 2 ou mais cópias em campo: fica a de maior revisão e, no empate, a entrega mais recente; as outras são "provavelmente recolhida" e não contam (a folha é escolhida pelo título mesmo quando as folhas têm a mesma revisão e data);
  - atraso = hoje menos a data da revisão vigente; faixas até 15, 16 a 30, 31 a 60, mais de 60 dias;
  - "conferir": revisão maior que a vigente, prancha não achada, data de entrega com erro (ano com 3 dígitos), cópia já marcada LO mas LO da lista mais de 15 dias depois da entrega.
- Painel: em dia / desatualizadas / conferir / mais atrasada, faixas de atraso, barras por empresa e por disciplina, lista das desatualizadas (mais atrasada primeiro) e lista do conferir com o motivo. Tocar numa linha abre a prancha: a vigente da lista e todas as cópias dela (em campo e fora da conta).
- A base fica presa à obra aberta na importação (chave por obra); outra obra não mostra a base (`base.test.ts`).
- Testes: 12 de unidade (`painel.test.ts`, obra EXE em `exemplo_exe.ts`) e um de tela em `local.e2e.test.ts` (375x812 e 768x1024: arquivo errado recusado, números do painel, sem estouro, base continua depois de reabrir).
- Conferido fora do repositório com a base real da obra (1265 cópias em campo): 5 diferenças com a conta do Professor, todas em títulos que a comparação por palavras não resolve (erro de digitação no título, folhas parecidas).

**Etapa 4 (branch `projetos/painel-2`, 14/11/2026):**
- Abas **Pranchas** (as folhas da lista vigente, com busca e filtros "com cópia desatualizada" e "escritório desatualizado") e **Entregas** (a distribuição inteira, com busca e filtros em campo, desatualizadas, conferir, provavelmente recolhidas, devolvidas). As abas trocam a tela sem empilhar o voltar. A antiga "Empresas e entregas" virou a aba "Empresas".
- **Tela de edição** na prancha (só gestor): corrigir a prancha (título, fase, revisão, vigente desde), corrigir cada cópia (empresa, colaborador, fase, revisão, entrega, devolução) e "Registrar devolução". **Nada se apaga:** cada correção é uma linha nova com `substitui_id` apontando para a anterior (`projetos/edicoes.ts`), em `meta` com a chave `projetos_edicoes:<obra>`; vale a última. A prancha mostra o histórico (correções + datas da importação). Correção de cópia guarda o número da prancha: se a base for reimportada e a linha virar outra prancha, a correção não vale mais (fica de fora, como órfã).
- **Escritório desatualizado:** na prancha, "Atualizar: a pasta está com <vigente>" grava a revisão da pasta do escritório. O painel ganhou o cartão (no lugar de "mais atrasada", como no protótipo) e a lista, com a mesma regra das cópias (a pasta vale como cópia entregue no dia da atualização). Folha sem registro conta à parte.
- Chave da folha = código sem a fase ("EXE.HI.LO.001.X" → "EXE.HI.001.X"): a pasta e as correções continuam valendo quando a folha passa de EX para LO.
- Prancha aberta por uma folha mostra as cópias da folha inteira (todos os números da faixa).
- Limite: as correções e a pasta do escritório ficam só neste navegador, como a base; **não entram no "Salvar arquivo" (.obra)**. Levar para o .obra ou para o servidor precisa do núcleo (com o Nicolas).
- Testes: `edicoes.test.ts` (7) e um teste de tela novo em 375 e 768, nos dois temas: abas, busca, filtros, escritório, correção da prancha, devolução, histórico, números do painel depois das correções, persistência, contraste 4,5:1 e campos dentro do formulário.

## Status (14/11/2026): de volta ao menu, com selo beta
Fora do menu de 08/11 a 14/11. Voltou (PR 1 de 3, aprovado pelo Professor) com o selo "beta", como o IFC:
- Abre no app sem conta e no app com conta, como antes.
- Sem conta não aparece mais o aviso falso "N registro(s) esperando envio" (`projetos/aviso_sync.ts`, igual ao Concreto).
- A mensagem de sucesso não passa da borda em 375 px (`.pj-mensagem` em `projetos.css`).
- As telas não citam mais um sistema fixo: "sistema de projetos" no lugar do nome. As colunas do banco (`pasta_autodoc`, `status_autodoc`...) ficam como estão.
- Teste de tela em `local.e2e.test.ts` (375x812 e 768x1024): selo beta, tela vazia sem nome de sistema, empresa cadastrada, sem aviso de envio, sem estouro de largura.

**Limite do beta:** sem conta, ainda não há como pôr pranchas no app (a lista vinha do script do PC pelo servidor). A tela diz isso. Empresas já podem ser cadastradas.

Próximos passos (esperam o ok do Professor; a escolha do PR 2 vai para o Nicolas):
- PR 2: "Importar lista de pranchas (.csv)" no próprio app, num formato simples do app. Pranchas e revisões gravadas como "baixadas", com id derivado do código (reimportar atualiza sem duplicar; o .obra leva só entregas, empresas e escritório). Decisão pendente: gravar direto no banco do navegador (atalho, como o Documentos) ou por uma função nova do núcleo.
- PR 3: galho `integracoes/autodoc/` que lê o relatório CSV do Autodoc (porte do `pipeline/projetos/autodoc_csv.py`) e põe o nome do sistema nas telas.
- Fora por enquanto: ligação com a FVS, inativar empresa pelo app, lista de pranchas dentro do .zip da obra (núcleo).

### Status anterior
Desenho aprovado (03/11/2026). PR 1 (banco, importador, relatório) aprovado e na `main` em 03/11. PR 2 (exportador do Autodoc + rotina diária) pronto para revisão em 04/11. PR 3 (telas do módulo no app) pronto para revisão em 04/11, na branch `modulo/projetos-pr3` por cima do PR 2. Falta, com o Nicolas presente: aplicar a migração no Supabase, fazer o login do Autodoc uma vez (`--entrar`), rodar a rotina completa contra o site e o servidor de verdade e abrir o módulo no celular dele.

## Feito
**04/11/2026, PR 3 (branch `modulo/projetos-pr3`):**
- O módulo aparece no menu da obra (`app/src/modulos.ts`) com as telas em `app/src/projetos/telas/`: início com resumo (revisões novas em 7 dias, cópias a recolher, a conferir, pastas do escritório vencidas), lista de projetos por disciplina com busca sem acento, prancha (vigente, link do Autodoc, quem está com qual revisão, pasta do escritório, histórico), Entregar e Recolher com foto do formulário de entrega e confirmação (offline, só inclusão), Empresas (gestor cadastra; cada empresa abre a lista do que está com ela) e "Chegou revisão: o que fazer" com as quatro seções do relatório e botões que levam ao formulário certo.
- `app/src/projetos/regras.ts`: vigência, escritório e situação calculadas no aparelho, iguais às views do banco (14 testes). `ficha.ts`: ficha de cópias em CSV para o Excel pt-BR, uma linha por entrega (5 testes). O mesmo CSV sai pelo PC com `pipeline/projetos/exportar_ficha.py` (2 testes), sem abrir o app.
- As cinco tabelas do módulo entram em `TABELAS_SINCRONIZADAS` (o aparelho baixa tudo e funciona sem internet). `listas_autodoc` fica só no servidor.
- Bancada `app/dev/projetos.html` (só no `npm run dev`): abre o módulo sem login com 10 pranchas, revisões EX/LO (uma obsoleta, uma prancha sem vigente), 4 empresas e entregas que cobrem OK, RECOLHER, DEVOLVIDO e CONFERIR; `?papel=campo` ou `?papel=leitura` troca o papel.
- Capturas em 375x812 e 1280x800 de todas as telas (sem estouro de largura, sem erro de console). Integração contra o PostgREST (`app/testes/projetos.test.ts`, só no GitHub): gestor cadastra, campo entrega com foto e devolve, a view `situacao_distribuicao` e o cálculo no aparelho batem; quem só lê é recusado, campo não cadastra empresa, devolução de entrega de outra empresa é recusada. Teste de tela: o botão Projetos abre o módulo e o voltar do Android retorna ao menu.
- Ainda não testado pelo Nicolas no celular. Empresa não pode ser inativada pelo app (o núcleo não tem alteração de cadastro; ver Pedidos ao núcleo).

**04/11/2026, PR 2 (branch `modulo/projetos`):**
- O exportador automático do Autodoc (saiu do repositório em 08/11/2026).

- `pipeline/README.md`: como rodar a importação.
- Testado neste PC sem a sessão do Autodoc: Playwright e Chromium instalados; o exportador chega ao site, reconhece a tela de login e para com código 2 sem gerar lista; o `.bat` repassa o código 2 e grava o log. O leitor de CSV foi conferido com a exportação real de 03/11 que estava em Downloads (50 arquivos, 25 revisões, nenhuma fora da máscara); o arquivo não entrou no repositório.
- Os passos dentro da página (Limpar filtros, Projeto, Pesquisar, Exportar) ainda não foram executados ao vivo: precisam do login do Nicolas.

**03/11/2026, PR 1 (branch `modulo/projetos`):**
- Migração `20261103234000_projetos.sql`: as seis tabelas e as três views. 34 checagens em `supabase/testes/testes_projetos.sql` (vigência, situação, regras de acesso, chaves compostas, ordem da exportação). O teste de exportação do núcleo passou a aceitar tabelas de módulo no nível 0 (`empresas` e `documentos` não dependem de outra tabela sincronizada); é a única mudança fora do módulo.
- `pipeline/projetos/autodoc_csv.py` (leitor do CSV, recusa formato diferente), `acoes.py` (relatório do dia), `importar_lista.py` (grava e relata; sessão do login guardada por `sessao_local.py`). 33 testes em `pipeline/testes`, com um CSV inventado da obra XPT e um Supabase em memória; o GitHub roda esses testes em cada PR.
- Testado aqui num Postgres portátil (PostgreSQL 18) com todos os testes SQL do repositório: 137 checagens.

## Próximo passo
1. Nicolas, com o Claude junto: aplicar a migração `20261103234000_projetos.sql` no editor SQL do Supabase; exportar a lista do Autodoc à mão e rodar `importar_lista.py CODIGO --pasta ...` (código do app) (`pipeline/README.md`). Desde 08/11/2026 o exportador automático (`exportar_autodoc.py`, `rodar_revisoes.bat`) não fica no repositório, porque entrava no Autodoc com login.
2. Revisar o PR 3 (telas) e testar no celular pela bancada (`cd app && npm run dev`, abrir `/dev/projetos.html` pelo IP da rede) e depois com a obra de verdade.
3. PR 4: ligação com a FVS (conferências feitas contra revisão antiga), quando a FVS guardar a revisão da planta; inativar empresa quando o núcleo tiver alteração de cadastro.

## Pendências (Nicolas)
- Mandar a **Ficha de controle v2** (Excel, pode ser só os cabeçalhos) para conferir a Situação e o formato da exportação.
- Dizer quais filtros usa hoje ao exportar (proposta do módulo: sem data, projeto da obra, todas as extensões).
- Conferir ao vivo se as revisões **obsoletas** vêm na lista da página Relatórios sem mexer no filtro Obsoletos (ele apareceu desativado). Se não vierem, uma revisão que some da lista precisa ser tratada pelo importador (hoje ele só marca obsoleta pela coluna "Obsoleto").
- Medir por quantos dias a sessão do Autodoc fica válida sem login novo (define o quanto o agendamento é "sem ninguém olhar").

## Pedidos ao núcleo
- Nome completo da obra piloto: **nome da obra piloto** (confirmado pela rotina do Nicolas; ele confirma no cadastro).
- `empresas` nasce no módulo; se a FVS também precisar (quem executou o serviço), sobe para o núcleo.
- A biblioteca de sincronização só inclui (`registrar`). Para inativar ou corrigir uma empresa pelo app falta um jeito de alterar cadastro (ou o padrão "linha nova substitui a antiga", como o Concreto faz com `substitui_id`). Até lá, inativar é pelo editor SQL.

## Movido de docs/modulos/2_projetos.md em 29/11/2026

Texto tirado do arquivo do módulo na limpeza de 29/11/2026, sem mudança, na ordem original.

## Status (24/11/2026): cópias de pasta retirada fora do canteiro

- Decisão do Nicolas (22/11, confirmada em 24/11): a pasta que a obra deixou de usar some de todos os módulos. No banco não dá para esconder: `distribuicao_eventos` é só de inclusão (trava do núcleo), e registrar devolução seria falso. Por isso quem esconde é o app, sem mudar banco nem trava.
- Regra (`canteiro.pastasRetiradas`), sem nome de pasta nem de obra no código: uma pasta do Autodoc está **retirada** quando todas as pranchas dela têm revisão e todas as revisões estão obsoletas. As entregas dessas pranchas não entram no canteiro (`copiasDoApp(dados, retiradas)`), portanto também ficam fora do quadro, do painel da obra e do "O que fazer agora".
- Uma folha solta que saiu de uso dentro de uma pasta ainda em uso continua aparecendo como "a trocar: prancha fora de uso".
- O canteiro avisa: "N cópias em campo não aparecem aqui: são de uma pasta do Autodoc com todas as pranchas obsoletas (pasta retirada da obra). Nada foi apagado." (testid `painel-retiradas`).
- Testes: `canteiro.test.ts` (regra e filtro) e `testes/projetos_retiradas.e2e.test.ts` (bancada `?retirada=1`, 375 px e tablet).
- Ressalva: a ficha importada no aparelho (sem entregas no servidor) não passa por esse filtro.

## Status (23/11/2026, mais tarde): bugs da rodada 8 do testador (app de testes)

- **Painel da obra, "Por disciplina e pavimento"**: conta também as cópias em campo, pela mesma regra do quadro "Situação das cópias" (`obra.campoPorDocumento`, regra `painel.cruzar`). Selos "N a trocar" e "N conferir" em cada disciplina e pavimento, que abrem a lista dessas pranchas. "Em dia" só aparece sem nada pendente. Prancha que saiu de uso, mas ainda tem cópia em campo, entra na contagem. Cópia que não acha prancha fica só no quadro. A Lista de projetos (pastas) continua contando por prancha, pela regra da ficha (OK/RECOLHER/CONFERIR); o painel conta cópias.
- **Quadro, disciplina repetida**: a sigla EC é "ESCORAMENTO" na ficha e "Estrutura" no servidor, igual à ES. Quando duas disciplinas da ficha caem no mesmo nome do servidor, o nome fica com a que bate com ele e a outra leva o nome da ficha ("Escoramento"). A regra está em `canteiro.nomesDeDisciplina`.
- **Carga inicial não é novidade**: `regras.cargaInicial` = o primeiro dia em que alguma revisão foi vista na obra. O que veio nesse dia não conta como "nova" na Lista, em Ações nem no painel. Na primeira leitura, a faixa do Autodoc diz "Carga inicial: N pranchas", e não "N revisões novas".
- **Caixa alta**: nomes de disciplina que vêm todos em maiúsculas do Autodoc ("DOCUMENTOS E APROVAÇÕES", "EXOESQUELETO") aparecem como as outras ("Documentos e aprovações").
- **Autor da atualização**: na obra piloto do servidor de testes aparece a conta de teste porque foi ela que fez a carga de 23/11. Na obra real aparece quem rodar o atalho. Sem mudança.

## Status (23/11/2026, noite): aba Entregas e pranchas em pastas

Branch `projetos/entregas-pastas-23-11`, em cima da `projetos/ficha-entrega-23-11` (4a8d617, que já está na `trabalho`). Commits locais, sem push.

- **Aba Entregas** (pedido do Nicolas: "uma aba com as entregas"): uma linha por entrega (a assinatura junta as pranchas levadas juntas), da mais nova para a mais velha, com pessoa, empresa, data e hora, pranchas e cópias e o selo assinada / sem assinatura. Busca por pessoa ou empresa, período (hoje, 7 e 30 dias, datas) e filtro de assinatura. Tocar abre o comprovante (no formulário da obra, quando ela tem um). As entregas sem assinatura (carga da ficha de 22/11 e as de antes da assinatura) agrupam por empresa + pessoa + dia e também abrem o comprovante, com a coluna de assinatura em branco. Botão "Entregas" na tela da obra. Contas em `projetos/entregas.ts`.
- A lista de antes (uma linha por cópia, com os filtros em campo / desatualizada / conferir) virou a aba **Cópias**.
- **Achado do testador** ("a entrega assinada não aparece em Pessoas"): na aba Pessoas do painel ela aparece; quem não mostrava era a tela **Empresas**, que conta pranchas (documentos) e não pessoas. Quem recebe uma prancha que outra pessoa da empresa já tinha não mudava nada lá. Agora a tela Empresas lista cada pessoa com as cópias em campo e a última entrega, e leva às entregas da empresa.
- **Pranchas em pastas e subpastas** (pedido do Nicolas: "está difícil de achar"): a Lista de projetos abre em pastas: disciplina › pasta do Autodoc (normalmente LO/EX › tipo) › pavimento. O pavimento (pelo código e título) só vira pasta quando a pasta tem, em média, 3 ou mais pranchas por pavimento. Pasta com uma subpasta só junta com ela ("Fundação / LO"). Cada pasta mostra quantas pranchas tem e os avisos de dentro (a recolher, conferir, novas). Trilha no topo para subir; o voltar do aparelho sobe uma pasta. A busca vale por cima de todas as pastas e mostra onde cada prancha está. Conta em `projetos/pastas.ts`.
- Testado com a lista real da obra piloto (uns milhares de pranchas, CSV do PC, fora do repositório): a prancha de um pavimento achada em 4 toques. O servidor de testes não tem as pranchas da obra piloto; na bancada, `?muitas=1` grava 84 pranchas fictícias em pastas (`testes/projetos_pastas.e2e.test.ts`).
- Testes: `entregas.test.ts`, `pastas.test.ts`, e2e de entrega (aba Entregas, comprovante, Empresas, Pessoas) e de pastas em 375 px e tablet.

## Status (23/11/2026, tarde): ficha de entrega no formulário da obra

- Pedido do Nicolas: "o relatório de entrega tem que ser no formato do formulário" da empresa, só na obra que tem esse formulário. No comprovante de uma entrega assinada, o **Exportar PDF** sai no layout do formulário da obra quando ela tem um: A4 deitado, cabeçalho do formulário (logo, título, referência, datas de emissão e revisão, tipo, setores, versão, página), OBRA, caixas de disciplina marcadas pela sigla do código das pranchas ("Outros" com o nome escrito) e a tabela com uma linha por prancha (código, descrição, versão, nº de cópias, data, empreiteira, nome e a assinatura, recortada no risco). São 15 linhas por página, completadas em branco. Obra sem formulário: o comprovante de sempre.
- **O modelo é dado da obra**, nunca código: tabela nova `projetos_formularios` (migração `20261123120000_projetos_formularios.sql`, só inclusão e vale a linha mais nova; o gestor grava, a obra lê), com título, código, datas, setores, disciplinas com siglas e o logo em data URL. Na bancada (`dev/projetos.html?ficha=1`) há um modelo fictício da EXE. Código em `projetos/ficha_entrega.ts` e `telas/FichaEntrega.tsx`; a folha do Exportar PDF aceita um desenho próprio (`FolhaPdf.propria`).
- **Núcleo:** uma linha em `app/src/nucleo/tabelas.ts` (bloco à parte, no fim) para a tabela nova sincronizar. Os testes de ordem das tabelas da FVS foram atualizados.
- Servidor de testes (`tbscnqazrveiaoqgpgxs`, 23/11): migração aplicada e modelo da obra piloto gravado. A primeira linha teve o logo corrompido na cópia; como a tabela é só de inclusão, ela ficou e vale a segunda (mais nova, logo conferido por MD5). Nada no servidor da obra.
- Próximo passo: abrir no app de testes (trabalho) com uma entrega real de teste na obra piloto e conferir o PDF. Pendência: quando houver pranchas da obra piloto no servidor de testes, conferir se as siglas do modelo (AR, ES, EL, HS/HI, TO, FU, AL, GA, PA, SE, IM) cobrem as disciplinas da obra.

## Status (23/11/2026): entregar várias folhas de uma vez

- Pedido do Nicolas: "quero que possa entregar várias folhas de uma vez". Em "Entregar cópia" o toque agora **marca** a prancha (caixa à esquerda). Os filtros ficam em botões: disciplina (com "Todas") e pavimento (tirado do título, como no painel da pessoa), mais a busca. As marcadas continuam marcadas quando o filtro muda. Há também "Marcar as N da lista" (até 100) e "Limpar".
- A barra fixa embaixo, "Entregar N pranchas", abre o formulário que já existia com todas as marcadas: a primeira no topo e as outras em "Mais pranchas", onde dá para tirar alguma. Empresa e pessoa, data, quantas cópias (de cada prancha) e UMA assinatura. Cada prancha e cada cópia vira o seu próprio registro de entrega (o controle do canteiro não muda). O "voltar" do formulário reabre a lista com as marcadas.
- Sem migração. Teste com toque em 375 px e tablet: `testes/projetos_entregar.e2e.test.ts` (3 pranchas de 2 disciplinas × 2 cópias = 6 registros com uma assinatura).
- Próximo passo: uso real no app de testes (trabalho), com o servidor de testes.

## Status (22/11/2026, noite): "Entregar cópia"

- **Botão "Entregar cópia" no topo do painel da obra** (quem pode registrar): disciplina em botões → prancha da disciplina com a revisão vigente (busca por número ou título) → o formulário de entrega que já existia, agora com empresa e pessoa em botões (pessoas que já receberam daquela empresa, ou nome novo), data de hoje já preenchida, **"Quantas cópias"** (1 a 20) e assinatura com caneta ou dedo.
- **Sem migração:** N cópias = N entregas com a mesma assinatura. A regra "fica só a mais nova por pessoa" não recolhe cópias da mesma entrega (mesma revisão, mesmo dia, as duas registradas no app): as N contam em campo.
- Funciona sem internet (grava no aparelho e sincroniza depois). Teste com toque em 375 px e tablet: `testes/projetos_entregar.e2e.test.ts` (bancada, obra TST).
- Próximo passo: uso real no tablet da obra.

## Status (22/11/2026): ficha de cópias no servidor, regras por pessoa e quadro de situação

**O que mudou no app (na `main` pelos PRs #67 e #68, mais o commit dos acabamentos):**

- **"Fica só a mais nova" vale por pessoa** (decisão do Nicolas, 22/11: cada pessoa troca a cópia que tem). A cópia antiga só vira "provavelmente recolhida" quando a mesma pessoa (empresa + colaborador) tem uma mais nova da mesma prancha. Antes valia por empresa.
- **"Recolher: prancha fora de uso"**: entrega do servidor de uma folha sem revisão vigente (todas obsoletas) conta como a recolher, com o nome da pessoa, sem nada a plotar. Vale a revisão, não a pasta nem o número da folha.
- **Quadro "Situação das cópias em campo"** logo abaixo do título do painel da obra e no painel do canteiro: uma frase, barra empilhada por disciplina (a trocar × a conferir × em dia) e as 5 pessoas com mais cópias a trocar. Cada linha abre as Entregas filtradas. Sem cartão de número.
- A revisão da cópia que vem do servidor mostra a fase (`EX R02`, `LO R00`). O pedido ao Autodoc sem revisão nova diz "Conferido hoje às HH:MM: o Autodoc não tem revisão nova".
- **Com as entregas no servidor, nenhuma tela exige importar a ficha no aparelho**: "Cópias em campo" lê só do servidor; Pessoas, painel do canteiro, Fazer agora, Pranchas e Entregas usam a lista vigente e as entregas do servidor.

**Ficha de cópias no servidor (dados da obra, fora do repositório):** a ficha convertida da planilha de distribuição é gravada por um script do PC do escritório (fora do repositório), com o login do gestor: empresas, entregas e devoluções em `distribuicao_eventos`, e as revisões antigas que o Autodoc não lista mais, cadastradas já como obsoletas e marcadas em `cadastrada_por`. O script só confere por padrão, é idempotente (id pela linha da ficha) e se recusa a gravar se as linhas estiverem caindo em poucas folhas ou se uma pessoa ficar com pilha de entregas da mesma folha.

**Exceção à regra de só inclusão, em 22/11/2026 (registro):**

- **O que houve:** a primeira gravação da ficha apontou cerca de dois terços das entregas para a folha errada. O script usou o código de exemplo do grupo de folhas da lista vigente como se fosse o código da folha; várias folhas caíram no mesmo documento (milhares de entregas em poucas centenas de documentos).
- **O que foi feito:** `distribuicao_eventos` é só de inclusão (gatilho `sinc_alterar`). Com o "pode" do Nicolas, o Professor desligou o gatilho só nessa operação, marcou `apagado = true` e religou. Nada foi excluído de vez.
- **Contagens (conferidas, fora do repositório):** todos os eventos da primeira gravação (entregas e devoluções, achados pela observação "Ficha de distribuição, linha N") marcados como apagados, e as revisões antigas da primeira gravação também (achadas por `cadastrada_por`). As empresas ficaram. Conferido depois: 0 eventos da primeira gravação valendo; gatilho habilitado de novo.
- **Regravação:** com ids novos e a marca "Ficha de cópias v2, linha N"; a folha sai do número da ficha dentro da disciplina, com desempate pela pasta do grupo e pelo título, e o que não tem desempate claro fica de fora, em uma lista para conferir.
- **Lição que ficou no script:** as duas travas acima e um teste que reproduz o erro.

**Pendências:** a regra de ignorar pastas do Autodoc que não valem para a obra depende de uma lista de pastas excluídas que hoje vive só nos scripts do PC; o `pipeline/projetos/autodoc_csv.py` do repositório ainda não tem a opção (tem que ser dado da obra, não código). O aparelho com a ficha importada E as entregas no servidor conta as cópias em dobro: depois da regravação, a ficha importada por aparelho deixa de ser necessária.

## Status (21/11/2026, madrugada): as 5 listas se cruzam (branch `projetos/cinco-listas`)

As 5 listas são: vigente (Autodoc), distribuição (regras), em campo (ficha + entregas do app), pessoas e escritório.

- **A. Regra por pavimento.** O pavimento sai do código e do título da folha (`pavimentoDaFolha`). A regra de um pavimento só vale para as folhas dele; sem pavimento, vale para todas. A regra da pasta continua valendo mais que a da disciplina. O formulário ganhou o campo Pavimento. O CSV importado aceita a coluna `pavimento` (opcional). A coluna no servidor veio na migração `20261121160000_projetos_regra_pavimento.sql`.
- **B. "Sugerir regras pelo que cada um tem"** (aba Distribuição, só gestor).
  - Monta uma linha por pessoa × disciplina × pavimento, a partir das cópias em campo.
  - Quem tem todos os pavimentos de uma disciplina recebe uma regra só, para a disciplina inteira.
  - Cópias = o máximo que a pessoa tem de uma folha.
  - Nada vem marcado: o gestor marca, ajusta as cópias e só o confirmado é salvo. Uma regra desativada é reativada como versão nova.
- **C. Aba "Fazer agora"** (`agora.ts`, `TelaAgora.tsx`).
  - **Plotar N de <folha> para <pessoa>**: vem da lista de distribuição. Cada linha abre a entrega com assinatura quando a folha está no servidor; se não estiver, abre a prancha da base.
  - **Recolher <folha Rxx> de <pessoa>**: toda cópia desatualizada em campo, com ou sem regra.
  - Exporta em PDF.
  - O resumo ("2 cópias a plotar, 4 a recolher") aparece em três lugares:
    - no topo do painel;
    - nos cartões "a plotar" e "a recolher" do painel da obra;
    - no fim do pedido "Atualizar do Autodoc" ("Agora: … ›").
- **D. Os números abrem a lista filtrada.**
  - No painel da obra: vigentes, com revisão nova, PC atrás, PC em dia e cada pavimento abrem a Lista de projetos só com aquelas pranchas.
  - No painel do canteiro: em dia → No canteiro; desatualizadas → Precisa trocar; escritório → Escritório desatualizado; conferir desce até a lista.
- Regra que já valia (20/11): uma regra nova só gera "plotar" para revisão que sair depois do "desde" dela. Quem já tem cópia antiga entra como "trocar".
- A view `destinatarios_vigentes` foi criada com `d.*` antes da coluna `pavimento` e não a mostra. O app não usa essa view.

## Status (21/11/2026, noite, foco do Nicolas): revisão atual, filtros, downloads, pessoa por pavimento (branch `projetos/canteiro`)

Pedido (21/11): "saber qual a revisão atual (da última att que foi manual); quais projetos estão no canteiro; quais precisam trocar; info possível de baixar; cadastro de projeto entregue com assinatura".

Feito:

1. **Revisão vigente sempre à vista.** A faixa "Última atualização do Autodoc: dd/mm hh:mm" fica no cabeçalho de todas as abas (com conta). Sem conta: "Revisão vigente da lista importada em dd/mm hh:mm (última atualização manual)". Aba Pranchas com os filtros **No canteiro**, **Precisa trocar** e **Escritório desatualizado**.
2. **Escritório pela regra estrita** (`compararEscritorio` em `edicoes.ts`): fase pesa antes da revisão (LO > EX), igual à exportação. EX R03 na pasta com LO R03 vigente = desatualizado. Vale no cartão, na lista, na prancha e no controle do canteiro.
3. **Baixar**: na aba Pranchas, "Baixar lista mestre (.xlsx)"; na aba Entregas, "Baixar distribuição (.xlsx)". O PDF já existia nas duas. O que baixa segue o filtro da tela.
5. **Pessoa → pavimento → disciplina**: no painel da pessoa, "O que tem em campo" agrupado por pavimento (com selo "a recolher" quando há cópia atrasada) e, dentro, por disciplina. As atrasadas continuam no topo, em "Recolher".

Esperando:

4. **Entrega com assinatura (dedo na tela)**: precisa de coluna nova (`distribuicao_eventos.assinatura_id` → `arquivos`). Proposta de migração enviada ao Professor; só começa com o "pode" do Nicolas.
6. **Baixar SPDA + 14 PPCI**: lista pronta fora do repositório; o Nicolas roda quando puder.

## Status (21/11/2026, noite): controle do canteiro (branch `projetos/canteiro`)

Pedido do Nicolas (21/11): "comparar o que está no canteiro, o que está desatualizado... o que mais vale dos projetos". Plano de 5 passos aprovado, sem migração.

Feito:
- **Ficha .xlsx direto no app** (`planilha_xlsx.ts`): o importador da distribuição aceita a ficha de controle do Excel como está (primeira aba). As colunas são achadas pelo nome do cabeçalho, mesmo quando o cabeçalho ocupa duas linhas mescladas. Lê datas do Excel e datas digitadas. Conferido com a ficha real de 14/11, fora do repositório: as cópias e as devoluções deram iguais à leitura do openpyxl.
- **Vigente do servidor** (`canteiro.ts`, `vigentesDoServidor`): com conta, a revisão vigente de cada documento vem do servidor (a lista do Autodoc que o PC publica) e a lista vigente em CSV deixa de ser necessária. Sem conta, vale a lista importada.
  - A disciplina usa o nome que a ficha escreve, pela sigla: ES ESTRUTURAL, EC ESCORAMENTO, FU FUNDAÇÃO, HI HIDRO, SA SANITÁRIO, FR FURAÇÃO, SP SPDA, VD VEDAÇÃO, AR ARQUITETÔNICO. As outras siglas usam o nome do Autodoc.
  - Uma fase que não é de obra (PL, DE, AP...) entra com a fase na frente do número, para não cruzar com cópia.
- **Situação como na ficha v2:**
  - em dia → OK
  - desatualizada em campo → RECOLHER
  - devolvida ou provavelmente recolhida → DEVOLVIDO
  - o resto → CONFERIR

  No painel, o bloco "Controle do canteiro" mostra a contagem. A entrada é pelo painel da obra, em "Controle do canteiro".
- **Escritório pelo índice do PC:** a importação tem um terceiro arquivo, o índice de pranchas (CSV com `codigo` ou `arquivo`). Para cada folha vale a revisão mais nova que está na pasta.
  - Junta com o "Atualizar" feito no app: fica o de data mais recente.
  - A comparação é estrita, porque no PC a fase do arquivo é conhecida. EX R03 na pasta com a LO R03 vigente dá ATUALIZAR.
- **Exportar ficha v2 (.xlsx)** (`ficha_v2.ts`), com as abas:
  - FICHA: uma linha por cópia, com Situação, revisão vigente, dias e o motivo do CONFERIR;
  - AUTODOC: a lista vigente;
  - ESCRITORIO: OK / ATUALIZAR / CONFERIR / SEM CÓPIA;
  - RESUMO: totais por empresa e do escritório.

  O arquivo é gerado no aparelho, sem fórmulas; texto que parece fórmula entra como texto.
- Telas conferidas em 375 px e 768 px, nos temas claro e escuro. Os prints estão fora do repositório.

Próximo passo:
- conferir com o Nicolas os números da ficha real contra o servidor;
- (b) controle de entrega por pessoa;
- (c) PDF.

Pendências:
- O cartão "escritório desatualizado" do painel ainda usa a regra das cópias, que é mais branda (EX = LO do mesmo número entregue depois). Só a exportação usa a regra estrita. Falta decidir com o Nicolas se o cartão passa a usar a estrita.
- A ficha real e os nomes ficam só no aparelho e no servidor, nunca no repositório.

## Status (21/11/2026, tarde): painel da obra (branch `projetos/painel-obra`)
Pedido do Nicolas (21/11, pelo Professor): "da inicio as outras etapas que haviamos comentado dos projetos". Etapas: (a) painel da obra, (b) controle de entrega por pessoa, (c) PDF dessas telas.
- **Teste ao vivo do atalho do Autodoc (21/11, 12:31): deu certo.** Lista do dia publicada na obra piloto (`listas_autodoc`, `documentos` e `revisoes`). A rodada exigiu três ajustes no script do PC: selecionar a conta pela página inicial depois do login, fechar o tour de boas-vindas e limpar o filtro Data (últimos 7 dias).
- **(a) Painel da obra** (`projetos/obra.ts` e `telas/TelaObra.tsx`): a primeira tela do Projetos no app com conta. Sem conta, continua o painel da base.
  - Faixa da última atualização do Autodoc.
  - Quatro números: vigentes; com revisão nova; PC atrás do Autodoc (pasta do escritório com revisão antiga); PC em dia (e quantas sem registro do escritório).
  - Por disciplina e, dentro dela, por pavimento. O pavimento sai do nome curto e do título da prancha (`pavimentoDe`: "FOR4PAVTIP" vira 4º pavimento; pilotis, térreo, fundação...; o resto fica em "Geral").
  - **Nova** = a revisão vigente apareceu depois da leitura anterior do Autodoc (o app lê as últimas linhas de `listas_autodoc`). Na primeira leitura nada conta como novo. Sem internet e sem cópia guardada, vale a regra antiga dos últimos 7 dias.
  - Lista das revisões novas; tocar abre a prancha.
  - Sem migração nova.

## Status (21/11/2026, fim da noite): botão "Atualizar do Autodoc" (branch `projetos/canteiro`)

Pedido do Nicolas (prioridade 1): "um botão para baixar os projetos e montar os dashboards".

- **App**: no topo do painel da obra, só gestor e com conta, o botão "Atualizar do Autodoc". O toque grava um pedido no servidor e a tela acompanha: "Pedido às hh:mm" → "Buscando no Autodoc" → "Pronto às hh:mm: N revisões novas, N baixadas, N falharam" (com a lista das que falharam, pelo código) ou o erro. Ao ficar pronto, o app sincroniza e o painel se refaz. Pendente há mais de 15 min: "o PC do escritório não respondeu". Buscando há mais de 30 min: "interrompido", e o gestor pode pedir de novo. Código: `projetos/pedido_autodoc.ts` e `telas/PedidoAutodoc.tsx`; na bancada, `?pedido=ciclo|parado|erro|preso`.
- **Servidor**: migração `20261121150000_projetos_pedidos_atualizacao.sql` (fora da sincronização; o app só insere a obra; o PC usa `projetos_pegar_pedido` e `projetos_concluir_pedido`; um pedido aberto por obra) e teste `testes_x_projetos_pedidos.sql`. **Não aplicada**: espera o "pode" do Nicolas.
- **PC** (fora do repositório, junto do script do Autodoc): vigia a cada 5 min pela tarefa do Windows, sem janela. Pega o pedido e roda relatório → lista vigente → publicação → revisões novas para a pasta de projetos da obra no PC (índice + md5). Usa o login do app já guardado e um perfil só do Autodoc (login feito uma vez na mão; fica a sessão, nunca a senha). A janela do Chrome abre fora da tela, porque escondida a página não carrega. A tarefa só é criada com o ok do Nicolas.
- Falta: o ponta a ponta real (depois da migração, do login no perfil e da tarefa).

4. **Entrega com assinatura** ("pode" do Nicolas em 21/11, opcional com aviso): migração `20261121140000_projetos_assinatura_entrega.sql` (só acrescenta `distribuicao_eventos.assinatura_id` → `arquivos`) e teste `testes_x_projetos_assinatura.sql`. No formulário de entrega: quadro para assinar com o dedo ou a caneta e "Mais pranchas nesta entrega" (vai a vigente de cada uma). **Uma assinatura por entrega**: o PNG é guardado uma vez e o mesmo `assinatura_id` vai em todas as linhas; data e hora = `criado_em_dispositivo`. Sem assinatura: aviso na tela e na confirmação, e a entrega é registrada igual. Depois de salvar abre o **Comprovante de entrega** (pranchas, quem, quando, assinatura) com Exportar PDF; na prancha, "✍ assinada · comprovante". A ficha v2 (planilha importada) não tem assinatura: ela vem do Excel, não das entregas do app. **Aplicar a migração junto com o merge**: o app só manda `assinatura_id` quando há assinatura, mas uma entrega assinada não sobe enquanto a coluna não existir no servidor.

## Status (21/11/2026): atualização automática do Autodoc (branch `projetos/autodoc-com-conta`)
Pedido do Nicolas (21/11, pelo Professor): "coloca esse script no programa, a única coisa que a pessoa vai fazer é executar ele".
- **Fora do repositório** (entra no Autodoc, regra do CLAUDE.md): um atalho na área de trabalho, "Atualizar projetos do Autodoc", roda o exportador.
  1. Abre o Autodoc numa janela limpa; a pessoa faz o login nela. Nada da sessão fica gravado.
  2. Exporta o CSV da página Relatórios (só leitura) e gera a lista vigente do dia e a comparação com a anterior.
  3. Publica com o `importar_lista.py` deste repositório, com o login do app: grava `documentos`, `revisoes` e a linha de `listas_autodoc`.
  - Um instalador simples (pasta + atalho) leva tudo para outro PC.
- **No app, só leitura e só com conta:** uma faixa no alto do painel (`projetos/autodoc.ts` e `telas/FaixaAutodoc.tsx`).
  - Mostra "Última atualização do Autodoc: data e hora, por quem" e as revisões e documentos novos.
  - Com mais de 1 dia, diz "Rode o atalho ... no PC".
  - Lê só a última linha de `listas_autodoc`, direto do servidor (a tabela não desce com a sincronização), e guarda uma cópia no aparelho para abrir sem internet.
  - Sem migração nova.
- Bancada: `app/dev/projetos.html?autodoc=ok|atrasada|nunca` (e `&base=exe` para carregar a base fictícia).
- **Aba Pessoas** ("quem tem o quê"; pedido do Nicolas de 21/11: "quando eu clico no fulano, ele tem tal projeto... tem que tirar dele tais projetos"). Só leitura, com e sem conta, em cima da base importada (`projetos/pessoas.ts` e `telas/TelaPessoas.tsx`).
  - Menu: as empresas, com mais atrasadas primeiro. Submenu: as pessoas de cada empresa. Busca por empresa ou pessoa.
  - Painel da pessoa: em campo, atrasadas, a entregar e conferir.
    - **Recolher**: as cópias com revisão que não vale mais.
    - **Entregar**: o que a lista de distribuição diz que falta.
    - **O que tem em campo**: por disciplina e pasta do Autodoc (LO/Formas, LO/Pilares...), como a obra separa forma, armadura e pavimento.
  - Atrasada = a cópia em campo não é a revisão vigente. A ficha de cópias não tem prazo de devolução; esse segundo critério fica para quando houver o campo.
- Próximo passo: o teste ao vivo com o login do Nicolas no Autodoc e a primeira publicação de verdade da obra piloto.
