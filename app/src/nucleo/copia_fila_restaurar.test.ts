// Restauração da cópia com conta (revisor, 30/11/2026): o .obra é JSON compactado e editável; o aparelho não
// aceita obra fora da conta, papel nem fichas do arquivo, nem registros de outra pessoa.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BancoLocal } from './banco_local'
import { conferirCopia, restaurarCopiaComConta } from './copia_fila'
import { desempacotar, empacotar, type Salvamento } from './salvamento'
import type { ObraLocal, UsuarioLocal } from './conta'

const OBRA: ObraLocal = { id: '11111111-1111-1111-1111-111111111111', codigo: 'EXE', nome: 'Obra Exemplo', empresa: 'Construtora Exemplo', papel: 'campo' }
const OUTRA: ObraLocal = { id: '33333333-3333-3333-3333-333333333333', codigo: 'EXE2', nome: 'Outra Obra Exemplo', empresa: null, papel: 'campo' }
const ANA: UsuarioLocal = { id: '00000000-0000-0000-0000-0000000000a1', email: 'ana@exemplo.com' }
const BETO: UsuarioLocal = { id: '00000000-0000-0000-0000-0000000000b2', email: 'beto@exemplo.com' }
const FICHA = '44444444-4444-4444-4444-444444444444'

/** Um .obra montado à mão, como alguém faria abrindo o arquivo num editor. */
function arquivo(mudar: (s: Salvamento) => void = () => {}): Salvamento {
  const item = (n: number) => ({
    usuario_id: ANA.id,
    obra_id: OBRA.id,
    tabela: 'teste_eventos',
    id: `e0000000-0000-0000-0000-00000000000${n}`,
    linha: { id: `e0000000-0000-0000-0000-00000000000${n}`, obra_id: OBRA.id, usuario_id: ANA.id, elemento: `P${n}`, resultado: 'C', ficha_id: FICHA },
    estado: 'pendente' as const,
    tentativas: 0,
    criado_em: '2026-11-28T10:00:00.000Z',
  })
  const s = {
    formato: 'sistema-obra-salvo',
    versao: 1,
    gerado_em: '2026-11-29T10:00:00.000Z',
    dispositivo_id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
    usuario: ANA,
    obra: OBRA,
    itens: [item(1), item(2)],
    conteudos: [],
    fichas: [{ id: FICHA, obra_id: OBRA.id, codigo: 'EXE-PVS-FALSA', itens: [{ n: 1, titulo: 'Item inventado' }] }],
  } as unknown as Salvamento
  mudar(s)
  return s
}

/** Passa pelo empacotar e desempacotar, como o arquivo de verdade. */
async function peloArquivo(s: Salvamento): Promise<Salvamento> {
  return desempacotar(await empacotar(s))
}

const banco = () => new BancoLocal(`copia-conta-${crypto.randomUUID()}`)

describe('restaurar a cópia com conta: o aparelho não aceita arquivo mexido', () => {
  it('cópia certa volta: registros na fila, em nome de quem está logado', async () => {
    const b = banco()
    const r = await restaurarCopiaComConta(b, await peloArquivo(arquivo()), ANA, [OBRA])
    expect(r).toEqual({ novos: 2, repetidos: 0 })
    const fila = await b.fila.toArray()
    expect(fila.map((i) => [i.usuario_id, i.linha.usuario_id, i.obra_id])).toEqual([
      [ANA.id, ANA.id, OBRA.id],
      [ANA.id, ANA.id, OBRA.id],
    ])
  })

  it('obra que não está na conta de quem restaura: recusada, nada entra (nem a obra na lista do aparelho)', async () => {
    const b = banco()
    const s = await peloArquivo(arquivo((x) => {
      x.obra = OUTRA
      for (const i of x.itens) {
        i.obra_id = OUTRA.id
        i.linha.obra_id = OUTRA.id
      }
    }))
    const r = await restaurarCopiaComConta(b, s, ANA, [OBRA])
    expect(r).toEqual({ recusa: expect.stringMatching(/obra que não está na sua conta/) })
    expect(await b.fila.count()).toBe(0)
    expect(await b.registros.count()).toBe(0)
    expect(await b.lerMeta('obras')).toBeUndefined()
  })

  it('papel de admin no arquivo não vale: a obra entra como o login a conhece', async () => {
    const b = banco()
    await b.gravarMeta('obras', [OBRA])
    const s = await peloArquivo(arquivo((x) => {
      x.obra = { ...OBRA, papel: 'admin', nome: 'Nome trocado no arquivo' }
    }))
    expect(await restaurarCopiaComConta(b, s, ANA, [OBRA])).toEqual({ novos: 2, repetidos: 0 })
    expect(await b.lerMeta<ObraLocal[]>('obras')).toEqual([OBRA])
    // aparelho que ainda não tinha a obra na lista: entra a do login, não a do arquivo
    const b2 = banco()
    await restaurarCopiaComConta(b2, s, ANA, [OBRA])
    expect(await b2.lerMeta<ObraLocal[]>('obras')).toEqual([OBRA])
  })

  it('fichas falsas no arquivo não entram (com conta, a ficha vem do servidor)', async () => {
    const b = banco()
    await restaurarCopiaComConta(b, await peloArquivo(arquivo()), ANA, [OBRA])
    expect(await b.registros.get(['fichas_modelo', FICHA])).toBeUndefined()
  })

  it('arquivo de outra pessoa (usuario.id do arquivo): recusado', async () => {
    const b = banco()
    const s = await peloArquivo(arquivo((x) => {
      x.usuario = BETO
      for (const i of x.itens) {
        i.usuario_id = BETO.id
        i.linha.usuario_id = BETO.id
      }
    }))
    expect(await restaurarCopiaComConta(b, s, ANA, [OBRA])).toEqual({ recusa: expect.stringMatching(/outra pessoa/) })
    expect(await b.fila.count()).toBe(0)
  })

  it('usuário trocado só no cabeçalho do arquivo (registros de outra pessoa): recusado, nada entra', async () => {
    const b = banco()
    // alguém pegou a cópia do Beto e pôs o id da Ana em cima, para ela restaurar
    const s = await peloArquivo(arquivo((x) => {
      x.itens[1].usuario_id = BETO.id
      x.itens[1].linha.usuario_id = BETO.id
    }))
    expect(conferirCopia(s, ANA, [OBRA])).toMatch(/registros de outra pessoa/)
    expect(await restaurarCopiaComConta(b, s, ANA, [OBRA])).toEqual({ recusa: expect.stringMatching(/registros de outra pessoa/) })
    expect(await b.fila.count()).toBe(0)
    // só no usuario_id da linha também conta
    const s2 = await peloArquivo(arquivo((x) => {
      x.itens[0].linha.usuario_id = BETO.id
    }))
    expect(conferirCopia(s2, ANA, [OBRA])).toMatch(/registros de outra pessoa/)
  })

  it('registro de outra obra escondido no arquivo da obra certa: só esse fica de fora', async () => {
    const b = banco()
    const s = await peloArquivo(arquivo((x) => {
      x.itens[1].obra_id = OUTRA.id
      x.itens[1].linha.obra_id = OUTRA.id
    }))
    expect(await restaurarCopiaComConta(b, s, ANA, [OBRA, OUTRA])).toEqual({ novos: 1, repetidos: 0 })
    expect((await b.fila.toArray()).map((i) => i.obra_id)).toEqual([OBRA.id])
  })

  it('cópia do modo sem conta deste aparelho volta em nome de quem entrou (C1)', async () => {
    const SEM_CONTA = '00000000-0000-0000-0000-00000000005c'
    const b = banco()
    const s = await peloArquivo(arquivo((x) => {
      x.usuario = { id: SEM_CONTA, email: 'sem-conta@este-aparelho' }
      for (const i of x.itens) {
        i.usuario_id = SEM_CONTA
        i.linha.usuario_id = SEM_CONTA
      }
    }))
    expect(await restaurarCopiaComConta(b, s, ANA, [OBRA], SEM_CONTA)).toEqual({ novos: 2, repetidos: 0 })
    expect((await b.fila.toArray()).every((i) => i.usuario_id === ANA.id && i.linha.usuario_id === ANA.id)).toBe(true)
  })
})
