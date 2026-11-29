# Módulo 0: Núcleo

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | login por código; sincronização sólida (C1 a C5 de `0_nucleo_sincronizacao.md`); plantas pelo servidor; migrações até `20261121160000` no repositório, convites incluída (o que está aplicado no oficial: conferir na lista abaixo) |
| Na main e no app de testes (28/11/2026) | `registrarVarios` (vários registros numa transação, 24/11); blocos novos na sincronização: redesenhos, formulários, tratativas da FVS e nomes de recinto (este só no build de testes); 9 migrações novas (22/11 a 28/11); convites usados pela Nova obra (`nova_obra/publicar.ts`) |
| Parado / falta | `20261128120000_fvs_nomes_recinto.sql` fora do oficial; lista de migrações abaixo sem as de 18/11 em diante (conferir); Cloudflare: `NOMES_PROIBIDOS` e Access (não sei, conferir) |

Próximo passo: quando o Nicolas liberar, levar a migração `20261128120000_fvs_nomes_recinto.sql` ao oficial e deixar `NOMES_RECINTO_LIGADO` (`fvs/tabelas.ts`) fixo em `true`.

Branch: `modulo/nucleo`

Histórico e detalhe: docs/historico/0_nucleo.md (entregas por extenso, tudo o que foi feito por data, pedidos dos módulos já atendidos, tabela completa das migrações).
Desde 29/11/2026 o histórico guarda também a lista de entregas, o status de 07/11 e a lista antiga de próximos passos.

## Objetivo
Base comum de todos os módulos: estrutura do repositório, banco, login, sincronização offline, casca do app (PWA) e export por obra.

## Dados confirmados (03/11/2026)
- Repositório: `nicolaslsufsc-jpg/Sistema-Obra-App`, público, desde 18/11/2026 (começou sem histórico). O antigo `nicolaslsufsc-jpg/Sistema-Obra` ficou privado, com o histórico, e o Cloudflare publica o ramo `site` dele (ver CLAUDE.md, "Dois repositórios").
- Supabase: projeto `zktsuwxgvvyufuihkndj` (região São Paulo, organização "Conferencias"), URL `https://zktsuwxgvvyufuihkndj.supabase.co`. Desde 04/11/2026; o projeto anterior `wtptoyvyypaeotxiqupy` ficava nos EUA e deve ser pausado e depois apagado pelo Nicolas.
- Publishable key (pública): `sb_publishable_UkMxFtS6lcprzAlWCpxwHQ_KKLLJ0op`. Login por e-mail ativo.
- Chaves secretas nunca no chat nem no repositório: `.env` no PC do Nicolas.
- Pavimentos da obra piloto: conferidos, ficam no cadastro da obra (dado de obra, fora do repositório).
- De-para trecho da prancha × setor do Construpoint: depois.
- Dados da obra piloto só sobem depois do e-mail de ok dos chefes da empresa.

## Migrações aplicadas no Supabase
Projeto `zktsuwxgvvyufuihkndj` (São Paulo). Quem aplica é o Nicolas (ou a sessão de testes com ele olhando), colando no editor SQL (`supabase/README.md`). Migração nova: acrescente uma linha aqui quando for aplicada. Conferência sem login: `GET /rest/v1/<tabela>` com a publishable key responde "permission denied" se a tabela existe e `PGRST205` se não existe.

Resumo, uma linha por migração (tabela completa no histórico):
- `20261103120000_nucleo.sql` (PR 2): Aplicada em São Paulo (04/11/2026)
- `20261103200000_nucleo_exportacao.sql` (PR 3): Aplicada em São Paulo (04/11/2026)
- `20261103210000_nucleo_pessoas.sql` (PR 3): Aplicada em São Paulo (04/11/2026)
- `20261103220000_nucleo_caminho_arquivo.sql` (PR 3): Aplicada em São Paulo (04/11/2026)
- `20261103230000_concreto.sql` (PR 7): Aplicada em São Paulo (04/11/2026)
- `20261103234000_projetos.sql` (PR 6): Aplicada em São Paulo (04/11/2026)
- `20261104100000_fvs.sql` (PR 14): Aplicada em São Paulo pela sessão de testes (conferido pela API em 07/11/2026)
- `20261105090000_fvs_ambientes.sql` (PR 14): Aplicada em São Paulo pela sessão de testes (conferido pela API em 07/11/2026)
- `20261105120000_fvs_fichas_campo.sql` (PR 17): Aplicada (conferido pela API em 07/11/2026)
- `20261106120000_relatorios.sql` (PR 19): Aplicada em São Paulo pela sessão de testes (07/11/2026); conferido pela API que as 12 tabelas existem e recusam visitante
- `20261106130000_fvs_areas.sql` (app/local): Aplicada em São Paulo (08/11/2026, `docs/03_APP_LOCAL.md`)
- `20261107200000_relatorios_foto_marca.sql` (app/local): Aplicada em São Paulo (08/11/2026)
- `20261107210000_concreto_caneta.sql` (app/local): Aplicada em São Paulo (08/11/2026)
- `20261108120000_fvs_resultado_c_nc.sql` (FVS (tarefa 3)): Aplicada em São Paulo (conferido em 18/11/2026: regra C/NC/NA e gatilho `fvs_converter_resultado` no banco; já estava lá antes desta sessão)
- `20261121120000_nucleo_convites.sql` (Login (branch `login/convites`)): **Ainda não aplicada.** Convites de pessoa sem e-mail; o Professor aplica depois do merge (aprovado pelo Nicolas em 21/11/2026)
- `20261128120000_fvs_nomes_recinto.sql` (FVS, branch `fvs/nome-recinto-28-11`): **Não aplicada no oficial** (o Nicolas ainda não quer levar coisa nova ao oficial, 28/11). O Professor aplica só no servidor de testes

Seeds: `seed/01_obra_teste.sql` (PR 2) aplicado em São Paulo (04/11), a obra TESTE existe com 3 pavimentos. `seed/02_obra_exemplo.sql` aplicado em São Paulo em 18/11/2026 com o "pode" do Nicolas: obra EXE ("Obra Exemplo", fictícia) com 5 pavimentos, para o teste do servidor com login.

## Dono de
`docs/01_ARQUITETURA.md`, `docs/02_CONTRATO_NUCLEO.md`, tabelas do núcleo, biblioteca de sincronização.

## Como testar
- Banco (migrações e RLS): `bash supabase/testes/rodar_testes.sh`; no PC do Nicolas (Windows): `python supabase/testes/rodar_testes_windows.py`.
- App (build): `cd app && npm install && npm run build`.
- App contra PostgREST de verdade + telas no Chromium: `E2E=1 bash supabase/testes/rodar_integracao.sh`.
- Os três rodam sozinhos no GitHub em cada PR (`.github/workflows/testes.yml`). PR com ✗ não está pronto.
- Conferência de migração no Supabase sem login: ver o parágrafo em "Migrações aplicadas no Supabase".

## Pendências (decisão do Nicolas)
- **Seed da obra piloto**: só nome da obra (agora "nome da obra piloto") e pavimentos. Aplicar agora ou só depois do ok da empresa?
- E-mails saem do Gmail pessoal do Nicolas (até ~500 por dia). Serve para os testes; para a obra de verdade, talvez um serviço de e-mail próprio com domínio.
- Migração `20261121120000_nucleo_convites.sql` ainda não aplicada (o Professor aplica depois do merge).
- Cloudflare Pages: esconder `NOMES_PROIBIDOS` (Encrypt), ligar o Access e testar no celular.

## Pedidos dos módulos ainda abertos
(as outras sessões anotam nos próprios arquivos; esta consolida aqui)

| Módulo | Pedido | Situação |
|---|---|---|
| Projetos | Nome completo da obra piloto: nome da obra piloto | Feito no seed (04/11), falta o Nicolas confirmar e aplicar |
| Projetos | `empresas` nasce no módulo; se a FVS também precisar, sobe para o núcleo | Só ciência. Quando a FVS pedir, o núcleo assume |
| FVS | Nome de recinto dado no app (28/11/2026): bloco novo `TABELAS_FVS_NOMES_RECINTO` (`fvs_nomes_recinto`) no fim de `TABELAS_SINCRONIZADAS` e `BLOCOS_SINCRONIZADOS` (`nucleo/tabelas.ts`), só quando `NOMES_RECINTO_LIGADO` (`fvs/tabelas.ts`) é verdadeiro | Feito em 28/11, aprovado pelo Professor (o Nicolas o liberou para aprovar mudança no núcleo). Hoje ligado só no build de testes (`VITE_TESTE_MODULOS_FORA_DO_MENU=1`); vira `true` fixo quando a migração `20261128120000_fvs_nomes_recinto.sql` entrar no oficial |

Pedidos já atendidos (Concreto, FVS estrutura, Documentos, Projetos/distribuição): no histórico.