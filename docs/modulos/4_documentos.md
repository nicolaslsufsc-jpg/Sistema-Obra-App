# Módulo 4: Documentos (PBQP-H / SiAC)

| Onde | O que está lá |
|---|---|
| No site oficial (ramo `site`, 23/11/2026) | No menu, sem selo beta; lista mestra, revisão, validade e impressão; com conta, `doc_documentos` e "Baixar para usar offline" |
| Na main e no app de testes (28/11/2026) | O mesmo; só mudaram textos das telas (mais curtos) e o botão de escolher arquivo do formulário |
| Parado / falta | Escopo por empresa (vínculo pessoa→empresa no núcleo); formulário sem rascunho; "Baixar para usar offline" e PDF não testados num tablet de verdade; itens "conferir na norma" |

Próximo passo: o Nicolas ver o módulo no Chrome e no tablet e dizer o que muda.

Histórico e detalhe: docs/historico/4_documentos.md (status antigos, o que foi feito por data, lista completa do SiAC, campos, tabela e propostas já decididas).
Histórico movido em 29/11/2026 (status por data, o que foi feito, testes de dias passados): fim de `docs/historico/4_documentos.md`, seção "Movido de docs/modulos/4_documentos.md em 29/11/2026".

## Objetivo
Guardar e controlar os documentos e registros que o PBQP-H (SiAC, Execução de Obras) pede, do jeito que o auditor confere: código, revisão, data, quem é o responsável, se está vigente e onde está o arquivo. Mostrar a **lista mestra** sozinha, avisar o que venceu e ligar o que já existe na FVS e no Concreto (eles já são registros da qualidade).

Não é um GED completo e não substitui o controle de revisão de pranchas: isso é do módulo Projetos (parado).

## Como testar
- App: `cd app && npm install && npm run build`; testes de unidade do módulo em `app/src/documentos/` (`documentos.test.ts`, `pacote.test.ts`, `offline.test.ts`).
- Bancada com conta: `app/dev/documentos.html` (obra EXE, servidor falso), em 375 e 768 px.
- Telas: `local.e2e.test.ts` ("Documentos", sem conta, 375 e 1280 px) e `telas.e2e.test.ts` (com conta).
- Integração contra PostgREST: `app/testes/documentos.test.ts` (roda no CI).
- Banco: `supabase/testes/testes_x_documentos.sql`.
- Pacote da obra: `pipeline/testes/test_fvs_entrega.py` (`TestDocumentosDaEmpresa`) e `pipeline/testes/test_fvs_compactar.py`.

## Decisões que valem (resumo)
- **Fora do beta** desde 20/11/2026 (Nicolas). Quem põe no menu é a 06 · FRONT (`app/src/modulos.ts`).
- **Sem conta:** lista mestra, revisão, validade, impressão, registros dos módulos e exemplos fictícios da obra EXE. Os bytes ficam no banco local do núcleo (`conteudos`) e vão no `.obra`.
- **Baixar para usar offline (com conta, desde 21/11):** nada baixa sozinho; botão por documento e por pasta, e "Apagar do aparelho". Fica num cache só do módulo (`app/src/documentos/offline.ts`), conferido por tamanho e SHA-256. Sem conta, nada muda. Detalhe no histórico.
- **Com conta:** tabela `doc_documentos` sincronizada, só inclusão; gestor e admin incluem, quem lê a obra lê. Migrações `20261120150000_documentos.sql` e `20261120160000_documentos_substitui_uma_vez.sql`. O módulo grava pelo `sincronizador.registrar`. Com conta, os exemplos não entram e os documentos do pacote continuam só no modo sem conta. PDF baixado do servidor só abre se tamanho e SHA-256 baterem.
- **Revisão sem perder nada:** revisão nova = linha nova com o mesmo código (a anterior fica obsoleta sozinha); "em revisão", cancelar ou corrigir = linha nova com `substitui_id`. Vale a linha que ninguém substituiu.
- **Validade:** selo "Vencido" e "Vence em X dias" (30 dias antes); aviso só quando o app abre.
- **Categorias:** 14 na tela (`documentos/categorias.ts`, mudar é uma linha). A lista do SiAC (25 itens, E = empresa, O = obra) está no histórico; o que está marcado "conferir na norma" não vira regra do app.
- **Empresa ou obra:** opção 1, tudo dentro da obra, documentos da empresa com `escopo = 'empresa'`, chegando pelo pacote da obra (uma cópia por obra).
- **Arquivo:** PDF ou foto, até 10 MB por arquivo, aviso aos 150 MB no aparelho. Nome de arquivo limpo (`nomeLimpo`) e `guardarArquivo` confere tipo e tamanho.
- **Registros dos módulos (só leitura):** a aba Obra mostra fichas da FVS, concretagens do Concreto e relatórios de Qualidade abertos (`ligacoes.ts`, `telas/Registros.tsx`). Nada é gravado nesses módulos.
- **Pacote da obra:** `exportar_bancada.py --documentos PASTA` e `compactar_pacote.py` levam `documentos/` (indice.json + arquivos); o app lê em `documentos/pacote.ts`.
- Arquivos principais: `app/src/documentos/` (`regras.ts`, `dados.ts`, `tabelas.ts`, `pacote.ts`, `offline.ts`, `ligacoes.ts`, `exemplos.ts`, `telas/`).

## Próximo passo
1. Nicolas ver no Chrome e no tablet e dizer o que muda.
2. Testar o "Baixar para usar offline" num tablet de verdade.
3. Esperar a resposta do Professor sobre o escopo por empresa (vínculo pessoa→empresa no núcleo).

## Pendências abertas
1. O Nicolas ver o módulo (o ok da primeira versão foi do Professor).
2. Migrações `doc_documentos`: em 20/11 faltava o Professor aplicar no servidor. Conferir se já foram.
3. Conferir no texto oficial do SiAC os itens marcados "conferir na norma".
4. Limite de tamanho e espaço num tablet de verdade; no Android, o PDF abre pelo leitor do aparelho (não testado).
5. Ligar `semearDocumentosDoPacote` no `prepararObraLocal` (núcleo) e o link "abrir no módulo" (casca, e pedido aos chats da FVS e do Concreto), esperando o ok. O código do núcleo pedido está no histórico.
6. O formulário de documento não guarda rascunho: recarregar no meio perde o que foi digitado.
7. Escopo por empresa: ver os documentos da própria empresa em todas as obras precisa de vínculo pessoa→empresa no núcleo (proposta com o Professor).
8. `docs/02_CONTRATO_NUCLEO.md` ainda diz que Documentos e Relatórios estão fora do menu (doc do núcleo: não mexi).
