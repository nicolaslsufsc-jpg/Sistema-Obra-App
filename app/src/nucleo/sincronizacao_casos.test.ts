// Sincronização sólida, levantamento de 29/11/2026 (etapa 8 da Fase 0): os casos em que a fila trava ou
// um registro fica recusado sem precisar, com um servidor falso que responde como o PostgREST.
// Mapa completo: docs/modulos/0_nucleo_sincronizacao.md, seção 5.
//
// it.fails = DEFEITO CONHECIDO, ainda sem correção. O teste descreve o comportamento certo; enquanto o
// defeito existe ele falha, e o it.fails faz isso contar como "passou". Quando a correção entrar, o vitest
// acusa "esperava falhar e passou": aí troque it.fails por it.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BancoLocal, type Linha } from './banco_local'
import { Sincronizador } from './sincronizacao'

const OBRA = '11111111-1111-1111-1111-111111111111'
const USUARIO = '00000000-0000-0000-0000-0000000000c1'

type Resposta = { data: unknown; error: { message: string; code?: string } | null; status: number }
/** Resposta de cada pedido: envio (upsert) e baixa (select), por tabela. */
interface Regras {
  envio?: (tabela: string, linhas: Linha[]) => Resposta
  baixa?: (tabela: string) => Resposta
}

const OK: Resposta = { data: null, error: null, status: 201 }
const VAZIO: Resposta = { data: [], error: null, status: 200 }
/** O que o PostgREST responde para tabela que não existe no servidor (migração ainda não aplicada). */
const SEM_TABELA = (t: string): Resposta => ({
  data: null,
  error: { code: 'PGRST205', message: `Could not find the table 'public.${t}' in the schema cache` },
  status: 404,
})

/** Cliente falso: cada pedido responde pela regra; guarda o que foi recebido no envio. */
function servidorFalso(regras: Regras) {
  const recebidos: { tabela: string; id: string }[] = []
  const pedido = (r: () => Resposta) => {
    const p = {
      abortSignal: () => p,
      then: (ok: (v: Resposta) => unknown, falha?: (e: unknown) => unknown) => Promise.resolve().then(r).then(ok, falha),
    }
    return p
  }
  const cliente = {
    from: (tabela: string) => {
      const consulta: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'gte', 'or', 'order']) consulta[m] = () => consulta
      consulta.limit = () => pedido(() => regras.baixa?.(tabela) ?? VAZIO)
      return {
        ...consulta,
        upsert: (linhas: Linha[]) =>
          pedido(() => {
            const r = regras.envio?.(tabela, linhas) ?? OK
            if (!r.error) recebidos.push(...linhas.map((l) => ({ tabela, id: l.id })))
            return r
          }),
      }
    },
  }
  return { cliente: cliente as unknown as SupabaseClient, recebidos }
}

const novoBanco = () => new BancoLocal(`casos-${crypto.randomUUID()}`)

describe('tabela que o servidor ainda não tem (migração não aplicada, tabela atrás de chave)', () => {
  // Caso S1. Antes: 404 virava "erro permanente", o item ficava recusado e só subia se alguém tocasse em
  // "Tentar enviar de novo" depois da migração. Desde 29/11: espera a tabela, e as outras seguem.
  it('S1: registro numa tabela que o servidor não tem fica esperando, não vira recusado', async () => {
    const { cliente } = servidorFalso({ envio: (t) => (t === 'tabela_nova' ? SEM_TABELA(t) : OK) })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos', 'tabela_nova'] })
    await s.registrar('tabela_nova', OBRA, USUARIO, { nome: 'Sala 1' })

    expect(await s.enviar(USUARIO)).toEqual({ enviados: 0, comErro: 0, esperandoServidor: 1 })
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 1, comErro: 0 })
  })

  it('S1: coluna que o servidor ainda não conhece (PostgREST sem reler o esquema) também espera', async () => {
    let releu = false
    const { cliente } = servidorFalso({
      envio: () =>
        releu ? OK : { data: null, error: { code: 'PGRST204', message: "Could not find the 'nome' column of 'teste_eventos' in the schema cache" }, status: 400 },
    })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos'] })
    await s.registrar('teste_eventos', OBRA, USUARIO, { nome: 'x' })
    await s.enviar(USUARIO)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 1, comErro: 0 })
    releu = true
    await s.enviar(USUARIO)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 0, comErro: 0 })
  })

  it('S1: depois que a migração entra, o registro sobe sozinho (sem "Tentar enviar de novo")', async () => {
    let migrada = false
    const { cliente, recebidos } = servidorFalso({ envio: (t) => (t === 'tabela_nova' && !migrada ? SEM_TABELA(t) : OK) })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos', 'tabela_nova'] })
    const linha = await s.registrar('tabela_nova', OBRA, USUARIO, { nome: 'Sala 2' })
    await s.enviar(USUARIO)
    migrada = true
    await s.enviar(USUARIO)
    expect(recebidos).toEqual([{ tabela: 'tabela_nova', id: linha.id }])
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 0, comErro: 0 })
  })

  it('S1: a tabela que falta não segura as outras no envio, nem as que vêm depois dela', async () => {
    const { cliente, recebidos } = servidorFalso({ envio: (t) => (t === 'tabela_nova' ? SEM_TABELA(t) : OK) })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos', 'tabela_nova'] })
    await s.registrar('tabela_nova', OBRA, USUARIO, { nome: 'Sala 3' })
    const evento = await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P1', resultado: 'C' })
    await s.registrar('tabela_nova', OBRA, USUARIO, { nome: 'Sala 4' })
    expect(await s.enviar(USUARIO)).toEqual({ enviados: 1, comErro: 0, esperandoServidor: 2 })
    expect(recebidos).toEqual([{ tabela: 'teste_eventos', id: evento.id }])
  })

  // Caso S2. Antes: a baixa devolvia erro em toda rodada e a barra nunca chegava a "Sincronizado" (a última
  // sincronização não era gravada), mesmo com tudo o mais em dia. Desde 29/11: as outras chegam e não há erro.
  it('S2: baixa com uma tabela que o servidor não tem não deixa a sincronização em erro', async () => {
    const linhaDoServidor = { id: crypto.randomUUID(), obra_id: OBRA, atualizado_em: '2026-11-29T10:00:00+00:00' }
    const { cliente } = servidorFalso({
      baixa: (t) => (t === 'tabela_nova' ? SEM_TABELA(t) : { data: t === 'teste_eventos' ? [linhaDoServidor] : [], error: null, status: 200 }),
    })
    const s = new Sincronizador({
      banco: novoBanco(),
      cliente,
      tabelas: ['teste_eventos', 'tabela_nova'],
      blocos: [['teste_eventos'], ['tabela_nova']],
    })
    const r = await s.baixar(OBRA)
    expect(r.recebidos).toBe(1)
    expect(r.erro).toBeUndefined()
    expect(r.tabelasAusentes).toEqual(['tabela_nova'])
  })
})

describe('erro do servidor que se repete sempre no mesmo registro', () => {
  // Caso S3. Antes: 5xx é "transitório", a fila parava nele e tentava de novo na rodada seguinte, para sempre.
  // Um registro que sempre dá 500 (gatilho com defeito, consulta que estoura o tempo do banco) prendia tudo
  // o que foi marcado depois dele, em todas as obras da pessoa. Desde 29/11: depois de 5 rodadas seguidas ele
  // fica recusado (aparece na lista, com o motivo, e continua no aparelho) e o resto segue.
  it('S3: um registro que dá 500 em toda rodada não prende os outros', async () => {
    const { cliente, recebidos } = servidorFalso({
      envio: (_t, linhas) =>
        linhas.some((l) => l.elemento === 'RUIM') ? { data: null, error: { message: 'erro interno' }, status: 500 } : OK,
    })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos', 'outra_tabela'] })
    await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'RUIM', resultado: 'C' })
    const depois = await s.registrar('outra_tabela', OBRA, USUARIO, { elemento: 'P2', resultado: 'C' })

    for (let rodada = 0; rodada < 10; rodada++) await s.enviar(USUARIO)
    expect(recebidos.map((r) => r.id)).toContain(depois.id)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 0, comErro: 1 })
    const [recusado] = await s.itensComErro(USUARIO)
    expect(recusado.linha.elemento).toBe('RUIM')
    expect(recusado.erro).toMatch(/o servidor falhou 5 vezes seguidas/)
  })

  it('S3: até 4 rodadas com 500 a fila só espera; "Tentar enviar de novo" recomeça a conta', async () => {
    let sempre500 = true
    const { cliente } = servidorFalso({ envio: () => (sempre500 ? { data: null, error: { message: 'erro interno' }, status: 500 } : OK) })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos'] })
    await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P4', resultado: 'C' })
    for (let rodada = 0; rodada < 4; rodada++) expect((await s.enviar(USUARIO)).parouPor?.status).toBe(500)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 1, comErro: 0 })
    await s.enviar(USUARIO)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 0, comErro: 1 })
    await s.tentarDeNovo(USUARIO)
    await s.enviar(USUARIO)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 1, comErro: 0 })
    sempre500 = false
    expect(await s.enviar(USUARIO)).toEqual({ enviados: 1, comErro: 0 })
  })

  it('S3: foto em que o armazenamento falha sempre fica recusada depois de 5 rodadas, e o resto segue', async () => {
    const { cliente: base, recebidos } = servidorFalso({})
    const cliente = {
      ...base,
      from: base.from,
      storage: { from: () => ({ upload: async () => ({ data: null, error: { message: 'erro interno', status: 500 } }) }) },
    } as unknown as SupabaseClient
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['arquivos', 'teste_eventos'] })
    await s.registrarArquivo(OBRA, USUARIO, 'fvs', new Blob([new Uint8Array(10)]), 'nc.jpg')
    const depois = await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P5', resultado: 'C' })
    for (let rodada = 0; rodada < 5; rodada++) await s.enviar(USUARIO)
    expect(recebidos.map((r) => r.id)).toEqual([depois.id])
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 0, comErro: 1 })
  })

  it('S3: 500 de uma vez só (servidor caiu e voltou) não recusa nada (hoje já é assim)', async () => {
    let falhas = 1
    const { cliente } = servidorFalso({
      envio: () => (falhas-- > 0 ? { data: null, error: { message: 'erro interno' }, status: 503 } : OK),
    })
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos'] })
    await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P3', resultado: 'NC' })
    expect((await s.enviar(USUARIO)).parouPor?.gravidade).toBe('transitorio')
    expect(await s.enviar(USUARIO)).toEqual({ enviados: 1, comErro: 0 })
  })
})

describe('hora do aparelho no envio (S4)', () => {
  it('cada envio leva no cabeçalho x-relogio-aparelho a hora do aparelho naquele instante', async () => {
    const cabecalhos: Record<string, string>[] = []
    const cliente = {
      from: () => ({
        upsert: () => {
          const h: Record<string, string> = {}
          cabecalhos.push(h)
          const p = {
            setHeader: (nome: string, valor: string) => {
              h[nome] = valor
              return p
            },
            abortSignal: () => p,
            then: (ok: (v: Resposta) => unknown) => Promise.resolve(OK).then(ok),
          }
          return p
        },
      }),
    } as unknown as SupabaseClient
    const s = new Sincronizador({ banco: novoBanco(), cliente, tabelas: ['teste_eventos'] })
    await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P6', resultado: 'C' })
    const antes = Date.now()
    await s.enviar(USUARIO)
    expect(cabecalhos).toHaveLength(1)
    const hora = Date.parse(cabecalhos[0]['x-relogio-aparelho'])
    expect(hora).toBeGreaterThanOrEqual(antes)
    expect(hora).toBeLessThanOrEqual(Date.now())
    expect(cabecalhos[0]['x-relogio-aparelho']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })
})
