// FVS no computador (protótipo de 29/11/2026, docs/modulos/1_fvs_pc.md): uma chave só, com nome próprio.
// Ligada só no build de testes (VITE_TESTE_MODULOS_FORA_DO_MENU=1), como o nome do recinto. Desligada, a
// entrada não aparece e a tela não abre. Além da chave: só para gestor (ou admin) e só em tela de PC
// (larga e com mouse: CONSULTA_PC da versão PC); celular e tablet ficam como estão.
import type { PapelNaObra } from '../../nucleo/conta'

export const FVS_PC_LIGADO = import.meta.env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1'

/** Quem vê a FVS no computador: gestor e admin da obra (campo e leitura, não). */
export const ehGestorDaObra = (papel: PapelNaObra | undefined): boolean => papel === 'admin' || papel === 'gestor'

export const fvsPcParaQuem = (papel: PapelNaObra | undefined, telaDePc: boolean, ligado = FVS_PC_LIGADO): boolean => ligado && telaDePc && ehGestorDaObra(papel)

/**
 * Quem confere em lote (decisão do Nicolas, 29/11/2026: "Segue as sugestões"): só o engenheiro, que é gestor
 * (ou admin) da obra. Campo e leitura, não. A tela confere antes de gravar; o registro diz que foi em lote
 * (lote_id). Em lote só C ou NA, nunca os dois no mesmo item; reprovação nunca em lote.
 */
export const podeConferirEmLote = (papel: PapelNaObra | undefined): boolean => ehGestorDaObra(papel)

/** O que um lote grava: conforme ou não se aplica. NC nunca. */
export type ResultadoDoLote = 'C' | 'NA'
export const ROTULO_DO_LOTE: Record<ResultadoDoLote, string> = { C: 'conforme (C)', NA: 'não se aplica (NA)' }
