// Nome de recinto dado no app (28/11/2026), na bancada da FVS (app/dev/fvs.html?casas=1&recintos=1: RC-01 sem nome,
// RC-02 com o nome que o programa deu, "Escada 2", e o "Recinto sem nome 1" dos pacotes antigos). Duas bancadas:
// uma com a função ligada (NOMES_RECINTO_LIGADO, como o build de testes, com VITE_TESTE_MODULOS_FORA_DO_MENU=1) e
// outra desligada (como o build do oficial hoje).
// Roda com SO_E2E=1 (GitHub) ou SO_BANCADA=1 (no PC: ver fvs_bancada.e2e.test.ts).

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
const OBRA = 'b0000000-0000-0000-0000-0000000000bb'
const NO_BRASIL = { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' }
const PAGINA = 'dev/fvs.html?abrir=0&instalacoes=1&fora=1&furoslaje=1&casas=1&recintos=1'
const larga = process.env.SO_FONTE_LARGA ? '_larga' : ''

let ligado: ViteDevServer
let desligado: ViteDevServer
let navegador: any

async function subir(comAFuncao: boolean): Promise<ViteDevServer> {
  if (comAFuncao) process.env.VITE_TESTE_MODULOS_FORA_DO_MENU = '1'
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
  const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: largura, height: altura }, hasTouch: largura < 700 })
  const p: Page = await contexto.newPage()
  const erros: string[] = []
  p.on('pageerror', (e: Error) => erros.push(e.message))
  // "Voltar ao nome do programa" e "Tirar o nome dado" perguntam antes
  p.on('dialog', (d: any) => d.accept())
  await p.goto(`${servidor.resolvedUrls!.local[0]}${PAGINA}`)
  await noInicioFvs(p)
  return { contexto, p, erros }
}

/** Abre a planta de ambientes (Acabamentos → Todos os ambientes) e o painel do recinto pela busca. */
async function noRecinto(p: Page, busca: string, nome = busca) {
  await naDisciplinaFvs(p, 'acabamentos')
  await p.getByTestId('fvs-ambientes').locator('[data-testid=fvs-planta], .fv-trechos .fv-abrir').first().click()
  await p.locator('.fv-mapa .leaflet-tile').first().waitFor()
  await buscar(p, busca)
  await nomeNoPainel(p, nome)
}

async function buscar(p: Page, texto: string) {
  await p.fill('.fv-busca', texto)
  await p.press('.fv-busca', 'Enter')
}

const nomeNoPainel = (p: Page, nome: string) => p.waitForFunction((n: string) => document.querySelector('.fv-nm')?.textContent === n, nome)

/** As linhas de fvs_nomes_recinto no aparelho (na fila para subir), da mais antiga para a mais nova. */
const linhasDoNome = (p: Page): Promise<Array<Record<string, any>>> =>
  p.evaluate(`(async () => {
    const { sincronizador } = await import('/src/nucleo/servicos.ts')
    const l = await sincronizador.linhas('fvs_nomes_recinto', '${OBRA}')
    return l.sort((a, b) => (a.criado_em_dispositivo < b.criado_em_dispositivo ? -1 : 1))
  })()`)

/** As tabelas que a sincronização baixa, como o build da página vê. */
const tabelasSincronizadas = (p: Page): Promise<string[]> =>
  p.evaluate(`(async () => {
    const { TABELAS_SINCRONIZADAS, BLOCOS_SINCRONIZADOS } = await import('/src/nucleo/tabelas.ts')
    return [...TABELAS_SINCRONIZADAS, ...BLOCOS_SINCRONIZADOS.flat()]
  })()`)

/** Nada passa da borda direita da tela. */
const rolagem = (p: Page): Promise<number> => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)

suite('nome de recinto dado no app (bancada, Chrome)', () => {
  beforeAll(async () => {
    process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:9'
    ligado = await subir(true)
    desligado = await subir(false)
    const pw = createRequire(import.meta.url)(process.env.SO_PLAYWRIGHT || 'playwright')
    navegador = await pw.chromium.launch(process.env.SO_CHROME ? { channel: process.env.SO_CHROME, headless: true } : { headless: true })
    if (process.env.SO_FONTE_LARGA) {
      const novo = navegador.newContext.bind(navegador)
      navegador.newContext = async (...a: unknown[]) => {
        const ctx = await novo(...a)
        await ctx.addInitScript(() => {
          const aplicar = () => {
            const s = document.createElement('style')
            s.textContent = '*{font-family:Verdana, sans-serif !important}'
            document.head.appendChild(s)
          }
          if (document.head) aplicar()
          else document.addEventListener('DOMContentLoaded', aplicar)
        })
        return ctx
      }
    }
  }, 120_000)

  afterAll(async () => {
    await navegador?.close()
    await ligado?.close()
    await desligado?.close()
  })

  for (const [largura, altura] of [
    [375, 812],
    [768, 1024],
    [1024, 768],
  ] as const) {
    it(`${largura}x${altura}, ligado: dá nome ao recinto, troca de novo e tira o nome dado`, async () => {
      const { contexto, p, erros } = await abrir(ligado, largura, altura)
      expect(await tabelasSincronizadas(p)).toContain('fvs_nomes_recinto')
      // formato novo das instalações: RC-01 sem nome (pendência, sem cômodo)
      await noRecinto(p, 'RC-01')
      const bloco = p.getByTestId('fvs-recinto-nome')
      await p.getByTestId('fvs-falta-nome').waitFor()
      expect(await p.getByTestId('fvs-recinto-dar-nome').innerText()).toBe('Dar nome')
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `recinto_falta_nome_${largura}${larga}.png`) })

      // dar o nome: campo vazio, Salvar só com nome; espaços sobram de fora
      await p.getByTestId('fvs-recinto-dar-nome').click()
      const campo = p.getByTestId('fvs-recinto-campo')
      expect(await campo.inputValue()).toBe('')
      expect(await p.getByTestId('fvs-recinto-salvar').isDisabled()).toBe(true)
      await campo.fill('  Casa   de bombas ')
      expect(await rolagem(p)).toBeLessThanOrEqual(0)
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `recinto_campo_${largura}${larga}.png`) })
      await p.getByTestId('fvs-recinto-salvar').click()
      // o nome dado aparece em destaque, com o código ao lado (como o "Infra" do AC-01)
      await nomeNoPainel(p, 'Casa de bombas')
      expect(await p.getByTestId('fvs-painel').locator('.fv-inf').innerText()).toContain('RC-01')
      expect(await p.getByTestId('fvs-falta-nome').count()).toBe(0)
      expect(await p.getByTestId('fvs-nome-dado').innerText()).toMatch(/^Nome dado por você às \d{2}:\d{2}\.$/)
      expect(await p.getByTestId('fvs-recinto-dar-nome').innerText()).toBe('Trocar nome')
      expect(await p.getByTestId('fvs-recinto-voltar').innerText()).toBe('Tirar o nome dado')
      expect(await rolagem(p)).toBeLessThanOrEqual(0)
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `recinto_nome_dado_${largura}${larga}.png`) })

      // a busca acha pelo nome novo; depois de recarregar continua
      await p.locator('.fv-cab button').click()
      await buscar(p, 'casa de bombas')
      await nomeNoPainel(p, 'Casa de bombas')
      await p.reload()
      await noInicioFvs(p)
      await noRecinto(p, 'RC-01', 'Casa de bombas')

      // trocar de novo: o campo começa com o nome que vale; a linha nova aponta para a anterior
      await p.getByTestId('fvs-recinto-dar-nome').click()
      expect(await p.getByTestId('fvs-recinto-campo').inputValue()).toBe('Casa de bombas')
      await p.getByTestId('fvs-recinto-campo').fill('Casa de máquinas')
      await p.getByTestId('fvs-recinto-campo').press('Enter')
      await nomeNoPainel(p, 'Casa de máquinas')

      // cancelar a edição não grava nada
      await p.getByTestId('fvs-recinto-dar-nome').click()
      await p.getByTestId('fvs-recinto-campo').fill('Outro nome')
      await bloco.getByRole('button', { name: 'Cancelar' }).click()
      await nomeNoPainel(p, 'Casa de máquinas')
      expect((await linhasDoNome(p)).length).toBe(2)

      // tirar o nome dado: o programa não tinha dado nome, então volta a ser pendência
      await p.getByTestId('fvs-recinto-voltar').click()
      await nomeNoPainel(p, 'RC-01')
      await p.getByTestId('fvs-falta-nome').waitFor()
      const linhas = await linhasDoNome(p)
      expect(linhas.map((l) => [l.nome, l.cancelado])).toEqual([
        ['Casa de bombas', false],
        ['Casa de máquinas', false],
        [null, true],
      ])
      expect(linhas[1].substitui_id).toBe(linhas[0].id)
      expect(linhas[2].substitui_id).toBe(linhas[1].id)

      // RC-02 com o nome que o programa deu ("Escada 2"): não é pendência; trocar e voltar ao nome do programa
      await p.locator('.fv-cab button').click()
      await buscar(p, 'Escada 2')
      await nomeNoPainel(p, 'Escada 2')
      expect(await p.getByTestId('fvs-falta-nome').count()).toBe(0)
      await p.getByTestId('fvs-recinto-dar-nome').click()
      expect(await p.getByTestId('fvs-recinto-campo').inputValue()).toBe('Escada 2')
      await p.getByTestId('fvs-recinto-campo').fill('Escada de serviço')
      await p.getByTestId('fvs-recinto-salvar').click()
      await nomeNoPainel(p, 'Escada de serviço')
      expect(await p.getByTestId('fvs-nome-dado').innerText()).toContain('O programa tinha dado "Escada 2"')
      expect(await p.getByTestId('fvs-recinto-voltar').innerText()).toBe('Voltar ao nome do programa')
      await p.getByTestId('fvs-recinto-voltar').click()
      await nomeNoPainel(p, 'Escada 2')

      // pacote antigo ("Recinto sem nome 1" no nome): o nome dado entra no lugar
      await p.locator('.fv-cab button').click()
      await buscar(p, 'Recinto sem nome 1')
      await nomeNoPainel(p, 'Recinto sem nome 1')
      await p.getByTestId('fvs-falta-nome').waitFor()
      await p.getByTestId('fvs-recinto-dar-nome').click()
      await p.getByTestId('fvs-recinto-campo').fill('Depósito')
      await p.getByTestId('fvs-recinto-salvar').click()
      await nomeNoPainel(p, 'Depósito')
      expect(await p.getByTestId('fvs-nome-dado').innerText()).toContain('O programa tinha dado "Recinto sem nome 1"')

      // ambiente com nome de cômodo (a casa UN-01, "Casa 1") não ganha o botão: o nome vem da tabela de cômodos
      await p.locator('.fv-cab button').click()
      await buscar(p, 'UN-01')
      await nomeNoPainel(p, 'Casa 1')
      expect(await p.getByTestId('fvs-recinto-nome').count()).toBe(0)
      expect(erros).toEqual([])
      await contexto.close()
    }, 180_000)
  }

  for (const [largura, altura] of [
    [375, 812],
    [768, 1024],
    [1024, 768],
  ] as const) {
    it(`${largura}x${altura}, ligado: rodada 13 (cursor, avisos, nome repetido, nome de 120 letras, a planta fica onde estava)`, async () => {
      const { contexto, p, erros } = await abrir(ligado, largura, altura)
      const painel = p.getByTestId('fvs-painel')
      const aviso = p.getByTestId('fvs-recinto-aviso')
      const foco = () =>
        p
          .waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'fvs-recinto-campo', null, { timeout: 3000 })
          .then(() => 'fvs-recinto-campo', () => p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)))
      const vista = (): Promise<{ lat: number; lng: number; zoom: number }> =>
        p.evaluate(() => {
          const m = (window as any).__fvMapa
          return { ...m.getCenter(), zoom: m.getZoom() }
        })
      // o centro de antes continua na tela, com o mesmo zoom (o Leaflet arredonda o zoom em 0,25)
      const naTela = (c: { lat: number; lng: number }): Promise<boolean> => p.evaluate((c: any) => (window as any).__fvMapa.getBounds().pad(-0.2).contains(c), c)
      // nada rola de lado: nem a página, nem o painel
      const semRolagem = async () => {
        expect(await rolagem(p)).toBeLessThanOrEqual(0)
        expect(await painel.evaluate((e: HTMLElement) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
      }
      await noRecinto(p, 'Escada 2')

      // o cursor vai para o campo também na 2ª vez
      await p.getByTestId('fvs-recinto-dar-nome').click()
      expect(await foco()).toBe('fvs-recinto-campo')
      await p.getByTestId('fvs-recinto-nome').getByRole('button', { name: 'Cancelar' }).click()
      await p.getByTestId('fvs-recinto-dar-nome').click()
      expect(await foco()).toBe('fvs-recinto-campo')

      // vazio ou só espaços: diz por quê; no limite de 120 também
      const campo = p.getByTestId('fvs-recinto-campo')
      await campo.fill('')
      expect(await aviso.innerText()).toBe('Escreva o nome para salvar.')
      await campo.fill('    ')
      expect(await aviso.innerText()).toBe('Escreva o nome para salvar.')
      expect(await p.getByTestId('fvs-recinto-salvar').isDisabled()).toBe(true)
      const longo = ('Depósito de materiais da obra ').repeat(5) // 150 letras: o campo para em 120
      await campo.fill('')
      await campo.pressSequentially(longo.slice(0, 137), { delay: 0 })
      expect((await campo.inputValue()).length).toBe(120)
      expect(await aviso.innerText()).toBe('Chegou ao limite de 120 letras.')
      await semRolagem()
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `r13_limite_${largura}${larga}.png`) })

      // salvar o nome comprido: a planta fica onde estava (não volta para a vista inteira)
      // espera a planta parar (o voo da busca e o painel abrindo mexem nela)
      let antes = await vista()
      for (let i = 0; i < 20; i++) {
        await p.waitForTimeout(150)
        const agora = await vista()
        if (agora.zoom === antes.zoom && agora.lat === antes.lat && agora.lng === antes.lng) break
        antes = agora
      }
      await p.getByTestId('fvs-recinto-salvar').click()
      const salvo = longo.slice(0, 120).trim()
      await nomeNoPainel(p, salvo)
      await p.waitForTimeout(300)
      const depois = await vista()
      expect(Math.abs(depois.zoom - antes.zoom)).toBeLessThanOrEqual(0.25)
      expect(await naTela(antes)).toBe(true)
      // nome comprido: o botão do recinto na lista quebra linha e nada rola de lado
      const chip = painel.locator('.fv-chip', { hasText: 'Depósito de materiais' })
      expect(await chip.evaluate((e: HTMLElement) => e.getBoundingClientRect().right <= e.parentElement!.getBoundingClientRect().right + 1)).toBe(true)
      await semRolagem()
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `r13_nome_120_${largura}${larga}.png`) })

      // nome repetido no pavimento: avisa antes, mas deixa gravar
      await p.locator('.fv-cab button').click()
      await buscar(p, 'RC-01')
      await nomeNoPainel(p, 'RC-01')
      await p.getByTestId('fvs-recinto-dar-nome').click()
      await p.getByTestId('fvs-recinto-campo').fill('deposito DE materiais da obra Depósito de materiais da obra Depósito de materiais da obra Depósito de materiais da obra')
      expect(await aviso.innerText()).toBe('Já existe um recinto com esse nome neste pavimento (RC-02). Pode salvar assim mesmo.')
      await p.getByTestId('fvs-recinto-campo').fill('Casa de bombas')
      expect(await aviso.count()).toBe(0)
      await p.getByTestId('fvs-recinto-campo').fill(salvo.toUpperCase())
      await aviso.waitFor()
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `r13_repetido_${largura}${larga}.png`) })
      await p.getByTestId('fvs-recinto-salvar').click()
      await nomeNoPainel(p, salvo.toUpperCase())

      // a busca mostra o código junto, e leva ao recinto certo
      const opcoes: string[] = await p.evaluate(() => [...document.querySelectorAll('#fv-lista option')].map((o) => (o as HTMLOptionElement).value))
      expect(opcoes.filter((o) => /^RC-0[12] · /.test(o) && o.toLowerCase().includes('depósito')).length).toBe(2)
      await p.locator('.fv-cab button').click()
      await buscar(p, opcoes.find((o) => o.startsWith('RC-02 · '))!)
      await nomeNoPainel(p, salvo)
      expect(await painel.locator('.fv-inf').innerText()).toContain('RC-02')
      await semRolagem()
      expect(erros).toEqual([])
      await contexto.close()
    }, 180_000)
  }

  for (const [largura, altura] of [
    [375, 812],
    [1024, 768],
  ] as const) {
    it(`${largura}x${altura}: a planta de ambientes abre na última ficha escolhida nesta obra`, async () => {
      const { contexto, p, erros } = await abrir(desligado, largura, altura)
      const servico = p.getByTestId('fvs-servico')
      const naPlanta = async () => {
        await naDisciplinaFvs(p, 'acabamentos')
        await p.getByTestId('fvs-ambientes').locator('[data-testid=fvs-planta], .fv-trechos .fv-abrir').first().click()
        await p.locator('.fv-mapa .leaflet-tile').first().waitFor()
      }
      await naPlanta()
      const opcoes: string[] = await servico.evaluate((e: HTMLSelectElement) => [...e.options].map((o) => o.value))
      expect(opcoes.length).toBeGreaterThan(1)
      // sem nada guardado: a primeira; escolhe a última da lista
      expect(await servico.inputValue()).toBe(opcoes[0])
      const outra = opcoes[opcoes.length - 1]
      await servico.selectOption(outra)
      await p.reload()
      await noInicioFvs(p)
      await naPlanta()
      expect(await servico.inputValue()).toBe(outra)
      expect(erros).toEqual([])
      await contexto.close()
    }, 120_000)
  }

  for (const [largura, altura] of [
    [375, 812],
    [1024, 768],
  ] as const) {
    it(`${largura}x${altura}, desligado: a pendência aparece, sem botão e sem a tabela na sincronização`, async () => {
      const { contexto, p, erros } = await abrir(desligado, largura, altura)
      expect(await tabelasSincronizadas(p)).not.toContain('fvs_nomes_recinto')
      await noRecinto(p, 'RC-01')
      expect(await p.getByTestId('fvs-falta-nome').innerText()).toBe('Falta o nome deste recinto: a prancha não tem.')
      expect(await p.getByTestId('fvs-recinto-dar-nome').count()).toBe(0)
      expect(await p.getByTestId('fvs-recinto-campo').count()).toBe(0)
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `recinto_desligado_${largura}${larga}.png`) })
      // pacote antigo: também pendência, sem botão
      await buscar(p, 'Recinto sem nome 1')
      await nomeNoPainel(p, 'Recinto sem nome 1')
      await p.getByTestId('fvs-falta-nome').waitFor()
      expect(await p.getByTestId('fvs-recinto-dar-nome').count()).toBe(0)
      // RC-02 já tem o nome do programa: nada a mostrar sem a função
      await buscar(p, 'Escada 2')
      await nomeNoPainel(p, 'Escada 2')
      expect(await p.getByTestId('fvs-recinto-nome').count()).toBe(0)
      expect(await rolagem(p)).toBeLessThanOrEqual(0)
      expect(erros).toEqual([])
      await contexto.close()
    }, 120_000)
  }
})
