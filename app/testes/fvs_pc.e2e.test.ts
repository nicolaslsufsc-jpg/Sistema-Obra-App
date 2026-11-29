// FVS no computador (protótipo de 29/11/2026, docs/modulos/1_fvs_pc.md), na bancada da FVS: a obra por local
// e a conferência em lote, em 1280 com mouse. Duas bancadas: com a chave ligada (build de testes,
// VITE_TESTE_MODULOS_FORA_DO_MENU=1) e desligada. Celular e tablet (toque) não veem a entrada.
// Roda com SO_E2E=1 (GitHub) ou SO_BANCADA=1 (no PC: ver fvs_bancada.e2e.test.ts).

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { noInicioFvs } from './fvs_inicio'
/* eslint-disable @typescript-eslint/no-explicit-any */
type Page = any

const ATIVO = process.env.SO_E2E === '1' || process.env.SO_BANCADA === '1'
const suite = ATIVO ? describe : describe.skip
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PRINTS = process.env.SO_PRINTS
const NO_BRASIL = { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' }
const PAGINA = 'dev/fvs.html?abrir=0&casas=1&recintos=1'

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

async function abrir(servidor: ViteDevServer, largura: number, altura: number, toque = false) {
  const contexto = await navegador.newContext({ ...NO_BRASIL, viewport: { width: largura, height: altura }, hasTouch: toque, isMobile: toque })
  // o Imprimir do navegador não abre no teste: a folha do PDF fica na página e é conferida
  await contexto.addInitScript(() => {
    window.print = () => {}
  })
  const p: Page = await contexto.newPage()
  const erros: string[] = []
  p.on('pageerror', (e: Error) => erros.push(e.message))
  // SO_CPU_LENTA=4 deixa a máquina 4x mais lenta, como o GitHub (o PR #84 falhou lá e passava aqui)
  if (process.env.SO_CPU_LENTA) await (await contexto.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SO_CPU_LENTA) })
  await p.goto(`${servidor.resolvedUrls!.local[0]}${PAGINA}`)
  await noInicioFvs(p)
  return { contexto, p, erros }
}

const rolagem = (p: Page): Promise<number> => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)

suite('FVS no computador (bancada, Chrome)', () => {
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

  it('1280, ligada: árvore por local, lote de C com confirmação e desfazer o lote', async () => {
    const { contexto, p, erros } = await abrir(ligado, 1280, 800)
    await p.getByTestId('fvs-entra-pc').click()
    await p.getByTestId('fvs-pc').waitFor()
    // a ficha de alvenaria (ambientes): a árvore mostra o pavimento e os grupos
    await p.getByTestId('fvs-pc-ficha').selectOption('TESTE-PVS-ALV')
    await p.getByTestId('fvs-pc-pavimento').first().waitFor()
    const linhas = p.getByTestId('fvs-pc-linha')
    const total = await linhas.count()
    expect(total).toBeGreaterThan(1)
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_arvore_1280.png') })

    // escolhe o pavimento inteiro e só os itens da 1ª etapa
    await p.getByRole('checkbox', { name: /^Escolher .* inteiro$/ }).first().check()
    expect(await p.getByTestId('fvs-pc-escolhidos').innerText()).toMatch(new RegExp(`^${total} locais escolhidos$`))
    const etapas = p.locator('.fp-etapa input')
    const nEtapas = await etapas.count()
    for (let i = 1; i < nEtapas; i++) await etapas.nth(i).uncheck()
    await p.getByTestId('fvs-pc-lote').click()
    const caixa = p.getByTestId('fvs-pc-confirmar')
    await caixa.waitFor()
    expect(await caixa.innerText()).toContain('Gravar em lote?')
    // C ou NA, um dos dois: começa no C
    expect(await caixa.getByRole('radio', { name: 'conforme (C)' }).isChecked()).toBe(true)
    expect(await caixa.getByRole('radio', { name: 'não se aplica (NA)' }).isChecked()).toBe(false)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_confirmar_lote_1280.png') })
    // cancelar não grava nada
    await caixa.getByRole('button', { name: 'Cancelar' }).click()
    expect(await p.getByTestId('fvs-pc-lote-feito').count()).toBe(0)

    await p.getByTestId('fvs-pc-lote').click()
    const gravar = p.getByTestId('fvs-pc-gravar')
    const rotulo = await gravar.innerText()
    await gravar.click()
    await p.getByTestId('fvs-pc-aviso').waitFor()
    expect(await p.getByTestId('fvs-pc-aviso').innerText()).toMatch(/^Lote gravado: \d+ marcaç(ão|ões) C em \d+ loca(l|is)\.$/)
    expect(rotulo).toMatch(/^Gravar C em \d+ loca(l|is)$/)
    const lote = p.getByTestId('fvs-pc-lote-feito')
    expect(await lote.count()).toBe(1)
    expect(await lote.innerText()).toMatch(/Em lote por você, /)
    expect(await lote.innerText()).toContain('C · ')
    expect(await p.locator('.fp-etiqueta', { hasText: 'em lote' }).count()).toBeGreaterThan(0)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_lote_gravado_1280.png') })

    // desfazer o lote inteiro: registro novo, nada se apaga
    await p.getByTestId('fvs-pc-desfazer').click()
    await p.getByTestId('fvs-pc-desfazer-sim').click()
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-pc-aviso]')?.textContent?.startsWith('Lote desfeito'))
    expect(await lote.innerText()).toContain('desfeito')
    expect(await p.getByTestId('fvs-pc-desfazer').count()).toBe(0)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_lote_desfeito_1280.png') })

    // lote de NA (não se aplica): um dos dois por lote; o lote diz que foi NA
    await p.getByRole('checkbox', { name: /^Escolher .* inteiro$/ }).first().check()
    await p.getByTestId('fvs-pc-lote').click()
    await caixa.waitFor()
    await caixa.getByRole('radio', { name: 'não se aplica (NA)' }).check()
    expect(await caixa.getByRole('radio', { name: 'conforme (C)' }).isChecked()).toBe(false)
    expect(await p.getByTestId('fvs-pc-gravar').innerText()).toMatch(/^Gravar NA em \d+ loca(l|is)$/)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_lote_na_1280.png') })
    await p.getByTestId('fvs-pc-gravar').click()
    await p.waitForFunction(() => /^Lote gravado: \d+ marcaç(ão|ões) NA em/.test(document.querySelector('[data-testid=fvs-pc-aviso]')?.textContent ?? ''))
    expect(await lote.count()).toBe(2)
    expect(await lote.first().innerText()).toContain('NA · ')
    expect(await lote.nth(1).innerText()).toContain('C · ')
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('1280, ligada: editar a ficha publica revisão nova, com motivo e o que mudou', async () => {
    const { contexto, p, erros } = await abrir(ligado, 1280, 800)
    await p.getByTestId('fvs-entra-pc').click()
    await p.getByTestId('fvs-pc-aba-fichas').click()
    await p.getByTestId('fvs-pc-editor').waitFor()
    // cópia de trabalho da obra: a tela diz
    expect(await p.getByTestId('fvs-pc-copia').innerText()).toContain('Cópia de trabalho da obra')
    await p.getByTestId('fvs-pc-ficha-editar').filter({ hasText: 'TESTE-PVS-ALV' }).click()
    const itens = p.getByTestId('fvs-pc-item')
    const antes = await itens.count()
    expect(antes).toBeGreaterThan(2)
    expect(await p.getByTestId('fvs-pc-publicar').isDisabled()).toBe(true)

    // muda o texto do 1º item, tira o 2º, inclui um novo
    const texto1 = p.getByTestId('fvs-pc-item-texto').first()
    const original = await texto1.inputValue()
    await texto1.fill(`${original} (com gabarito)`)
    await itens.nth(1).getByTestId('fvs-pc-tirar').click()
    await p.getByTestId('fvs-pc-incluir').click()
    await p.getByTestId('fvs-pc-item-texto').last().fill('Encunhamento')
    expect(await itens.count()).toBe(antes)
    const mudancas = await p.getByTestId('fvs-pc-mudancas').innerText()
    expect(mudancas).toMatch(/Item \d+, texto: /)
    expect(mudancas).toMatch(/Item \d+ tirado: .*não volta/)
    expect(mudancas).toMatch(/Item \d+ incluído: Encunhamento/)
    // sem motivo não publica
    expect(await p.getByTestId('fvs-pc-problemas').innerText()).toContain('Escreva o motivo da revisão.')
    expect(await p.getByTestId('fvs-pc-publicar').isDisabled()).toBe(true)
    await p.getByTestId('fvs-pc-motivo').fill('Procedimento novo da obra: encunhamento conferido à parte')
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_editor_1280.png') })

    await p.getByTestId('fvs-pc-publicar').click()
    const caixa = p.getByTestId('fvs-pc-confirmar-revisao')
    await caixa.waitFor()
    expect(await caixa.innerText()).toContain('fica inteira')
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_editor_confirmar_1280.png') })
    // A PRIMEIRA vez que a revisão nova aparece na lista já tem quem, quando e motivo. Isto é guardado dentro da
    // página, sem depender da velocidade: no PR #84 o GitHub leu "—, —" porque a linha chegava depois.
    await p.evaluate(() => {
      const w = window as unknown as { primeiraRev1?: string }
      const olhar = () => {
        const li = document.querySelector('[data-testid="fvs-pc-revisao"]') as HTMLElement | null
        if (li && w.primeiraRev1 === undefined && /Rev\. 1/.test(li.innerText)) w.primeiraRev1 = li.innerText
      }
      new MutationObserver(olhar).observe(document.body, { childList: true, subtree: true, characterData: true })
    })
    await p.getByTestId('fvs-pc-publicar-sim').click()
    await p.getByTestId('fvs-pc-editor-aviso').waitFor()
    const primeira = await p.waitForFunction(() => (window as unknown as { primeiraRev1?: string }).primeiraRev1)
    expect(await primeira.jsonValue()).toMatch(/Rev\. 1 \(vigente\)[\s\S]*no app[\s\S]*Motivo: Procedimento novo/)
    expect(await p.getByTestId('fvs-pc-editor-aviso').innerText()).toMatch(/^Revisão 1 publicada\./)
    // histórico: a revisão nova é a vigente, com o motivo e o que mudou; a 0 continua
    const revs = p.getByTestId('fvs-pc-revisao')
    expect(await revs.count()).toBe(2)
    expect(await revs.first().innerText()).toMatch(/Rev\. 1 \(vigente\)[\s\S]*no app[\s\S]*Motivo: Procedimento novo/)
    expect(await revs.nth(1).innerText()).toContain('Rev. 0')
    await revs.first().locator('summary').click()
    expect(await revs.first().innerText()).toMatch(/Item \d+ incluído: Encunhamento/)
    expect(await p.getByTestId('fvs-pc-ficha-editar').filter({ hasText: 'TESTE-PVS-ALV' }).innerText()).toContain('rev. 1')
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_editor_publicada_1280.png') })

    // a aba da obra por local já usa a revisão nova
    await p.getByTestId('fvs-pc-aba-locais').click()
    await p.getByTestId('fvs-pc-ficha').selectOption('TESTE-PVS-ALV')
    expect(await p.getByTestId('fvs-pc-ficha').locator('option:checked').innerText()).toContain('(rev. 1)')
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('1280, ligada: documentos em pastas, a lista do que saiu e gerar de novo igual', async () => {
    const { contexto, p, erros } = await abrir(ligado, 1280, 800)
    await p.getByTestId('fvs-entra-pc').click()
    await p.getByTestId('fvs-pc-aba-documentos').click()
    await p.getByTestId('fvs-pc-documentos').waitFor()
    // obra → pavimento → grupo → ficha
    const grupo = p.getByTestId('fvs-pc-pasta-grupo').first()
    await grupo.click()
    await p.evaluate(() => {
      const d = document.querySelector('[data-testid=fvs-pc-pasta-grupo]')!.closest('details')!
      d.open = true
    })
    await p.getByTestId('fvs-pc-pasta-ficha').first().click()
    await p.getByTestId('fvs-pc-doc-local').first().waitFor()
    expect(await p.getByTestId('fvs-pc-pasta-titulo').innerText()).toMatch(/ \/ .+ \/ .+ rev\. \d/)
    expect(await p.getByTestId('fvs-pc-emitidos-pasta').count()).toBe(0)

    // a ficha de um local: grava na lista e monta a folha (marca VIGA no rodapé, retrato até a hora)
    await p.getByTestId('fvs-pc-gerar-ficha').first().click()
    await p.getByTestId('fvs-pc-docs-aviso').waitFor()
    expect(await p.getByTestId('fvs-pc-docs-aviso').innerText()).toMatch(/^Emitido: Ficha .* No Imprimir, escolha "Salvar como PDF"\.$/)
    await p.locator('.so-folha-pdf').waitFor({ state: 'attached' })
    const folha1 = await p.locator('.so-folha-pdf').innerText()
    expect(folha1).toContain('VIGA · FVS')
    expect(folha1).toContain('Retrato até')
    expect(folha1).toContain('Gerado em')
    if (PRINTS) {
      await p.emulateMedia({ media: 'print' })
      await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_documento_folha_1280.png'), fullPage: true })
      await p.emulateMedia({ media: 'screen' })
    }
    // de volta ao app: a folha sai
    await p.getByTestId('fvs-pc-pasta-titulo').click()
    await p.waitForFunction(() => !document.querySelector('.so-folha-pdf'))
    expect(await p.getByTestId('fvs-pc-emitidos-pasta').getByTestId('fvs-pc-emitido').count()).toBe(1)
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_documentos_pastas_1280.png') })

    // o relatório do pavimento
    await p.getByTestId('fvs-pc-pasta-pavimento').first().click()
    await p.getByTestId('fvs-pc-gerar').first().click()
    await p.waitForFunction(() => document.querySelector('[data-testid=fvs-pc-docs-aviso]')?.textContent?.startsWith('Emitido: '))
    await p.getByTestId('fvs-pc-pasta-titulo').click()

    // a lista de tudo o que saiu, com filtro; gerar de novo sai igual
    await p.getByTestId('fvs-pc-docs-emitidos').click()
    const linhas = p.getByTestId('fvs-pc-emitidos').getByTestId('fvs-pc-emitido')
    expect(await linhas.count()).toBe(2)
    await p.getByTestId('fvs-pc-filtro-tipo').selectOption('ficha_local')
    expect(await linhas.count()).toBe(1)
    expect(await linhas.first().innerText()).toContain('Ficha do local')
    if (PRINTS) await p.screenshot({ path: path.join(PRINTS, 'fvs_pc_documentos_emitidos_1280.png') })
    await linhas.first().getByTestId('fvs-pc-de-novo').click()
    await p.locator('.so-folha-pdf').waitFor({ state: 'attached' })
    expect(await p.locator('.so-folha-pdf').innerText()).toBe(folha1)
    expect(await p.getByTestId('fvs-pc-docs-aviso').innerText()).toMatch(/^Gerado de novo, igual: /)
    expect(await rolagem(p)).toBeLessThanOrEqual(0)
    expect(erros).toEqual([])
    await contexto.close()
  }, 180_000)

  it('sem a entrada: chave desligada no PC, e celular e tablet com a chave ligada', async () => {
    for (const [servidor, largura, altura, toque] of [
      [desligado, 1280, 800, false],
      [ligado, 375, 812, true],
      [ligado, 1280, 800, true],
    ] as const) {
      const { contexto, p, erros } = await abrir(servidor, largura, altura, toque)
      expect(await p.getByTestId('fvs-entra-pc').count()).toBe(0)
      expect(erros).toEqual([])
      await contexto.close()
    }
  }, 180_000)
})
