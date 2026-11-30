// Sincronização sólida, levantamento de 29/11/2026 (docs/modulos/0_nucleo_sincronizacao.md, seção 5), caso S5:
// planta com linha em "arquivos" mas sem o arquivo no armazenamento (o servidor responde 400 "Object not found").
import { beforeEach, describe, expect, it, vi } from 'vitest'

const baixadas: string[] = []
const SEM_ARQUIVO = new Set<string>()
const SEM_INTERNET = new Set<string>()

const planta = (id: string) => ({ id, prancha: `EXE-FOR-${id}`, manifest: { tamanho: 10 }, pacote: { tamanho: 100 } })
const PLANTAS = [planta('a'), planta('b'), planta('c')]

vi.mock('../fvs/dados', () => ({
  carregar: async () => ({
    pavimentos: [{ id: 'pv1' }],
    plantasDe: new Map([['pv1', PLANTAS]]),
    plantaPorId: new Map(PLANTAS.map((p) => [p.id, p])),
  }),
  baixarPlanta: async (p: { id: string }) => {
    // o que baixarArquivo (fvs/dados.ts) faz com o 400 "Object not found" do armazenamento
    if (SEM_ARQUIVO.has(p.id)) throw Object.assign(new Error('O arquivo desta planta não está no servidor.'), { semArquivoNoServidor: true })
    if (SEM_INTERNET.has(p.id)) throw new TypeError('Failed to fetch')
    baixadas.push(p.id)
  },
}))
vi.mock('../fvs/pacote', () => ({ pacotesNoAparelho: async () => new Map() }))

const { baixarQueFaltam } = await import('./plantas_offline')

describe('plantas para usar sem internet: planta sem arquivo no servidor', () => {
  beforeEach(() => {
    baixadas.length = 0
    SEM_ARQUIVO.clear()
    SEM_INTERNET.clear()
  })

  it('com todas no servidor, baixa as três (hoje já é assim)', async () => {
    await baixarQueFaltam('obra', { obraId: 'obra', usuarioId: 'u' }, () => {})
    expect(baixadas).toEqual(['a', 'b', 'c'])
  })

  // Antes: a primeira que falhava interrompia as seguintes, e o menu não tentava de novo sozinho depois de um erro.
  // Uma planta sem arquivo no servidor deixava sem internet todas as que vinham depois dela.
  it('S5: a planta sem arquivo no servidor não impede as outras de baixar', async () => {
    SEM_ARQUIVO.add('b')
    const erro = await baixarQueFaltam('obra', { obraId: 'obra', usuarioId: 'u' }, () => {}).catch((e: Error) => e)
    expect(baixadas).toEqual(['a', 'c'])
    expect(String(erro)).toMatch(/planta EXE-FOR-b não está no servidor\. Avise o escritório; as outras plantas já estão no aparelho/)
  })

  it('S5: sem internet para logo, sem esperar o prazo de cada uma das seguintes', async () => {
    SEM_INTERNET.add('b')
    await expect(baixarQueFaltam('obra', { obraId: 'obra', usuarioId: 'u' }, () => {})).rejects.toThrow('Failed to fetch')
    expect(baixadas).toEqual(['a'])
  })
})
