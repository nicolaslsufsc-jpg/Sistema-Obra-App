// Figuras prontas (28/11): retângulo, triângulo e círculo viram área comum (polígono).
import { describe, expect, it } from 'vitest'
import { MAX_CANTOS_EDITAVEIS, temCantosEditaveis } from './desenho'
import {
  alcaPerto,
  alcas,
  arrastarAlcaDeTamanho,
  arrastarTamanho,
  contornoDaFigura,
  figuraDaCaixa,
  figuraNoPonto,
  girarPara,
  grausDaFigura,
  LADOS_DO_CIRCULO,
  moverPara,
  trocarTipo,
} from './figuras'
import { areaDe, pontoNoPoligono } from './geometria'

const perto = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 1))

describe('figuras prontas', () => {
  it('retângulo do arrasto: os quatro cantos da caixa, em qualquer direção do arrasto', () => {
    const f = figuraDaCaixa('retangulo', [100, 50], [300, 150])
    expect(contornoDaFigura(f)).toEqual([[100, 50], [300, 50], [300, 150], [100, 150]])
    // arrastando para cima e para a esquerda dá a mesma caixa
    expect(contornoDaFigura(figuraDaCaixa('retangulo', [300, 150], [100, 50]))).toEqual([[100, 50], [300, 50], [300, 150], [100, 150]])
  })

  it('triângulo: ponta em cima, base embaixo; área = metade da caixa', () => {
    const c = contornoDaFigura(figuraDaCaixa('triangulo', [0, 0], [200, 100]))
    expect(c).toEqual([[100, 0], [200, 100], [0, 100]])
    expect(areaDe(c)).toBe(10000)
  })

  it('círculo: redondo (o lado maior do arrasto), polígono de muitos lados com área perto de πr²', () => {
    const f = figuraDaCaixa('circulo', [0, 0], [100, 60])
    expect([f.largura, f.altura]).toEqual([100, 100])
    const c = contornoDaFigura(f)
    expect(c).toHaveLength(LADOS_DO_CIRCULO)
    expect(areaDe(c) / (Math.PI * 50 * 50)).toBeGreaterThan(0.99)
    expect(pontoNoPoligono(50, 50, c)).toBe(true)
    // o círculo não mostra cantos para mover; retângulo e triângulo mostram
    expect(LADOS_DO_CIRCULO).toBeGreaterThan(MAX_CANTOS_EDITAVEIS)
    expect(temCantosEditaveis(c)).toBe(false)
    expect(temCantosEditaveis(contornoDaFigura(figuraDaCaixa('retangulo', [0, 0], [9, 9])))).toBe(true)
  })

  it('mover: a figura vai inteira, sem mudar de tamanho', () => {
    const f = moverPara(figuraNoPonto('retangulo', 100, 100, 100), [500, 400])
    expect(contornoDaFigura(f)).toEqual([[450, 365], [550, 365], [550, 435], [450, 435]])
  })

  it('tamanho: o canto oposto fica parado; não fica menor que o mínimo; o círculo fica redondo', () => {
    const f = figuraDaCaixa('retangulo', [0, 0], [100, 100])
    const g = arrastarTamanho(f, [300, 50], 10)
    expect(contornoDaFigura(g)).toEqual([[0, 0], [300, 0], [300, 50], [0, 50]])
    const pequeno = arrastarTamanho(f, [1, 1], 10)
    expect([pequeno.largura, pequeno.altura]).toEqual([10, 10])
    const bola = arrastarTamanho(figuraDaCaixa('circulo', [0, 0], [100, 100]), [300, 50], 10)
    expect([bola.largura, bola.altura]).toEqual([300, 300])
  })

  it('tamanho de figura girada: o canto oposto continua parado', () => {
    const f = { ...figuraNoPonto('retangulo', 200, 200, 100), angulo: Math.PI / 6 }
    const oposto = contornoDaFigura(f)[0]
    const g = arrastarTamanho(f, alcas(f, 20).tamanho.map((v) => v + 40) as [number, number], 5)
    perto(contornoDaFigura(g)[0], oposto)
    expect(g.angulo).toBe(f.angulo)
    expect(g.largura).toBeGreaterThan(f.largura)
  })

  it('girar: a alça vai para o lado e a figura gira; perto de um ângulo reto, gruda nele', () => {
    const f = figuraNoPonto('retangulo', 0, 0, 100)
    // alça à direita do centro = 90°
    expect(grausDaFigura(girarPara(f, [100, 0]))).toBe(90)
    // um pouco fora de 45° gruda em 45°
    const quase = girarPara(f, [Math.cos(-Math.PI / 4 + 0.03) * 100, Math.sin(-Math.PI / 4 + 0.03) * 100])
    expect(grausDaFigura(quase)).toBe(45)
    // longe de um múltiplo de 15°: fica onde a pessoa soltou
    expect(grausDaFigura(girarPara(f, [Math.cos(-Math.PI / 2 + 0.6) * 100, Math.sin(-Math.PI / 2 + 0.6) * 100]))).toBe(34)
    // girado 90°: o retângulo de 100 x 70 fica de pé (70 x 100)
    const c = contornoDaFigura(girarPara(f, [100, 0]))
    const xs = c.map((p) => p[0])
    const ys = c.map((p) => p[1])
    expect(Math.round(Math.max(...xs) - Math.min(...xs))).toBe(70)
    expect(Math.round(Math.max(...ys) - Math.min(...ys))).toBe(100)
  })

  it('alças: acha a tocada; longe de todas, nenhuma', () => {
    const f = figuraNoPonto('retangulo', 100, 100, 100)
    const a = alcas(f, 30)
    expect(a.mover).toEqual([100, 100])
    perto(a.tamanho, [150, 135])
    perto(a.girar, [100, 35])
    expect(alcaPerto(f, 30, [103, 98], 15)).toBe('mover')
    expect(alcaPerto(f, 30, [148, 138], 15)).toBe('tamanho')
    expect(alcaPerto(f, 30, [100, 40], 15)).toBe('girar')
    expect(alcaPerto(f, 30, [300, 300], 15)).toBeNull()
  })

  it('figura pequena: as alças de tamanho e de girar se afastam do centro e o arrasto não dá salto', () => {
    const f = figuraNoPonto('circulo', 0, 0, 20)
    const a = alcas(f, 10, 50)
    expect(Math.hypot(a.tamanho[0], a.tamanho[1])).toBeCloseTo(50, 5)
    expect(Math.hypot(a.girar[0], a.girar[1])).toBeGreaterThanOrEqual(50)
    // soltar a alça onde ela está: a figura fica igual
    const igual = arrastarAlcaDeTamanho(f, a.tamanho, 1, 50)
    expect([igual.cx, igual.cy, igual.largura]).toEqual([0, 0, 20].map((v) => expect.closeTo(v, 5)))
    // levar a alça 30 para a direita e 30 para baixo: a figura cresce 30
    const maior = arrastarAlcaDeTamanho(f, [a.tamanho[0] + 30, a.tamanho[1] + 30], 1, 50)
    expect(maior.largura).toBeCloseTo(50, 5)
    // figura grande: a alça fica no canto, como antes
    const g = figuraNoPonto('retangulo', 0, 0, 200)
    perto(alcas(g, 10, 50).tamanho, [100, 70])
    expect(alcaPerto(f, 10, a.tamanho, 5, 50)).toBe('tamanho')
  })

  it('trocar o tipo: fica no lugar; para círculo, fica redondo', () => {
    const f = figuraNoPonto('retangulo', 50, 50, 100)
    const t = trocarTipo(f, 'triangulo')
    expect([t.cx, t.cy, t.largura, t.altura]).toEqual([50, 50, 100, 70])
    const c = trocarTipo(f, 'circulo')
    expect([c.largura, c.altura]).toEqual([100, 100])
  })
})
