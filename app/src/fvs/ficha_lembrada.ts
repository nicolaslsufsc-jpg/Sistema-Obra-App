// A ficha (serviço) escolhida da última vez na planta de ambientes, por obra, guardada no aparelho
// (rodada 13, 29/11/2026: sem isso, a planta abria sempre na primeira ficha por código, o SPDA antes do
// Reboco). Só no aparelho: não sobe para o servidor. Sem localStorage (modo privado): abre na primeira.

const chave = (obraId: string) => `fvs_ficha_ambientes:${obraId}`

function armazenamento(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** O código da ficha escolhida da última vez nesta obra, ou undefined. */
export function fichaLembrada(obraId: string, s = armazenamento()): string | undefined {
  try {
    const v = s?.getItem(chave(obraId))
    return v || undefined
  } catch {
    return undefined
  }
}

export function lembrarFicha(obraId: string, codigo: string, s = armazenamento()): void {
  try {
    s?.setItem(chave(obraId), codigo)
  } catch {
    // sem espaço ou sem localStorage: só não lembra
  }
}
