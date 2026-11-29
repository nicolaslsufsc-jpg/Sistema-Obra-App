import { describe, expect, it } from 'vitest'
import { emitidosDaPasta, emitidosDasLinhas, folhaDoDocumento, linhaDoEmitido, pastasDaObra, retrato, tituloDoDocumento, type Documento } from './documentos'
import type { EventoFvs, Ficha } from '../situacao'

const ALV: Ficha = {
  id: 'alv0',
  codigo: 'EXE-PVS-ALV',
  titulo: 'Alvenaria',
  revisao: '0',
  aplica_a: ['A'],
  itens: [
    { n: 1, etapa: 'MARCAÇÃO', titulo: 'Primeira fiada' },
    { n: 2, etapa: 'ELEVAÇÃO', titulo: 'Prumo' },
  ],
}
const REB: Ficha = { id: 'reb0', codigo: 'EXE-PVS-REB', titulo: 'Reboco', revisao: '0', aplica_a: ['A'], itens: [{ n: 1, etapa: 'BASE', titulo: 'Chapisco' }] }

let seq = 0
const ev = (local: string, ficha: string, item: number, resultado: EventoFvs['resultado'], quando: string, extra: Partial<EventoFvs> = {}): EventoFvs => ({
  id: `e${String(++seq).padStart(3, '0')}`,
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

function dados(eventos: EventoFvs[]) {
  const pecas = [
    { id: 'a1', pavimento_id: 'pv1', tipo: 'A', nome: '101-01', secao: null },
    { id: 'a2', pavimento_id: 'pv1', tipo: 'A', nome: '102-01', secao: null },
  ]
  const eventosDe = new Map<string, EventoFvs[]>()
  for (const e of eventos) eventosDe.set(e.elemento_id, [...(eventosDe.get(e.elemento_id) ?? []), e])
  return {
    pavimentos: [{ id: 'pv1', nome: '1º pavimento', ordem: 1 }],
    pecaPorId: new Map(pecas.map((p) => [p.id, p])),
    areaPorId: new Map(),
    eventosDe,
    fichas: [ALV, REB],
    fichaPorId: new Map([ALV, REB].map((f) => [f.id, f])),
    fichasCampoDe: new Map(),
    concretadas: new Set<string>(),
    nomePorUsuario: new Map([['u1', 'Ana']]),
  }
}
const grupoDe = (id: string) => (id === 'a1' ? 'Apto 101' : 'Apto 102')
const ajuda = { grupoDe, quem: (e: { usuario_id: string }) => (e.usuario_id === 'u1' ? 'Ana' : 'outra pessoa') }

describe('FVS no computador: documentos emitidos (29/11/2026)', () => {
  it('pastas: obra → pavimento → grupo → ficha', () => {
    const p = pastasDaObra(dados([]), { grupoDe })
    expect(p.map((x) => x.nome)).toEqual(['1º pavimento'])
    expect(p[0].fichas.map((f) => f.codigo)).toEqual(['EXE-PVS-ALV', 'EXE-PVS-REB'])
    expect(p[0].grupos.map((g) => [g.nome, g.fichas.map((f) => f.ficha.codigo)])).toEqual([
      ['Apto 101', ['EXE-PVS-ALV', 'EXE-PVS-REB']],
      ['Apto 102', ['EXE-PVS-ALV', 'EXE-PVS-REB']],
    ])
    expect(p[0].grupos[0].fichas[0].locais.map((l) => l.nome)).toEqual(['101-01'])
  })

  it('retrato: só entra o que foi marcado até a hora; gerar de novo dá a mesma folha', () => {
    const d = dados([ev('a1', 'alv0', 1, 'C', '2026-11-29T10:00:00Z'), ev('a1', 'alv0', 2, 'NC', '2026-11-29T12:00:00Z', { observacao: 'Fora de prumo' })])
    expect(
      retrato(d, '2026-11-29T11:00:00Z')
        .eventosDe.get('a1')!
        .map((e) => e.item),
    ).toEqual([1])
    const filtro = { ficha_id: 'alv0', pavimento_id: 'pv1', local_id: 'a1' }
    const doc: Documento = { tipo: 'ficha_local', titulo: tituloDoDocumento('ficha_local', filtro, d), filtro, ate: '2026-11-29T11:00:00Z' }
    expect(doc.titulo).toBe('Ficha EXE-PVS-ALV rev. 0 · 101-01 (1º pavimento)')
    const f1 = folhaDoDocumento(d, doc, ajuda)
    expect(f1.tabelas[0].linhas.map((l) => [l[0], l[3]])).toEqual([
      [1, 'C'],
      [2, ''],
    ])
    // depois do retrato chegam marcações novas: o mesmo documento sai igual
    d.eventosDe.get('a1')!.push(ev('a1', 'alv0', 2, 'C', '2026-11-29T15:00:00Z'))
    expect(folhaDoDocumento(d, doc, ajuda)).toEqual(f1)
    // e o retrato de agora já mostra
    const agora = folhaDoDocumento(d, { ...doc, ate: '2026-11-29T16:00:00Z' }, ajuda)
    expect(agora.tabelas[0].linhas.map((l) => l[3])).toEqual(['C', 'C'])
  })

  it('relatório do pavimento e do grupo; histórico com o desmarcado e o lote', () => {
    const d = dados([
      ev('a1', 'alv0', 1, 'C', '2026-11-29T10:00:00Z', { lote_id: 'L1' }),
      ev('a1', 'alv0', 2, 'C', '2026-11-29T10:00:00Z', { lote_id: 'L1' }),
      ev('a1', 'alv0', 2, null, '2026-11-29T10:30:00Z', { lote_id: 'L1' }),
      ev('a2', 'alv0', 1, 'NC', '2026-11-29T11:00:00Z'),
    ])
    const ate = '2026-11-29T18:00:00Z'
    const pav = folhaDoDocumento(d, { tipo: 'pavimento', titulo: 'x', filtro: { ficha_id: 'alv0', pavimento_id: 'pv1' }, ate }, ajuda)
    expect(pav.tabelas[0].linhas.map((l) => [l[0], l[1], l[2], l[7]])).toEqual([
      ['101-01', 'Apto 101', 'Em andamento', 'sim'],
      ['102-01', 'Apto 102', 'Com NC', ''],
    ])
    const grp = folhaDoDocumento(d, { tipo: 'grupo', titulo: 'x', filtro: { ficha_id: 'alv0', pavimento_id: 'pv1', grupo: 'Apto 102' }, ate }, ajuda)
    expect(grp.tabelas[0].linhas.map((l) => l[0])).toEqual(['102-01'])
    const hist = folhaDoDocumento(d, { tipo: 'historico_local', titulo: 'x', filtro: { ficha_id: 'alv0', pavimento_id: 'pv1', local_id: 'a1' }, ate }, ajuda)
    expect(hist.tabelas[0].linhas.map((l) => [l[2], l[3], l[6]])).toEqual([
      [1, 'C', 'sim'],
      [2, 'C', 'sim'],
      [2, 'desmarcado', 'sim'],
    ])
    expect(() => folhaDoDocumento(d, { tipo: 'pavimento', titulo: 'x', filtro: { ficha_id: 'nao-tem', pavimento_id: 'pv1' }, ate }, ajuda)).toThrow(/não está neste aparelho/)
  })

  it('a lista: do mais novo para o mais velho, e por pasta', () => {
    const linhas = [
      { id: 'd1', tipo: 'pavimento', titulo: 'A', filtro: { ficha_id: 'alv0', pavimento_id: 'pv1' }, ate: 'x', usuario_id: 'u1', criado_em_dispositivo: '2026-11-29T10:00:00Z' },
      { id: 'd2', tipo: 'grupo', titulo: 'B', filtro: { ficha_id: 'reb0', pavimento_id: 'pv1', grupo: 'Apto 101' }, ate: 'x', usuario_id: 'u1', criado_em_dispositivo: '2026-11-29T11:00:00Z' },
    ]
    const em = emitidosDasLinhas(linhas)
    expect(em.map((d) => d.id)).toEqual(['d2', 'd1'])
    const fichaPorId = (id: string) => (id === 'alv0' ? ALV : REB)
    expect(emitidosDaPasta(em, { pavimento_id: 'pv1' }, fichaPorId).length).toBe(2)
    expect(emitidosDaPasta(em, { pavimento_id: 'pv1', grupo: 'Apto 101' }, fichaPorId).map((d) => d.id)).toEqual(['d2'])
    expect(emitidosDaPasta(em, { pavimento_id: 'pv1', grupo: 'Apto 101', codigo: 'EXE-PVS-ALV' }, fichaPorId)).toEqual([])
    expect(linhaDoEmitido({ tipo: 'pavimento', titulo: '  Título  ', filtro: { ficha_id: 'alv0', pavimento_id: 'pv1' }, ate: '2026-11-29T10:00:00Z' })).toEqual({
      tipo: 'pavimento',
      titulo: 'Título',
      filtro: { ficha_id: 'alv0', pavimento_id: 'pv1' },
      ate: '2026-11-29T10:00:00Z',
    })
  })

  it('a tabela só entra na sincronização com a chave (build de testes)', async () => {
    const { vi } = await import('vitest')
    for (const [valor, ligado] of [
      ['', false],
      ['1', true],
    ] as const) {
      vi.stubEnv('VITE_TESTE_MODULOS_FORA_DO_MENU', valor)
      vi.resetModules()
      const { DOCUMENTOS_EMITIDOS_LIGADO } = await import('../tabelas')
      const { TABELAS_SINCRONIZADAS, BLOCOS_SINCRONIZADOS } = await import('../../nucleo/tabelas')
      expect(DOCUMENTOS_EMITIDOS_LIGADO).toBe(ligado)
      expect(TABELAS_SINCRONIZADAS.includes('fvs_documentos_emitidos')).toBe(ligado)
      expect(BLOCOS_SINCRONIZADOS.some((b) => b.length === 1 && b[0] === 'fvs_documentos_emitidos')).toBe(ligado)
    }
    vi.unstubAllEnvs()
    vi.resetModules()
  })
})
