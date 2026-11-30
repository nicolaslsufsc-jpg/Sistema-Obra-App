// Detalhe hidrossanitário do cômodo (30/11/2026, docs/modulos/7_instalacoes_detalhe_hidro.md), na bancada da FVS com
// a planta de ambientes de exemplo do pipeline (obra fictícia EXE, pipeline/testes/exemplos/detalhe_hidro_exe):
// o botão "Conferir no detalhe" no painel do cômodo, a planta ampliada com os pontos, o toque (OK, errado com a
// observação, tirar), o registro em barra_id deste cômodo, o isométrico só para ver, em 375, tablet e 1280.
// Duas bancadas: com a chave ligada (build de testes, VITE_TESTE_MODULOS_FORA_DO_MENU=1) e desligada (sem botão).
// Roda com SO_E2E=1 (GitHub) ou SO_BANCADA=1 (no PC: ver fvs_bancada.e2e.test.ts). SO_PRINTS=pasta guarda os prints.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { naDisciplinaFvs, noInicioFvs } from './fvs_inicio'
/* eslint-disable @typescript-eslint/no-explicit-any */
type Page = any

const ATIVO = process.env.SO_E2E === '1' || process.env.SO_BANCADA === '1'
const suite = ATIVO ? describe : describe.skip
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PIPELINE = path.resolve(RAIZ, '../pipeline')
const PRINTS = process.env.SO_PRINTS
const NO_BRASIL = { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' }
const PAGINA = 'dev/fvs.html?abrir=0&hidro=/__hidro__/'
const OBRA = 'b0000000-0000-0000-0000-0000000000bb'
const PLANTA_HIDRO = 'a2000000-0000-0000-0000-0000000000f9'
const ARQUIVOS: Record<string, { corpo: Buffer; tipo: string }> = {
  'manifest.json': { corpo: readFileSync(path.join(PIPELINE, 'testes/exemplos/detalhe_hidro_exe/Ambientes/manifest.json')), tipo: 'application/json' },
  'pacote.bin': { corpo: readFileSync(path.join(PIPELINE, 'testes/exemplos/detalhe_hidro_exe/Ambientes/pacote.bin')), tipo: 'application/octet-stream' },
  'fichas.json': { corpo: readFileSync(path.join(PIPELINE, 'fvs/fichas_detalhe_hidro.exemplo.json')), tipo: 'application/json' },
}
const MANIFEST = JSON.parse(ARQUIVOS['manifest.json'].corpo.toString('utf8'))
const idDe = (nome: string) => Object.entries(MANIFEST.elementos as Record<string, { nome: string; pontos_detalhe: Record<string, string> }>).find(([, e]) => e.nome === nome)!

let ligado: ViteDevServer
let desligado: ViteDevServer
let navegador: any

async function subir(comAChave: boolean): Promise<ViteDevServer> {
  if (comAChave) process.env.VITE_TESTE_MODULOS_FORA_DO_MENU = '1'
  else delete process.env.VITE_TESTE_MODULOS_FORA_DO_MENU
  try {
    const s = await createServer({ root: RAIZ, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } })
    await s.listen()
    return s
  } finally {
    delete process.env.VITE_TESTE_MODULOS_FORA_DO_MENU
  }
}

async function abrir(servidor: ViteDevServer, largura: number, altura: number) {
  const toque = largura < 700
  const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: largura, height: altura }, hasTouch: toque, isMobile: toque })
  // os arquivos do exemplo do pipeline, servidos pelo teste (a bancada busca em /__hidro__/)
  await contexto.route((u: URL) => u.pathname.startsWith('/__hidro__/'), (r: any) => {
    const nome = new URL(r.request().url()).pathname.split('/').pop()!
    const a = ARQUIVOS[nome]
    return a ? r.fulfill({ status: 200, body: a.corpo, contentType: a.tipo }) : r.fulfill({ status: 404, body: '' })
  })
  const p: Page = await contexto.newPage()
  const erros: string[] = []
  p.on('pageerror', (e: Error) => erros.push(e.message))
  if (process.env.SO_CPU_LENTA) await (await contexto.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SO_CPU_LENTA) })
  await p.goto(`${servidor.resolvedUrls!.local[0]}${PAGINA}`)
  await noInicioFvs(p)
  return { contexto, p, erros }
}

/** Abre o cômodo na planta de ambientes do pavimento do exemplo, com a ficha `codigo` no painel. */
async function noComodo(p: Page, nome: string, codigo: string) {
  await naDisciplinaFvs(p, 'acabamentos', 'detalhe hidro')
  await p.getByTestId('fvs-ambientes').locator('[data-testid=fvs-planta], .fv-trechos .fv-abrir').first().click()
  await p.locator('.fv-mapa .leaflet-tile').first().waitFor()
  await p.fill('.fv-busca', nome)
  await p.press('.fv-busca', 'Enter')
  await noPainel(p, nome)
  await p.locator('.fv-painel select[aria-label="Ficha"]').selectOption(codigo)
}

/** O painel mostra o cômodo (o título é o nome do cômodo; o código, AC-01, vem no texto do painel). */
const noPainel = (p: Page, nome: string) => p.waitForFunction((n: string) => (document.querySelector('.fv-painel')?.textContent ?? '').includes(n), nome)
const rolagem = (p: Page): Promise<number> => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const situacoes = (p: Page): Promise<string[]> => p.getByTestId('fvs-hidro-ponto').evaluateAll((bs: HTMLElement[]) => bs.map((b) => b.dataset.sit))
const print = async (p: Page, nome: string) => {
  if (PRINTS) await p.screenshot({ path: path.join(PRINTS, nome), fullPage: false })
}

/** Os registros da FVS no aparelho com barra_id (o ponto do detalhe), do mais velho para o mais novo. */
const registrosDosPontos = (p: Page): Promise<Array<Record<string, any>>> =>
  p.evaluate(`(async () => {
    const { sincronizador } = await import('/src/nucleo/servicos.ts')
    const l = await sincronizador.linhas('fvs_eventos', '${OBRA}')
    return l.filter((e) => e.barra_id).sort((a, b) => (a.criado_em_dispositivo < b.criado_em_dispositivo ? -1 : 1))
  })()`)

suite('Detalhe hidrossanitário do cômodo (bancada, Chrome)', () => {
  beforeAll(async () => {
    process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:9'
    ligado = await subir(true)
    desligado = await subir(false)
    const pw = createRequire(import.meta.url)(process.env.SO_PLAYWRIGHT || 'playwright')
    navegador = await pw.chromium.launch(process.env.SO_CHROME ? { channel: process.env.SO_CHROME, headless: true } : { headless: true })
  }, 120_000)

  afterAll(async () => {
    await navegador?.close()
    await ligado?.close()
    await desligado?.close()
  })

  it('375, ligada: conferir a água do WC no detalhe; OK, errado com observação e tirar; o outro WC não muda', async () => {
    const { contexto, p, erros } = await abrir(ligado, 375, 812)
    const [idWc2, wc2] = idDe('AC-02')
    await noComodo(p, 'AC-02', 'EXE-PVS-HID')
    const botao = p.getByTestId('fvs-hidro-abrir')
    expect(await botao.innerText()).toBe('Conferir no detalhe (0 de 2 OK)')
    await print(p, 'hidro_painel_375.png')
    await botao.click()
    await p.getByTestId('fvs-hidro').waitFor()
    // a planta ampliada da água (resposta 4) com os 2 pontos; o isométrico só para ver (resposta 2)
    expect(await p.getByTestId('fvs-hidro-planta').count()).toBe(1)
    expect(await p.getByTestId('fvs-hidro-planta').innerText()).toContain('Hidráulica · Wc 1 · planta')
    expect(await p.getByTestId('fvs-hidro-iso').innerText()).toContain('só para ver')
    expect(await p.getByTestId('fvs-hidro-ponto').count()).toBe(2)
    // a altura só informa (resposta 3)
    expect(await p.getByTestId('fvs-hidro-item').first().innerText()).toContain('LV · Lavatório · altura 60 cm')
    await p.locator('.fv-hidro-planta img').first().evaluate((img: HTMLImageElement) => (img.complete ? null : new Promise((r) => (img.onload = r))))
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    await print(p, 'hidro_detalhe_375.png')

    // 1º toque: OK
    const lv = p.locator('[data-testid=fvs-hidro-ponto][data-ponto="H-LV-1008-115"]')
    const rg = p.locator('[data-testid=fvs-hidro-ponto][data-ponto="H-RG-834-197"]')
    await lv.click()
    await p.waitForFunction(() => document.querySelector('[data-ponto="H-LV-1008-115"]')?.getAttribute('data-sit') === 'liberado')
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-hidro-avanco]')?.textContent === '1 de 2 pontos OK')
    // o registro: barra_id = o id do ponto NESTE cômodo, planta de ambientes, item de pontos da ficha de água
    await p.waitForFunction(`(async () => {
      const { sincronizador } = await import('/src/nucleo/servicos.ts')
      return (await sincronizador.linhas('fvs_eventos', '${OBRA}')).some((e) => e.barra_id)
    })()`)
    const [r1] = await registrosDosPontos(p)
    expect([r1.barra_id, r1.planta_id, r1.item, r1.resultado, r1.elemento_id ?? null]).toEqual([wc2.pontos_detalhe['H-LV-1008-115'], PLANTA_HIDRO, 2, 'C', null])

    // 2º toque no registro: a caixa do errado abre e o ponto fica "em edição": o topo não o conta como OK
    await rg.click()
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-hidro-avanco]')?.textContent === '2 de 2 pontos OK')
    await rg.click()
    await p.getByTestId('fvs-hidro-nc').waitFor()
    expect(await situacoes(p)).toEqual(['liberado', 'editando'])
    expect(await p.getByTestId('fvs-hidro-avanco').innerText()).toBe('1 de 2 pontos OK')
    expect(await p.getByTestId('fvs-hidro-item').nth(1).innerText()).toContain('em edição')
    // Cancelar: volta ao que estava (OK), sem gravar nada
    await p.getByTestId('fvs-hidro-nc-cancelar').click()
    await p.waitForFunction(() => !document.querySelector('[data-testid=fvs-hidro-nc]'))
    expect(await situacoes(p)).toEqual(['liberado', 'liberado'])
    expect(await p.getByTestId('fvs-hidro-avanco').innerText()).toBe('2 de 2 pontos OK')
    // de novo, agora até o fim: errado, só com a observação e o Confirmar
    await rg.click()
    await p.getByTestId('fvs-hidro-nc').waitFor()
    expect(await p.getByTestId('fvs-hidro-nc-confirmar').isDisabled()).toBe(true)
    await p.getByTestId('fvs-hidro-nc-texto').fill('Registro 10 cm fora do eixo')
    await print(p, 'hidro_errado_375.png')
    await p.getByTestId('fvs-hidro-nc-confirmar').click()
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-hidro-avanco]')?.textContent === '1 de 2 pontos OK · 1 errado')
    expect(await situacoes(p)).toEqual(['liberado', 'reprovado'])
    expect(await p.getByTestId('fvs-hidro-item').nth(1).innerText()).toContain('Registro 10 cm fora do eixo')
    // 3º toque: tira a verificação
    await rg.click()
    await p.waitForFunction(() => document.querySelector('[data-ponto="H-RG-834-197"]')?.getAttribute('data-sit') === 'nada')
    // a tela mostra o toque na hora; o registro grava depois (no CI lento, o 4º ainda não estava lá)
    await p.waitForFunction(`(async () => {
      const { sincronizador } = await import('/src/nucleo/servicos.ts')
      return (await sincronizador.linhas('fvs_eventos', '${OBRA}')).filter((e) => e.barra_id).length >= 4
    })()`)
    const regs = await registrosDosPontos(p)
    expect(regs.map((r) => [r.barra_id === wc2.pontos_detalhe['H-RG-834-197'] ? 'RG' : 'LV', r.resultado, r.observacao])).toEqual([
      ['LV', 'C', null],
      ['RG', 'C', null],
      ['RG', 'NC', 'Registro 10 cm fora do eixo'],
      ['RG', null, null],
    ])
    expect(new Set(regs.map((r) => r.planta_id))).toEqual(new Set([PLANTA_HIDRO]))

    // Ampliar: a folha cresce dentro da caixa (rola nela), a página não rola de lado
    await p.getByTestId('fvs-hidro-ampliar').nth(2).click()
    expect(await p.locator('.fv-hidro-caixa').evaluate((c: HTMLElement) => c.scrollWidth > c.clientWidth)).toBe(true)
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    await print(p, 'hidro_ampliado_375.png')

    // de volta ao painel: o botão conta; o outro WC (mesmo desenho) continua sem nada
    await p.getByTestId('fvs-hidro-fechar').click()
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-hidro-abrir]')?.textContent === 'Conferir no detalhe (1 de 2 OK)')
    expect(idWc2).toBeTruthy()
    await p.fill('.fv-busca', 'AC-03')
    await p.press('.fv-busca', 'Enter')
    await noPainel(p, 'AC-03')
    await p.locator('.fv-painel select[aria-label="Ficha"]').selectOption('EXE-PVS-HID')
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-hidro-abrir]')?.textContent === 'Conferir no detalhe (0 de 2 OK)')
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('375, ligada: o voltar do Android fecha só o detalhe (e só a imagem ampliada por cima dele); o painel do cômodo fica', async () => {
    const { contexto, p, erros } = await abrir(ligado, 375, 812)
    await noComodo(p, 'AC-01', 'EXE-PVS-HID')
    await p.getByTestId('fvs-hidro-abrir').click()
    await p.getByTestId('fvs-hidro').waitFor()
    // a imagem do isométrico ampliada por cima do detalhe: o voltar fecha só ela
    await p.locator('[data-testid=fvs-hidro-iso] img').click()
    await p.locator('.fv-zoom').waitFor()
    await p.goBack()
    await p.locator('.fv-zoom').waitFor({ state: 'detached' })
    expect(await p.getByTestId('fvs-hidro').isVisible()).toBe(true)
    // o voltar fecha o detalhe; o painel do cômodo continua aberto, na mesma ficha
    await p.goBack()
    await p.getByTestId('fvs-hidro').waitFor({ state: 'detached' })
    expect(await p.getByTestId('fvs-hidro-abrir').isVisible()).toBe(true)
    expect(await p.locator('.fv-painel').innerText()).toContain('Gourmet')
    // abre de novo e fecha pelo "‹ Voltar": o histórico não sobra camada (o próximo voltar fecha o painel, não a planta)
    await p.getByTestId('fvs-hidro-abrir').click()
    await p.getByTestId('fvs-hidro').waitFor()
    await p.getByTestId('fvs-hidro-fechar').click()
    await p.getByTestId('fvs-hidro').waitFor({ state: 'detached' })
    await p.waitForFunction(() => !history.state?.sobre)
    await p.goBack()
    await p.locator('.fv-painel').waitFor({ state: 'detached' })
    expect(await p.locator('.fv-planta').count()).toBeGreaterThan(0)
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('tablet (768), ligada: o esgoto da cozinha na ficha de esgoto, com caixa sifonada e o isométrico', async () => {
    const { contexto, p, erros } = await abrir(ligado, 768, 1024)
    await noComodo(p, 'AC-01', 'EXE-PVS-ESG')
    await p.getByTestId('fvs-hidro-abrir').click()
    await p.getByTestId('fvs-hidro').waitFor()
    expect(await p.getByTestId('fvs-hidro-planta').innerText()).toContain('Esgoto · Coz Gourmet · planta')
    const nomes = await p.getByTestId('fvs-hidro-item').allInnerTexts()
    expect(nomes.some((t: string) => /caixa sifonada|CS/i.test(t))).toBe(true)
    await p.getByTestId('fvs-hidro-ponto').first().click()
    await p.waitForFunction(() => /^1 de \d+ pontos OK$/.test(document.querySelector('[data-testid=fvs-hidro-avanco]')?.textContent ?? ''))
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    await print(p, 'hidro_detalhe_tablet.png')
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('1280, ligada: com o mouse, e a ficha de água não mostra o esgoto', async () => {
    const { contexto, p, erros } = await abrir(ligado, 1280, 800)
    await noComodo(p, 'AC-01', 'EXE-PVS-HID')
    await p.getByTestId('fvs-hidro-abrir').click()
    await p.getByTestId('fvs-hidro').waitFor()
    const titulos = await p.locator('.fv-hidro h3').allInnerTexts()
    expect(titulos.some((t: string) => t.includes('Esgoto'))).toBe(false)
    await p.getByTestId('fvs-hidro-item').first().locator('button').click()
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-hidro-avanco]')?.textContent === '1 de 2 pontos OK')
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    await print(p, 'hidro_detalhe_1280.png')
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('resposta 1: na planta de água do pavimento, os pontos dos cômodos com detalhe saem da conta (desligada, contam)', async () => {
    const texto = async (servidor: ViteDevServer) => {
      const { contexto, p, erros } = await abrir(servidor, 375, 812)
      await naDisciplinaFvs(p, 'instalacoes', 'detalhe hidro')
      const secao = p.getByTestId('fvs-secao-outra').filter({ has: p.locator('h3', { hasText: /^Hidráulica$/ }) })
      await p.waitForFunction(() => /pontos? OK/.test(document.querySelector('[data-testid=fvs-secao-outra]')?.textContent ?? ''))
      const t = await secao.innerText()
      if (servidor === ligado) await print(p, 'hidro_instalacoes_375.png')
      // na planta, o progresso conta só os pontos que ficam
      await secao.getByRole('button').first().click()
      await p.getByTestId('fvs-progresso').waitFor()
      const circulos = Number(/\/(\d+) OK/.exec(await p.getByTestId('fvs-progresso').innerText())?.[1])
      expect(erros).toEqual([])
      await contexto.close()
      return [t, circulos] as const
    }
    const [comChave, n1] = await texto(ligado)
    expect(comChave).toContain('0 de 1 ponto OK')
    expect(n1).toBe(1)
    const [semChave, n3] = await texto(desligado)
    expect(semChave).toContain('0 de 3 pontos OK')
    expect(n3).toBe(3)
  }, 180_000)

  it('desligada: o painel do cômodo não tem o botão (só o recorte para ver, como antes)', async () => {
    const { contexto, p, erros } = await abrir(desligado, 375, 812)
    await noComodo(p, 'AC-02', 'EXE-PVS-HID')
    await p.getByTestId('fvs-projeto').first().waitFor()
    expect(await p.getByTestId('fvs-hidro-abrir').count()).toBe(0)
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)
})
