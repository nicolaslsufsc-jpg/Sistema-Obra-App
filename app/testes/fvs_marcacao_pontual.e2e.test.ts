// Marcação de itens pontuais na planta (pedido do Nicolas de 30/11/2026; src/fvs/marcacao_pontual.ts), na bancada
// da FVS com a planta de elétrico de teste com muitos pontos (?instalacoes=1&muitos=1: 105 pontos):
// 1. o toque no número do grupo enquadra o grupo inteiro (antes: ia ao zoom dos pontos, num ponto só);
// 2. OK, errado e sem marcação com marcas diferentes, e a legenda conta cada uma;
// 3. as bolinhas ficam na planta em qualquer zoom (de longe, menores e sem toque).
// Duas bancadas: com a chave ligada (build de testes, VITE_TESTE_MODULOS_FORA_DO_MENU=1) e desligada (como antes).
// Roda com SO_E2E=1 (GitHub) ou SO_BANCADA=1 (no PC: ver fvs_bancada.e2e.test.ts). SO_PRINTS=pasta guarda os prints
// (antes = chave desligada, depois = ligada).

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { naDisciplinaFvs, noInicioFvs } from './fvs_inicio'
/* eslint-disable @typescript-eslint/no-explicit-any */
type Page = any

const ATIVO = process.env.SO_E2E === '1' || process.env.SO_BANCADA === '1'
const suite = ATIVO ? describe : describe.skip
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PRINTS = process.env.SO_PRINTS
const NO_BRASIL = { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' }
const PAGINA = 'dev/fvs.html?abrir=0&instalacoes=1&muitos=1'
const OBRA = 'b0000000-0000-0000-0000-0000000000bb'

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
  const p: Page = await contexto.newPage()
  const erros: string[] = []
  p.on('pageerror', (e: Error) => erros.push(e.message))
  if (process.env.SO_CPU_LENTA) await (await contexto.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SO_CPU_LENTA) })
  await p.goto(`${servidor.resolvedUrls!.local[0]}${PAGINA}`)
  await noInicioFvs(p)
  // a planta do elétrico (105 pontos)
  await naDisciplinaFvs(p, 'instalacoes')
  await p.getByTestId('fvs-secao-outra').filter({ has: p.locator('h3', { hasText: /^Elétrico$/ }) }).getByRole('button').first().click()
  await p.locator('.fv-mapa .leaflet-tile').first().waitFor()
  await p.getByTestId('fvs-numero-pontos').first().waitFor()
  // longe, com a planta dos pontos inteira na tela
  await enquadrar(p, [-550, 750], -2)
  await p.getByTestId('fvs-numero-pontos').first().waitFor()
  return { contexto, p, erros }
}

/** Espera o mapa parar: sem animação e 150 ms sem movimento. */
async function mapaParado(p: Page) {
  await p.evaluate(() => {
    const w = window as any
    const m = w.__fvMapa
    if (!m.__vigia) {
      m.__vigia = true
      m.on('move resize zoom', () => (w.__mov = performance.now()))
      w.__mov = performance.now()
    }
  })
  await p.waitForFunction(() => {
    const w = window as any
    const m = w.__fvMapa
    return !m._animatingZoom && !(m._panAnim && m._panAnim._inProgress) && performance.now() - (w.__mov ?? 0) > 150
  })
}

async function enquadrar(p: Page, centro: [number, number], zoom: number) {
  await mapaParado(p)
  await p.evaluate(([c, z]: [[number, number], number]) => void (window as any).__fvMapa.setView(c, z, { animate: false }), [centro, zoom] as [[number, number], number])
  await mapaParado(p)
}

async function tocarNaPlanta(p: Page, x: number, y: number) {
  const [tx, ty] = await p.evaluate(([px, py]: [number, number]) => {
    const m = (window as any).__fvMapa
    const q = m.latLngToContainerPoint([-py, px])
    const r = m.getContainer().getBoundingClientRect()
    return [r.left + q.x, r.top + q.y]
  }, [x, y])
  await p.mouse.click(tx, ty)
}

/** As bolinhas dos pontos na planta: quantas, e quantas dentro da tela. */
const bolinhas = (p: Page): Promise<{ total: number; naTela: number; raios: number[] }> =>
  p.evaluate(() => {
    const m = (window as any).__fvMapa
    const b = m.getBounds()
    let total = 0
    let naTela = 0
    const raios = new Set<number>()
    m.eachLayer((l: any) => {
      if (!l.getRadius || l.options.interactive !== false) return
      total++
      raios.add(l.getRadius())
      if (b.contains(l.getLatLng())) naTela++
    })
    return { total, naTela, raios: [...raios] }
  })

/** O estilo da bolinha no ponto (x, y) da folha. */
const estiloEm = (p: Page, x: number, y: number) =>
  p.evaluate(([px, py]: [number, number]) => {
    let s: any = null
    ;(window as any).__fvMapa.eachLayer((l: any) => {
      if (l.getRadius && l.options.interactive === false && Math.abs(l.getLatLng().lat + py) < 0.01 && Math.abs(l.getLatLng().lng - px) < 0.01)
        s = { cor: l.options.color, miolo: l.options.fillColor, peso: l.options.weight }
    })
    return s
  }, [x, y])

const aviso = (p: Page, texto: string) => p.waitForFunction((t: string) => document.querySelector('.fv-toast')?.textContent?.includes(t), texto)

const registrosDoEletrico = (p: Page): Promise<number> =>
  p.evaluate(`(async () => {
    const { sincronizador } = await import('/src/nucleo/servicos.ts')
    return (await sincronizador.linhas('fvs_eventos', '${OBRA}')).filter((e) => (e.barra_id ?? '').startsWith('pt-eletrico-')).length
  })()`)

const print = async (p: Page, nome: string) => {
  if (PRINTS) await p.screenshot({ path: path.join(PRINTS, nome) })
}

suite('Marcação de itens pontuais na planta (bancada, Chrome)', () => {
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

  for (const [nome, largura, altura] of [
    ['375', 375, 812],
    ['tablet', 768, 1024],
  ] as const) {
    it(`${nome}, ligada: bolinhas de longe, o número enquadra o grupo inteiro, OK e errado com marcas diferentes`, async () => {
      const { contexto, p, erros } = await abrir(ligado, largura, altura)
      // 3. de longe as 105 bolinhas ficam (menores), junto com os números
      const longe = await bolinhas(p)
      // 104 bolinhas (o eletroduto é linha)
      expect(longe.total).toBe(104)
      expect(Math.max(...longe.raios)).toBeLessThan(7)
      await print(p, `pontual_depois_${nome}_longe.png`)
      // o toque de longe continua sem marcar (vai ao número)
      await tocarNaPlanta(p, 300, 500)
      await aviso(p, 'Muitos pontos aqui')
      expect(await registrosDoEletrico(p)).toBe(0)

      // 1. o número com mais pontos: o toque enquadra o grupo inteiro (todos os pontos dele na tela)
      const numeros = p.getByTestId('fvs-numero-pontos')
      const textos: string[] = await numeros.allTextContents()
      const qtd = textos.map((t) => Number(/(\d+) pontos?/.exec(t)?.[1] ?? 0))
      const k = qtd.indexOf(Math.max(...qtd))
      // bem de longe (o grupo pequeno no canto da tela), para o toque ter o que enquadrar
      await enquadrar(p, [-900, 200], -3)
      const z0 = await p.evaluate(() => (window as any).__fvMapa.getZoom())
      await numeros.nth(k).click()
      await expect.poll(() => p.evaluate(() => (window as any).__fvMapa.getZoom())).toBeGreaterThan(z0)
      await mapaParado(p)
      // todas as bolinhas do grupo na tela (104: o eletroduto é linha)
      expect((await bolinhas(p)).naTela).toBe(104)
      await print(p, `pontual_depois_${nome}_grupo.png`)
      // de novo num número (agora um pedaço do grupo): aproxima, enquadrando o pedaço (ou um passo, se já cabe)
      const z1 = await p.evaluate(() => (window as any).__fvMapa.getZoom())
      if (await numeros.count()) {
        await numeros.first().click()
        await expect.poll(() => p.evaluate(() => (window as any).__fvMapa.getZoom())).toBeGreaterThan(z1)
        await mapaParado(p)
      }

      // 2. de perto: OK num ponto, errado noutro (com a observação), e o terceiro sem marcação
      await enquadrar(p, [-500, 300], 1)
      expect(Math.max(...(await bolinhas(p)).raios)).toBe(7)
      await tocarNaPlanta(p, 300, 500)
      await aviso(p, 'CAIXA_PASSAGEM 1 (caixa de passagem): OK')
      await enquadrar(p, [-500, 600], 1)
      await tocarNaPlanta(p, 600, 500)
      await aviso(p, 'PONTO_LUZ 2 (ponto de luz): OK')
      await tocarNaPlanta(p, 600, 500)
      await p.getByTestId('fvs-nc-ponto').waitFor()
      await p.getByTestId('fvs-nc-ponto-texto').fill('Caixa fora do eixo')
      await p.getByTestId('fvs-nc-ponto-confirmar').click()
      await expect.poll(() => registrosDoEletrico(p)).toBe(3)
      await expect.poll(() => estiloEm(p, 300, 500)).toEqual({ cor: '#1b5e20', miolo: '#2e7d32', peso: 2 })
      await expect.poll(() => estiloEm(p, 600, 500)).toEqual({ cor: '#7f0000', miolo: '#c62828', peso: 3.5 })
      expect(await estiloEm(p, 900, 500)).toEqual({ cor: '#37474f', miolo: '#ffffff', peso: 2.5 })
      // a legenda conta cada marca (no celular, pelo botão "Legenda")
      if (largura < 700) await p.getByTestId('fvs-bt-legenda').click()
      const legenda = p.getByTestId('fvs-legenda')
      await expect.poll(() => legenda.innerText()).toContain('OK (1)')
      const t = (await legenda.innerText()).replace(/\s+/g, ' ')
      expect(t).toContain('Errado (1)')
      expect(t).toContain('Não se aplica (0)')
      expect(t).toMatch(/Falta conferir \(\d+\)/)
      // o OK e o errado juntos na tela, para o print
      await enquadrar(p, [-540, 450], 0)
      await print(p, `pontual_depois_${nome}_perto.png`)
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      expect(erros).toEqual([])
      await contexto.close()
    }, 180_000)

    it(`${nome}, desligada: como antes (de longe só os números; o número vai ao zoom dos pontos)`, async () => {
      const { contexto, p, erros } = await abrir(desligado, largura, altura)
      expect((await bolinhas(p)).total).toBe(0)
      await print(p, `pontual_antes_${nome}_longe.png`)
      await enquadrar(p, [-900, 200], -3)
      const numeros = p.getByTestId('fvs-numero-pontos')
      const qtd = (await numeros.allTextContents()).map((t: string) => Number(/(\d+) pontos?/.exec(t)?.[1] ?? 0))
      await numeros.nth(qtd.indexOf(Math.max(...qtd))).click()
      await mapaParado(p)
      await print(p, `pontual_antes_${nome}_grupo.png`)
      await enquadrar(p, [-500, 300], 1)
      await tocarNaPlanta(p, 300, 500)
      await aviso(p, 'CAIXA_PASSAGEM 1 (caixa de passagem): OK')
      if (largura < 700) await p.getByTestId('fvs-bt-legenda').click()
      expect(await p.getByTestId('fvs-legenda').innerText()).toContain('Ponto OK')
      await print(p, `pontual_antes_${nome}_perto.png`)
      expect(erros).toEqual([])
      await contexto.close()
    }, 180_000)
  }
})
