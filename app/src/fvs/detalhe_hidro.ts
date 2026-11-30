// Detalhe hidrossanitário do cômodo (docs/modulos/7_instalacoes_detalhe_hidro.md; respostas do Nicolas de 30/11/2026).
// Só contas, sem banco e sem tela (detalhe_hidro.test.ts); a tela é a TelaDetalheHidro.tsx.
//
// - O recorte da planta ampliada (água: prancha HI; esgoto: prancha SA) vem em `detalhes` da planta de ambientes, com
//   `tamanho` e os `pontos` nos pixels da imagem. O cômodo lista os recortes em `projetos` e traz `pontos_detalhe`:
//   o id do registro (barra_id) de cada ponto NESTE cômodo, calculado no pipeline. O desenho é o mesmo em dois WC
//   iguais, mas o OK de um não marca o outro.
// - Resposta 1: no cômodo com detalhe, os pontos do detalhe SUBSTITUEM os da planta de instalações daquela disciplina
//   (os pontos com `ambiente` = o cômodo saem da conta e da tela).
// - Resposta 2: o toque é só na planta ampliada; o isométrico é só para ver.
// - Resposta 3: cada toque é só OK ou errado; a altura aparece só como informação.
// - Resposta 4: água e esgoto em fichas separadas (o recorte diz em `fichas` em qual aparece).
// - Resposta 6 (sem resposta ainda): "H01-1" e "H01-2" são cômodos distintos; juntar é só o pipeline pôr os recortes
//   dos dois em `projetos` do mesmo cômodo (a tela já mostra mais de uma planta).

import { situacaoDaBarra } from './barras'
import type { DetalhePacote, ElementoPacote, PontoDoDetalhePacote } from './pacote'
import type { DisciplinaDePontos } from './pontos'
import { itemMarcaOPonto, NOME_DO_TIPO, textoDoAvancoDosPontos } from './pontos'
import type { EventoFvs, Ficha, ItemFicha } from './situacao'

/** A tela do detalhe e a troca dos pontos do modelo pelos do detalhe: só no build de testes até o Nicolas ver no aparelho. */
export const DETALHE_HIDRO_LIGADO: boolean = import.meta.env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1'

/** Um ponto do detalhe neste cômodo. */
export interface PontoDoDetalhe {
  /** id do ponto no detalhe ("H-LV-1008-115"), o mesmo em todo cômodo que usa o desenho */
  id: string
  /** id do registro neste cômodo (fvs_eventos.barra_id) */
  barraId: string
  /** chave do recorte em `detalhes` (a imagem é "d:CHAVE") */
  chave: string
  ponto: PontoDoDetalhePacote
}

/** Uma planta ampliada do cômodo, com os pontos que ele confere nela. */
export interface PlantaDoDetalhe {
  chave: string
  detalhe: DetalhePacote
  pontos: PontoDoDetalhe[]
}

type ElementoComDetalhe = Pick<ElementoPacote, 'tipo' | 'projetos' | 'pontos_detalhe'>

/** O recorte aparece na ficha escolhida (sem ficha, ou recorte sem lista de fichas: em todas). */
const naFicha = (d: DetalhePacote, codigoFicha?: string | null) => !codigoFicha || !d.fichas?.length || d.fichas.includes(codigoFicha)

/**
 * As plantas ampliadas do cômodo (recortes com `pontos`), na ordem de `projetos`, só as da ficha escolhida. Só entram
 * os pontos com registro neste cômodo (`pontos_detalhe`); planta sem nenhum fica de fora (é só para ver).
 */
export function plantasDoDetalhe(el: ElementoComDetalhe, detalhes: Readonly<Record<string, DetalhePacote>>, codigoFicha?: string | null): PlantaDoDetalhe[] {
  if (el.tipo !== 'A' || !el.pontos_detalhe) return []
  const saida: PlantaDoDetalhe[] = []
  for (const chave of el.projetos ?? []) {
    const d = detalhes[chave]
    if (!d?.pontos || !naFicha(d, codigoFicha) || saida.some((p) => p.chave === chave)) continue
    const pontos: PontoDoDetalhe[] = []
    for (const [id, ponto] of Object.entries(d.pontos)) {
      const barraId = el.pontos_detalhe[id]
      if (barraId) pontos.push({ id, barraId, chave, ponto })
    }
    if (pontos.length) saida.push({ chave, detalhe: d, pontos })
  }
  return saida
}

/** Os isométricos do cômodo na ficha escolhida (recortes do detalhe sem `pontos`): só para ver (resposta 2). */
export function isometricosDoDetalhe(el: ElementoComDetalhe, detalhes: Readonly<Record<string, DetalhePacote>>, codigoFicha?: string | null): Array<{ chave: string; detalhe: DetalhePacote }> {
  if (el.tipo !== 'A' || !el.pontos_detalhe) return []
  const temPontos = plantasDoDetalhe(el, detalhes, codigoFicha).length > 0
  if (!temPontos) return []
  return (el.projetos ?? []).flatMap((chave) => {
    const d = detalhes[chave]
    return d && !d.pontos && naFicha(d, codigoFicha) && d.tamanho ? [{ chave, detalhe: d }] : []
  })
}

/** O item da ficha que o ponto marca (disciplina e tipo: "pontos" e "pontos_tipos" do item). */
export function itemDoPontoDoDetalhe(ficha: Ficha | undefined, p: Pick<PontoDoDetalhePacote, 'disciplina' | 'tipo'>): ItemFicha | undefined {
  return ficha?.itens.find((i) => itemMarcaOPonto(i, p))
}

/** Os pontos do cômodo que a ficha confere: os das plantas ampliadas com item na ficha. */
export function pontosQueAFichaConfere(plantas: readonly PlantaDoDetalhe[], ficha: Ficha | undefined): PontoDoDetalhe[] {
  return plantas.flatMap((p) => p.pontos.filter((q) => itemDoPontoDoDetalhe(ficha, q.ponto)))
}

/**
 * "x de y pontos OK" do cômodo: pelo último registro de cada ponto (o mesmo da planta de pontos). O ponto `emEdicao` (a
 * caixa do "errado" aberta, ainda sem o Confirmar) não conta como OK nem como errado até a pessoa confirmar.
 */
export function avancoDoDetalhe(
  pontos: readonly PontoDoDetalhe[],
  eventosDe: (barraId: string) => readonly EventoFvs[],
  emEdicao?: string | null,
): { ok: number; errados: number; total: number } {
  const a = { ok: 0, errados: 0, total: pontos.length }
  for (const p of pontos) {
    if (emEdicao && p.barraId === emEdicao) continue
    const s = situacaoDaBarra(eventosDe(p.barraId))
    if (s === 'liberado') a.ok++
    else if (s === 'reprovado') a.errados++
  }
  return a
}

/** "1 de 2 pontos OK · 1 errado" (o mesmo texto da planta de pontos). */
export const textoDoAvancoDoDetalhe = textoDoAvancoDosPontos

/** O texto do botão no painel do cômodo: "Conferir no detalhe (3 de 4 OK)", e os errados quando houver. */
export function textoDoBotaoDoDetalhe(a: { ok: number; errados: number; total: number }): string {
  return `Conferir no detalhe (${a.ok} de ${a.total} OK${a.errados ? ` · ${a.errados} ${a.errados === 1 ? 'errado' : 'errados'}` : ''})`
}

/**
 * Resposta 1: os cômodos com detalhe e as disciplinas de cada um (das plantas ampliadas com pontos). Os pontos da planta
 * de instalações com `ambiente` = um desses cômodos, na mesma disciplina, saem da conta e da tela.
 */
export function comodosComDetalhe(elementos: Readonly<Record<string, ElementoComDetalhe>>, detalhes: Readonly<Record<string, DetalhePacote>>): Map<string, Set<DisciplinaDePontos>> {
  const m = new Map<string, Set<DisciplinaDePontos>>()
  for (const [id, el] of Object.entries(elementos)) {
    for (const planta of plantasDoDetalhe(el, detalhes)) {
      for (const p of planta.pontos) {
        const s = m.get(id) ?? new Set<DisciplinaDePontos>()
        s.add(p.ponto.disciplina)
        m.set(id, s)
      }
    }
  }
  return m
}

/** O ponto da planta de instalações saiu para o detalhe do cômodo (resposta 1). */
export function substituidoPeloDetalhe(p: { disciplina: DisciplinaDePontos; ambiente?: string }, comDetalhe: ReadonlyMap<string, ReadonlySet<DisciplinaDePontos>>): boolean {
  return !!p.ambiente && !!comDetalhe.get(p.ambiente)?.has(p.disciplina)
}

/** Os pontos da planta de instalações sem os que saíram para o detalhe (o mesmo objeto quando nenhum saiu). */
export function semOsDoDetalhe<T extends { disciplina: DisciplinaDePontos; ambiente?: string }>(
  pontos: Readonly<Record<string, T>> | undefined,
  comDetalhe: ReadonlyMap<string, ReadonlySet<DisciplinaDePontos>>,
): Readonly<Record<string, T>> | undefined {
  if (!pontos || !comDetalhe.size) return pontos
  const fora = Object.entries(pontos).filter(([, p]) => substituidoPeloDetalhe(p, comDetalhe))
  if (!fora.length) return pontos
  return Object.fromEntries(Object.entries(pontos).filter(([, p]) => !substituidoPeloDetalhe(p, comDetalhe)))
}

/** Nome do ponto para a pessoa: "LV · Lavatório · 60 cm" (a altura só informa, resposta 3). */
export function nomeDoPontoDoDetalhe(p: PontoDoDetalhePacote): string {
  const nome = p.nome || NOME_DO_TIPO[p.tipo] || p.tipo
  return p.altura_cm ? `${nome} · altura ${p.altura_cm} cm` : nome
}
