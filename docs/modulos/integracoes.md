# Integrações com sistemas oficiais (galhos removíveis)

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | galho do Construpoint no app e no pipeline; `sistema_oficial` no pacote; leitura completa (`leitura.py`, `publicar_leitura.py`, 21/11); teste "sem integrações" no GitHub |
| Na main e no app de testes (28/11/2026) | `--com-locais` (só grava no servidor de testes); pilar com letra ("P18" de lá = "P18a" no app, 24/11) |
| Parado / falta | `sistema_oficial` na obra com servidor (migração do núcleo); renomear as colunas do banco; testes de tela que dependem do galho |

Próximo passo: um galho fictício só para os testes, ou textos genéricos nos testes (primeira pendência abaixo).

Histórico (status de 09/11, levantamento de 09/11, testes e pacote de 09/11, ordem dos PRs, servidor de testes em 23/11): docs/historico/integracoes.md.

## Como funciona hoje

### Leitura completa publicada no servidor (21/11/2026)

Pedido do Nicolas (pelo Professor): tudo o que está no Construpoint tem que estar no programa. Migração
`20261121130000_sistema_oficial_leitura.sql` (contrato v1.7) aplicada pelo Professor. Novo no galho:
`leitura.py` (só biblioteca padrão, sem rede) e `publicar_leitura.py`, que lê a pasta de uma leitura
salva no PC e grava no Supabase do Sistema Obra, do mesmo jeito que o `publicar_historico.py`: login do app,
sem chave secreta, ids fixos (rodar de novo não duplica), trava `--empresa-autorizou`. Não entra no Construpoint.

    py pipeline/integracoes/construpoint/publicar_leitura.py PASTA_DA_LEITURA --obra OBRA --fichas-com-peca FICHA_PILAR,FICHA_VIGA --so-conferir

- Grava: `locais_sistema` (todos os locais de lá), `fvs_fichas_campo` (todas as fichas, com `local_id`,
  `agendada_em`, `reinspecao_em`, `medicao`; peça quando é pilar ou viga da planta), `fvs_eventos` (só itens de
  fichas com peça) e uma linha em `importacoes`.
- **Pilar com letra (24/11, achado 4 da lista de campo):** "P18" lá é o "P18a" no app (exemplo). Sem o nome exato,
  procura pelo número (`partes.pilar_pelo_numero`, mesma `base_do_nome` do capitel), no `montar` do
  `importar_construpoint.py` e no `resolver` do `publicar_historico.py`. Par no mesmo pavimento (P12a e P12aa, exemplo): fica o que
  não é `so_detalhe` no pacote; sem pacote (peças lidas do servidor, que não guarda isso), o nome mais curto
  (empate: ordem alfabética, P13a antes de P13b), com aviso na pendência ou em "conferir". O nome de lá
  aceita até duas letras (P12aa). Ficha que já está no servidor sem peça **não muda** ao rodar de novo
  (gravar ignora o id que já existe): ligar essas pede uma correção à parte, com o "pode" do Nicolas.
- **Verificação só com `local_id`** (regra do contrato v1.7): sem opção, fica só nas contagens da ficha.
  Com `--com-locais` (23/11, item 5.1; a tela "Locais fora da planta" da FVS já mostra), vira registro com
  `local_id` e a ficha de campo ganha `ficha_id` (a ficha modelo vigente do mesmo código), para a tela do local
  mostrar os itens. Ficha modelo que não está no servidor: o registro fica de fora (contado em "fora").
  **Por enquanto `--com-locais` recusa o servidor da obra**: só grava no de testes (`--url`), até o Nicolas liberar.
- **Não mexe nas fichas modelo do servidor**: as da obra piloto foram montadas pelas frentes da FVS (marcas de
  laje, partes, furos). O registro é ligado ao item da ficha vigente pelo texto do item (sem acento, caixa e
  pontuação). Publicar os modelos de lá por cima trocaria a ficha vigente (revisão maior ganha).
- Concreto (rastreabilidade, caminhões) fica com a frente do Concreto, que cruza com a planta antes de publicar.
- Testes: `testes/test_construpoint_leitura.py` (obra EXE, dados inventados).

### Como usar

- Gerar o pacote com o sistema da obra: `py pipeline/fvs/exportar_bancada.py ... --sistema-oficial construpoint`
  (também em `compactar_pacote.py` e `bancada.py`). Sem a opção, a obra não tem sistema oficial.
- O pacote que já está nos tablets não tem o campo: lá o app passa a esconder lançamento, duplicadas e
  "Ficha no ...". **Trocar o pacote da demonstração é decisão do Nicolas**; esta sessão não mexeu nele.
- Bancada: `dev/fvs.html` e `dev/concreto.html` usam o primeiro galho instalado; `?sistema=` (vazio) abre
  sem sistema.
- Tirar o galho: apagar `app/src/integracoes/construpoint/` e `pipeline/integracoes/construpoint/`.

### Prova de que dá para tirar

`python supabase/testes/sem_integracoes.py` (com o `npm install` do app feito): copia o repositório,
apaga todos os galhos e roda build, `vitest run src`, testes do pipeline e a varredura. Em 09/11:
build ok, 316 testes do app, 149 do pipeline, varredura limpa. Com o galho: 317 e 168.
Desde 12/11 também varre o site compilado da cópia (`app/dist`): sem nome de galho (fora as colunas do
banco), sem endereço do sistema oficial e sem segredo (`sb_secret_`, `service_role`, chave privada). Teste em
`pipeline/testes/test_sem_integracoes.py`. Revisão de 12/11: o galho do app só tem id, nome e dicas; o do
pipeline não usa rede, não lê nem grava senha ou token e só grava o `historico.json` (campos escolhidos um a
um) e o CSV de pendências, fora do repositório.

**Job do GitHub:** passo "Sem integrações (galhos apagados numa cópia)" em `.github/workflows/testes.yml`,
logo depois da compilação do app (`python3 supabase/testes/sem_integracoes.py`). Usa o mesmo `NOMES_PROIBIDOS` do job.

### Pendências

- Testes de tela (`app/testes/fvs_bancada.e2e.test.ts`) de lançamento e duplicadas dependem do galho
  instalado (procuram o texto "Construpoint"). Sem o galho, eles falhariam. Próximo passo: um galho
  fictício só para os testes, ou textos genéricos nos testes.
- A obra com servidor (login) ainda não tem `sistema_oficial`: lá as telas ficam sem sistema oficial. Vai
  precisar de um campo na tabela `obras` (migração do núcleo, com o Nicolas).
- Colunas do banco com o nome do Construpoint: ficam (decisão de 09/11). A varredura ignora só esses nomes.
- Docs: `1_fvs.md`, `3_concreto.md`, `03_APP_LOCAL.md` e o LEIA-ME do PC apontam para este arquivo. As seções
  antigas da FVS ("Lançar no Construpoint", "Histórico do Construpoint") ficam como registro do que foi feito.
- `docs/01_ARQUITETURA.md` (linha 8) cita o Construpoint como exemplo: só muda com o Nicolas.

## Por que

Decisão do Nicolas em 09/11/2026: a ligação com o Construpoint (o sistema oficial de FVS da empresa da
obra piloto) não pode ser fixa no app. Tem de ser um **galho**: uma pasta que ele liga ou tira quando
quiser. Sem o galho, o app funciona inteiro e **não mostra nada do Construpoint**.

## 2. Separação (proposta de 09/11, feita como descrito, salvo o que está anotado)

### O "sistema oficial" é configuração do pacote da obra

No `indice.json` do pacote (e, com servidor, numa linha da obra mais tarde) entra um campo novo, opcional. O app guarda na obra do aparelho (`ObraLocal.sistema_oficial`):

```json
"sistema_oficial": { "id": "construpoint" }
```

- **Sem o campo**: o app não mostra lançamento, duplicadas, "Ficha no ..." nem colunas do sistema oficial.
  O `historico.json`, se vier, entra como "histórico de antes do app", sem nome de sistema.
- **Com o campo e o galho instalado**: o app mostra tudo como hoje, com o nome que o galho der.
- **Com o campo e o galho tirado**: igual a sem o campo. (O aviso "integração não instalada" ficou para depois.)

### Interface genérica (fica no app, sem nome de sistema)

`app/src/integracoes/sistema_oficial.ts`:

```ts
export interface SistemaOficial {
  id: string                 // "construpoint"
  nome: string               // "Construpoint", vai nos textos
  dicaLocal?: string         // ex.: "Térreo \ Trecho 1 \ Vigas" (exemplo)
  dicaCodigoFicha?: string   // ex.: "FIC-0215"
}
export function sistemaDaObra(obra): SistemaOficial | null
```

As planilhas (situação, reprovações, lançamento, CSV do concreto) recebem o nome do sistema e tiram as
colunas dele quando não há sistema. Os galhos instalados são achados por `import.meta.glob('./*/index.ts', { eager: true })`: o Vite junta o
que existir na pasta. **Tirou a pasta, o build continua passando** e `sistemaDaObra` devolve `null`.

As telas trocam "Construpoint" por `sistema.nome` e se escondem quando `sistema` é `null`.

### O galho do Construpoint

```
app/src/integracoes/construpoint/
  index.ts                     nome, dicas, colunas da planilha de lançamento
  construpoint.test.ts         testes que hoje falam do Construpoint
pipeline/integracoes/construpoint/
  __init__.py                  o que faz e o que nunca faz (não entra no Construpoint)
  importar_construpoint.py     (era pipeline/fvs/importar_construpoint.py)
  fichas.py                    reconhece(dados) e converter(dados) (era de_construpoint em publicar_fichas.py)
  testes/                      testes do galho, rodados pelo pipeline/testes/test_integracoes.py
```

No pipeline, o mesmo jeito: `publicar_fichas.py --formato construpoint` procura
`pipeline/integracoes/<formato>/fichas.py`; sem a pasta, a opção some e o script avisa. `publicar_historico.py`,
`bancada.py` e `exportar_bancada.py` continuam no `pipeline/fvs/` porque só tratam o formato genérico do
`historico.json`. A trava `--empresa-autorizou` continua no `publicar_historico.py` (vale para dado de
qualquer sistema).

### Banco

- **Agora**: não muda nada no banco. O código passa a ler essas colunas só pelos módulos genéricos,
  com nomes genéricos no TypeScript (`codigoNoSistemaOficial` etc.).
- **Depois, se o Nicolas quiser**: uma migração do núcleo renomeia `nome_construpoint → nome_externo`,
  `codigo_construpoint → codigo_externo`, `construpoint_id → id_externo`, `local_construpoint → local_externo`
  e troca `'construpoint'` por `'sistema_oficial'` no `origem`. É mudança do núcleo: proposta à parte.


## Perguntas para o Nicolas

1. Renomear as colunas do banco agora (migração do núcleo) ou deixar para depois? Sugestão: depois.
2. O pacote que está hoje nos tablets não tem `sistema_oficial`: com esta versão, ele mostra o aviso e
   perde lançamento, duplicadas e "Ficha no". O pacote novo, com o campo, já está pronto (acima). Trocar o
   da demonstração por ele?
3. O skill de rastreabilidade de concreto (fora do repositório, na conta do Nicolas) fica como está?
