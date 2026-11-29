import { describe, expect, it } from 'vitest'
import { fichaLembrada, lembrarFicha } from './ficha_lembrada'

const memoria = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage
}

describe('ficha lembrada na planta de ambientes (rodada 13)', () => {
  it('lembra a última ficha escolhida, por obra', () => {
    const s = memoria()
    expect(fichaLembrada('obra1', s)).toBeUndefined()
    lembrarFicha('obra1', 'EXE-PVS-REB', s)
    lembrarFicha('obra2', 'EXE-PVS-ALV', s)
    expect(fichaLembrada('obra1', s)).toBe('EXE-PVS-REB')
    expect(fichaLembrada('obra2', s)).toBe('EXE-PVS-ALV')
  })

  it('sem localStorage (modo privado): não quebra e não lembra', () => {
    const quebrado = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('bloqueado')
      },
    } as unknown as Storage
    expect(() => lembrarFicha('obra1', 'X', quebrado)).not.toThrow()
    expect(fichaLembrada('obra1', quebrado)).toBeUndefined()
    expect(fichaLembrada('obra1', null)).toBeUndefined()
  })
})
