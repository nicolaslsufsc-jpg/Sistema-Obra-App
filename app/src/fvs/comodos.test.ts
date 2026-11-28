import { describe, expect, it } from 'vitest'
import { casaComodo, textoDoComodo } from './busca'
import { ambientesSemTipo, comodoGuardado, fichaValeNoLocal, lembrarComodo, nomeComComodo, nomeDaPeca } from './comodos'
import { listarReprovacoes } from './reprovacoes'

describe('nome do cômodo do ambiente', () => {
  const sala = { comodo: 'Living / Cozinha', grupo: 'Apto 303' }

  it('a busca da planta acha pelo cômodo e o apartamento, sem acento e sem espaço', () => {
    expect(textoDoComodo(sala)).toBe('Living / Cozinha - Apto 303')
    for (const t of ['Living / Cozinha - Apto 303', 'living/cozinha 303', '303 LIVING COZINHA', 'livingcozinhaapto303']) expect(casaComodo(sala, t)).toBe(2)
    for (const t of ['living 303', '303 liv', 'Apto 303 living']) expect(casaComodo(sala, t)).toBe(1)
    expect(casaComodo(sala, 'living')).toBe(0) // há um em cada apartamento
    expect(casaComodo(sala, 'li 303')).toBe(0) // pouco texto
    expect(casaComodo(sala, 'living 304')).toBe(0)
    expect(casaComodo(sala, 'cozinha 303')).toBe(0) // é pelo começo do nome
    expect(casaComodo({ grupo: 'Apto 303' }, '303')).toBe(0)
    expect(textoDoComodo({ grupo: 'Apto 303' })).toBeUndefined()
    expect(casaComodo({ comodo: 'Suíte 01', grupo: 'Apto 303' }, 'suite 01 303')).toBe(2)
    // recinto das instalações (RC-nn, 28/11/2026): na área comum, acha só pelo nome
    const recinto = { nome: 'RC-02', comodo: 'Casa de bombas', grupo: 'Área comum' }
    expect(casaComodo(recinto, 'casa de bombas')).toBe(2)
    expect(casaComodo(recinto, 'casa')).toBe(1)
    expect(casaComodo(recinto, 'ca')).toBe(0)
    expect(casaComodo({ ...recinto, nome: 'AC-01' }, 'casa de bombas')).toBe(0) // ambiente comum segue a regra do apartamento
  })

  it('as listas mostram "303-03 · Living" e só o número quando não há nome', () => {
    expect(nomeComComodo('303-03', 'Living')).toBe('303-03 · Living')
    expect(nomeComComodo('303-03')).toBe('303-03')
    lembrarComodo('a1', 'Living')
    expect(comodoGuardado('a1')).toBe('Living')
    expect(nomeDaPeca({ id: 'a1', nome: '303-03' })).toBe('303-03 · Living')
    lembrarComodo('a1', undefined) // pacote novo sem o nome: esquece
    expect(nomeDaPeca({ id: 'a1', nome: '303-03' })).toBe('303-03')
  })

  it('a lista de reprovações leva o nome do cômodo', () => {
    lembrarComodo('a2', 'Suíte 01')
    const ficha = { id: 'f1', codigo: 'EXE-PVS-ALV', titulo: 'Alvenaria', revisao: 0, aplica_a: ['A'], itens: [{ n: 1, etapa: 'MARCAÇÃO', titulo: 'Primeira fiada' }] }
    const ev = { id: 'e1', elemento_id: 'a2', ficha_id: 'f1', item: 1, resultado: 'NC', rodada: 1, criado_em_dispositivo: '2026-11-18T10:00:00Z', usuario_id: 'u' }
    const linhas = listarReprovacoes({
      pecas: [{ id: 'a2', tipo: 'A', nome: '303-01', pavimento_id: 'pv' }],
      eventosDe: new Map([['a2', [ev as never]]]),
      fichaPorId: new Map([['f1', ficha as never]]),
      fichasCampoDe: new Map(),
      fotosDe: new Map(),
      quem: () => 'você',
    })
    expect(linhas.map((l) => l.pecaNome)).toEqual(['303-01 · Suíte 01'])
  })
})

describe('ficha × tipo de cômodo', () => {
  const suite = { tipo: 'A', comodo: 'Suíte 01', sem_fichas: ['EXE-024'] }
  it('a ficha que a tabela tirou do cômodo não vale nele; as outras valem', () => {
    expect(fichaValeNoLocal(suite, 'EXE-024')).toBe(false)
    expect(fichaValeNoLocal(suite, 'EXE-027')).toBe(true)
  })
  it('sem ficha escolhida, sem a lista ou fora do ambiente: vale, como antes', () => {
    expect(fichaValeNoLocal(suite, undefined)).toBe(true)
    expect(fichaValeNoLocal({ tipo: 'A' }, 'EXE-024')).toBe(true)
    expect(fichaValeNoLocal({ tipo: 'P', sem_fichas: ['EXE-024'] }, 'EXE-024')).toBe(true)
  })
})

describe('cômodo sem tipo (25/11/2026)', () => {
  const A = (grupo: string, comodo?: string, sem_fichas?: string[]) => ({ tipo: 'A', grupo, ...(comodo ? { comodo } : {}), ...(sem_fichas ? { sem_fichas } : {}) })

  it('sem nome num apartamento em que os outros cômodos têm nome, numa planta com a tabela', () => {
    const el = {
      s: A('Apto 201', 'Suíte 01', ['EXE-024']),
      x: A('Apto 201'),
      y: A('Apto 202'), // apartamento sem nenhum nome: como antes
      z: A('Apto 202'),
      ac: A('Área comum', 'Escada'),
      q: { tipo: 'A', grupo: 'Apto 201', grade: 'escavacao' },
      p: { tipo: 'P', grupo: 'Apto 201' },
    }
    expect([...ambientesSemTipo(el)]).toEqual(['x'])
  })

  it('planta sem a tabela (nenhum sem_fichas) ou sem manifest: ninguém é sem tipo', () => {
    expect(ambientesSemTipo({ s: A('Apto 201', 'Suíte 01'), x: A('Apto 201') }).size).toBe(0)
    expect(ambientesSemTipo(undefined).size).toBe(0)
  })
})
