import { describe, expect, it } from 'vitest'
import { diferenca, itemNovo, linhaDaRevisao, numerar, problemasDoRascunho, proximaRevisao, proximoNumero, rascunhoDe, revisoesDe, textoDaMudanca } from './editor_ficha'
import type { Ficha } from '../situacao'

const R0: Ficha = {
  id: 'r0',
  codigo: 'EXE-PVS-ALV',
  titulo: 'Alvenaria',
  revisao: '0',
  aplica_a: ['A'],
  itens: [
    { n: 1, etapa: 'MARCAÇÃO', titulo: 'Primeira fiada' },
    { n: 2, etapa: 'ELEVAÇÃO', titulo: 'Prumo' },
    { n: 3, etapa: 'ELEVAÇÃO', titulo: 'Verga', descricao: 'Sobre portas' },
  ],
}
// revisão 1: o item 3 saiu
const R1: Ficha = {
  ...R0,
  id: 'r1',
  revisao: '1',
  itens: R0.itens.slice(0, 2),
}

describe('FVS no computador: editor de fichas (29/11/2026)', () => {
  it('revisão nova: o próximo nome, sem repetir', () => {
    expect(proximaRevisao(['0'])).toBe('1')
    expect(proximaRevisao(['0', '1', '2'])).toBe('3')
    expect(proximaRevisao(['R03', 'R01'])).toBe('R04')
    expect(proximaRevisao(['R09'])).toBe('R10')
    expect(proximaRevisao(['A'])).toBe('A.1')
    expect(proximaRevisao([])).toBe('0')
    expect(revisoesDe([R1, R0], 'EXE-PVS-ALV').map((f) => f.revisao)).toEqual(['0', '1'])
  })

  it('número de item nunca se reaproveita: o novo ganha o maior de todas as revisões + 1', () => {
    // na revisão 1 o maior é 2, mas o 3 já existiu na 0: o novo é 4
    expect(proximoNumero([R0, R1])).toBe(4)
    const r = rascunhoDe(R1)
    r.itens.push({ ...itemNovo('ELEVAÇÃO'), titulo: '  Encunhamento  ' }, { ...itemNovo('ELEVAÇÃO'), titulo: 'Limpeza' })
    expect(numerar(r, [R0, R1]).map((i) => [i.n, i.titulo])).toEqual([
      [1, 'Primeira fiada'],
      [2, 'Prumo'],
      [4, 'Encunhamento'],
      [5, 'Limpeza'],
    ])
  })

  it('texto mudado mantém o número; a diferença diz o quê', () => {
    const r = rascunhoDe(R0)
    r.titulo = 'Alvenaria de vedação'
    r.itens[1] = { ...r.itens[1], titulo: 'Prumo e planeza' }
    r.itens.splice(2, 1) // tira o 3
    r.itens.unshift({
      ...itemNovo('MARCAÇÃO'),
      titulo: 'Projeto na revisão vigente',
    })
    const itens = numerar(r, [R0])
    expect(itens.map((i) => i.n)).toEqual([4, 1, 2])
    const m = diferenca(R0, { titulo: r.titulo, itens })
    expect(m.map(textoDaMudanca)).toEqual([
      'Título da ficha: "Alvenaria" → "Alvenaria de vedação"',
      'Item 3 tirado: Verga (o número 3 não volta)',
      'Item 4 incluído: Projeto na revisão vigente (MARCAÇÃO)',
      'Item 2, texto: "Prumo" → "Prumo e planeza"',
    ])
    // trocar a ordem também aparece
    const trocada = diferenca(R1, { ...R1, itens: [R1.itens[1], R1.itens[0]] })
    expect(trocada).toEqual([{ tipo: 'ordem', ns: [2, 1] }])
    expect(diferenca(R1, R1)).toEqual([])
  })

  it('publicar: motivo obrigatório, item com texto, número que saiu não volta', () => {
    const r = rascunhoDe(R1)
    expect(problemasDoRascunho(r, R1, '')).toEqual(['Escreva o motivo da revisão.'])
    r.itens.push(itemNovo())
    expect(problemasDoRascunho(r, R1, 'Mudou o procedimento')).toEqual(['Item novo (3º da lista) está sem texto.'])
    r.itens.pop()
    r.itens.push({ n: 3, chave: 'x', etapa: '', titulo: 'Verga de volta' })
    expect(problemasDoRascunho(r, R1, 'Mudou o procedimento')).toEqual(['O item 3 saiu numa revisão anterior e o número não volta: inclua como item novo.'])
    expect(problemasDoRascunho({ titulo: ' ', itens: [] }, R1, 'ok ok')).toEqual(['A ficha precisa de título.', 'A ficha precisa de pelo menos um item.'])
  })

  it('a linha nova: revisão + 1, origem do app, o motivo, e o resto da ficha igual', () => {
    const r = rascunhoDe(R1)
    r.itens.push({ ...itemNovo('ELEVAÇÃO'), titulo: 'Encunhamento' })
    const l = linhaDaRevisao({ ...R1, tipo_modelo: 'AMBIENTES' }, r, [R0, R1], '  Incluir o encunhamento  ')
    expect(l).toMatchObject({
      codigo: 'EXE-PVS-ALV',
      titulo: 'Alvenaria',
      revisao: '2',
      tipo_modelo: 'AMBIENTES',
      aplica_a: ['A'],
      origem: 'app',
      motivo: 'Incluir o encunhamento',
    })
    expect((l.itens as { n: number }[]).map((i) => i.n)).toEqual([1, 2, 4])
    expect(JSON.stringify(l.itens)).not.toContain('chave')
  })
})
