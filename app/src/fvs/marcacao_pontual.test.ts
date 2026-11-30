import { describe, expect, it } from 'vitest'
import { contarMarcas, ESTILO_DA_MARCA, marcaPeloResultado, raioDaBolinha, zoomDoToqueNoGrupo } from './marcacao_pontual'

describe('Marcação de itens pontuais na planta (pedido do Nicolas de 30/11/2026)', () => {
  it('o toque no número enquadra o grupo inteiro; já enquadrado, aproxima um passo; nunca passa do máximo', () => {
    // longe (zoom -1), o grupo cabe em 1,5: vai a 1,5 (antes ia ao zoom dos pontos, num ponto só)
    expect(zoomDoToqueNoGrupo(-1, 1.5, 4)).toEqual({ z: 1.5, enquadra: true })
    // já enquadrado: um passo
    expect(zoomDoToqueNoGrupo(1.5, 1.5, 4)).toEqual({ z: 2.5, enquadra: false })
    expect(zoomDoToqueNoGrupo(1.6, 1.5, 4)).toEqual({ z: 2.6, enquadra: false })
    // grupo minúsculo: no máximo o zoom máximo
    expect(zoomDoToqueNoGrupo(0, 9, 4)).toEqual({ z: 4, enquadra: true })
    expect(zoomDoToqueNoGrupo(3.8, 3, 4)).toEqual({ z: 4, enquadra: false })
  })

  it('C, NC, NA e sem marcação: quatro marcas diferentes', () => {
    expect(['C', 'NC', 'NA', null, undefined].map((r) => marcaPeloResultado(r as never))).toEqual(['C', 'NC', 'NA', 'nada', 'nada'])
    const estilos = Object.values(ESTILO_DA_MARCA).map((e) => `${e.cor}|${e.miolo}`)
    expect(new Set(estilos).size).toBe(4)
    // sem marcação é oca (miolo branco); o errado tem o contorno mais grosso
    expect(ESTILO_DA_MARCA.nada.miolo).toBe('#ffffff')
    expect(ESTILO_DA_MARCA.NC.peso).toBeGreaterThan(ESTILO_DA_MARCA.C.peso)
  })

  it('a bolinha tem tamanho fixo na tela: de perto o de sempre, de longe menor (nunca menos de 4 px)', () => {
    expect(raioDaBolinha(10, true)).toBe(10)
    expect(raioDaBolinha(10, false)).toBe(6)
    expect(raioDaBolinha(5, false)).toBe(4)
  })

  it('a legenda conta cada marca', () => {
    expect(contarMarcas(['C', 'C', 'nada', 'NA'])).toEqual({ C: 2, NC: 0, NA: 1, nada: 1 })
  })
})
