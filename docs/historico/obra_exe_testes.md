# Obra EXE no servidor de testes: histórico

Referência, não leitura obrigatória. O que vale hoje fica em [docs/modulos/obra_exe_testes.md](../modulos/obra_exe_testes.md).

## Movido de docs/modulos/obra_exe_testes.md em 29/11/2026

## Status (23/11/2026)

- Feito: script, testes (17), SQL conferido no Postgres local (517 linhas com as fundações, duas rodadas, sem duplicar). A trava do SQL aceita as obras de teste EXE-* da Nova obra (sessão 14).
- **Carregado no servidor de testes em 23/11/2026, só o banco**: 517 linhas + acesso de gestor, todas assinadas
  pelo perfil do Nicolas (sem usuário técnico, decisão dele). Conferido por contagem e por md5 dos ids
  ordenados (`49e10bf873b6a2e123dca1d46140d9ac`, igual ao gerado). O SQL foi em 6 partes pelo Supabase MCP.
- Falta: os arquivos no storage (4 imagens de planta e 11 PDFs + 4 recortes). As linhas de `arquivos` e
  `plantas` já estão no banco, mas o app não baixa as plantas nem os PDFs até rodar `enviar`, que precisa da
  chave secreta do servidor de testes no `.env` (B, ainda não liberada).
- O servidor de testes também tem a cópia da obra piloto (posta pelo Professor em 23/11, de propósito, para a
  publicação de formas e instalações). Ela fica. Por isso a trava antiga ("nenhuma obra fora da EXE") virou
  "nenhuma linha fora da EXE": conferido no Postgres local com outra obra no banco (passa, duas rodadas sem
  duplicar) e com o código EXE em outro id (recusa), e a trava nova rodada sozinha no servidor de testes passa.
- Depois: abrir no app de testes em 375 px e tablet.

## Outra obra a partir de um pacote: o que saiu do arquivo do módulo
- **Pacote EXE-PV, fora do repositório** (pasta da obra demo, com o script que o monta; cópia da carga em
  pasta da obra demo EXE-PV, fora do repositório): 6 pavimentos (subsolo ao rooftop, um trecho de cada), 136 pilares, 87 vigas e
  93 lajes com desenho, 4 concretagens e diário de EXEMPLO, 6 projetos. 472 linhas, 12 arquivos, imagens 5,9 MB.
  Linhas no servidor de testes (25/11, recarregadas na madrugada de 26/11 com carga + `atualizar_linhas.sql`: 316 elementos,
  12 arquivos com o hash novo); arquivos esperam a chave de testes. Aberta no app pela bancada local em 375 px e tablet
  (prints na pasta da obra demo). O rótulo da peça no manifest passou a ser caixa `[x0, y0, x1, y1]`: com só o ponto a
  planta abria em branco. O subsolo termina numa reta à direita (x≈2641 de 3370 na imagem) por causa da própria prancha:
  no DXF as hachuras das lajes e das vigas param todas em x = −1402 (corte da vista; a folha "I-1" é só um trecho do
  prédio), enquanto os detalhes da mesma folha vão até −672. Não é recorte do leitor nem da plotagem. A carga só insere
  (on conflict do nothing): o que mudou numa linha já existente vai por `atualizar_linhas.sql`, na mesma pasta (o LEIA.txt diz a ordem).
- Ainda não bate (conferido sobrepondo, 26/11 de madrugada): a VP3 do 3º, na borda do pavimento (não há laje do
  outro lado do vão); a parte da curva do subsolo entre a V14 e a V6 fica sem viga (o rótulo da V22 só puxa a
  parte de baixo); a V20 ondulada do 1º entra só em parte; pilares só projetados do andar de baixo (PD do 3º, P4xx
  do rooftop) ficam de fora, de propósito; viga-faixa girada com o rótulo no meio (faces a mais de 45 pontos) não
  acha as faces (limite do faixa_inclinada da FVS, que não muda aqui).
- **Pacote da CPT2 montado em 25/11/2026, fora do repositório** (pasta da obra demo, com LEIA-ME, fontes e o script
  que monta o pacote): 4 pavimentos, 3 plantas inteiras, 811 peças, 950 linhas. Conferido no Postgres local junto com
  a EXE: 1470 linhas, duas rodadas sem duplicar. **Não publicado**: espera o Professor conferir; o envio dos arquivos
  ainda espera a chave B.
