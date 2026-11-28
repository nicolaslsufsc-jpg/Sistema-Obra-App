// Figuras prontas para marcar a área do caminhão (28/11/2026, pedido do Nicolas: "botar figuras
// que a pessoa possa colocar, tipo quadrado, triângulo, bola"). Só contas; quem desenha e grava é
// a tela (TelaMapa).
//
// A figura só existe enquanto a pessoa ajusta (mover, tamanho, girar). Ao salvar, vira uma área
// igual às outras: o contorno é um polígono (o círculo vira um polígono de muitos lados), no mesmo
// formato de hoje. Não precisa de migração e o aparelho com versão antiga lê sem saber que foi
// figura.
//
// Coordenadas em px da planta (y para baixo, como o resto do módulo). Ângulo em radianos.

import type { Ponto } from './geometria'

export type TipoFigura = 'retangulo' | 'triangulo' | 'circulo'

export const TIPOS_DE_FIGURA: readonly TipoFigura[] = ['retangulo', 'triangulo', 'circulo']

export const NOME_DA_FIGURA: Record<TipoFigura, string> = {
  retangulo: 'Retângulo',
  triangulo: 'Triângulo',
  circulo: 'Círculo',
}

export interface Figura {
  tipo: TipoFigura
  /** centro */
  cx: number
  cy: number
  largura: number
  altura: number
  angulo: number
}

/**
 * Lados do círculo gravado. Mais de 40 (MAX_CANTOS_EDITAVEIS): o círculo não mostra cantos para
 * mover, que num polígono de tantos lados só atrapalhariam.
 */
export const LADOS_DO_CIRCULO = 48

/** Ângulo que "gruda" quando o giro passa perto (múltiplos de 15°), para deixar reto fácil. */
const PASSO_DO_GIRO = Math.PI / 12
const IMA_DO_GIRO = (3 * Math.PI) / 180

const arred = (v: number) => Math.round(v * 10) / 10

/** Ponto local da figura (em volta do centro, sem giro) levado para a planta. */
function naPlanta(f: Figura, x: number, y: number): Ponto {
  const c = Math.cos(f.angulo)
  const s = Math.sin(f.angulo)
  return [f.cx + x * c - y * s, f.cy + x * s + y * c]
}

/** Ponto da planta levado para o local da figura (sem giro, em volta do centro). */
function noLocal(f: Figura, p: Ponto): Ponto {
  const c = Math.cos(f.angulo)
  const s = Math.sin(f.angulo)
  const dx = p[0] - f.cx
  const dy = p[1] - f.cy
  return [dx * c + dy * s, -dx * s + dy * c]
}

/** Figura que cabe na caixa entre dois pontos (o começo e o fim do arrasto), sem giro. */
export function figuraDaCaixa(tipo: TipoFigura, a: Ponto, b: Ponto): Figura {
  let largura = Math.abs(b[0] - a[0])
  let altura = Math.abs(b[1] - a[1])
  if (tipo === 'circulo') largura = altura = Math.max(largura, altura)
  // o círculo cresce a partir do ponto de começo, para o lado do arrasto
  const sx = b[0] >= a[0] ? 1 : -1
  const sy = b[1] >= a[1] ? 1 : -1
  return { tipo, cx: a[0] + (sx * largura) / 2, cy: a[1] + (sy * altura) / 2, largura, altura, angulo: 0 }
}

/** Figura de um tamanho, com o centro no ponto (o toque no botão põe uma no meio da tela). */
export function figuraNoPonto(tipo: TipoFigura, cx: number, cy: number, tamanho: number): Figura {
  return { tipo, cx, cy, largura: tamanho, altura: tipo === 'circulo' ? tamanho : tamanho * 0.7, angulo: 0 }
}

/** Troca o tipo e fica no mesmo lugar (o círculo fica redondo). */
export function trocarTipo(f: Figura, tipo: TipoFigura): Figura {
  if (tipo !== 'circulo') return { ...f, tipo }
  const d = Math.max(f.largura, f.altura)
  return { ...f, tipo, largura: d, altura: d }
}

/** O contorno a gravar, como o de uma área desenhada (px da planta, uma casa decimal). */
export function contornoDaFigura(f: Figura): Ponto[] {
  const w = f.largura / 2
  const h = f.altura / 2
  let local: Array<[number, number]>
  if (f.tipo === 'retangulo') local = [[-w, -h], [w, -h], [w, h], [-w, h]]
  else if (f.tipo === 'triangulo') local = [[0, -h], [w, h], [-w, h]]
  else local = Array.from({ length: LADOS_DO_CIRCULO }, (_, i) => {
    const a = (i / LADOS_DO_CIRCULO) * Math.PI * 2
    return [Math.cos(a) * w, Math.sin(a) * h]
  })
  return local.map(([x, y]) => {
    const [px, py] = naPlanta(f, x, y)
    return [arred(px), arred(py)] as Ponto
  })
}

export type Alca = 'mover' | 'tamanho' | 'girar'

/** Canto local da alça de tamanho: o canto da caixa, afastado do centro até `afastar` (figura pequena). */
function cantoDaAlca(f: Figura, afastar: number): Ponto {
  const w = f.largura / 2
  const h = f.altura / 2
  const d = Math.hypot(w, h)
  const k = d > 0 && d < afastar ? afastar / d : 1
  return [w * k, h * k]
}

/**
 * Onde ficam as três alças: no centro (mover), no canto de baixo à direita da caixa (tamanho) e
 * acima da figura (girar). `folga` = distância da alça de girar até a borda; `afastar` = distância
 * mínima da alça de tamanho até o centro (na figura pequena as alças não ficam uma em cima da
 * outra). Tudo em px da planta.
 */
export function alcas(f: Figura, folga: number, afastar = 0): Record<Alca, Ponto> {
  const [tx, ty] = cantoDaAlca(f, afastar)
  return {
    mover: [f.cx, f.cy],
    tamanho: naPlanta(f, tx, ty),
    girar: naPlanta(f, 0, -f.altura / 2 - Math.max(folga, afastar - f.altura / 2)),
  }
}

/**
 * Arrastar a alça de tamanho (que pode estar afastada do canto) até o ponto: desconta o
 * afastamento, para a figura não dar um salto quando a alça mal saiu do lugar.
 */
export function arrastarAlcaDeTamanho(f: Figura, p: Ponto, minimo: number, afastar: number): Figura {
  const [tx, ty] = cantoDaAlca(f, afastar)
  const alca = naPlanta(f, tx, ty)
  const canto = naPlanta(f, f.largura / 2, f.altura / 2)
  return arrastarTamanho(f, [p[0] - (alca[0] - canto[0]), p[1] - (alca[1] - canto[1])], minimo)
}

/** A alça mais perto do ponto, até `alcance` (px da planta); null se nenhuma. */
export function alcaPerto(f: Figura, folga: number, p: Ponto, alcance: number, afastar = 0): Alca | null {
  let melhor: Alca | null = null
  let menor = alcance
  for (const [nome, q] of Object.entries(alcas(f, folga, afastar)) as Array<[Alca, Ponto]>) {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (d <= menor) {
      menor = d
      melhor = nome
    }
  }
  return melhor
}

/** Move a figura para o centro ficar no ponto. */
export function moverPara(f: Figura, p: Ponto): Figura {
  return { ...f, cx: p[0], cy: p[1] }
}

/**
 * Arrastar a alça de tamanho até o ponto: o canto oposto fica parado. `minimo` = menor lado, em px
 * da planta (a figura não vira um traço).
 */
export function arrastarTamanho(f: Figura, p: Ponto, minimo: number): Figura {
  const oposto = naPlanta(f, -f.largura / 2, -f.altura / 2)
  const [dx, dy] = noLocal({ ...f, cx: oposto[0], cy: oposto[1] }, p)
  let largura = Math.max(minimo, Math.abs(dx))
  let altura = Math.max(minimo, Math.abs(dy))
  if (f.tipo === 'circulo') largura = altura = Math.max(largura, altura)
  const sx = dx >= 0 ? 1 : -1
  const sy = dy >= 0 ? 1 : -1
  const [cx, cy] = naPlanta({ ...f, cx: oposto[0], cy: oposto[1] }, (sx * largura) / 2, (sy * altura) / 2)
  return { ...f, cx, cy, largura, altura }
}

/** Arrastar a alça de girar até o ponto: a figura gira em volta do centro. */
export function girarPara(f: Figura, p: Ponto): Figura {
  // a alça fica "acima" (local 0, -y): o ângulo é o da direção centro → ponto, mais 90°
  let a = Math.atan2(p[1] - f.cy, p[0] - f.cx) + Math.PI / 2
  const reto = Math.round(a / PASSO_DO_GIRO) * PASSO_DO_GIRO
  if (Math.abs(a - reto) <= IMA_DO_GIRO) a = reto
  // entre -180° e 180°
  a = Math.atan2(Math.sin(a), Math.cos(a))
  return { ...f, angulo: Math.abs(a) < 1e-9 ? 0 : a }
}

/** Ângulo em graus inteiros, para mostrar na barra. */
export function grausDaFigura(f: Figura): number {
  const g = Math.round((f.angulo * 180) / Math.PI)
  return g === -0 ? 0 : g
}
