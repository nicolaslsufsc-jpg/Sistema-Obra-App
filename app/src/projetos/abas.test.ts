import { describe, expect, it } from 'vitest'
import type { Linha } from '../nucleo/banco_local'
import type { Documento, Empresa } from './dados'
import { agruparPranchas, copiasDaFicha, copiasEmCampo, grupoPadrao, gruposATrocar, porEmpresa, quemTemOQue, type RegraDeGrupo } from './abas'

const PASTA_FORMAS = '129 - EXE/PROJETOS/Estrutura/Liberado Obra/Formas/'
const PASTA_VELHA = '129 - EXE/PROJETOS/Estrutura/Projeto Executivo/Formas antigas/'

function doc(id: string, codigo: string, extra: Partial<Documento> = {}): Documento {
  const [, sigla, numero, nome] = codigo.split('.')
  return { id, codigo, disciplina_sigla: sigla, disciplina: 'Estrutura', numero, nome_curto: nome, titulo: nome, pasta_autodoc: PASTA_FORMAS, link_pasta: null, busca: codigo, ...extra }
}
const rev = (id: string, fase: string, extra: Record<string, unknown> = {}) => ({ id, fase, numero: id.slice(-2), ...extra }) as unknown as Linha
const entrega = (id: string, documento_id: string, revisao_id: string, empresa_id: string, colaborador = '') =>
  ({ id, tipo: 'entrega', documento_id, revisao_id, empresa_id, colaborador, data_evento: '2026-11-20', criado_em_dispositivo: '2026-11-20T10:00:00Z' }) as unknown as Linha
const devolucao = (id: string, entrega_id: string) => ({ id, tipo: 'devolucao', entrega_id }) as unknown as Linha

function montar() {
  const documentos = [
    doc('p1', 'EXE.ES.101.FORPILOTIS'),
    doc('p2', 'EXE.ES.102.FORPILOTIS'),
    doc('t4', 'EXE.ES.134.FOR4PAVTIP'),
    doc('h1', 'EXE.HI.004.AGUAFRIATERREO', { disciplina: 'Hidrossanitário', pasta_autodoc: '129 - EXE/PROJETOS/Hidrossanitário/Liberado Obra/' }),
    doc('v1', 'EXE.ES.050.FORANTIGA', { pasta_autodoc: PASTA_VELHA }),
  ]
  const r = {
    p1a: rev('p1-00', 'LO'),
    p1b: rev('p1-01', 'LO'),
    p2a: rev('p2-00', 'LO'),
    t4a: rev('t4-00', 'LO'),
    h1a: rev('h1-02', 'LO'),
    v1a: rev('v1-00', 'EX', { obsoleta: true }),
  }
  const revisoesDe = new Map<string, Linha[]>([
    ['p1', [r.p1a, r.p1b]],
    ['p2', [r.p2a]],
    ['t4', [r.t4a]],
    ['h1', [r.h1a]],
    ['v1', [r.v1a]],
  ])
  const vigentes = new Map<string, Linha>([
    ['p1', r.p1b],
    ['p2', r.p2a],
    ['t4', r.t4a],
    ['h1', r.h1a],
  ])
  const eventos = [
    entrega('e1', 'p1', 'p1-00', 'alfa', 'João'), // velha: trocar
    entrega('e2', 'p2', 'p2-00', 'alfa', 'João'), // em dia
    entrega('e3', 'p1', 'p1-01', 'beta'), // em dia, sem nome
    entrega('e4', 't4', 't4-00', 'beta', 'Maria'),
    entrega('e5', 'h1', 'h1-02', 'alfa', 'João'),
    entrega('e6', 'p2', 'p2-00', 'beta', 'Maria'), // devolvida: fora
    devolucao('d6', 'e6'),
    entrega('e7', 'v1', 'v1-00', 'alfa', 'João'), // pasta retirada: fora
    { ...entrega('e8', 'p1', 'p1-00', 'beta', 'Maria'), apagado: true } as unknown as Linha, // apagada: fora
  ]
  const empresaPorId = new Map<string, Empresa>([
    ['alfa', { id: 'alfa', nome: 'Empreiteira Alfa' } as unknown as Empresa],
    ['beta', { id: 'beta', nome: 'Instaladora Beta' } as unknown as Empresa],
  ])
  const dados = {
    documentos,
    documentoPorId: new Map(documentos.map((d) => [d.id, d])),
    revisoesDe,
    revisaoPorId: new Map(Object.values(r).map((x) => [x.id, x])),
    vigentes,
    eventos,
    empresaPorId,
  }
  return dados
}

describe('cópias em campo', () => {
  it('uma por entrega sem devolução; fora devolvidas, apagadas e de pasta retirada', () => {
    const c = copiasEmCampo(montar())
    expect(c.map((x) => x.entrega.id).sort()).toEqual(['e1', 'e2', 'e3', 'e4', 'e5'])
    const e1 = c.find((x) => x.entrega.id === 'e1')!
    expect(e1.desatualizada).toBe(true)
    expect(e1.empresa).toBe('Empreiteira Alfa')
    expect(c.filter((x) => x.desatualizada).map((x) => x.entrega.id)).toEqual(['e1'])
  })
})

describe('regra de grupo padrão', () => {
  it('disciplina › pasta curta › pavimento', () => {
    const d = montar()
    expect(grupoPadrao(d.documentos[0], 'LO')).toEqual(['Estrutura', 'LO/Formas', 'Pilotis'])
    expect(grupoPadrao(d.documentos[2], 'LO')).toEqual(['Estrutura', 'LO/Formas', '4º pavimento'])
    expect(grupoPadrao(d.documentos[3], 'LO')).toEqual(['Hidrossanitário', 'LO', 'Térreo'])
  })
})

describe('grupos', () => {
  it('agrupa, conta e ordena (pavimento na ordem da obra)', () => {
    const d = montar()
    const g = agruparPranchas(d, copiasEmCampo(d))
    expect(g.map((x) => x.titulo)).toEqual(['Estrutura · LO/Formas · Pilotis', 'Estrutura · LO/Formas · 4º pavimento', 'Hidrossanitário · LO · Térreo'])
    const pil = g[0]
    expect(pil.pranchas.map((x) => x.codigo)).toEqual(['EXE.ES.101.FORPILOTIS', 'EXE.ES.102.FORPILOTIS'])
    expect(pil.emCampo).toHaveLength(3)
    expect(pil.velhas).toHaveLength(1)
    expect(pil.pranchasATrocar).toBe(1)
    expect(pil.comQuem).toEqual(['Empreiteira Alfa (João)'])
    expect(gruposATrocar(g).map((x) => x.titulo)).toEqual(['Estrutura · LO/Formas · Pilotis'])
  })

  it('a regra se troca numa função só', () => {
    const d = montar()
    const soDisciplina: RegraDeGrupo = (doc) => [doc.disciplina]
    expect(agruparPranchas(d, copiasEmCampo(d), soDisciplina).map((x) => [x.titulo, x.pranchas.length])).toEqual([
      ['Estrutura', 3],
      ['Hidrossanitário', 1],
    ])
  })
})

describe('quem tem o quê', () => {
  it('empresa › pessoa › grupos, quem tem cópia velha primeiro', () => {
    const p = quemTemOQue(copiasEmCampo(montar()))
    expect(p.map((x) => `${x.empresa}|${x.colaborador}|${x.velhas}`)).toEqual(['Empreiteira Alfa|João|1', 'Instaladora Beta||0', 'Instaladora Beta|Maria|0'])
    expect(p[0].grupos.map((g) => `${g.titulo}:${g.copias.length}/${g.velhas}`)).toEqual(['Estrutura · LO/Formas · Pilotis:2/1', 'Hidrossanitário · LO · Térreo:1/0'])
    const e = porEmpresa(p)
    expect(e.map((x) => `${x.empresa}:${x.velhas}:${x.pessoas.length}`)).toEqual(['Empreiteira Alfa:1:1', 'Instaladora Beta:0:2'])
  })
})

describe('chave de teste das abas', () => {
  it('só o build de testes liga; na bancada (dev) liga com ?abas=1; o site fica desligado', async () => {
    const { abasLigadas } = await import('./chave_abas')
    expect(abasLigadas({ DEV: false, VITE_TESTE_MODULOS_FORA_DO_MENU: '' }, '?abas=1')).toBe(false)
    expect(abasLigadas({ DEV: false, VITE_TESTE_MODULOS_FORA_DO_MENU: '1' }, '')).toBe(true)
    expect(abasLigadas({ DEV: true }, '?autodoc=ok&abas=1')).toBe(true)
    expect(abasLigadas({ DEV: true }, '?autodoc=ok')).toBe(false)
  })
  it('com a chave desligada, as rotas abas e retirar-lote caem no painel da obra (revisor, 29/11)', async () => {
    const { telaPermitida } = await import('./chave_abas')
    expect(telaPermitida({ nome: 'abas', aba: 'trocar' }, false)).toEqual({ nome: 'obra' })
    expect(telaPermitida({ nome: 'retirar-lote', entregas: ['e1'] }, false)).toEqual({ nome: 'obra' })
    // a entrega abre, mas sem a devolução junto (a troca é das abas)
    expect(telaPermitida({ nome: 'entregar', documentoId: 'p1', devolver: ['e1'] }, false)).toEqual({ nome: 'entregar', documentoId: 'p1' })
    expect(telaPermitida({ nome: 'prancha', documentoId: 'p1' }, false)).toEqual({ nome: 'prancha', documentoId: 'p1' })
    // ligada, tudo passa como veio
    expect(telaPermitida({ nome: 'retirar-lote', entregas: ['e1'] }, true)).toEqual({ nome: 'retirar-lote', entregas: ['e1'] })
    expect(telaPermitida({ nome: 'entregar', documentoId: 'p1', devolver: ['e1'] }, true)).toEqual({ nome: 'entregar', documentoId: 'p1', devolver: ['e1'] })
  })
})

describe('ficha importada no aparelho nas contas das abas', () => {
  const copia = (linha: number, extra: Record<string, unknown> = {}) =>
    ({ linha, codigo: '101', revisao: 0, fase: 'LO', revisaoTexto: 'R00 LO', titulo: '', disciplina: 'estrutura', disciplinaNome: 'Estrutura', copias: 1, entrega: '2026-10-01', entregaTexto: '', empresa: 'EMPREITEIRA ALFA', colaborador: 'Pedro', devolucao: null, ...extra }) as never
  const cruzada = (c: unknown, extra: Record<string, unknown> = {}) => ({ copia: c, situacao: 'em campo', resultado: 'desatualizada', ...extra }) as never
  it('acha a prancha pelo código da vigente (o do documento ou o montado do servidor) e a empresa pelo nome', () => {
    const d = { ...montar(), empresas: [{ id: 'alfa', nome: 'Empreiteira Alfa' } as unknown as Empresa] }
    const { copias, semPrancha } = copiasDaFicha(d, [
      cruzada(copia(1), { vigente: { codigo: 'EXE.ES.101.FORPILOTIS' } }),
      cruzada(copia(2, { codigo: '102', empresa: 'Outra Empresa' }), { vigente: { codigo: 'EXE.ES.LO.102.FORPILOTIS' }, resultado: 'em dia' }),
      cruzada(copia(3), { vigente: { codigo: 'EXE.ES.999.NAOEXISTE' } }), // sem prancha no aparelho
      cruzada(copia(4)), // não achada no Autodoc
      cruzada(copia(5), { vigente: { codigo: 'EXE.ES.101.FORPILOTIS' }, situacao: 'devolvida' }), // fora
      cruzada(copia(6, { app: { entregaId: 'e1' } }), { vigente: { codigo: 'EXE.ES.101.FORPILOTIS' } }), // do app: já conta
    ])
    expect(semPrancha).toBe(2)
    expect(copias.map((c) => [c.documento.id, c.empresaId, c.empresa, c.revisao?.id, c.desatualizada, c.daFicha])).toEqual([
      ['p1', 'alfa', 'Empreiteira Alfa', 'p1-00', true, true],
      ['p2', 'ficha:outra empresa', 'Outra Empresa', 'p2-00', false, true],
    ])
    // somadas às do app, entram nos grupos e no "quem tem o quê"
    const todas = [...copiasEmCampo(d), ...copias]
    const pilotis = agruparPranchas(d, todas).find((g) => g.chave.includes('Pilotis'))!
    expect(pilotis.velhas.map((c) => c.entrega.id)).toEqual(['e1', 'ficha:1'])
    expect(quemTemOQue(todas).some((p) => p.empresa === 'Outra Empresa')).toBe(true)
  })
})
