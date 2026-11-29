import { afterEach, describe, expect, it, vi } from 'vitest'
import { chaveDoNome, comNomesDeRecinto, ehCodigoDeRecinto, ehNomeProvisorio, ehRecinto, faltaONome, limparNome, nomesVigentes, pecasComNomes, textoDeQuemNomeou, type LinhaDeNomeDeRecinto } from './nomes_recinto'
import type { ElementoPacote } from './pacote'
import { lembrarComodo, lembrarNomesDados, nomeDaPeca } from './comodos'

const linha = (id: string, elemento: string, nome: string | null, quando: string, extra: Partial<LinhaDeNomeDeRecinto> = {}): LinhaDeNomeDeRecinto => ({
  id,
  elemento_id: elemento,
  nome,
  substitui_id: null,
  cancelado: false,
  usuario_id: 'u1',
  criado_em_dispositivo: quando,
  ...extra,
})

const amb = (nome: string, extra: Partial<ElementoPacote> = {}): ElementoPacote => ({ tipo: 'A', nome, secao: '6 m²', rotulo: [0, 0, 1, 1], polys: [], ...extra })

describe('nome de recinto dado no app (28/11/2026)', () => {
  it('vale a ponta mais nova da cadeia; cancelar volta ao nome do programa', () => {
    const l1 = linha('n1', 'r1', 'Casa de bombas', '2026-11-28T10:00:00Z')
    const l2 = linha('n2', 'r1', 'Casa de máquinas', '2026-11-28T11:00:00Z', { substitui_id: 'n1', usuario_id: 'u2' })
    expect(nomesVigentes([l1]).get('r1')?.nome).toBe('Casa de bombas')
    const v = nomesVigentes([l1, l2]).get('r1')
    expect(v).toMatchObject({ id: 'n2', nome: 'Casa de máquinas', usuario_id: 'u2', criado_em_dispositivo: '2026-11-28T11:00:00Z' })
    const l3 = linha('n3', 'r1', null, '2026-11-28T12:00:00Z', { substitui_id: 'n2', cancelado: true })
    expect(nomesVigentes([l1, l2, l3]).has('r1')).toBe(false)
  })

  it('dois aparelhos sem internet trocando o mesmo nome: vale o mais novo, depois o id', () => {
    const a = linha('n1', 'r1', 'Depósito', '2026-11-28T10:00:00Z')
    const b = linha('n2', 'r1', 'DML', '2026-11-28T10:05:00Z')
    expect(nomesVigentes([b, a]).get('r1')?.nome).toBe('DML')
    const c = linha('n3', 'r1', 'Lixo', '2026-11-28T10:05:00Z')
    expect(nomesVigentes([a, b, c]).get('r1')?.nome).toBe('Lixo')
  })

  it('nome limpo: sem espaço nas pontas nem repetido; vazio ou longo demais não vale', () => {
    expect(limparNome('  Casa   de bombas ')).toBe('Casa de bombas')
    expect(limparNome('   ')).toBeNull()
    expect(limparNome('a'.repeat(121))).toBeNull()
    expect(limparNome('a'.repeat(120))).toHaveLength(120)
  })

  it('pendência: o recinto sem nome continua pendente até alguém nomear', () => {
    expect(ehNomeProvisorio('Recinto sem nome 3')).toBe(true)
    expect(ehNomeProvisorio('CASA DE BOMBAS')).toBe(false)
    expect(faltaONome('r1', 'Recinto sem nome 1', 'nome', undefined)).toBe(true)
    expect(faltaONome('r1', 'Recinto sem nome 1', undefined, new Map())).toBe(true) // nome provisório, sem a marca (planta antiga)
    expect(faltaONome('r1', 'Sala', undefined, undefined)).toBe(false)
    const nomes = nomesVigentes([linha('n1', 'r1', 'Casa de bombas', '2026-11-28T10:00:00Z')])
    expect(faltaONome('r1', 'Recinto sem nome 1', 'nome', nomes)).toBe(false)
  })

  it('a planta usa o nome dado no app no lugar do nome do programa, só no recinto', () => {
    const manifest = { elementos: { r1: amb('Recinto sem nome 1', { pendencia: 'nome' }), r2: amb('CASA DE BOMBAS'), p1: { ...amb('P1'), tipo: 'P' as const } } }
    expect(comNomesDeRecinto(manifest, new Map())).toBe(manifest)
    const nomes = nomesVigentes([
      linha('n1', 'r1', 'Casa de bombas', '2026-11-28T10:00:00Z'),
      linha('n2', 'p1', 'Pilar novo', '2026-11-28T10:00:00Z'),
    ])
    const m = comNomesDeRecinto(manifest, nomes)!
    expect(m.elementos.r1).toMatchObject({ nome: 'Casa de bombas', nome_do_programa: 'Recinto sem nome 1' })
    expect(m.elementos.r1.pendencia).toBeUndefined()
    expect(m.elementos.r2).toBe(manifest.elementos.r2)
    expect(m.elementos.p1.nome).toBe('P1') // peça de estrutura fica com o nome da prancha
    expect(manifest.elementos.r1.nome).toBe('Recinto sem nome 1') // o original não muda
  })

  it('formato novo (RC-nn): o nome dado vai no cômodo, o código fica; o do programa fica guardado', () => {
    const manifest = {
      elementos: {
        rc1: amb('RC-01', { pendencia: 'nome', grupo: 'Área comum' }),
        rc2: amb('RC-02', { comodo: 'Escada 2', grupo: 'Área comum' }),
      },
    }
    const nomes = nomesVigentes([linha('n1', 'rc1', 'Casa de bombas', '2026-11-28T10:00:00Z'), linha('n2', 'rc2', 'Escada de serviço', '2026-11-28T10:00:00Z')])
    const m = comNomesDeRecinto(manifest, nomes)!
    expect(m.elementos.rc1).toMatchObject({ nome: 'RC-01', comodo: 'Casa de bombas' })
    expect(m.elementos.rc1.nome_do_programa).toBeUndefined() // o programa não tinha dado nome
    expect(m.elementos.rc1.pendencia).toBeUndefined()
    expect(m.elementos.rc2).toMatchObject({ nome: 'RC-02', comodo: 'Escada de serviço', nome_do_programa: 'Escada 2' })
  })

  it('quem é recinto: RC-nn, pendência, nome provisório antigo ou já nomeado; cômodo e casa não', () => {
    expect(ehCodigoDeRecinto('RC-07')).toBe(true)
    expect(ehCodigoDeRecinto('RC 07')).toBe(false)
    expect(ehRecinto('a', amb('RC-02', { comodo: 'Escada 2' }), undefined)).toBe(true)
    expect(ehRecinto('a', amb('X', { pendencia: 'nome' }), undefined)).toBe(true)
    expect(ehRecinto('a', amb('Recinto sem nome 1'), undefined)).toBe(true)
    expect(ehRecinto('a', amb('303-05', { comodo: 'Suíte 01' }), undefined)).toBe(false)
    expect(ehRecinto('a', amb('UN-01', { comodo: 'Casa 1' }), undefined)).toBe(false)
    expect(ehRecinto('a', amb('ESC-A1', { grade: 'escavacao' }), undefined)).toBe(false)
    expect(ehRecinto('a', { ...amb('P1'), tipo: 'P' }, undefined)).toBe(false)
    expect(ehRecinto('a', amb('AC-09'), nomesVigentes([linha('n1', 'a', 'Sala', '2026-11-28T10:00:00Z')]))).toBe(true)
  })

  it('as listas (peças da obra) mostram o nome dado no app (pacote antigo)', () => {
    const pecas = [
      { id: 'r1', tipo: 'A', nome: 'Recinto sem nome 1' },
      { id: 'p1', tipo: 'P', nome: 'P1' },
      { id: 'rc1', tipo: 'A', nome: 'RC-01' },
    ]
    const nomes = nomesVigentes([linha('n1', 'r1', 'Casa de bombas', '2026-11-28T10:00:00Z'), linha('n2', 'p1', 'X', '2026-11-28T10:00:00Z'), linha('n3', 'rc1', 'Depósito', '2026-11-28T10:00:00Z')])
    // pacote antigo: o nome entra no lugar; RC-nn fica com o código (o nome dado vai pelo cômodo, comodos.ts)
    expect(pecasComNomes(pecas, nomes).map((p) => p.nome)).toEqual(['Casa de bombas', 'P1', 'RC-01'])
    expect(pecasComNomes(pecas, new Map())).toBe(pecas)
  })

  it('nas listas, o recinto RC-nn aparece com o nome dado, no lugar do cômodo do programa', () => {
    lembrarComodo('rc2', 'Escada 2')
    expect(nomeDaPeca({ id: 'rc2', nome: 'RC-02' })).toBe('RC-02 · Escada 2')
    lembrarNomesDados(new Map([['rc2', 'Escada de serviço']]))
    expect(nomeDaPeca({ id: 'rc2', nome: 'RC-02' })).toBe('RC-02 · Escada de serviço')
    lembrarNomesDados(new Map())
    expect(nomeDaPeca({ id: 'rc2', nome: 'RC-02' })).toBe('RC-02 · Escada 2')
  })

  it('nome repetido (rodada 13): compara sem acento, sem maiúscula e sem espaço sobrando', () => {
    expect(chaveDoNome('  Depósito   de MATERIAIS ')).toBe(chaveDoNome('deposito de materiais'))
    expect(chaveDoNome('Depósito 1')).not.toBe(chaveDoNome('Depósito 2'))
  })

  it('o painel diz quem deu o nome e quando', () => {
    const n = { usuario_id: 'u1', criado_em_dispositivo: '2026-11-28T13:15:00Z' }
    expect(textoDeQuemNomeou(n, () => 'Pessoa Um', () => 'em 27/11 às 10:15')).toBe('Nome dado por Pessoa Um em 27/11 às 10:15')
    expect(textoDeQuemNomeou(n, () => undefined, () => 'às 10:15')).toBe('Nome dado às 10:15')
  })
})

describe('liga e desliga (NOMES_RECINTO_LIGADO)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('desligado (build sem a variável): a tabela fica fora da sincronização', async () => {
    vi.stubEnv('VITE_TESTE_MODULOS_FORA_DO_MENU', '')
    vi.resetModules()
    const { NOMES_RECINTO_LIGADO } = await import('./tabelas')
    const { TABELAS_SINCRONIZADAS, BLOCOS_SINCRONIZADOS } = await import('../nucleo/tabelas')
    expect(NOMES_RECINTO_LIGADO).toBe(false)
    expect(TABELAS_SINCRONIZADAS).not.toContain('fvs_nomes_recinto')
    expect(BLOCOS_SINCRONIZADOS.flat()).not.toContain('fvs_nomes_recinto')
  })

  it('ligado (build de testes): a tabela entra num bloco só dela, no fim', async () => {
    vi.stubEnv('VITE_TESTE_MODULOS_FORA_DO_MENU', '1')
    vi.resetModules()
    const { NOMES_RECINTO_LIGADO } = await import('./tabelas')
    const { TABELAS_SINCRONIZADAS, BLOCOS_SINCRONIZADOS } = await import('../nucleo/tabelas')
    expect(NOMES_RECINTO_LIGADO).toBe(true)
    expect(TABELAS_SINCRONIZADAS.at(-1)).toBe('fvs_nomes_recinto')
    expect(BLOCOS_SINCRONIZADOS.at(-1)).toEqual(['fvs_nomes_recinto'])
  })
})
