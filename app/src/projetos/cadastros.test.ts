import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Linha } from '../nucleo/banco_local'
import type { Empresa } from './dados'
import { aplicarCorrecoesEmpresas, aplicarCorrecoesEntregas, correcaoDaEntrega, nomeDeQuem, pessoaPeloNome, pessoasVigentes } from './cadastros'
import { pessoasDaEmpresa } from './entregar'

const l = (x: Record<string, unknown>) => x as unknown as Linha
const t = (min: number) => `2026-11-29T10:${String(min).padStart(2, '0')}:00Z`

describe('pessoas da obra (cadeia de correções)', () => {
  const linhas = [
    l({ id: 'p1', empresa_id: 'alfa', nome: 'Joao', criado_em_dispositivo: t(1) }),
    l({ id: 'p2', empresa_id: 'alfa', nome: 'João', substitui_id: 'p1', criado_em_dispositivo: t(2) }),
    l({ id: 'p3', empresa_id: 'beta', nome: 'João', substitui_id: 'p2', criado_em_dispositivo: t(3) }),
    l({ id: 'm1', empresa_id: 'alfa', nome: 'Maria', saiu_em: '2026-11-29', criado_em_dispositivo: t(4) }),
  ]
  it('vale a ponta da cadeia, com a cadeia inteira guardada', () => {
    const p = pessoasVigentes(linhas)
    expect(p.map((x) => `${x.nome}|${x.empresaId}|${x.saiuEm ?? ''}`)).toEqual(['João|beta|', 'Maria|alfa|2026-11-29'])
    expect(p[0].cadeia.map((x) => x.id)).toEqual(['p1', 'p2', 'p3'])
  })
  it('acha pelo nome (sem acento e caixa), só quem está na obra', () => {
    const p = pessoasVigentes(linhas)
    expect(pessoaPeloNome(p, 'beta', ' joao ')?.id).toBe('p3')
    expect(pessoaPeloNome(p, 'alfa', 'Maria')).toBeUndefined()
  })
  it('na entrega: cadastrada primeiro, quem saiu some', () => {
    const p = pessoasVigentes(linhas)
    const eventos = [l({ id: 'e1', tipo: 'entrega', empresa_id: 'alfa', colaborador: 'Maria' }), l({ id: 'e2', tipo: 'entrega', empresa_id: 'beta', colaborador: 'Carlos' })]
    expect(pessoasDaEmpresa({ eventos, pessoas: p }, 'alfa')).toEqual([])
    expect(pessoasDaEmpresa({ eventos, pessoas: p }, 'beta')).toEqual(['João', 'Carlos'])
    expect(pessoasDaEmpresa({ eventos }, 'alfa')).toEqual(['Maria'])
  })
})

describe('correções', () => {
  it('empresa: vale a correção mais nova; o id não muda', () => {
    const empresas: Empresa[] = [{ id: 'alfa', nome: 'Alfa', contato: null, ativa: true }]
    const c = [l({ id: 'c1', empresa_id: 'alfa', nome: 'Alfa Ltda', ativa: true, criado_em_dispositivo: t(1) }), l({ id: 'c2', empresa_id: 'alfa', nome: 'Alfa Ltda', ativa: false, criado_em_dispositivo: t(2) })]
    expect(aplicarCorrecoesEmpresas(empresas, c)).toEqual([{ id: 'alfa', nome: 'Alfa Ltda', contato: null, ativa: false }])
  })
  it('entrega: corrigida vale com os dados certos; anulada sai das contas; devolução não muda', () => {
    const eventos = [
      l({ id: 'e1', tipo: 'entrega', empresa_id: 'alfa', colaborador: 'Joao', documento_id: 'd1', revisao_id: 'r0', data_evento: '2026-11-01' }),
      l({ id: 'e2', tipo: 'entrega', empresa_id: 'alfa', documento_id: 'd2', revisao_id: 'r5', data_evento: '2026-11-01' }),
      l({ id: 'v1', tipo: 'devolucao', entrega_id: 'e1' }),
    ]
    const c = [
      l({ id: 'k1', entrega_id: 'e1', anulada: false, empresa_id: 'alfa', colaborador: 'João', documento_id: 'd1', revisao_id: 'r1', data_evento: '2026-11-02', motivo: 'x', criado_em_dispositivo: t(1) }),
      l({ id: 'k2', entrega_id: 'e2', anulada: true, motivo: 'a mais', criado_em_dispositivo: t(2) }),
    ]
    const r = aplicarCorrecoesEntregas(eventos, c)
    expect(r[0]).toMatchObject({ id: 'e1', revisao_id: 'r1', colaborador: 'João', data_evento: '2026-11-02', corrigida_por: 'k1' })
    expect(r[1]).toMatchObject({ id: 'e2', apagado: true })
    expect(r[2]).toBe(eventos[2])
    expect(eventos[0].revisao_id).toBe('r0')
    expect(correcaoDaEntrega(c, 'e1')?.id).toBe('k1')
  })
})

describe('liga e desliga (CADASTROS_LIGADOS)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })
  it('desligado: as três tabelas ficam fora da sincronização e a aba não aparece', async () => {
    vi.stubEnv('VITE_TESTE_MODULOS_FORA_DO_MENU', '')
    vi.resetModules()
    const { CADASTROS_LIGADOS } = await import('./tabelas')
    const { TABELAS_SINCRONIZADAS, BLOCOS_SINCRONIZADOS } = await import('../nucleo/tabelas')
    expect(CADASTROS_LIGADOS).toBe(false)
    for (const t of ['pessoas_obra', 'empresas_correcoes', 'distribuicao_correcoes']) {
      expect(TABELAS_SINCRONIZADAS).not.toContain(t)
      expect(BLOCOS_SINCRONIZADOS.flat()).not.toContain(t)
    }
    const { cadastrosVisiveis } = await import('./telas/TelaCadastros')
    expect(cadastrosVisiveis(true, 'gestor')).toBe(false)
  })
  it('ligado (build de testes): bloco só delas, pessoa antes das correções; aba só no PC e para gestor', async () => {
    vi.stubEnv('VITE_TESTE_MODULOS_FORA_DO_MENU', '1')
    vi.resetModules()
    const { BLOCOS_SINCRONIZADOS } = await import('../nucleo/tabelas')
    expect(BLOCOS_SINCRONIZADOS).toContainEqual(['pessoas_obra', 'empresas_correcoes', 'distribuicao_correcoes'])
    const { cadastrosVisiveis } = await import('./telas/TelaCadastros')
    expect(cadastrosVisiveis(true, 'gestor')).toBe(true)
    expect(cadastrosVisiveis(false, 'gestor')).toBe(false)
    expect(cadastrosVisiveis(true, 'campo')).toBe(false)
  })
})

describe('nome de quem corrigiu (perfis guardados no aparelho)', () => {
  const nomes = new Map([
    ['u1', 'Gestor Exemplo'],
    ['u2', 'Engenheira Exemplo'],
  ])
  it('mostra o nome do perfil; o próprio usuário ganha "(você)"', () => {
    expect(nomeDeQuem('u2', nomes, 'u1')).toBe('Engenheira Exemplo')
    expect(nomeDeQuem('u1', nomes, 'u1')).toBe('Gestor Exemplo (você)')
  })
  it('sem o nome guardado (sem internet desde sempre), volta ao "você" / "outra pessoa"', () => {
    expect(nomeDeQuem('u1', undefined, 'u1')).toBe('você')
    expect(nomeDeQuem('u9', nomes, 'u1')).toBe('outra pessoa')
    expect(nomeDeQuem(null, nomes, 'u1')).toBe('outra pessoa')
  })
})

describe('dado ruim do servidor: cadeia que aponta para si ou em círculo (revisor, 29/11)', () => {
  const l = (id: string, extra: Record<string, unknown> = {}) =>
    ({ id, empresa_id: 'alfa', nome: id, criado_em_dispositivo: '2026-11-29T10:00:00Z', ...extra }) as unknown as Linha
  it('pessoasVigentes termina: linha que aponta para si some; círculo sem ponta não vira pessoa nem trava', () => {
    const vigentes = pessoasVigentes([
      l('a', { substitui_id: 'a' }), // aponta para si
      l('b', { substitui_id: 'c' }), // b ↔ c
      l('c', { substitui_id: 'b' }),
      l('d'), // normal
      l('e', { substitui_id: 'f' }), // e → f → g → f (laço no meio)
      l('f', { substitui_id: 'g' }),
      l('g', { substitui_id: 'f' }),
    ])
    expect(vigentes.map((p) => p.id)).toEqual(['d', 'e'])
    expect(vigentes.find((p) => p.id === 'e')!.cadeia.map((x) => x.id)).toEqual(['g', 'f', 'e'])
  })
  it('aplicarCorrecoes* não seguem a cadeia: correção em círculo só vale a mais nova', () => {
    const corr = [
      { id: 'c1', entrega_id: 'e1', anulada: true, substitui_id: 'c2', criado_em_dispositivo: '2026-11-29T10:00:00Z' },
      { id: 'c2', entrega_id: 'e1', anulada: false, empresa_id: 'beta', substitui_id: 'c1', criado_em_dispositivo: '2026-11-29T11:00:00Z' },
      { id: 'c3', entrega_id: 'e2', anulada: true, substitui_id: 'c3', criado_em_dispositivo: '2026-11-29T10:00:00Z' },
    ] as unknown as Linha[]
    const eventos = [
      { id: 'e1', tipo: 'entrega', empresa_id: 'alfa' },
      { id: 'e2', tipo: 'entrega', empresa_id: 'alfa' },
    ] as unknown as Linha[]
    const saida = aplicarCorrecoesEntregas(eventos, corr)
    expect(saida.map((e) => [e.id, e.empresa_id, !!e.apagado])).toEqual([
      ['e1', 'beta', false],
      ['e2', 'alfa', true],
    ])
    const empresas = aplicarCorrecoesEmpresas([{ id: 'alfa', nome: 'Alfa', ativa: true } as Empresa], [
      { id: 'k1', empresa_id: 'alfa', nome: 'Alfa Ltda', ativa: true, substitui_id: 'k1', criado_em_dispositivo: '2026-11-29T10:00:00Z' } as unknown as Linha,
    ])
    expect(empresas[0].nome).toBe('Alfa Ltda')
  })
})

describe('mesma pessoa corrigida em dois PCs sem internet (cadeia bifurcada, 30/11)', () => {
  const l = (id: string, extra: Record<string, unknown> = {}) =>
    ({ id, empresa_id: 'alfa', nome: id, criado_em_dispositivo: '2026-11-30T08:00:00Z', ...extra }) as unknown as Linha
  it('vale a ponta mais nova; a outra fica no histórico; a pessoa não duplica nem some', () => {
    const vigentes = pessoasVigentes([
      l('p1', { nome: 'Joao' }),
      l('p2', { nome: 'João', substitui_id: 'p1', criado_em_dispositivo: '2026-11-30T09:00:00Z' }), // PC 1
      l('p3', { nome: 'João Silva', empresa_id: 'beta', substitui_id: 'p1', criado_em_dispositivo: '2026-11-30T09:30:00Z' }), // PC 2
      l('q1', { nome: 'Maria' }),
    ])
    expect(vigentes.map((p) => [p.id, p.nome, p.empresaId])).toEqual([
      ['p3', 'João Silva', 'beta'],
      ['q1', 'Maria', 'alfa'],
    ])
    const joao = vigentes[0]
    expect(joao.cadeia.map((x) => x.id)).toEqual(['p1', 'p3'])
    expect(joao.outrasPontas!.map((x) => x.id)).toEqual(['p2'])
  })
  it('mesma hora no aparelho: desempata pelo id (o maior vale), igual em todo aparelho', () => {
    const a = pessoasVigentes([l('p1'), l('p2', { substitui_id: 'p1' }), l('p9', { substitui_id: 'p1' })])
    const b = pessoasVigentes([l('p9', { substitui_id: 'p1' }), l('p2', { substitui_id: 'p1' }), l('p1')])
    expect(a.map((p) => p.id)).toEqual(['p9'])
    expect(b.map((p) => p.id)).toEqual(['p9'])
  })
  it('a correção seguinte, feita sobre a ponta que perdeu, continua a mesma pessoa', () => {
    const v = pessoasVigentes([
      l('p1'),
      l('p2', { substitui_id: 'p1', criado_em_dispositivo: '2026-11-30T09:00:00Z' }),
      l('p3', { substitui_id: 'p1', criado_em_dispositivo: '2026-11-30T09:30:00Z' }),
      l('p4', { substitui_id: 'p2', criado_em_dispositivo: '2026-11-30T10:00:00Z' }),
    ])
    expect(v.map((p) => p.id)).toEqual(['p4'])
    expect(v[0].outrasPontas!.map((x) => x.id)).toEqual(['p3'])
  })
})
