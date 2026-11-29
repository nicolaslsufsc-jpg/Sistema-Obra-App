// FVS no computador (protótipo de 29/11/2026, desenho em docs/modulos/1_fvs_pc.md): as contas da visão por
// local (C) e da conferência em lote (B). Só contas, sem banco e sem tela (arvore.test.ts); quem grava é a
// TelaFvsPc.tsx, pelas mesmas funções da planta (marcarLote e desfazerLote, dados.ts). Sem tabela nova.
//
// - Árvore: pavimento → grupo (apartamento ou área comum nos ambientes; o tipo de peça na estrutura) → local,
//   com a situação de cada local na ficha escolhida e a conta de cada nível.
// - Lote: "conforme" (C) ou "não se aplica" (NA), um dos dois por lote (decisão de 29/11), só nos itens ainda
//   sem marcação; item com NC ou já marcado fica como está. Reprovação nunca em lote.
//   Local com ficha aberta do sistema oficial fica de fora (a marcação dele vai na ficha aberta, pela planta).
// - Lotes da obra: os registros com o mesmo lote_id, de quem e quando; desfazer o lote inteiro é gravar um
//   registro novo vazio em cada item que ainda está como o lote deixou (desfazerLote).
import type { DadosFvs } from '../dados'
import { compararRevisao, daFichaAberta, fichaDaPeca, ultimosPorItem, type EventoFvs, type Ficha, type Situacao, situacaoDaPeca } from '../situacao'

export type Contagem = Record<Situacao, number> & { total: number }

export interface LocalNaArvore {
  id: string
  nome: string
  tipo: string
  /** a revisão da ficha que vale neste local (o local já marcado fica na revisão em que foi marcado) */
  ficha: Ficha
  situacao: Situacao
  /** itens sem marcação */
  vazios: number
  /** o local tem ficha aberta do sistema oficial: não entra no lote */
  comFichaAberta: boolean
  /** a marcação mais nova do local nesta ficha */
  ultima: EventoFvs | null
}

export interface GrupoNaArvore {
  chave: string
  nome: string
  locais: LocalNaArvore[]
  conta: Contagem
}

export interface PavimentoNaArvore {
  id: string
  nome: string
  grupos: GrupoNaArvore[]
  conta: Contagem
}

const PLURAL: Record<string, string> = {
  P: 'Pilares',
  V: 'Vigas',
  L: 'Lajes',
  A: 'Ambientes',
  F: 'Furos',
  E: 'Esquadrias',
  M: 'Paredes',
  K: 'Blocos',
  S: 'Estacas',
}
const natural = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
/** Tipos em que o verde depende da concretagem cadastrada no Concreto (concretada.ts). */
const DO_CONCRETO: ReadonlySet<string> = new Set(['P', 'V', 'L'])

export const contagemVazia = (): Contagem => ({ nada: 0, andamento: 0, concretagem: 0, liberado: 0, reprovado: 0, total: 0 })

function somar(a: Contagem, s: Situacao | Contagem) {
  if (typeof s === 'string') {
    a[s]++
    a.total++
    return
  }
  for (const k of ['nada', 'andamento', 'concretagem', 'liberado', 'reprovado', 'total'] as const) a[k] += s[k]
}

/** A revisão mais nova de cada ficha (por código), em ordem de código. */
export function fichasVigentes(fichas: readonly Ficha[]): Ficha[] {
  const m = new Map<string, Ficha>()
  for (const f of fichas) {
    const a = m.get(f.codigo)
    if (!a || compararRevisao(f.revisao, a.revisao) > 0) m.set(f.codigo, f)
  }
  return [...m.values()].sort((a, b) => natural.compare(a.codigo, b.codigo))
}

type DadosDaArvore = Pick<DadosFvs, 'pavimentos' | 'pecaPorId' | 'areaPorId' | 'eventosDe' | 'fichaPorId' | 'fichasCampoDe' | 'concretadas'>

/**
 * A árvore da obra numa ficha. `grupoDe`: o apartamento do ambiente (vem do pacote da planta guardado no
 * aparelho); `nomeDe`: o nome do local nas listas ("303-03 · Living").
 */
export function montarArvore(
  dados: DadosDaArvore,
  vigente: Ficha,
  grupoDe: (id: string) => string | undefined = () => undefined,
  nomeDe: (p: { id: string; nome: string }) => string = (p) => p.nome,
): PavimentoNaArvore[] {
  const porPavimento = new Map<string, Map<string, GrupoNaArvore>>()
  for (const p of dados.pecaPorId.values()) {
    if (!vigente.aplica_a.includes(p.tipo)) continue
    // área de laje: ligada a uma ficha só (a dela)
    const area = dados.areaPorId.get(p.id)
    if (area && dados.fichaPorId.get(area.ficha_id)?.codigo !== vigente.codigo) continue
    const todos = dados.eventosDe.get(p.id) ?? []
    const doApp = daFichaAberta(todos, null)
    const ficha = fichaDaPeca(vigente, doApp, (id) => dados.fichaPorId.get(id)) ?? vigente
    const daFicha = doApp.filter((e) => e.ficha_id === ficha.id)
    const ult = ultimosPorItem(daFicha)
    let ultima: EventoFvs | null = null
    // a marcação vigente mais nova (item desmarcado depois não conta como "última marcação")
    for (const e of ult.values()) if (e.resultado && (!ultima || e.criado_em_dispositivo > ultima.criado_em_dispositivo)) ultima = e
    const local: LocalNaArvore = {
      id: p.id,
      nome: nomeDe(p),
      tipo: p.tipo,
      ficha,
      situacao: situacaoDaPeca(ficha, daFicha, undefined, DO_CONCRETO.has(p.tipo) ? dados.concretadas.has(p.id) : undefined),
      vazios: ficha.itens.filter((i) => !ult.get(i.n)?.resultado).length,
      comFichaAberta: (dados.fichasCampoDe.get(p.id)?.length ?? 0) > 0,
      ultima,
    }
    const nomeDoGrupo = p.tipo === 'A' ? (grupoDe(p.id) ?? 'Ambientes sem apartamento') : (PLURAL[p.tipo] ?? p.tipo)
    let grupos = porPavimento.get(p.pavimento_id)
    if (!grupos) porPavimento.set(p.pavimento_id, (grupos = new Map()))
    let g = grupos.get(nomeDoGrupo)
    if (!g) grupos.set(nomeDoGrupo, (g = { chave: `${p.pavimento_id}|${nomeDoGrupo}`, nome: nomeDoGrupo, locais: [], conta: contagemVazia() }))
    g.locais.push(local)
    somar(g.conta, local.situacao)
  }
  const saida: PavimentoNaArvore[] = []
  for (const pav of [...dados.pavimentos].sort((a, b) => a.ordem - b.ordem)) {
    const grupos = porPavimento.get(pav.id)
    if (!grupos) continue
    const lista = [...grupos.values()].sort((a, b) => natural.compare(a.nome, b.nome))
    for (const g of lista) g.locais.sort((a, b) => natural.compare(a.nome, b.nome))
    const conta = contagemVazia()
    for (const g of lista) somar(conta, g.conta)
    saida.push({ id: pav.id, nome: pav.nome, grupos: lista, conta })
  }
  return saida
}

export interface PlanoDoLote {
  /** local → os itens que o lote vai marcar (com C ou NA) */
  porLocal: Array<{ local: LocalNaArvore; itens: number[] }>
  /** quantas marcações o lote grava */
  marcacoes: number
  /** locais escolhidos que ficam de fora: ficha aberta do sistema oficial, ou nada a marcar */
  comFichaAberta: LocalNaArvore[]
  nadaAMarcar: LocalNaArvore[]
}

/**
 * O que o lote vai fazer: C (ou NA) nos itens escolhidos que ainda estão sem marcação, em cada local escolhido.
 * `itens`: os números dos itens (da ficha vigente; o local numa revisão antiga usa os itens dela com o mesmo
 * número). Item com NC, C ou NA já marcado fica como está.
 */
export function planoDoLote(locais: readonly LocalNaArvore[], itens: ReadonlySet<number>, eventosDe: (id: string) => readonly EventoFvs[]): PlanoDoLote {
  const plano: PlanoDoLote = { porLocal: [], marcacoes: 0, comFichaAberta: [], nadaAMarcar: [] }
  for (const l of locais) {
    if (l.comFichaAberta) {
      plano.comFichaAberta.push(l)
      continue
    }
    const ult = ultimosPorItem(daFichaAberta(eventosDe(l.id), null).filter((e) => e.ficha_id === l.ficha.id))
    const aMarcar = l.ficha.itens.filter((i) => itens.has(i.n) && !i.parte && !ult.get(i.n)?.resultado).map((i) => i.n)
    if (!aMarcar.length) {
      plano.nadaAMarcar.push(l)
      continue
    }
    plano.porLocal.push({ local: l, itens: aMarcar })
    plano.marcacoes += aMarcar.length
  }
  return plano
}

export interface LoteDaObra {
  id: string
  usuarioId: string
  /** a primeira marcação do lote */
  quando: string
  fichaIds: string[]
  locais: number
  /** marcações com resultado (C ou NA) que o lote gravou */
  marcacoes: number
  /** o que o lote gravou: C, NA (ou os dois, nos lotes do pincel antigos) */
  resultados: Array<'C' | 'NA'>
  /** as marcações do lote que ainda valem (nenhuma outra mais nova no item): é o que o "Desfazer" limpa */
  vigentes: EventoFvs[]
  /** o lote já foi desfeito (houve registro vazio com o mesmo lote) */
  desfeito: boolean
}

/** Os lotes da obra (registros com lote_id), do mais novo para o mais velho. */
export function lotesDaObra(eventosDe: ReadonlyMap<string, readonly EventoFvs[]>): LoteDaObra[] {
  const porLote = new Map<string, { eventos: EventoFvs[]; local: Map<string, string> }>()
  for (const [local, evs] of eventosDe) {
    for (const e of evs) {
      if (!e.lote_id) continue
      let l = porLote.get(e.lote_id)
      if (!l) porLote.set(e.lote_id, (l = { eventos: [], local: new Map() }))
      l.eventos.push(e)
      l.local.set(e.id, local)
    }
  }
  const saida: LoteDaObra[] = []
  for (const [id, { eventos, local }] of porLote) {
    const marcados = eventos.filter((e) => e.resultado)
    if (!marcados.length) continue
    const vigentes = marcados.filter((e) => {
      const doItem = daFichaAberta(eventosDe.get(local.get(e.id)!) ?? [], e.ficha_campo_id ?? null).filter((x) => x.ficha_id === e.ficha_id)
      return ultimosPorItem(doItem).get(e.item)?.id === e.id
    })
    const primeiro = marcados.reduce((a, b) => (b.criado_em_dispositivo < a.criado_em_dispositivo ? b : a))
    saida.push({
      id,
      usuarioId: primeiro.usuario_id,
      quando: primeiro.criado_em_dispositivo,
      fichaIds: [...new Set(marcados.map((e) => e.ficha_id))],
      locais: new Set(marcados.map((e) => local.get(e.id))).size,
      marcacoes: marcados.length,
      resultados: (['C', 'NA'] as const).filter((r) => marcados.some((e) => e.resultado === r)),
      vigentes,
      desfeito: eventos.some((e) => !e.resultado),
    })
  }
  return saida.sort((a, b) => (a.quando < b.quando ? 1 : -1))
}
