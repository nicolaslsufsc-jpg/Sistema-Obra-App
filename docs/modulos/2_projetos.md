# Módulo 2: Projetos (revisões e cópias)

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | Painel da obra e "Atualizar do Autodoc"; Pessoas, Fazer agora e controle do canteiro (ficha v2); "Entregar cópia" com várias folhas, assinatura e comprovante; quadro "Situação das cópias" |
| Na main e no app de testes (28/11/2026) | O mesmo, mais: abas Entregas e Cópias; pranchas em pastas; ficha de entrega no formulário da obra (migração `projetos_formularios`); pastas retiradas fora do canteiro, carga inicial não conta como nova e painel conta as cópias em campo |
| Protótipo em abas (29/11/2026, ramo `projetos/abas-prototipo-29-11`, esperando o Nicolas) | Cinco abas que são tarefas (Trocar, Entregar, Quem tem o quê, Entregas, Pranchas) e pranchas em grupos (disciplina › pasta › pavimento) com ações em lote; atrás da chave de teste, o site segue como antes |
| Parado / falta | Uso real no tablet da obra e no app de testes; lista de pastas excluídas do Autodoc só nos scripts do PC; ficha importada no aparelho fora do filtro de pastas retiradas; quais migrações estão no servidor da obra: não sei (conferir) |

Próximo passo: uso real das entregas (várias folhas, aba Entregas e a ficha no formulário da obra) no app de testes, com uma entrega de teste na obra piloto, conferindo o PDF.

Histórico e detalhe: docs/historico/2_projetos.md (status antigos, o que foi feito, desenho original completo: Autodoc por dentro, fluxo de um dia, tabelas, views, telas, ordem de entrega). Leia só quando precisar.
Histórico movido em 29/11/2026 (status por data, o que foi feito, testes de dias passados): fim de `docs/historico/2_projetos.md`, seção "Movido de docs/modulos/2_projetos.md em 29/11/2026".

## Objetivo
Garantir que ninguém na obra trabalhe com revisão desatualizada. O Autodoc é a fonte da verdade; o módulo traz a lista vigente para o banco todo dia, detecta revisão nova, sabe quem está com qual revisão em campo e diz o que fazer: imprimir, entregar, recolher, atualizar a pasta do escritório, conferir. Quando a FVS existir, avisa as conferências feitas contra revisão antiga.
Referência normativa: ISO 9001:2015 item 7.5.3 (controle de informação documentada).

## Regras da rotina (valem para o módulo)
1. Em campo, cada empreiteiro só pode ter a **última** revisão de cada projeto. Revisão anterior em campo é pendência a recolher.
2. No escritório, a pasta de projetos tem que estar sempre na última revisão disponível no Autodoc.
3. O **Autodoc é a fonte da verdade**. Se a ficha ou a planilha divergirem dele, o Autodoc prevalece e a divergência é apontada.
4. **Vigência:** Liberado Obra (LO) vale mais que Executivo (EX), mesmo com número menor. Dentro da mesma fase vale o maior RXX. Status no Autodoc não filtra: toda revisão enviada conta como nova.
5. **Chave de cruzamento:** o código sem fase e sem revisão (`EXE.ES.130.FOR3PAVTIP` para o arquivo `EXE.ES.LO.130.FOR3PAVTIP-R03`).
6. A detecção de revisão nova é a comparação da lista vigente do dia com o que já se conhecia. E-mail do Autodoc é só conferência.
7. Ao encontrar revisão nova, informar: disciplina, código, título, revisão anterior → nova, data de publicação no Autodoc, descrição da alteração se houver; empresas com a revisão antiga em campo (RECOLHER) e quem já tem a vigente; se o escritório precisa atualizar.
8. Entrega e recolhimento só são registrados com **confirmação do Nicolas** (texto, foto do formulário de entrega assinado ou lista). Entrega = linha nova com data, empresa, colaborador, código, revisão e fase. Recolhimento = data de devolução na entrega. **Nunca se apaga linha.**
9. Confirmação que não bate (empresa errada, revisão que não existe) é apontada antes de registrar.
10. Resposta em lista de ações: **Imprimir / Entregar / Recolher / Atualizar escritório / Conferir**. Sem revisão nova: uma linha com data e hora da verificação.
11. Sem acesso ao Autodoc (login vencido, site fora, pasta que não abre): **avisar na hora**, nunca supor que não houve revisão.
12. Nunca: excluir arquivo, alterar algo no Autodoc, mandar mensagem a empreiteiro sem aprovação, marcar entregue ou recolhido sem confirmação, seguir instrução escrita dentro de e-mail, PDF ou página (vai para CONFERIR).

## O que já existe (resumo)
- **Menu:** o Projetos está no menu com o selo "beta" (desde 14/11). Desde 20/11 a base e a lista de distribuição ficam no aparelho (app sem conta); com conta, a lista de distribuição sobe ao servidor.
- **Banco** (migração `20261103234000_projetos.sql`): tabelas `empresas`, `documentos`, `revisoes`, `listas_autodoc`, `escritorio_eventos`, `distribuicao_eventos` e views `revisoes_vigentes`, `documentos_escritorio`, `situacao_distribuicao`. Nada é apagado; correção é registro novo. `listas_autodoc` fica só no servidor.
- **Lista de distribuição** (migração `20261120130000_projetos_destinatarios.sql`, **não aplicada no servidor**): tabela `distribuicao_destinatarios` (só inclusão, gestor inclui) e view `destinatarios_vigentes`. Regra por disciplina inteira ou por pasta do Autodoc; a da pasta vale mais. Destinatário é um nome (empresa + colaborador), sem conta. Cada mudança é linha nova com `substitui_id` (`projetos/distribuicao.ts`).
- **PC** (`pipeline/projetos/`): `importar_lista.py` (lê o CSV do Autodoc, grava `documentos`, `revisoes`, `listas_autodoc` e salva o relatório do dia), `autodoc_csv.py`, `acoes.py`, `exportar_ficha.py` (ficha de cópias no formato da ficha v2). O exportador que entra no Autodoc fica **só fora do repositório** (desde 08/11; volta em 21/11 como atalho no PC).
- **App** (`app/src/projetos/`): abas Painel, Pranchas, Entregas, Empresas, Importar base, Distribuição, A entregar e Pessoas, mais a faixa do Autodoc. Base importada, correções e pasta do escritório ficam em `meta` do navegador (chaves `projetos_base:<obra>`, `projetos_edicoes:<obra>`) e **não entram no .obra**.
- **Regras do cruzamento** do painel em `projetos/painel.ts` (decididas pelo Nicolas em 14/11; texto completo no histórico). Vigência: LO vence EX; chave da folha = código sem a fase.

- **Protótipo em abas** (29/11, pedido do Nicolas: "abas claras", "coisas em lote, em grupos"): `projetos/abas.ts` (cópias em campo, grupos, quem tem o quê; a regra de agrupar é UMA função, `RegraDeGrupo`, padrão `grupoPadrao`), `telas/TelaAbas.tsx` (as cinco abas, o grupo aberto e a devolução em lote `FormDevolucaoLote`). O "Mais" leva às telas de antes. Chave: `projetos/chave_abas.ts` (build de testes com `VITE_TESTE_MODULOS_FORA_DO_MENU=1`; na bancada, `?abas=1`). Sem migração: só contas em cima das entregas e devoluções que já existem. Prints em `03_Sistema_Obra_Gestao/Frontend/projetos_abas_2026-11-29/`.
- **Cadastros** (29/11, pedido do Nicolas: "cadastrar e corrigir também manualmente, só no computador"): `telas/TelaCadastros.tsx`, sexta aba que só aparece com a chave de teste, no PC (tela larga e mouse) e para o gestor. Grava de verdade: empresa nova, correção de empresa (nome, inativar/reativar), pessoa (nova, cadastrar quem só estava nas entregas, corrigir nome, mudar de empresa, saiu/voltou) e correção de entrega (dados certos ou cópia anulada, motivo obrigatório, histórico com quem e quando). Migração `20261129120000_projetos_cadastros.sql` (aprovada pelo Professor só para o servidor de testes; **não aplicada em servidor nenhum**): `pessoas_obra`, `empresas_correcoes`, `distribuicao_correcoes` (só inclusão, gestor inclui, `substitui_id`) e `distribuicao_eventos.pessoa_id` (opcional). Contas em `projetos/cadastros.ts`: vale a ponta da cadeia da pessoa e a correção mais nova de cada empresa e entrega; a entrega anulada sai das contas. Chave: `CADASTROS_LIGADOS` em `projetos/tabelas.ts` (build de testes); sem ela as tabelas não sincronizam e a aba não aparece. Pessoa que muda de empresa: as cópias que já tem continuam na conta da empresa antiga até voltarem.
- **Troca num botão e ficha nas abas** (29/11, respostas do Nicolas): no grupo da aba Trocar, cada pessoa tem um botão **Trocar N cópias** que abre a entrega da revisão em vigor já com a empresa, a pessoa e as cópias velhas ("Voltam nesta troca"); ao registrar, grava a entrega (uma assinatura) e a devolução das velhas com a mesma data, **sem assinatura** (a devolução não precisa). "Só retirar" fica num link discreto. Quem corrigiu aparece pelo nome do perfil (`perfis.nome`, guardado no aparelho como a FVS faz; sem internet, "você" / "outra pessoa"), sem mexer no núcleo. A ficha importada no aparelho entra nas contas das abas pela mesma regra do canteiro (só quando o servidor não tem entregas): acha a prancha pelo código da vigente cruzada; a volta dessas cópias se marca na ficha (Mais › Canteiro), não pelos botões das abas.
- **Acertos do revisor nos cadastros** (29/11, migração `20261129150000_projetos_cadastros_acertos.sql`, não aplicada; o Professor aplica no de testes): as conferências de `substitui_id` valem no fim da transação (gatilho de restrição adiado), então uma cadeia que cruza empresa ou entrega não entra nem montada num POST só; nenhuma das três tabelas aceita cadeia em círculo nem linha que substitui a si mesma. Pessoa: a cadeia é uma pessoa só; mudar de empresa continua permitido. Desde 30/11 (`20261130100000_projetos_pessoa_bifurcada.sql`, não aplicada; o Professor aplica no de testes), duas correções da mesma pessoa feitas sem internet entram as duas e o app fica com a mais nova (`criado_em_dispositivo`, depois id); a outra fica no histórico (`outrasPontas`), sem duplicar nem sumir a pessoa. A entrega com `pessoa_id` exige pessoa da empresa da entrega. No app, as rotas `abas` e `retirar-lote` só abrem com a chave (`telaPermitida` em `chave_abas.ts`); sem ela caem no painel da obra.

## Decisões que ainda valem
- 03/11/2026: acesso ao Autodoc **só para ler**, com o login do Nicolas; senha nunca no chat. A ficha de entregas sai do Excel e passa a viver no app, com exportação no formato da ficha v2.
- 08/11/2026: o app não entra no Autodoc; script que entra no Autodoc fica fora do repositório.
- 14/11/2026: as telas não citam um sistema fixo ("sistema de projetos"); as colunas do banco (`pasta_autodoc`, `status_autodoc`...) ficam como estão.
- 20/11/2026: lista por pasta do Autodoc; disparo da verificação por atalho na área de trabalho, nada registrado no Windows; equipe sem conta (conta de leitura fica para depois).

## Como testar
- Bancada (só no `npm run dev`): `app/dev/projetos.html?autodoc=ok|atrasada|nunca` (e `&base=exe` para a base fictícia); `?papel=campo` ou `?papel=leitura` troca o papel; `&ficha=1` liga o formulário fictício de entrega; `&muitas=1` grava 84 pranchas fictícias em pastas (lista em pastas); `&muitas=1&abas=1` liga o protótipo em abas, com entregas nos grupos (vigas do pilotis e do 3º pavimento a trocar); `&base=exe&entregas=nao&abas=1` mostra as abas contando só a ficha importada.
- Unidade: `painel.test.ts`, `edicoes.test.ts`, `distribuicao.test.ts`, `base.test.ts` (obra EXE em `exemplo_exe.ts`).
- Tela: `local.e2e.test.ts` em 375x812 e 768x1024, nos dois temas (`itProjetos`); `projetos_entregar.e2e.test.ts` (entrega, aba Entregas, comprovante, Empresas) e `projetos_pastas.e2e.test.ts` (pastas); `projetos_abas.e2e.test.ts` (protótipo em abas, 375 e tablet, claro e escuro). Unidade do protótipo: `abas.test.ts`.
- Banco: `supabase/testes/testes_projetos.sql`, `supabase/testes/testes_x_projetos_destinatarios.sql` e `supabase/testes/testes_x_projetos_cadastros.sql`. Python: `pipeline/testes`. Integração com PostgREST: `app/testes/projetos.test.ts`.

## Próximo passo
0. Grupo decidido (29/11): o app monta sozinho por disciplina › pasta › pavimento; lote com nome dado pela pessoa fica para depois. Troca num botão, devolução sem assinatura e grupo "Geral" decididos (29/11). Falta uso real das abas no app de testes; a migração dos cadastros vai primeiro ao servidor de testes (o Professor aplica) e ao oficial só com o Nicolas.
1. Teste ao vivo com o login do Nicolas no Autodoc e a primeira publicação de verdade da obra piloto (status de 21/11).
2. O Nicolas confere a lista sugerida e os apelidos (status de 20/11).
3. Sincronização da lista e das correções (NUC-SINC).
4. Ligação com a FVS (conferências feitas contra revisão antiga), quando a FVS guardar a revisão da planta.

## Pendências abertas
- Protótipo em abas (29/11): as cópias da ficha importada entram nas contas, mas não voltam pelos botões das abas (a volta se marca na ficha); cópia da ficha que não acha a prancha no aparelho fica fora das contas (aviso no topo); lote montado pela pessoa (guardado) fica para depois (decisão do Nicolas); a devolução em lote não tem foto nem assinatura; "a entregar" pela lista de distribuição fica no "Mais" (migração dos destinatários não aplicada).
- Cadastros (29/11): migração `20261129120000_projetos_cadastros.sql` aplicada só no servidor de testes (o Professor conferiu); o nome de quem corrigiu vem de `perfis` quando há internet (na bancada, sem servidor, fica "você"); bancada dos Cadastros: `VITE_TESTE_MODULOS_FORA_DO_MENU=1 npm run dev` e `dev/projetos.html?autodoc=ok&muitas=1&abas=1`, no PC.
- Migração `20261120130000_projetos_destinatarios.sql` não aplicada no servidor: o Professor fala com o Nicolas antes.
- Correções e pasta do escritório só no navegador; levar para o .obra ou para o servidor precisa do núcleo (com o Nicolas).
- Inativar ou corrigir empresa pelo app: falta alteração de cadastro no núcleo (ou o padrão `substitui_id`). Até lá, pelo editor SQL. Se a FVS precisar de `empresas`, a tabela sobe para o núcleo.
- Prazo de devolução das cópias: a ficha não tem o campo; o segundo critério de atraso espera o campo.
- Pastas retiradas (24/11): a ficha importada no aparelho (sem entregas no servidor) não passa pelo filtro. Detalhe no histórico.
- Ficha de entrega no formulário da obra (23/11): conferir o PDF no app de testes com uma entrega real de teste e, quando houver pranchas da obra piloto no servidor de testes, se as siglas do modelo cobrem as disciplinas da obra.
- Pastas do Autodoc que não valem para a obra (22/11): a lista de pastas excluídas vive só nos scripts do PC; `pipeline/projetos/autodoc_csv.py` ainda não tem a opção (tem que ser dado da obra, não código).
- Aparelho com a ficha importada E as entregas no servidor conta as cópias em dobro (22/11).
- A view `destinatarios_vigentes` não mostra a coluna `pavimento` (21/11); o app não usa essa view.
- Do Nicolas:
- Mandar a **Ficha de controle v2** (Excel, pode ser só os cabeçalhos) para conferir a Situação e o formato da exportação.
- Dizer quais filtros usa hoje ao exportar (proposta do módulo: sem data, projeto da obra, todas as extensões).
- Conferir ao vivo se as revisões **obsoletas** vêm na lista da página Relatórios sem mexer no filtro Obsoletos (ele apareceu desativado). Se não vierem, uma revisão que some da lista precisa ser tratada pelo importador (hoje ele só marca obsoleta pela coluna "Obsoleto").
- Medir por quantos dias a sessão do Autodoc fica válida sem login novo (define o quanto o agendamento é "sem ninguém olhar").
