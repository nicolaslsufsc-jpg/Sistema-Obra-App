// S9 (29/11/2026, docs/modulos/0_nucleo_sincronizacao.md, seção 5): envio logo depois do toque.
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BancoLocal } from './banco_local'
import { Sincronizador } from './sincronizacao'
import { ESPERA_DEPOIS_DO_TOQUE_MS, esperaDepoisDoToque } from './depois_do_toque'

const OBRA = '11111111-1111-1111-1111-111111111111'
const USUARIO = '00000000-0000-0000-0000-0000000000c1'

describe('envio logo depois do toque (S9)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a rodada vem 3 s depois do último toque; toques seguidos vão numa rodada só', () => {
    vi.useFakeTimers()
    const rodada = vi.fn()
    const espera = esperaDepoisDoToque(rodada)
    expect(ESPERA_DEPOIS_DO_TOQUE_MS).toBe(3_000)
    espera.tocar()
    vi.advanceTimersByTime(2_000)
    espera.tocar() // outro toque antes dos 3 s: recomeça a conta
    vi.advanceTimersByTime(2_999)
    expect(rodada).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(rodada).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(rodada).toHaveBeenCalledTimes(1)
  })

  it('parar (tela fechada) desiste da rodada agendada', () => {
    vi.useFakeTimers()
    const rodada = vi.fn()
    const espera = esperaDepoisDoToque(rodada)
    espera.tocar()
    espera.parar()
    vi.advanceTimersByTime(10_000)
    expect(rodada).not.toHaveBeenCalled()
  })

  it('o núcleo avisa a cada registro gravado (registrar, registrarVarios, registrarArquivo), com a pessoa', async () => {
    const s = new Sincronizador({
      banco: new BancoLocal(`toque-${crypto.randomUUID()}`),
      cliente: {} as SupabaseClient,
      tabelas: ['teste_eventos', 'arquivos'],
    })
    const avisos: string[] = []
    const parar = s.aoRegistrar((quem) => avisos.push(quem))
    await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P1', resultado: 'C' })
    await s.registrarVarios('teste_eventos', OBRA, USUARIO, [{ elemento: 'P2' }, { elemento: 'P3' }])
    await s.registrarArquivo(OBRA, USUARIO, 'fvs', new Blob([new Uint8Array(4)]), 'nc.jpg')
    expect(avisos).toEqual([USUARIO, USUARIO, USUARIO])
    parar()
    await s.registrar('teste_eventos', OBRA, USUARIO, { elemento: 'P4', resultado: 'C' })
    expect(avisos).toHaveLength(3)
  })

  it('registro que não grava não avisa (nada a enviar)', async () => {
    const s = new Sincronizador({ banco: new BancoLocal(`toque-${crypto.randomUUID()}`), cliente: {} as SupabaseClient, tabelas: ['teste_eventos'] })
    const avisos: string[] = []
    s.aoRegistrar((quem) => avisos.push(quem))
    await expect(s.registrar('teste_eventos', OBRA, USUARIO, { usuario_id: 'x' })).rejects.toThrow()
    expect(avisos).toEqual([])
  })
})
