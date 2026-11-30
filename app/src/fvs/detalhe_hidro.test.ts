import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  avancoDoDetalhe,
  comodosComDetalhe,
  isometricosDoDetalhe,
  itemDoPontoDoDetalhe,
  nomeDoPontoDoDetalhe,
  plantasDoDetalhe,
  pontosQueAFichaConfere,
  semOsDoDetalhe,
  substituidoPeloDetalhe,
  textoDoBotaoDoDetalhe,
} from './detalhe_hidro'
import type { Manifest } from './pacote'
import type { PontoPacote } from './pontos'
import type { EventoFvs, Ficha } from './situacao'

// o pacote de exemplo do pipeline (obra fictícia EXE, pipeline/fvs/exemplo_detalhe_hidro.py)
const RAIZ = resolve(import.meta.dirname, '../../../pipeline')
const manifest = JSON.parse(readFileSync(resolve(RAIZ, 'testes/exemplos/detalhe_hidro_exe/Ambientes/manifest.json'), 'utf8')) as Manifest
const fichas = JSON.parse(readFileSync(resolve(RAIZ, 'fvs/fichas_detalhe_hidro.exemplo.json'), 'utf8')) as Array<Omit<Ficha, 'id'>>
const HID = { ...fichas.find((f) => f.codigo === 'EXE-PVS-HID')!, id: 'hid' } as Ficha
const ESG = { ...fichas.find((f) => f.codigo === 'EXE-PVS-ESG')!, id: 'esg' } as Ficha
const porNome = (nome: string) => Object.entries(manifest.elementos).find(([, e]) => e.nome === nome)!
const [GOURMET, gourmet] = porNome('AC-01')
const [WC2, wc2] = porNome('AC-02')
const [, wc3] = porNome('AC-03')

let seq = 0
const ev = (barra: string, resultado: EventoFvs['resultado'], quando: string): EventoFvs => ({
  id: `e${++seq}`,
  elemento_id: barra,
  ficha_id: 'hid',
  item: 2,
  resultado,
  rodada: 1,
  observacao: resultado === 'NC' ? 'Fora de posição' : null,
  lote_id: null,
  planta_id: manifest.planta_id,
  usuario_id: 'u1',
  criado_em_dispositivo: quando,
})

describe('Detalhe hidrossanitário do cômodo (respostas do Nicolas de 30/11/2026)', () => {
  it('a planta ampliada de cada ficha, com os pontos e o registro DESTE cômodo', () => {
    const agua = plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID')
    expect(agua.map((p) => p.chave)).toEqual(['H_TERREO_COZ_GOURMET_planta1'])
    expect(agua[0].pontos.map((p) => [p.id, p.barraId, p.ponto.tipo])).toEqual([
      ['H-LV-268-115', 'f8e426c4-9197-5c1f-8b2f-cdf26065b86c', 'ponto_agua'],
      ['H-RG-94-197', '4e20d7f4-eac3-5a95-8ce9-5cd1d8c8423e', 'registro'],
    ])
    // resposta 4: o esgoto é outra ficha, com a outra planta
    expect(plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-ESG').map((p) => p.chave)).toEqual(['S_TERREO_COZ_GOURMET_planta1'])
    // resposta 2: o isométrico é só para ver (sem pontos), na ficha dele
    expect(isometricosDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID').map((p) => p.chave)).toEqual(['H_TERREO_COZ_GOURMET_iso1'])
    // sem ficha escolhida, as duas plantas
    expect(plantasDoDetalhe(gourmet, manifest.detalhes).length).toBe(2)
  })

  it('o mesmo desenho em dois WC: o OK de um não marca o outro', () => {
    const p2 = plantasDoDetalhe(wc2, manifest.detalhes, 'EXE-PVS-HID')[0]
    const p3 = plantasDoDetalhe(wc3, manifest.detalhes, 'EXE-PVS-HID')[0]
    expect(p2.chave).toBe(p3.chave)
    expect(p2.pontos.map((p) => p.id)).toEqual(p3.pontos.map((p) => p.id))
    expect(p2.pontos.map((p) => p.barraId)).not.toEqual(p3.pontos.map((p) => p.barraId))
    const eventos = new Map([[p2.pontos[0].barraId, [ev(p2.pontos[0].barraId, 'C', '2026-11-30T10:00:00Z')]]])
    const de = (id: string) => eventos.get(id) ?? []
    expect(avancoDoDetalhe(p2.pontos, de)).toEqual({ ok: 1, errados: 0, total: 2 })
    expect(avancoDoDetalhe(p3.pontos, de)).toEqual({ ok: 0, errados: 0, total: 2 })
  })

  it('a conta: o último registro de cada ponto (OK, errado, desmarcado) e o texto do botão', () => {
    const pts = pontosQueAFichaConfere(plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID'), HID)
    expect(pts.length).toBe(2)
    const [a, b] = pts.map((p) => p.barraId)
    const eventos = new Map([
      [a, [ev(a, 'C', '2026-11-30T10:00:00Z'), ev(a, 'NC', '2026-11-30T11:00:00Z')]],
      [b, [ev(b, 'C', '2026-11-30T10:00:00Z'), ev(b, null, '2026-11-30T11:00:00Z')]],
    ])
    const av = avancoDoDetalhe(pts, (id) => eventos.get(id) ?? [])
    expect(av).toEqual({ ok: 0, errados: 1, total: 2 })
    expect(textoDoBotaoDoDetalhe(av)).toBe('Conferir no detalhe (0 de 2 OK · 1 errado)')
    expect(textoDoBotaoDoDetalhe({ ok: 2, errados: 0, total: 2 })).toBe('Conferir no detalhe (2 de 2 OK)')
  })

  it('com a caixa do "errado" aberta, o ponto não conta como OK nem como errado até o Confirmar', () => {
    const pts = pontosQueAFichaConfere(plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID'), HID)
    const [a, b] = pts.map((p) => p.barraId)
    const eventos = new Map([
      [a, [ev(a, 'C', '2026-11-30T10:00:00Z')]],
      [b, [ev(b, 'C', '2026-11-30T10:00:00Z')]],
    ])
    const de = (id: string) => eventos.get(id) ?? []
    expect(avancoDoDetalhe(pts, de)).toEqual({ ok: 2, errados: 0, total: 2 })
    // o 2º toque em b abriu a caixa: b sai da conta (o total continua 2)
    expect(avancoDoDetalhe(pts, de, b)).toEqual({ ok: 1, errados: 0, total: 2 })
    // cancelou a caixa: volta a conta de antes
    expect(avancoDoDetalhe(pts, de, null)).toEqual({ ok: 2, errados: 0, total: 2 })
  })

  it('o item: a água marca o item de pontos "hidro" da ficha de água; a ficha de esgoto não confere a água', () => {
    const agua = plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID')[0].pontos[0]
    expect(itemDoPontoDoDetalhe(HID, agua.ponto)?.n).toBe(2)
    expect(itemDoPontoDoDetalhe(ESG, agua.ponto)).toBeUndefined()
    // ficha sem item de pontos: nenhum ponto conta (o detalhe fica só para ver)
    const semItem: Ficha = { ...HID, itens: HID.itens.map(({ pontos: _p, ...i }) => i) }
    expect(pontosQueAFichaConfere(plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID'), semItem)).toEqual([])
  })

  it('resposta 1: no cômodo com detalhe, os pontos da planta de instalações daquela disciplina saem', () => {
    const com = comodosComDetalhe(manifest.elementos, manifest.detalhes)
    expect([...com.keys()].sort()).toEqual([GOURMET, WC2, porNome('AC-03')[0]].sort())
    expect([...com.get(GOURMET)!].sort()).toEqual(['hidro', 'sanitario'])
    const pontos: Record<string, PontoPacote> = {
      a: { disciplina: 'hidro', tipo: 'ponto_agua', ponto: [0, 0], nome: 'AF', ambiente: GOURMET },
      b: { disciplina: 'hidro', tipo: 'ponto_agua', ponto: [0, 0], nome: 'AF', ambiente: 'outro-comodo' },
      c: { disciplina: 'hidro', tipo: 'tubo', ponto: [0, 0], nome: 'prumada' },
      d: { disciplina: 'eletrico', tipo: 'caixa_parede', ponto: [0, 0], nome: '4x2', ambiente: GOURMET },
    }
    expect(Object.keys(semOsDoDetalhe(pontos, com)!)).toEqual(['b', 'c', 'd'])
    expect(substituidoPeloDetalhe(pontos.a, com)).toBe(true)
    expect(substituidoPeloDetalhe(pontos.d, com)).toBe(false)
    // nenhum cômodo com detalhe: o mesmo objeto (a planta de sempre não muda)
    expect(semOsDoDetalhe(pontos, new Map())).toBe(pontos)
  })

  it('a altura só informa; cômodo sem pontos_detalhe não tem detalhe', () => {
    const lv = plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID')[0].pontos[0].ponto
    expect(nomeDoPontoDoDetalhe(lv)).toBe('LV · Lavatório · altura 60 cm')
    const rg = plantasDoDetalhe(gourmet, manifest.detalhes, 'EXE-PVS-HID')[0].pontos[1].ponto
    expect(nomeDoPontoDoDetalhe(rg)).toBe('RG · Registro de gaveta')
    expect(plantasDoDetalhe({ ...gourmet, pontos_detalhe: undefined }, manifest.detalhes)).toEqual([])
    expect(isometricosDoDetalhe({ ...gourmet, pontos_detalhe: undefined }, manifest.detalhes)).toEqual([])
  })
})
