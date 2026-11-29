# App local: histórico

Trechos tirados de `docs/03_APP_LOCAL.md` em 29/11/2026, sem mudar o texto.

## Movido de docs/03_APP_LOCAL.md em 29/11/2026

### Resultado

Uma pasta que, extraída no PC, abre com dois cliques em `ABRIR_SISTEMA_OBRA.bat` e mostra o menu da obra piloto com:

1. **FVS**: planta única por pavimento (9 pavimentos), pilares e vigas desenhados, áreas de laje criadas na planta, fichas de pilar, viga, laje e ambientes, histórico do Construpoint de 05/11, cores cinza (pendente) / amarelo / azul / verde / vermelho, lista de reprovações.
2. **Concreto**: concretagem, caminhões e CPs; no mapa, a caneta dos pilares e a caneta das vigas e laje; sem caminhão escolhido, o mapa de concretagens (uma cor por concretagem).
3. **Relatórios**: diário (clima, relato do dia, mão de obra com função livre, equipamentos, serviços, materiais, ocorrências, fotos com o ponto de onde foram tiradas) e relatórios avulsos. Três dias de exemplo.
4. **IFC**: "Importe aqui seu IFC", modelo 3D, busca e cortes.
5. Projetos (como estava) e Documentos (em construção).

**Desde 08/11/2026** (branch `app/fvs`) o menu mostra só FVS e Concreto: Relatórios, IFC, Projetos e Documentos ficaram fora, com o código guardado (`foraDoMenu` em `app/src/modulos.ts`). **Desde 09/11/2026** os Relatórios (Diário de obra) voltaram ao menu e o Documentos entrou (lista mestra do PBQP-H, só no modo sem conta); IFC e Projetos seguiram fora. O IFC voltou em 13/11/2026 e o Projetos em 14/11/2026, os dois com o selo "beta" (o Projetos, sem conta, ainda não importa a lista de pranchas). **Desde 18/11/2026** (pedido do Professor, pela regra do CLAUDE.md) IFC, Projetos e Relatórios (Diário) saíram de novo, com o código guardado; o teste de sincronização com dois aparelhos chega ao Diário pelo build de teste (núcleo). Ficam FVS, Concreto e Documentos. **Desde 20/11/2026** o Documentos só aparece no menu no modo sem conta (com conta ainda não há tabela no servidor; teste com cabo).

Nada sai do PC. O que a pessoa registra fica no navegador; "Salvar arquivo" gera o `.obra`.

Onde está: `(pasta da obra piloto, fora do repositório)\Sistema Obra obra piloto\` (programa + `dados_obra_FVS.zip`; fora do repositório, porque tem dados da empresa).

### Migrações aplicadas no servidor em 08/11/2026

Feitas nesta branch, testadas no Postgres local (`python supabase/testes/rodar_testes_windows.py`, 239 checagens) e **aplicadas no Supabase de São Paulo em 08/11/2026** (com o "Pode aplicar" do Nicolas, pelo SQL Editor; conferidas pela API em seguida):
- `20261106130000_fvs_areas.sql` (áreas de laje, da FVS).
- `20261107200000_relatorios_foto_marca.sql`: `rel_marcas.foto_id` (onde a foto foi tirada).
- `20261107210000_concreto_caneta.sql`: `caminhao_areas.alvo` (`pilares` | `vigas_laje`).

### Ordem de trabalho (histórico)

1. Base: juntar os PRs abertos na `main` (feito em 07/11: #22, #25, #24, #21, #23).
2. Casca sem conta + Salvar/Restaurar (feito em 07/11, PR #26).
3. Pacote da obra piloto + FVS no modo local (feito em 07/11 à noite).
4. Rastreabilidade (Concreto) com as plantas da obra piloto, duas canetas e mapa de concretagens (feito).
5. Diário de obra e Relatórios, com exemplos e ponto da foto (feito).
6. IFC no menu (feito).
7. Painel de Projetos (não feito).
8. Pasta final, LEIA-ME, teste em 375 px e tablet (feito no Chrome do PC).
