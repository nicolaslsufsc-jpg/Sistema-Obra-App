// Marcação de itens pontuais na planta (pontos de instalações, furos e esquadrias; pedido do Nicolas de 30/11/2026).
// Só contas, sem tela (marcacao_pontual.test.ts); a tela é a TelaPlanta.tsx.
//
// 1. O toque no número de um grupo ("12 pontos", "23 furos") enquadra o grupo inteiro, em vez de ir direto ao zoom
//    dos pontos num ponto só. Já enquadrado, o toque seguinte aproxima um passo.
// 2. Cada situação com a sua marca: OK verde cheio, errado vermelho com contorno grosso, NA verde-azulado, sem
//    marcação branco com contorno escuro (oco). A legenda conta quantos há de cada.
// 3. As bolinhas ficam sempre na planta, do mesmo tamanho na tela em qualquer zoom (de longe, um pouco menores e sem
//    toque: o toque continua no número, para não marcar o ponto errado no meio de vários).

import type { Resultado } from './situacao'

/** Só no build de testes até o Nicolas ver no aparelho. */
export const MARCACAO_PONTUAL_NOVA: boolean = import.meta.env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1'

/** O que a bolinha mostra: o último resultado do ponto (ou do item do furo), ou nada marcado. */
export type MarcaPontual = 'C' | 'NC' | 'NA' | 'nada'

/**
 * O zoom do toque no número do grupo: o zoom em que o grupo inteiro cabe na tela (`zCabe`). Se a planta já está
 * nesse zoom (o grupo já está enquadrado), aproxima um passo. Nunca passa do zoom máximo.
 */
export function zoomDoToqueNoGrupo(zAtual: number, zCabe: number, zMax: number): { z: number; enquadra: boolean } {
  if (zCabe > zAtual + 0.25) return { z: Math.min(zCabe, zMax), enquadra: true }
  return { z: Math.min(zAtual + 1, zMax), enquadra: false }
}

/** A marca pelo último resultado gravado (C, NC, NA) ou nada. */
export function marcaPeloResultado(r: Resultado | null | undefined): MarcaPontual {
  return r === 'C' || r === 'NC' || r === 'NA' ? r : 'nada'
}

/** As cores da bolinha: contorno, miolo, opacidade do miolo e espessura do contorno. */
export const ESTILO_DA_MARCA: Record<MarcaPontual, { cor: string; miolo: string; opacidade: number; peso: number }> = {
  C: { cor: '#1b5e20', miolo: '#2e7d32', opacidade: 0.95, peso: 2 },
  NC: { cor: '#7f0000', miolo: '#c62828', opacidade: 0.95, peso: 3.5 },
  NA: { cor: '#005662', miolo: '#00838f', opacidade: 0.95, peso: 2 },
  nada: { cor: '#37474f', miolo: '#ffffff', opacidade: 0.95, peso: 2.5 },
}

/** O nome de cada marca na legenda. */
export const NOME_DA_MARCA: Record<MarcaPontual, string> = { C: 'OK', NC: 'Errado', NA: 'Não se aplica', nada: 'Falta conferir' }

/** Raio da bolinha em px de tela: de perto o de sempre; de longe menor (as bolinhas não cobrem a planta toda). */
export function raioDaBolinha(raioDePerto: number, perto: boolean): number {
  return perto ? raioDePerto : Math.max(4, Math.round(raioDePerto * 0.6))
}

/** Quantas há de cada marca (para a legenda). */
export function contarMarcas(marcas: Iterable<MarcaPontual>): Record<MarcaPontual, number> {
  const n: Record<MarcaPontual, number> = { C: 0, NC: 0, NA: 0, nada: 0 }
  for (const m of marcas) n[m]++
  return n
}
