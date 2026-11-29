// Mapa do canteiro, rodada de 29/11/2026: texto livre, seta e linha, setor colorido com canto livre,
// travar, refazer, busca na paleta, legenda e migração do formato guardado.
import { describe, expect, it } from 'vitest'
import { pranchaDoMapa, svgDaLegenda, svgDoItem } from './exportar'
import { CATEGORIAS, FIGURAS, figuraPorId, semAcento } from './figuras'
import {
  ALTURA_EM_BRANCO,
  LARGURA,
  TEXTO,
  VERSAO_DOS_ITENS,
  alternarFundo,
  alturaDoItem,
  apagar,
  aplicar,
  colorir,
  desfazer,
  doItem,
  duplicar,
  escalar,
  girar,
  itemNoPonto,
  larguraDoItem,
  legendaDe,
  limparItens,
  migrarItens,
  mover,
  moverPonto,
  mudarLetra,
  novoHistorico,
  paraFrente,
  podeDesfazer,
  podeRefazer,
  posicionar,
  proximaLetra,
  puxarCantoDoSetor,
  redimensionar,
  refazer,
  renomear,
  tracar,
  travar,
  type ItemCanteiro,
} from './logica'

const folha = { largura: LARGURA, altura: ALTURA_EM_BRANCO }

describe('texto livre', () => {
  const [texto] = posicionar([], TEXTO, 400, 300, folha, 't')

  it('nasce "Texto", médio, preto e com fundo branco, no ponto tocado', () => {
    expect(texto).toEqual({ id: 't', tipo: 'texto', x: 400, y: 300, giro: 0, tamanho: 0, nome: 'Texto', letra: 'm', cor: 'preto', fundo: true })
  })

  it('o texto é o nome: muda ao escrever, e apagar tudo não deixa um texto invisível', () => {
    expect(renomear([texto], 't', '  Entrada   de  pedestres ')[0].nome).toBe('Entrada de pedestres')
    expect(renomear([texto], 't', '   ')[0].nome).toBe('Texto')
  })

  it('tamanho P, M, G em roda; a caixa cresce com a letra e com o texto', () => {
    expect([proximaLetra('p'), proximaLetra('m'), proximaLetra('g'), proximaLetra(undefined)]).toEqual(['m', 'g', 'p', 'g'])
    const p = mudarLetra([texto], 't', 'p')[0]
    const g = mudarLetra([texto], 't', 'g')[0]
    expect(alturaDoItem(g)).toBeGreaterThan(alturaDoItem(p))
    expect(larguraDoItem(g)).toBeGreaterThan(larguraDoItem(p))
    expect(larguraDoItem(renomear([texto], 't', 'Texto bem mais comprido')[0])).toBeGreaterThan(larguraDoItem(texto))
    // o texto não muda de tamanho pelos botões das figuras
    expect(escalar([texto], 't', 2)[0]).toEqual(texto)
    expect(redimensionar([texto], 't', 300)[0]).toEqual(texto)
  })

  it('cor, fundo e giro; o desenho sai na cor, girado e com o texto escapado', () => {
    let l = colorir([texto], 't', 'vermelho')
    l = girar(l, 't', 30)
    l = renomear(l, 't', 'Carga <pesada> & cia')
    const com = svgDoItem(l[0])
    expect(com).toContain('<g transform="translate(400 300) rotate(30)">')
    expect(com).toContain('<rect')
    expect(com).toContain('fill="#c62828"')
    expect(com).toContain('Carga &lt;pesada&gt; &amp; cia')
    const sem = svgDoItem(alternarFundo(l, 't')[0])
    expect(sem).not.toContain('<rect')
    // sem fundo, o contorno branco mantém o texto legível em cima da planta
    expect(sem).toContain('paint-order="stroke"')
  })

  it('o toque pega o texto (ele fica por cima das figuras)', () => {
    let l = posicionar([], 'container_escritorio', 400, 300, folha, 'c')
    l = [...l, texto]
    expect(itemNoPonto(l, 400, 300)?.id).toBe('t')
    expect(itemNoPonto(l, 400 + larguraDoItem(texto) / 2 + 10, 300)?.id).toBe('c')
  })
})

describe('seta e linha', () => {
  it('seta: linha cheia com ponta; linha: cheia, sem ponta; caminho: tracejado com ponta', () => {
    const pontos: [number, number][] = [[100, 100], [300, 100]]
    const seta = tracar([], 'seta', pontos, folha, 's')[0]
    const linha = tracar([], 'linha', pontos, folha, 'l')[0]
    const caminho = tracar([], 'caminho', pontos, folha, 'c')[0]
    expect([seta.nome, linha.nome]).toEqual(['Seta', 'Linha'])
    const ponta = (svg: string) => (svg.match(/Z"/g) ?? []).length
    expect(ponta(svgDoItem(seta))).toBe(1)
    expect(ponta(svgDoItem(linha))).toBe(0)
    expect(svgDoItem(seta)).not.toContain('stroke-dasharray')
    expect(svgDoItem(caminho)).toContain('stroke-dasharray')
  })

  it('pega-se pela linha, como o caminho, e o ponto se arrasta', () => {
    const l = tracar([], 'linha', [[100, 100], [300, 100]], folha, 'l')
    expect(itemNoPonto(l, 200, 102)?.id).toBe('l')
    expect(itemNoPonto(l, 200, 110, 14)?.id).toBe('l')
    expect(itemNoPonto(l, 200, 140)).toBeUndefined()
    expect(moverPonto(l, 'l', 1, 300, 400, folha)[0].pontos).toEqual([[100, 100], [300, 400]])
  })
})

describe('retângulo de setor', () => {
  const [setor] = posicionar([], 'setor', 500, 300, folha, 's')

  it('nasce azul, com altura própria, e troca de cor', () => {
    expect(setor).toMatchObject({ tipo: 'setor', cor: 'azul', tamanho: 220, alto: 132, nome: 'Retângulo (setor)' })
    expect(svgDoItem(colorir([setor], 's', 'verde')[0])).toContain('stroke="#2e8b4a"')
  })

  it('canto puxado: o canto oposto fica parado e largura e altura mudam cada uma por si', () => {
    const oposto = doItem(setor, -setor.tamanho / 2, -alturaDoItem(setor) / 2)
    // canto de baixo à direita (610, 366) levado para (700, 380): 90 a mais de largura, 14 de altura
    const s2 = puxarCantoDoSetor([setor], 's', 700, 380)[0]
    expect(s2.tamanho).toBe(310)
    expect(s2.alto).toBe(146)
    const oposto2 = doItem(s2, -s2.tamanho / 2, -alturaDoItem(s2) / 2)
    expect(oposto2[0]).toBeCloseTo(oposto[0], 0)
    expect(oposto2[1]).toBeCloseTo(oposto[1], 0)
    // girado 90°, a conta continua certa
    const girado = girar([setor], 's', 90)[0]
    const antes = doItem(girado, -girado.tamanho / 2, -alturaDoItem(girado) / 2)
    const depois = puxarCantoDoSetor([girado], 's', 400, 700)[0]
    const fixo = doItem(depois, -depois.tamanho / 2, -alturaDoItem(depois) / 2)
    expect(fixo[0]).toBeCloseTo(antes[0], 0)
    expect(fixo[1]).toBeCloseTo(antes[1], 0)
  })

  it('aumentar e diminuir mantêm a proporção do setor', () => {
    const maior = escalar([setor], 's', 1.5)[0]
    expect(maior.tamanho).toBe(330)
    expect(maior.alto).toBe(198)
  })
})

describe('travar', () => {
  const base = posicionar([], 'grua', 300, 300, folha, 'g')
  const travada = travar(base, 'g', true)

  it('travado não se move, não gira, não muda e não se apaga', () => {
    expect(travada[0].travado).toBe(true)
    expect(mover(travada, 'g', 500, 500, folha)).toEqual(travada)
    expect(girar(travada, 'g', 45)).toEqual(travada)
    expect(escalar(travada, 'g', 2)).toEqual(travada)
    expect(renomear(travada, 'g', 'Outra')).toEqual(travada)
    expect(colorir(travada, 'g', 'verde')).toEqual(travada)
    expect(apagar(travada, 'g')).toEqual(travada)
  })

  it('destravar devolve tudo; a cópia de um travado nasce solta; a ordem muda mesmo travado', () => {
    const solta = travar(travada, 'g', false)
    expect(solta).toEqual(base)
    expect(mover(solta, 'g', 500, 500, folha)[0].x).toBe(500)
    const copia = duplicar(travada, 'g', 'g2', folha)[1]
    expect(copia.travado).toBeUndefined()
    const duas = [...travada, ...posicionar([], 'betoneira', 0, 0, folha, 'b')]
    expect(paraFrente(duas, 'g').map((i) => i.id)).toEqual(['b', 'g'])
  })

  it('traçado travado: o ponto não sai do lugar', () => {
    const l = travar(tracar([], 'seta', [[0, 0], [100, 0]], folha, 's'), 's', true)
    expect(moverPonto(l, 's', 1, 500, 500, folha)).toEqual(l)
  })
})

describe('refazer', () => {
  it('refaz o que foi desfeito, na ordem; passo novo apaga o que dava para refazer', () => {
    let h = novoHistorico()
    h = aplicar(h, posicionar(h.atual, 'grua', 100, 100, folha, 'a'))
    h = aplicar(h, posicionar(h.atual, 'betoneira', 200, 200, folha, 'b'))
    expect(podeRefazer(h)).toBe(false)
    h = desfazer(desfazer(h))
    expect(h.atual).toEqual([])
    expect(podeRefazer(h)).toBe(true)
    h = refazer(h)
    expect(h.atual.map((i) => i.id)).toEqual(['a'])
    h = refazer(h)
    expect(h.atual.map((i) => i.id)).toEqual(['a', 'b'])
    expect(refazer(h)).toBe(h)
    h = desfazer(h)
    h = aplicar(h, posicionar(h.atual, 'extintor', 50, 50, folha, 'c'))
    expect(podeRefazer(h)).toBe(false)
    expect(podeDesfazer(h)).toBe(true)
  })
})

describe('legenda e PDF com as novidades', () => {
  it('setor por cor e nome, seta e linha nas linhas, texto livre fora', () => {
    let l: ItemCanteiro[] = posicionar([], 'setor', 200, 200, folha, 's1')
    l = renomear(l, 's1', 'Estoque')
    l = posicionar(l, 'setor', 600, 200, folha, 's2')
    l = colorir(renomear(l, 's2', 'Área de risco'), 's2', 'vermelho')
    l = tracar(l, 'seta', [[0, 0], [100, 0]], folha, 'a')
    l = tracar(l, 'linha', [[0, 50], [100, 50]], folha, 'b')
    l = posicionar(l, 'norte', 900, 60, folha, 'n')
    l = posicionar(l, TEXTO, 500, 500, folha, 't')
    const legenda = legendaDe(l)
    expect(legenda.map((x) => x.nome)).toEqual(['Norte', 'Seta', 'Linha', 'Estoque', 'Área de risco'])
    expect(legenda.find((x) => x.nome === 'Área de risco')?.cor).toBe('vermelho')
    // o norte nasce sem nome escrito na folha
    expect(l.find((i) => i.id === 'n')?.nome).toBe('')
    expect(svgDaLegenda(legenda, 0, 0, 400, 2).svg).toContain('stroke="#c62828"')
  })

  it('a prancha (PNG e PDF) leva os ícones novos e os textos', () => {
    let l = posicionar([], 'retroescavadeira', 300, 300, folha, 'r')
    l = posicionar(l, TEXTO, 500, 500, folha, 't')
    l = renomear(l, 't', 'Saída de emergência')
    const svg = pranchaDoMapa({ folha, itens: l, titulo: 'Mapa do canteiro · Obra Exemplo' }, 'a4').svg()
    expect(svg).toContain(figuraPorId('retroescavadeira')!.svg.slice(0, 40))
    expect(svg).toContain('>Saída de emergência</text>')
    expect(svg).toContain('>Retroescavadeira</text>')
  })
})

describe('busca e categorias da paleta', () => {
  it('a busca não liga para acento nem maiúscula', () => {
    expect(semAcento('  Caçamba de Entulho ')).toBe('cacamba de entulho')
    const achadas = FIGURAS.filter((f) => semAcento(f.nome).includes(semAcento('cacamba'))).map((f) => f.id)
    expect(achadas).toEqual(['cacamba_entulho'])
  })

  it('as seis categorias pedidas, mais a de desenhar', () => {
    expect(CATEGORIAS.map((c) => c.id)).toEqual(['desenhar', 'equipamentos', 'materiais', 'instalacoes', 'seguranca', 'circulacao', 'utilidades'])
    // a maior categoria cabe em duas filas de 9 no tablet
    for (const c of CATEGORIAS) expect(FIGURAS.filter((f) => f.categoria === c.id).length, c.id).toBeLessThanOrEqual(12)
  })
})

describe('migração do formato guardado (versão 1 → 2)', () => {
  const v1 = [
    { id: 's', tipo: 'setor', x: 500, y: 300, giro: 0, tamanho: 200, nome: 'Setor A' },
    { id: 'g', tipo: 'grua', x: 100, y: 100, giro: 15, tamanho: 150, nome: 'Grua 1' },
    { id: 'c', tipo: 'caminho', x: 0, y: 0, giro: 0, tamanho: 0, nome: 'Rota', pontos: [[0, 0], [100, 0]], cor: 'azul' },
  ]

  it('o setor ganha a cor e a altura que tinha na tela; o resto passa igual; rodar de novo não muda', () => {
    const v2 = migrarItens(v1) as ItemCanteiro[]
    expect(v2[0]).toEqual({ ...v1[0], cor: 'azul', alto: 120 })
    expect(v2[1]).toEqual(v1[1])
    expect(v2[2]).toEqual(v1[2])
    expect(migrarItens(v2)).toEqual(v2)
    expect(VERSAO_DOS_ITENS).toBe(2)
  })

  it('na leitura, nada do que estava desenhado se perde', () => {
    const lidos = limparItens(v1)
    expect(lidos.map((i) => i.id)).toEqual(['s', 'g', 'c'])
    expect(lidos[0]).toMatchObject({ cor: 'azul', alto: 120, nome: 'Setor A' })
    expect(lidos[1]).toEqual(v1[1])
  })

  it('texto e trava guardados voltam; texto vazio ou estragado não entra', () => {
    const lidos = limparItens([
      { id: 't', tipo: 'texto', x: 1, y: 2, giro: 0, tamanho: 0, nome: 'Oi', letra: 'g', cor: 'roxo', fundo: true, travado: true },
      { id: 'u', tipo: 'texto', x: 1, y: 2, giro: 0, tamanho: 0, nome: '   ' },
      { id: 'v', tipo: 'texto', x: 'a', y: 2, giro: 0, tamanho: 0, nome: 'x' },
      { id: 'w', tipo: 'texto', x: 1, y: 2, giro: 0, tamanho: 0, nome: 'Sem letra', letra: 'gigante', cor: 'rosa' },
    ])
    expect(lidos.map((i) => i.id)).toEqual(['t', 'w'])
    expect(lidos[0]).toMatchObject({ letra: 'g', cor: 'roxo', fundo: true, travado: true })
    expect(lidos[1]).toMatchObject({ letra: 'm', cor: 'preto', fundo: false })
  })
})

describe('SVG bem formado (a imagem exportada é XML: um atributo repetido derruba o PNG e o PDF)', () => {
  /** Etiquetas com o mesmo atributo duas vezes (o navegador perdoa na tela, mas não na imagem). */
  const repetidos = (svg: string) =>
    [...svg.matchAll(/<[a-zA-Z]+((?:\s+[a-zA-Z:-]+="[^"]*")*)\s*\/?>/g)].filter((m) => {
      const nomes = [...m[1].matchAll(/([a-zA-Z:-]+)=/g)].map((a) => a[1])
      return new Set(nomes).size !== nomes.length
    }).map((m) => m[0])

  it('nenhuma figura, nenhum item novo e nenhuma prancha com atributo repetido', () => {
    for (const f of FIGURAS) expect(repetidos(f.svg), f.id).toEqual([])
    let l: ItemCanteiro[] = FIGURAS.reduce<ItemCanteiro[]>((acc, f, k) => posicionar(acc, f.id, 20 * k, 300, folha, f.id), [])
    l = posicionar(l, TEXTO, 500, 500, folha, 't')
    l = alternarFundo(l, 't')
    l = posicionar(l, TEXTO, 500, 600, folha, 't2')
    l = tracar(l, 'seta', [[0, 0], [100, 0]], folha, 'a')
    l = tracar(l, 'linha', [[0, 50], [100, 50]], folha, 'b')
    l = tracar(l, 'caminho', [[0, 90], [100, 90]], folha, 'c')
    l = tracar(l, 'area', [[0, 0], [100, 0], [50, 80]], folha, 'd')
    expect(repetidos(pranchaDoMapa({ folha, itens: l, titulo: 'T' }, 'a4').svg())).toEqual([])
    expect(repetidos(pranchaDoMapa({ folha, itens: l, titulo: 'T' }, 'imagem').svg())).toEqual([])
  })
})
