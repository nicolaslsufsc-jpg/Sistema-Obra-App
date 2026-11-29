import { describe, expect, it } from 'vitest'
import { fichasVigentes, lotesDaObra, montarArvore, planoDoLote } from './arvore'
import { fvsPcParaQuem, podeConferirEmLote } from './ligado'
import type { EventoFvs, Ficha } from '../situacao'

const ALV0: Ficha = { id: 'alv0', codigo: 'EXE-PVS-ALV', titulo: 'Alvenaria', revisao: '0', aplica_a: ['A'], itens: [{ n: 1, etapa: 'MARCAÇÃO', titulo: 'Primeira fiada' }, { n: 2, etapa: 'ELEVAÇÃO', titulo: 'Prumo' }] }
const ALV1: Ficha = { ...ALV0, id: 'alv1', revisao: '1', itens: [...ALV0.itens, { n: 3, etapa: 'ELEVAÇÃO', titulo: 'Verga' }] }
const PIL: Ficha = { id: 'pil', codigo: 'EXE-PVS-P', titulo: 'Pilar', revisao: '0', aplica_a: ['P'], itens: [{ n: 1, etapa: 'FORMA', titulo: 'Prumo' }] }

let seq = 0
const ev = (local: string, ficha: string, item: number, resultado: EventoFvs['resultado'], quando: string, extra: Partial<EventoFvs> = {}): EventoFvs => ({
  id: `e${++seq}`,
  elemento_id: local,
  ficha_id: ficha,
  item,
  resultado,
  rodada: 1,
  observacao: null,
  lote_id: null,
  planta_id: null,
  usuario_id: 'u1',
  criado_em_dispositivo: quando,
  ...extra,
})

function dados(eventos: EventoFvs[], abertas: string[] = []) {
  const pecas = [
    { id: 'a1', pavimento_id: 'pv1', tipo: 'A', nome: '101-01', secao: null },
    { id: 'a2', pavimento_id: 'pv1', tipo: 'A', nome: '101-02', secao: null },
    { id: 'a3', pavimento_id: 'pv1', tipo: 'A', nome: '102-01', secao: null },
    { id: 'a4', pavimento_id: 'pv2', tipo: 'A', nome: '201-01', secao: null },
    { id: 'p1', pavimento_id: 'pv1', tipo: 'P', nome: 'P1', secao: null },
  ]
  const eventosDe = new Map<string, EventoFvs[]>()
  for (const e of eventos) eventosDe.set(e.elemento_id, [...(eventosDe.get(e.elemento_id) ?? []), e])
  return {
    pavimentos: [
      { id: 'pv2', nome: '2º pavimento', ordem: 2 },
      { id: 'pv1', nome: '1º pavimento', ordem: 1 },
    ],
    pecaPorId: new Map(pecas.map((p) => [p.id, p])),
    areaPorId: new Map(),
    eventosDe,
    fichaPorId: new Map([ALV0, ALV1, PIL].map((f) => [f.id, f])),
    fichasCampoDe: new Map(abertas.map((id) => [id, [{ id: 'fc' } as never]])),
    concretadas: new Set<string>(),
  }
}
const grupo = (id: string) => (id.startsWith('a1') || id.startsWith('a2') ? 'Apto 101' : id === 'a3' ? 'Apto 102' : 'Apto 201')

describe('FVS no computador: a obra por local (29/11/2026)', () => {
  it('a ficha vigente é a revisão mais nova; o local marcado na antiga fica nela', () => {
    expect(fichasVigentes([ALV0, ALV1, PIL]).map((f) => f.id)).toEqual(['alv1', 'pil'])
    const d = dados([ev('a1', 'alv0', 1, 'C', '2026-11-29T10:00:00Z'), ev('a2', 'alv1', 1, 'NC', '2026-11-29T10:05:00Z')])
    const arv = montarArvore(d, ALV1, grupo)
    expect(arv.map((p) => p.nome)).toEqual(['1º pavimento', '2º pavimento']) // pela ordem
    const pv1 = arv[0]
    expect(pv1.grupos.map((g) => g.nome)).toEqual(['Apto 101', 'Apto 102']) // o pilar não é desta ficha
    const [a1, a2] = pv1.grupos[0].locais
    expect(a1).toMatchObject({ nome: '101-01', situacao: 'andamento', vazios: 1 })
    expect(a1.ficha.revisao).toBe('0')
    expect(a2).toMatchObject({ situacao: 'reprovado', vazios: 2 })
    expect(pv1.conta).toMatchObject({ total: 3, andamento: 1, reprovado: 1, nada: 1 })
    expect(arv[1].conta.total).toBe(1)
  })

  it('lote: só C nos itens vazios; NC e ficha aberta ficam como estão', () => {
    const d = dados([ev('a2', 'alv1', 1, 'NC', '2026-11-29T10:05:00Z'), ev('a3', 'alv1', 1, 'C', '2026-11-29T10:06:00Z'), ev('a3', 'alv1', 2, 'C', '2026-11-29T10:06:00Z')], ['a4'])
    const locais = montarArvore(d, ALV1, grupo).flatMap((p) => p.grupos.flatMap((g) => g.locais))
    const plano = planoDoLote(locais, new Set([1, 2]), (id) => d.eventosDe.get(id) ?? [])
    expect(plano.porLocal.map((x) => [x.local.id, x.itens])).toEqual([
      ['a1', [1, 2]],
      ['a2', [2]],
    ])
    expect(plano.marcacoes).toBe(3)
    expect(plano.nadaAMarcar.map((l) => l.id)).toEqual(['a3'])
    expect(plano.comFichaAberta.map((l) => l.id)).toEqual(['a4'])
  })

  it('lotes da obra: quem, quando, quantos; desfazer limpa só o que ainda vale do lote', () => {
    const lote = { lote_id: 'L1', usuario_id: 'u2' }
    const d = dados([
      ev('a1', 'alv1', 1, 'C', '2026-11-29T14:03:00Z', lote),
      ev('a1', 'alv1', 2, 'C', '2026-11-29T14:03:00Z', lote),
      ev('a2', 'alv1', 1, 'C', '2026-11-29T14:03:01Z', lote),
      // depois do lote, alguém reprovou o item 1 do a2: o desfazer não mexe nele
      ev('a2', 'alv1', 1, 'NC', '2026-11-29T15:00:00Z'),
    ])
    const [l] = lotesDaObra(d.eventosDe)
    expect(l).toMatchObject({ id: 'L1', usuarioId: 'u2', quando: '2026-11-29T14:03:00Z', locais: 2, marcacoes: 3, desfeito: false, fichaIds: ['alv1'], resultados: ['C'] })
    expect(l.vigentes.map((e) => [e.elemento_id, e.item])).toEqual([
      ['a1', 1],
      ['a1', 2],
    ])
  })

  it('lote de NA: o lote diz que gravou NA (um dos dois por lote)', () => {
    const lote = { lote_id: 'L2' }
    const d = dados([ev('a1', 'alv1', 1, 'NA', '2026-11-29T16:00:00Z', lote), ev('a3', 'alv1', 1, 'NA', '2026-11-29T16:00:00Z', lote)])
    const [l] = lotesDaObra(d.eventosDe)
    expect(l).toMatchObject({ resultados: ['NA'], locais: 2, marcacoes: 2 })
    // o plano é o mesmo para C e NA: só os itens vazios; o item que o lote de NA marcou não entra de novo
    const locais = montarArvore(d, ALV1, grupo).flatMap((p) => p.grupos.flatMap((g) => g.locais))
    const plano = planoDoLote(locais.filter((x) => x.id === 'a1'), new Set([1, 2]), (id) => d.eventosDe.get(id) ?? [])
    expect(plano.porLocal.map((x) => x.itens)).toEqual([[2]])
  })

  it('em lote só o engenheiro (gestor ou admin), decisão de 29/11', () => {
    expect(podeConferirEmLote('gestor')).toBe(true)
    expect(podeConferirEmLote('admin')).toBe(true)
    expect(podeConferirEmLote('campo')).toBe(false)
    expect(podeConferirEmLote('leitura')).toBe(false)
    expect(podeConferirEmLote(undefined)).toBe(false)
  })

  it('só com a chave, em tela de PC e para gestor ou admin', () => {
    expect(fvsPcParaQuem('gestor', true, true)).toBe(true)
    expect(fvsPcParaQuem('admin', true, true)).toBe(true)
    expect(fvsPcParaQuem('campo', true, true)).toBe(false)
    expect(fvsPcParaQuem('leitura', true, true)).toBe(false)
    expect(fvsPcParaQuem('gestor', false, true)).toBe(false) // celular e tablet
    expect(fvsPcParaQuem('gestor', true, false)).toBe(false) // chave desligada
  })
})
