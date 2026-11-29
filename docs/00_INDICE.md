# Índice da documentação

**Nome:** o app se chama **VIGA** (marca, desde 28/11/2026). **Sistema Obra** é o nome do projeto, da pasta e dos repositórios. Nos textos: "o VIGA" para o app que a pessoa usa; "Sistema Obra" para o projeto e o código.

## Ordem de leitura

1. `CLAUDE.md` (raiz): as regras de trabalho, quem aprova o quê, os dois repositórios e os testes.
2. `docs/01_ARQUITETURA.md`: as peças (PC, servidor, app) e as regras de dados.
3. `docs/02_CONTRATO_NUCLEO.md`: as tabelas do núcleo, a fila e a sincronização.
4. `docs/03_APP_LOCAL.md`: o modo sem conta e o pacote da obra, base de todos os módulos.
5. O arquivo do módulo em que vai mexer (tabela abaixo). No topo de cada um há a tabela de status: o que está no site, o que está só na main e no app de testes, o que está parado.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `docs/03_BACKLOG.md` | a lista dos pedidos do Nicolas e os critérios de campo; o status fica no arquivo do módulo |
| `docs/DESIGN.md` | guia de estilo (cores, textos, tabelas); a marca VIGA vale por cima dele |
| `docs/modulos/0_nucleo.md` | núcleo: login, banco local, servidor |
| `docs/modulos/0_nucleo_sincronizacao.md` | núcleo: fila e sincronização |
| `docs/modulos/0_nucleo_backup.md` | cópia de segurança do programa e dos dados no PC |
| `docs/modulos/1_fvs.md` | FVS: as regras em vigor |
| `docs/modulos/1_fvs_status.md` | FVS: estado, próximo passo e pendências |
| `docs/modulos/1_fvs_pc.md` | FVS no computador (29/11, atrás da chave de teste): por local, lote de C ou NA, editor de fichas, documentos emitidos em pastas |
| `docs/modulos/1_fvs_historico.md`, `1_fvs_parados.md` | FVS: o que foi feito, com data, e o que está parado |
| `docs/modulos/2_projetos.md` | Projetos: revisões, cópias e lista de distribuição |
| `docs/modulos/3_concreto.md` | Concreto: rastreabilidade, caminhões, CPs e materiais |
| `docs/modulos/4_documentos.md` | Documentos: lista mestra do PBQP-H |
| `docs/modulos/5_leitor_ifc.md` | IFC: leitor do modelo 3D |
| `docs/modulos/5_relatorios.md` | Relatórios e Diário de obra (fora do menu) |
| `docs/modulos/6_frontend.md` | front end, menu, versão PC e o guia de estilo VIGA |
| `docs/modulos/7_instalacoes.md`, `7_instalacoes_sem_ambiente.md` | FVS de instalações e a regra do ponto sem cômodo |
| `docs/modulos/8_canteiro.md` | Mapa do canteiro |
| `docs/modulos/nova_obra.md` | Nova obra: outra pessoa monta o pacote de uma obra nova, sem Python |
| `docs/modulos/integracoes.md` | sistemas oficiais da empresa (lançamento pronto para a pessoa lançar) |
| `docs/modulos/obra_exe_testes.md` | a obra fictícia EXE no servidor de testes (o que o app de testes abre) |
| `docs/historico/` | o que já foi feito, dia a dia, tirado dos arquivos acima; ler só quando precisar da história |
| `app/README.md`, `pipeline/README.md` | como rodar o app e os scripts do PC |

## Onde registrar

A regra está no `CLAUDE.md` ("No fim da sessão"); em resumo:
- Fim de sessão: no arquivo do módulo, status, o que foi feito, próximo passo e pendências. Na FVS, o status vai em `1_fvs_status.md`, o que foi feito em `1_fvs_historico.md` e regra nova ou mudada em `1_fvs.md`.
- Decisão de arquitetura: `01_ARQUITETURA.md`, só pelo Professor.
