# Sincronização sólida: histórico

## Movido de docs/modulos/0_nucleo_sincronizacao.md em 29/11/2026

### Do início do arquivo
**Estado (18/11, noite):** C1, C2 e C3 estão na main (PR #84) e a migração do C3 (20261118120000) foi aplicada no Supabase. Os testes R1, R2 e R3 de `app/testes/sincronizacao_solida.test.ts` passam sem `it.fails`. Os testes de tela com dois navegadores (E1–E4) e a guarda do CI (`testes/guarda_integracao.test.ts`, que falha se a integração for pulada) também estão na main. Dois commits só de teste deixam o E1–E4 estável (`testes/e2e-duas-telas-estavel`: d14525c e 9b6a7a0) e esperam o ok para subir. Próximo: o teste com cabo do Nicolas (seção 3). C4, C5 e C6 ficam para depois do que o teste mostrar.
Base lida: `app/src/nucleo/sincronizacao.ts`, `banco_local.ts`, `conta.ts`, `local.ts`, `erros.ts`, `usarSincronizacao.ts`, `fvs/toques.ts`, `fvs/situacao.ts` (maisNovo) e `app/testes/sincronizacao.test.ts` (32 testes).

**Depende do PR #83?** Não. A sincronização é a mesma com ou sem ele. O #83 só baixa as plantas sozinho. Para o teste do fim de semana ajuda ter o #83 na main e as plantas de teste da EXE publicadas: sem elas, a FVS logada não tem planta para marcar.
## 2. Testes automáticos que faltam

Integração com o PostgREST de verdade (escritos em `app/testes/sincronizacao_solida.test.ts`: T1 = R1, T2 = R2, T3 = R3 com as duas variantes, T4 = R5, T5 = R7, mais "200 marcações com queda no meio". T6 e T7 ficam para o roteiro manual: o IndexedDB de teste não simula cota cheia, e o T7 depende do pacote da FVS):
- **T1 (R1)** Marcar no modo sem conta, entrar com e-mail e sincronizar: tudo chega ao servidor com o `usuario_id` da pessoa, nada duplica, e a fila local zera. Hoje falha: o teste documenta o defeito.
- **T2 (R2)** Servidor que aceita a conexão e não responde (proxy de teste que segura o pedido): a rodada desiste dentro do prazo com erro transitório, a próxima rodada roda, e nada fica marcado como recusado.
- **T3 (R3)** Dois aparelhos (dois `BancoLocal` e dois `Sincronizador`, duas pessoas) marcam o mesmo item com horas diferentes, os dois sincronizam, e `ultimosPorItem` dá o mesmo resultado nos dois. Variante: o relógio de B 1 h adiantado; o teste fixa a regra que o Nicolas decidir (ver C3).
- **T4 (R5)** A marca sem internet, B entra no mesmo aparelho, A volta: a fila de A sobe inteira. E a tela de B mostra que há itens de outra pessoa esperando.
- **T5 (R7)** Foto de 5 MB sem internet, fecha e abre o app (banco reaberto), volta a internet: o arquivo e a linha chegam, e o conteúdo sai do aparelho.
- **T6** Cota estourada no `registrar` (IndexedDB recusa): o erro sobe, nada fica pela metade (registro sem item na fila ou o contrário).
- **T7 (R10)** Fila pendente, abrir um .zip novo da mesma obra: a fila e os registros pendentes continuam.

Telas com 2 navegadores (Playwright, dois contextos = dois aparelhos, contra o PostgREST):
- **E1** A sem internet (`context.setOffline(true)`) marca NC com foto num pilar. B, com internet, marca C no mesmo item. A volta: em até 1 min os dois mostram o mesmo estado, e o histórico do item tem os dois registros.
- **E2** A marca 20 itens sem internet, recarrega a página no meio, volta a internet: B vê os 20, sem repetidos.
- **E3** A com o login vencido (token apagado) marca e entra de novo: tudo sobe.
- **E4** Celular de 375 px e tablet: a barra de sincronização e a lista de recusados ficam legíveis.

## 4. Correções prováveis, em ordem (todas são núcleo: precisam do ok do Nicolas)

1. **C1 (R1) — feito, na main.** Ficou sem a pergunta: a fila sobe em nome de quem entra (recomendação do Professor). Proposta original: ao entrar com e-mail num aparelho que tem fila do modo sem conta, perguntar "Enviar as N marcações feitas sem conta em seu nome?". No sim, reescrever `usuario_id` (no item da fila e no registro) para a pessoa logada, numa transação, e só então enviar. É uma decisão de regra (quem assina o que foi feito sem conta). Precisa do ok dele.
2. **C2 (R2, R7) — feito, na main (60 s por pedido).** Proposta original: prazo em cada pedido do envio e da baixa (por exemplo 45 s sem receber nada, como já existe no download de planta da FVS, `comPrazo`/`LIMITE_SEM_DADOS_MS`), tratado como transitório. Assim a rodada seguinte não fica presa.
3. **C3 (R3) — feito, na main e no Supabase.** Ficou assim: hora do aparelho no futuro vira a hora de chegada; hora do passado fica (usar sempre a do servidor faria quem marcou sem internet ganhar de quem marcou depois). Opções discutidas: regra de "quem ganha" quando o relógio do aparelho está errado. Opções: (a) manter a hora do aparelho e só avisar mais alto; (b) quando a diferença para o servidor passar de X minutos, usar `criado_em_servidor` para desempatar. É decisão de arquitetura e mexe no contrato (`docs/02`): proposta para o Nicolas.
4. **C4 (R4) — feito em 19/11 (branch `nucleo/c4-c5-smtp`).** O menu mostra, fora do bloco recolhido, "Instale o app para não perder marcações" quando o navegador não protege os dados; o `persist()` já era pedido logo depois do login (`app.tsx`). Proposta original: aviso visível no menu, fora do bloco recolhido, quando os dados não estão protegidos ("Instale o app para não perder marcações"), e o pedido de `persist()` logo depois do login.
5. **C5 (R5) — feito em 19/11 (mesma branch).** A barra de sincronização mostra "N registros de outra pessoa esperando envio: ela precisa entrar neste aparelho para enviar" (`Sincronizador.contarDeOutros`, teste em `nucleo/fila_de_outros.test.ts` e no R5 da integração). Proposta original: mostrar no menu "N marcações de outra pessoa esperando: ela precisa entrar neste aparelho para enviar".

Ordem sugerida: primeiro os testes T1, T2, T3 e E1 (mostram o defeito), depois C1, C2 e C4, e por último o roteiro do fim de semana na versão corrigida. C3 só depois da decisão dele.
