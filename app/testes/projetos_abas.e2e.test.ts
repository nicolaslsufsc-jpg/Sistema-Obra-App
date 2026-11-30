// Protótipo de Projetos em abas (29/11/2026) no Chrome, pela bancada (app/dev/projetos.html?abas=1&muitas=1&base=exe):
// sem login nem servidor, obra de teste TST. As cinco abas, os grupos (nunca a lista corrida), o grupo aberto com
// a lista inteira e as ações em lote (entregar o lote, retirar o lote). Sem ?abas=1 o módulo abre como antes.
// Celular em pé (375 px) e tablet, com toque; tema claro e escuro. Roda com SO_E2E=1 (GitHub) ou SO_BANCADA=1.
//   No PC do Nicolas: SO_BANCADA=1 SO_PLAYWRIGHT=<pasta>/node_modules/playwright SO_CHROME=chrome npx vitest run testes/projetos_abas.e2e.test.ts
// SO_PRINTS=<pasta> salva capturas de tela.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
/* eslint-disable @typescript-eslint/no-explicit-any */

const ATIVO = process.env.SO_E2E === '1' || process.env.SO_BANCADA === '1'
const suite = ATIVO ? describe : describe.skip
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PRINTS = process.env.SO_PRINTS
const NO_BRASIL = { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' }

let servidor: ViteDevServer
let ligado: ViteDevServer
let navegador: any
let raiz = ''
let raizLigada = ''

/** Servidor da bancada; com a chave de teste (VITE_TESTE_MODULOS_FORA_DO_MENU=1) entram os Cadastros e as tabelas novas. */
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

const estouro = (p: any) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

suite('Projetos: protótipo em abas e grupos (bancada, Chromium)', () => {
  beforeAll(async () => {
    servidor = await subir(false)
    ligado = await subir(true)
    raiz = `${servidor.resolvedUrls!.local[0]}dev/projetos.html?autodoc=ok`
    raizLigada = `${ligado.resolvedUrls!.local[0]}dev/projetos.html?autodoc=ok`
    const pw = createRequire(import.meta.url)(process.env.SO_PLAYWRIGHT || 'playwright')
    navegador = await pw.chromium.launch(process.env.SO_CHROME ? { channel: process.env.SO_CHROME, headless: true } : { headless: true })
  }, 120_000)

  afterAll(async () => {
    await navegador?.close()
    await servidor?.close()
    await ligado?.close()
  })

  it('sem a chave o módulo abre no painel da obra, como antes', async () => {
    const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
    const p = await contexto.newPage()
    await p.goto(raiz)
    await p.getByTestId('obra-canteiro').waitFor()
    expect(await p.getByTestId('aba-trocar').count()).toBe(0)
    await contexto.close()
  }, 60_000)

  it('sem a chave, um estado antigo das abas no histórico cai no painel da obra (revisor, 29/11)', async () => {
    const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: 375, height: 812 } })
    const p = await contexto.newPage()
    await p.goto(raiz)
    await p.getByTestId('obra-canteiro').waitFor()
    for (const projetos of [{ nome: 'abas', aba: 'trocar' }, { nome: 'retirar-lote', entregas: ['x'] }]) {
      // o voltar do aparelho traz um estado antigo (empilhado antes) com a tela do protótipo
      await p.evaluate((projetos: unknown) => {
        history.pushState({ tela: 'projetos', projetos }, '')
        history.pushState({ tela: 'projetos', projetos: { nome: 'obra' } }, '')
        history.back()
      }, projetos)
      await p.waitForTimeout(400)
      await p.getByTestId('obra-canteiro').waitFor()
      expect(await p.getByTestId('aba-trocar').count()).toBe(0)
      expect(await p.getByTestId('abas-form-retirar').count()).toBe(0)
    }
    await contexto.close()
  }, 60_000)

  for (const [nome, largura, altura] of [
    ['celular', 375, 812],
    ['tablet', 768, 1024],
  ] as const) {
    for (const tema of ['light', 'dark'] as const) {
      it(`${nome} ${largura}x${altura} ${tema === 'light' ? 'claro' : 'escuro'}: cinco abas, grupos e ações em lote`, async () => {
        const contexto = await navegador.newContext({ ...NO_BRASIL, colorScheme: tema, viewport: { width: largura, height: altura }, hasTouch: true, isMobile: largura < 700 })
        const p = await contexto.newPage()
        const erros: string[] = []
        p.on('pageerror', (e: Error) => erros.push(e.message))
        p.on('dialog', (d: any) => d.dismiss())
        // o tema escuro é escolha do aparelho (telas/tema.ts): a bancada não tem o menu, liga direto
        if (tema === 'dark') await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (document.documentElement.dataset.tema = 'escuro')))
        await p.goto(`${raiz}&base=exe&muitas=1&abas=1`)
        const foto = async (qual: string) => {
          if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `${qual}-${nome}${tema === 'dark' ? '-escuro' : ''}.png`), fullPage: true })
        }
        const estouros: number[] = []

        // 1. Trocar (entrada): os grupos com cópia velha, o de mais cópias velhas primeiro
        await p.getByTestId('abas-trocar-resumo').waitFor()
        expect(await p.getByTestId('aba-trocar').getAttribute('aria-current')).toBe('page')
        // as cinco abas e o "Mais" cabem na largura, sem rolar para o lado
        const nav = await p.locator('.pj-ab-abas').evaluate((n: HTMLElement) => n.scrollWidth - n.clientWidth)
        expect(nav).toBeLessThanOrEqual(0)
        expect(await p.getByTestId('abas-trocar-resumo').innerText()).toMatch(/^\d+ cópias velhas em campo, em \d+ grupos/)
        const trocar = p.getByTestId('abas-grupo')
        expect(await trocar.first().innerText()).toMatch(/Estrutura · LO\/Vigas · Pilotis/)
        expect(await trocar.first().innerText()).toMatch(/5 velhas/)
        expect(await trocar.first().innerText()).toMatch(/Empreiteira Alfa \(João\)/)
        estouros.push(await estouro(p))
        await foto('1-trocar')

        // o grupo abre a lista inteira: por pessoa, retirar o lote e entregar a nova
        await trocar.first().tap()
        await p.getByTestId('abas-grupo-aberto').waitFor()
        expect(await p.getByTestId('abas-trocar-pessoa').count()).toBe(1)
        // um botão só para a troca; "Só retirar" fica num link discreto (Nicolas, 29/11)
        expect(await p.getByTestId('abas-trocar').innerText()).toBe('Trocar 5 cópias')
        expect(await p.getByTestId('abas-retirar-lote').innerText()).toBe('Só retirar')
        estouros.push(await estouro(p))
        await foto('1b-trocar-grupo')
        await p.getByTestId('abas-retirar-lote').tap()
        await p.getByTestId('abas-form-retirar').waitFor()
        expect(await p.getByTestId('abas-confirmar-retirada').innerText()).toBe('Registrar devolução de 5 cópias')
        estouros.push(await estouro(p))
        await foto('1c-retirar-lote')
        await p.goBack()
        await p.goBack()
        await p.getByTestId('abas-trocar-resumo').waitFor()

        // 2. Entregar: todos os grupos; dentro, todas marcadas e um botão para o lote
        await p.getByTestId('aba-entregar').tap()
        await p.getByTestId('abas-entregar-resumo').waitFor()
        const entregar = p.getByTestId('abas-grupo')
        expect(await entregar.count()).toBeGreaterThan(10)
        estouros.push(await estouro(p))
        await foto('2-entregar')
        await entregar.filter({ hasText: 'LO/Vigas · Mezanino' }).first().tap()
        await p.getByTestId('abas-entregar-lote').waitFor()
        expect(await p.getByTestId('abas-entregar-lote').innerText()).toBe('Entregar 5 pranchas')
        await p.getByTestId('abas-marcar-todas').tap()
        expect(await p.getByTestId('abas-entregar-lote').isDisabled()).toBe(true)
        await p.getByTestId('abas-marcar-todas').tap()
        estouros.push(await estouro(p))
        await foto('2b-entregar-grupo')
        await p.getByTestId('abas-entregar-lote').tap()
        // o formulário de sempre, com as 5 pranchas e uma assinatura
        await p.getByText('e mais 4', { exact: false }).first().waitFor({ timeout: 10_000 }).catch(() => undefined)
        estouros.push(await estouro(p))
        await foto('2c-entregar-formulario')
        await p.goBack()
        await p.goBack()

        // 3. Quem tem o quê: empresa › pessoa › grupos, quem tem velha primeiro
        await p.getByTestId('aba-quem').tap()
        await p.getByTestId('abas-quem-resumo').waitFor()
        const empresas = p.getByTestId('abas-empresa')
        expect(await empresas.first().innerText()).toMatch(/Empreiteira Alfa/)
        expect(await empresas.first().innerText()).toMatch(/velhas?/)
        estouros.push(await estouro(p))
        await foto('3-quem-tem-o-que')

        // 4. Entregas: o histórico de sempre, sem o cabeçalho antigo
        await p.getByTestId('aba-entregas').tap()
        await p.getByTestId('entregas-lista').waitFor()
        expect(await p.getByTestId('entrega-linha').count()).toBeGreaterThan(0)
        expect(await p.locator('.pj-abas').count()).toBe(1)
        estouros.push(await estouro(p))
        await foto('4-entregas')

        // 5. Pranchas: a lista mestra em grupos; a busca acha o grupo pela prancha
        await p.getByTestId('aba-pranchas').tap()
        await p.getByTestId('abas-pranchas-resumo').waitFor()
        const antes = await p.getByTestId('abas-grupo').count()
        estouros.push(await estouro(p))
        await foto('5-pranchas')
        await p.getByLabel('Buscar grupo ou prancha').fill('cobertura')
        const depois = await p.getByTestId('abas-grupo').count()
        expect(depois).toBeGreaterThan(0)
        expect(depois).toBeLessThan(antes)
        await p.getByTestId('abas-grupo').first().tap()
        await p.getByTestId('abas-prancha').first().waitFor()
        estouros.push(await estouro(p))
        await foto('5b-pranchas-grupo')
        await p.goBack()

        // Cadastros: sem a chave de teste não aparece (e no celular e no tablet nunca)
        expect(await p.getByTestId('aba-cadastros').count()).toBe(0)

        // Mais: as telas de antes, discretas
        await p.getByTestId('abas-mais').locator('summary').tap()
        expect(await p.getByTestId('abas-mais').getByRole('button').count()).toBe(6)
        await foto('6-mais')

        expect(estouros.every((x) => x <= 0)).toBe(true)
        expect(erros).toEqual([])
        await contexto.close()
      }, 180_000)
    }
  }

  for (const tema of ['light', 'dark'] as const) {
    it(`computador 1366x900 ${tema === 'light' ? 'claro' : 'escuro'}: Cadastros para o gestor gravam (empresa, pessoa, correção de entrega)`, async () => {
      const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: 1366, height: 900 } })
      const p = await contexto.newPage()
      const erros: string[] = []
      p.on('pageerror', (e: Error) => erros.push(e.message))
      p.on('dialog', (d: any) => d.accept())
      if (tema === 'dark') await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (document.documentElement.dataset.tema = 'escuro')))
      const foto = async (qual: string) => {
        if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `${qual}-computador${tema === 'dark' ? '-escuro' : ''}.png`), fullPage: true })
      }
      await p.goto(`${raizLigada}&base=exe&muitas=1&abas=1`)
      await p.getByTestId('aba-cadastros').click()
      await p.getByTestId('cad').waitFor()

      // empresa nova e correção do nome (linha nova; a empresa continua a mesma)
      const nova = p.getByTestId('cad-empresa-nova')
      await nova.getByLabel('Nome').fill('Empreiteira Teste')
      await nova.getByRole('button', { name: 'Cadastrar empresa' }).click()
      const linhaTeste = p.getByTestId('cad-empresa-linha').filter({ hasText: 'Empreiteira Teste' })
      await linhaTeste.waitFor()
      await linhaTeste.getByRole('button', { name: 'Corrigir' }).click()
      const corrigir = p.getByTestId('cad-empresa-corrigir')
      await corrigir.getByLabel('Nome certo').fill('Empreiteira Teste Ltda')
      await corrigir.getByLabel('Motivo (opcional)').fill('nome completo')
      await corrigir.getByRole('button', { name: 'Registrar correção' }).click()
      await p.getByTestId('cad-empresa-linha').filter({ hasText: 'Empreiteira Teste Ltda' }).filter({ hasText: 'nome completo' }).waitFor()
      // inativar: a empresa some da escolha na entrega
      await p.getByTestId('cad-empresa-linha').filter({ hasText: 'Empreiteira Teste Ltda' }).getByRole('button', { name: 'Inativar' }).click()
      await p.getByTestId('cad-empresa-linha').filter({ hasText: 'Empreiteira Teste Ltda' }).getByText('inativa').waitFor()
      await foto('7-cadastros-empresas')

      // pessoas: cadastrar quem só estava nas entregas, pessoa nova, saiu da obra
      await p.locator('button[data-testid="cad-pessoas"]').click()
      const tabela = p.locator('table[data-testid="cad-pessoas"]')
      await tabela.waitFor()
      const maria = tabela.getByTestId('cad-pessoa-linha').filter({ hasText: 'Maria' }).first()
      await maria.getByTestId('cad-pessoa-cadastrar').click()
      await maria.getByText('cadastrada').waitFor()
      const pn = p.getByTestId('cad-pessoa-nova')
      await pn.getByLabel('Empresa').selectOption({ label: 'Empreiteira Alfa' })
      await pn.getByLabel('Nome').fill('Pedro Exemplo')
      await pn.getByRole('button', { name: 'Cadastrar pessoa' }).click()
      const pedro = tabela.getByTestId('cad-pessoa-linha').filter({ hasText: 'Pedro Exemplo' })
      await pedro.waitFor()
      await pedro.getByTestId('cad-pessoa-saiu').click()
      await pedro.getByText(/saiu em/).waitFor()
      await foto('8-cadastros-pessoas')

      // correção de entrega: sem motivo não vai; anulada vira linha nova com quem e quando
      await p.locator('button[data-testid="cad-correcoes"]').click()
      await p.getByTestId('cad-entregas').locator('tbody tr').first().click()
      await p.getByTestId('cad-registrar-correcao').click()
      expect(await p.getByTestId('cad-form-correcao').innerText()).toMatch(/Diga o motivo/)
      await p.getByTestId('cad-form-correcao').getByLabel('Esta cópia foi lançada a mais').check()
      await p.getByTestId('cad-form-correcao').getByLabel('Motivo (obrigatório)').fill('lançada duas vezes')
      await p.getByTestId('cad-registrar-correcao').click()
      await p.getByTestId('cad-historico').getByText('lançada duas vezes').waitFor()
      expect(await p.getByTestId('cad-historico').innerText()).toMatch(/cópia anulada/)
      expect(await p.getByTestId('cad-entregas').innerText()).toMatch(/anulada/)
      await foto('9-cadastros-corrigir-entrega')
      expect(erros).toEqual([])
      await contexto.close()
    }, 120_000)
  }

  for (const [nome, largura, altura] of [
    ['celular', 375, 812],
    ['tablet', 768, 1024],
  ] as const) {
    it(`${nome}: Trocar devolve as velhas e entrega as novas num registro só, sem assinatura na devolução`, async () => {
      const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: largura, height: altura }, hasTouch: true, isMobile: largura < 700 })
      const p = await contexto.newPage()
      const erros: string[] = []
      const dialogos: string[] = []
      p.on('pageerror', (e: Error) => erros.push(e.message))
      p.on('dialog', (d: any) => {
        dialogos.push(d.message())
        d.accept()
      })
      await p.goto(`${raiz}&base=exe&muitas=1&abas=1`)
      await p.getByTestId('abas-trocar-resumo').waitFor()
      const antes = Number((await p.getByTestId('abas-trocar-resumo').innerText()).match(/^(\d+)/)![1])
      await p.getByTestId('abas-grupo').filter({ hasText: 'LO/Vigas · Pilotis' }).first().tap()
      await p.getByTestId('abas-trocar').tap()
      // o formulário da entrega já sabe a empresa, a pessoa e as 5 velhas que voltam
      await p.getByTestId('entrega-troca').waitFor()
      expect(await p.getByTestId('entrega-troca').innerText()).toMatch(/Voltam nesta troca \(5\)/)
      expect(await p.getByTestId('entrega-nome').inputValue()).toBe('João')
      expect(await p.getByRole('button', { name: 'Registrar troca' }).count()).toBe(1)
      expect(await estouro(p)).toBeLessThanOrEqual(0)
      if (PRINTS) await p.screenshot({ path: path.join(PRINTS, `1d-trocar-formulario-${nome}.png`), fullPage: true })
      await p.getByRole('button', { name: 'Registrar troca' }).tap()
      await p.getByText('Devolução de 5 cópias velhas registrada', { exact: false }).first().waitFor({ timeout: 15_000 })
      expect(dialogos.join(' ')).toMatch(/devolução de 5 cópias velhas .*sem assinatura/)
      // de volta às abas: o grupo do Pilotis saiu da troca (as 5 velhas voltaram)
      await p.goBack()
      await p.goBack()
      await p.getByTestId('abas-trocar-resumo').waitFor()
      const depois = Number((await p.getByTestId('abas-trocar-resumo').innerText()).match(/^(\d+)/)![1])
      expect(depois).toBe(antes - 5)
      expect(await p.getByTestId('abas-grupo').filter({ hasText: 'LO/Vigas · Pilotis' }).count()).toBe(0)
      expect(erros).toEqual([])
      await contexto.close()
    }, 90_000)
  }

  it('servidor sem entregas: a ficha importada no aparelho entra nas contas das abas (celular 375)', async () => {
    const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
    const p = await contexto.newPage()
    const erros: string[] = []
    p.on('pageerror', (e: Error) => erros.push(e.message))
    await p.goto(`${raiz}&base=exe&entregas=nao&abas=1`)
    await p.getByTestId('abas-ficha').waitFor()
    expect(await p.getByTestId('abas-ficha').innerText()).toMatch(/da ficha importada neste aparelho/)
    expect(await p.locator('.pj-titulo .discreto').innerText()).not.toMatch(/^EXE · 0 cópias/)
    await p.getByTestId('aba-quem').tap()
    await p.getByTestId('abas-quem-resumo').waitFor()
    expect(await p.getByTestId('abas-empresa').count()).toBeGreaterThan(0)
    expect(await estouro(p)).toBeLessThanOrEqual(0)
    expect(erros).toEqual([])
    await contexto.close()
  }, 60_000)

  it('com a chave, no celular e no tablet (toque) o gestor não vê Cadastros', async () => {
    for (const [largura, altura] of [
      [375, 812],
      [1280, 800],
    ] as const) {
      const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: largura, height: altura }, hasTouch: true, isMobile: true })
      const p = await contexto.newPage()
      await p.goto(`${raizLigada}&muitas=1&abas=1`)
      await p.getByTestId('aba-trocar').waitFor()
      expect(await p.getByTestId('aba-cadastros').count()).toBe(0)
      await contexto.close()
    }
  }, 60_000)

  it('computador com papel de campo: sem Cadastros', async () => {
    const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: 1366, height: 900 } })
    const p = await contexto.newPage()
    await p.goto(`${raizLigada}&muitas=1&abas=1&papel=campo`)
    await p.getByTestId('aba-trocar').waitFor()
    expect(await p.getByTestId('aba-cadastros').count()).toBe(0)
    await contexto.close()
  }, 60_000)
})
