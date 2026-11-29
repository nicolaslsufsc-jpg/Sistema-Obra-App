# Integrações com sistemas oficiais: histórico

## Movido de docs/modulos/integracoes.md em 29/11/2026

Branch: `claude/clever-zhukovsky-7f5c15`, que parte do PR #42. Só commits locais: sem push nem PR.

## Status (09/11/2026)

Proposta aprovada pelo Professor em nome do Nicolas: colunas do banco ficam como estão, pacote novo com
`sistema_oficial`, skill de concreto sem mudança. **Feitos os PRs 1, 2 e 3** (commits locais), o teste
"sem integrações" e o job dele no GitHub (liberado pelo Professor em 09/11).

### De "Leitura completa publicada no servidor (21/11/2026)"
- **Servidor de testes, 23/11:** a obra piloto de lá só tinha os pavimentos (sem planta e sem fichas modelo).
  Entraram, pela ferramenta SQL do Supabase, as fichas modelo do servidor da obra que têm verificação fora da
  planta, algumas montadas do modelo do Construpoint (blocos, cortina, parede aparente, contenção; `aplica_a` = M
  só lá, porque o banco exige um tipo), as fichas de campo que no servidor da obra não têm peça, os locais delas
  (com os pais) e os registros delas.
  Os ids são os mesmos que o publicador calcula (uuid v5), então publicar de novo não duplica.
- Obra piloto, 21/11, conferido: uns milhares de locais e de fichas (a maioria com peça); a maior parte das
  verificações virou registro (as outras são de laje, bloco, cortina e ambientes); todos os itens acharam o item
  da ficha do servidor.
  Os registros de teste que já estavam no servidor ficaram como estavam.

### Testes de tela (09/11, neste PC, Chrome instalado)

`SO_BANCADA=1 ... npx vitest run testes/`: 7 arquivos passaram (FVS, Concreto, local, Relatórios, IFC),
101 testes; 6 pulados por precisarem do PostgREST (rodam no GitHub). Novo em `local.e2e.test.ts`, em
375 px e tablet: pacote sem `sistema_oficial` com uma marcação feita não mostra lançamento, duplicadas nem
"Ficha no ..." (FVS e Concreto); o mesmo pacote com o campo mostra de novo, com o nome do galho.
Pacote com `historico.json` e sem `sistema_oficial`: aviso discreto no início da FVS ("Este pacote tem
histórico de um sistema oficial, mas não diz qual. Gere o pacote de novo com --sistema-oficial."), e nada
mais de sistema oficial (`avisoDoSistemaOficial` em `sistema_oficial.ts`, com teste de unidade). Se o pacote
diz um sistema cujo galho não veio nesta versão, o aviso diz o nome dele.

### Pacote novo da obra piloto (09/11, fora do repositório)

Gerado com `exportar_bancada.py`, as mesmas entradas do pacote da demonstração, `--nome` com o nome completo
e `--sistema-oficial construpoint`, numa pasta nova ao lado da entrega (`pacote_novo_com_sistema_oficial\`).
Conferido: plantas, fichas e histórico iguais aos do pacote da demonstração; só o `indice.json` muda. Aberto
nesta branch (375 px e tablet): lançamento, as peças com ficha duplicada e "Ficha no Construpoint"
aparecem, sem aviso e sem erro. **O pacote da demonstração não foi trocado: a troca é decisão do Nicolas.**

## 1. Onde o Construpoint aparece hoje (levantamento de 09/11)

63 arquivos citam o Construpoint ou o `historico.json`. Separados pelo tipo de dependência:

### a) Código que só existe por causa do Construpoint (vai para o galho)

| Onde | O que faz |
|---|---|
| `pipeline/fvs/importar_construpoint.py` (agora no galho) | lê os relatórios do Construpoint já salvos no PC e monta o `historico.json` |
| `pipeline/fvs/publicar_fichas.py` (`separar_nome_construpoint`, `de_construpoint`; agora no galho, `fichas.py`) | lê as fichas modelo no formato da tela "Visualizar" do Construpoint |
| `pipeline/testes/test_fvs_construpoint.py` (agora no galho) | testes dos dois acima |
| `app/src/fvs/lancamento.ts` (`planilhaDeLancamento`) | colunas da planilha CSV de lançamento e o nome `lancar_construpoint_...csv` |

### b) Código genérico com nome do Construpoint (fica no app, troca o texto)

A ideia já é genérica, só o nome está fixo:

- **Histórico externo**: `historico.json` no pacote, `HistoricoDoPacote` e `linhasDoHistorico` em
  `app/src/nucleo/pacote_obra.ts`, `pipeline/fvs/publicar_historico.py`, `bancada.py --historico`,
  `exportar_bancada.py --historico`, `compactar_pacote.py`. Formato: fichas abertas (`fvs_fichas_campo`)
  e verificações (`fvs_eventos`), que qualquer sistema pode gerar.
- **Lançamento**: o que foi marcado no app e falta no sistema oficial (`lancamento.ts`, `TelaLancamento.tsx`,
  botão "para lançar no Construpoint" na `TelaInicio.tsx`, "já lançados" em `fvs/dados.ts`).
- **Fichas duplicadas** (`TelaDuplicadas.tsx`, contorno na `TelaPlanta.tsx`, botão na `TelaInicio.tsx`).
- **Código da ficha no sistema oficial**: na área de laje (`areas.ts`, `TelaPlanta.tsx`), na planilha da obra
  (`planilha.ts`: colunas "Ficha no Construpoint" e "Status no Construpoint"), nas reprovações
  (`reprovacoes.ts`, `IrAtePeca.tsx`: local do Construpoint).
- **Concreto**: campo "Ficha no Construpoint" (`concreto/telas/Formularios.tsx`, `TelaConcretagem.tsx`,
  `TelaPavimento.tsx`, `TelaRelatorio.tsx`, coluna em `relatorio.ts`, `ficha_concreto.ts`, `dados.ts`).
- Textos de ajuda e comentários em `situacao.ts`, `tabelas.ts`, `fvs.css`, `app/dev/fvs.tsx`, `app/dev/concreto.tsx`,
  `relatorios/exemplos.ts`.

### c) Banco (migrações): nomes de coluna com "construpoint"

- `setores.nome_construpoint` (núcleo)
- `concretagens.codigo_construpoint`; `cp_resultados.origem` aceita `'construpoint'`
- `fvs_fichas_campo.construpoint_id` e `local_construpoint`; `fichas_modelo.origem` (texto livre, ex. "construpoint")

Só os **nomes** falam do Construpoint; os dados servem para qualquer sistema. Mudar exige migração do
núcleo (regra do CLAUDE.md: só com o Nicolas sabendo).

### d) Docs e testes

`docs/01_ARQUITETURA.md` (linha 8 e 39), `02_CONTRATO_NUCLEO.md` (setores), `03_APP_LOCAL.md`,
`modulos/0_nucleo.md`, `1_fvs.md` (seções "Lançar no Construpoint" e "Histórico do Construpoint"),
`3_concreto.md`, `pipeline/fvs/pc_empresa/LEIA-ME.txt`; testes do app (`lancamento.test.ts`,
`planilha.test.ts`, `pacote_obra.test.ts`, `fvs_bancada.e2e.test.ts` e outros) e do pipeline
(`test_fvs_entrega.py`, `test_fvs_pacote.py`, `test_fvs_compactar.py`).

### De "2. Separação"
### Ordem dos PRs (cada um com os testes verdes)

1. Interface `SistemaOficial`, campo `sistema_oficial` no pacote, telas escondem sem ele. Galho do
   Construpoint no app. Pacotes gerados com `exportar_bancada.py --sistema-oficial construpoint`.
2. Pipeline: mover `importar_construpoint.py` e `de_construpoint` para `pipeline/integracoes/construpoint/`.
3. Docs: `1_fvs.md`, `3_concreto.md`, `03_APP_LOCAL.md` e o LEIA-ME do PC apontam para este arquivo.
4. (Opcional, com ok) migração que renomeia as colunas.

## 3. Como provar que dá para tirar o galho

Um teste que tira a pasta de verdade e roda tudo de novo, no PC e no GitHub:

1. `supabase/testes/sem_integracoes.py` (Windows e Linux): copia o repositório para uma
   pasta temporária, apaga `app/src/integracoes/construpoint/` e `pipeline/integracoes/construpoint/`, e roda
   - `npm run build` e `npm test` no app;
   - `python -m unittest discover -s pipeline/testes` no pipeline;
   - uma varredura: `grep -ri construpoint app/src pipeline` (fora `integracoes/`) tem de voltar **vazia**.
     As migrações e os docs ficam de fora da varredura (histórico do banco não se reescreve).
2. Um teste de tela (Playwright, 375 px e tablet) que abre um pacote **sem** `sistema_oficial` e confere:
   nenhum texto "Construpoint", sem botão de lançamento, sem duplicadas, sem campo "Ficha no ..." no Concreto.
3. Um job novo no `.github/workflows/testes.yml` ("sem integrações") roda o passo 1 em cada PR.

Se os três passam, o galho sai inteiro sem quebrar nada.
