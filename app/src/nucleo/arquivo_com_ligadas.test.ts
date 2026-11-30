// S7 (29/11/2026, docs/modulos/0_nucleo_sincronizacao.md, seção 5): a foto e a linha que a liga numa gravação só.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BancoLocal } from './banco_local'
import { Sincronizador } from './sincronizacao'

const OBRA = '11111111-1111-1111-1111-111111111111'
const USUARIO = '00000000-0000-0000-0000-0000000000c1'
const EVENTO = '22222222-2222-2222-2222-222222222222'

function aparelho() {
  const banco = new BancoLocal(`ligadas-${crypto.randomUUID()}`)
  const s = new Sincronizador({ banco, cliente: {} as SupabaseClient, tabelas: ['arquivos', 'fvs_fotos'] })
  return { banco, s }
}

const foto = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })

describe('arquivo e as linhas ligadas a ele (S7)', () => {
  it('grava o arquivo e a ligação juntos; na fila, o arquivo vem antes', async () => {
    const { banco, s } = aparelho()
    const { arquivo, ligadas } = await s.registrarArquivoCom(OBRA, USUARIO, 'fvs', foto(), 'nc.jpg', [
      { tabela: 'fvs_fotos', campos: (a) => ({ evento_id: EVENTO, arquivo_id: a.id }) },
    ])
    expect(ligadas[0]).toMatchObject({ evento_id: EVENTO, arquivo_id: arquivo.id, usuario_id: USUARIO })
    const fila = await banco.fila.orderBy('seq').toArray()
    expect(fila.map((i) => i.tabela)).toEqual(['arquivos', 'fvs_fotos'])
    expect(fila[0].arquivo).toMatchObject({ caminho: `${OBRA}/fvs/${arquivo.id}.jpg`, tamanho: 3 })
    expect((await banco.conteudos.get(arquivo.id))?.bytes.byteLength).toBe(3)
    expect(await s.contarFila(USUARIO)).toEqual({ pendentes: 2, comErro: 0 })
  })

  it('se a gravação falha no meio, não fica foto solta: nem arquivo, nem conteúdo, nem fila', async () => {
    const { banco, s } = aparelho()
    const original = banco.fila.bulkAdd.bind(banco.fila)
    banco.fila.bulkAdd = (async () => {
      throw new Error('aparelho sem espaço')
    }) as unknown as typeof banco.fila.bulkAdd
    await expect(
      s.registrarArquivoCom(OBRA, USUARIO, 'fvs', foto(), 'nc.jpg', [{ tabela: 'fvs_fotos', campos: (a) => ({ evento_id: EVENTO, arquivo_id: a.id }) }]),
    ).rejects.toThrow('aparelho sem espaço')
    banco.fila.bulkAdd = original
    expect(await banco.registros.count()).toBe(0)
    expect(await banco.conteudos.count()).toBe(0)
    expect(await banco.fila.count()).toBe(0)
  })

  it('ligação inválida (coluna do núcleo, tabela fora da lista) recusa antes de gravar qualquer coisa', async () => {
    const { banco, s } = aparelho()
    await expect(s.registrarArquivoCom(OBRA, USUARIO, 'fvs', foto(), 'nc.jpg', [{ tabela: 'fvs_fotos', campos: () => ({ usuario_id: 'x' }) }])).rejects.toThrow(
      /preenchida pelo núcleo/,
    )
    await expect(s.registrarArquivoCom(OBRA, USUARIO, 'fvs', foto(), 'nc.jpg', [{ tabela: 'outra', campos: () => ({}) }])).rejects.toThrow(/não está na lista/)
    expect(await banco.registros.count()).toBe(0)
  })

  it('registrarArquivo sem ligadas continua igual', async () => {
    const { banco, s } = aparelho()
    const a = await s.registrarArquivo(OBRA, USUARIO, 'documentos', foto(), 'Laudo 1.PDF')
    expect(a.caminho).toBe(`${OBRA}/documentos/${a.id}.pdf`)
    expect(a.nome_original).toBe('Laudo 1.PDF')
    expect(await banco.fila.count()).toBe(1)
  })
})
