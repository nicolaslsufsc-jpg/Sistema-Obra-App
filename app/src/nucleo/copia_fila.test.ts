// S6 (29/11/2026, docs/modulos/0_nucleo_sincronizacao.md, seção 5): cópia da fila parada há mais de 1 dia.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BancoLocal } from './banco_local'
import { Sincronizador } from './sincronizacao'
import { filaParada, FILA_PARADA_MS, podeRestaurar } from './copia_fila'
import { aplicarSalvamento, desempacotar, empacotar, gerarSalvamento } from './salvamento'
import type { ObraLocal, UsuarioLocal } from './conta'

const OBRA: ObraLocal = { id: '11111111-1111-1111-1111-111111111111', codigo: 'EXE', nome: 'Obra Exemplo', empresa: 'Construtora Exemplo', papel: 'campo' }
const OUTRA = '33333333-3333-3333-3333-333333333333'
const ANA: UsuarioLocal = { id: '00000000-0000-0000-0000-0000000000a1', email: 'ana@exemplo.com' }
const BETO: UsuarioLocal = { id: '00000000-0000-0000-0000-0000000000b2', email: 'beto@exemplo.com' }
const DIA = FILA_PARADA_MS

function aparelho() {
  const banco = new BancoLocal(`copia-${crypto.randomUUID()}`)
  return { banco, s: new Sincronizador({ banco, cliente: {} as SupabaseClient, tabelas: ['teste_eventos', 'arquivos'] }) }
}

describe('fila parada há mais de 1 dia (S6)', () => {
  it('fila recente não avisa; depois de 1 dia avisa com quantos e desde quando (só desta pessoa e desta obra)', async () => {
    const { banco, s } = aparelho()
    await s.registrar('teste_eventos', OBRA.id, ANA.id, { elemento: 'P1', resultado: 'C' })
    await s.registrar('teste_eventos', OBRA.id, ANA.id, { elemento: 'P2', resultado: 'NC' })
    await s.registrar('teste_eventos', OUTRA, ANA.id, { elemento: 'P3', resultado: 'C' })
    await s.registrar('teste_eventos', OBRA.id, BETO.id, { elemento: 'P4', resultado: 'C' })
    const primeiro = (await banco.fila.orderBy('seq').first())!.criado_em
    expect(await filaParada(banco, ANA.id, OBRA.id)).toBeNull()
    const amanha = new Date(Date.parse(primeiro) + DIA + 1000)
    expect(await filaParada(banco, ANA.id, OBRA.id, amanha)).toEqual({ quantos: 2, desde: primeiro })
  })

  it('sem fila, nada a avisar', async () => {
    const { banco } = aparelho()
    expect(await filaParada(banco, ANA.id, OBRA.id, new Date(Date.now() + 10 * DIA))).toBeNull()
  })

  it('a cópia volta inteira num aparelho limpo (com a foto) e entra na fila de envio da mesma pessoa', async () => {
    const a = aparelho()
    await a.s.registrar('teste_eventos', OBRA.id, ANA.id, { elemento: 'P1', resultado: 'NC' })
    const foto = await a.s.registrarArquivo(OBRA.id, ANA.id, 'fvs', new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' }), 'nc.jpg')
    const copia = await desempacotar(await empacotar(await gerarSalvamento(a.banco, ANA, OBRA)))
    expect(podeRestaurar(copia, ANA)).toBeNull()

    const limpo = aparelho() // os dados do navegador foram apagados
    expect(await aplicarSalvamento(limpo.banco, copia, ANA)).toEqual({ novos: 2, repetidos: 0 })
    expect(await limpo.s.contarFila(ANA.id)).toEqual({ pendentes: 2, comErro: 0 })
    expect(new Uint8Array((await limpo.banco.conteudos.get(foto.id))!.bytes)).toEqual(new Uint8Array([9, 8, 7]))
  })

  it('cópia de outra pessoa não volta (subiria com o nome errado); a do modo sem conta deste aparelho volta', () => {
    expect(podeRestaurar({ usuario: ANA }, BETO)).toMatch(/é de outra pessoa \(ana@exemplo\.com\)/)
    const semConta = '00000000-0000-0000-0000-0000000000c0'
    expect(podeRestaurar({ usuario: { id: semConta, email: '' } }, BETO, semConta)).toBeNull()
  })
})
