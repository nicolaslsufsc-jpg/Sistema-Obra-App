// FVS no computador, editor de fichas (pedaço A de docs/modulos/1_fvs_pc.md; respostas do Nicolas de 29/11/2026).
// Só contas, sem banco e sem tela (editor_ficha.test.ts); quem grava é a EditorFichas.tsx.
//
// - Ficha editada vira REVISÃO NOVA: linha nova em fichas_modelo, com revisao + 1. A anterior fica inteira.
// - O que já foi conferido continua preso à revisão em que foi conferido (fichaDaPeca, regra de hoje): o local
//   já começado termina na revisão antiga; local novo, ou sem marcação, abre na nova.
// - Número de item nunca se reaproveita: item tirado sai da revisão nova e o número dele não volta; item novo
//   ganha o próximo número livre (o maior de TODAS as revisões + 1); texto mudado mantém o número.
// - Quem e quando vêm na linha (núcleo); o motivo é a coluna `motivo` (migração 20261129170000); "o quê" é a
//   diferença entre as duas revisões, calculada aqui.
// - É cópia de trabalho da obra: a PVS oficial do PBQP-H continua na lista mestra (módulo Documentos).
import { compararRevisao, type Ficha, type ItemFicha } from '../situacao'

/** Origem gravada na revisão feita no app (o banco exige o motivo nela). */
export const ORIGEM_DO_APP = 'app'
export const MOTIVO_MIN = 3
export const MOTIVO_MAX = 500
/** Limites do banco (fvs_conferir_itens, 20261104100000_fvs.sql). */
export const LIMITES = {
  titulo: 500,
  etapa: 120,
  descricao: 2000,
  itens: 300,
  tituloFicha: 200,
} as const

export const AVISO_COPIA_DE_TRABALHO = 'Cópia de trabalho da obra. A PVS oficial (PBQP-H) continua na lista mestra, no módulo Documentos: mudar aqui não muda a PVS oficial.'

/** Um item no rascunho: `n` null é item novo (o número sai na hora de publicar). */
export type ItemDoRascunho = Omit<ItemFicha, 'n'> & {
  n: number | null
  chave: string
}

export interface Rascunho {
  titulo: string
  itens: ItemDoRascunho[]
}

/** As revisões de uma ficha (por código), da mais velha para a mais nova. */
export function revisoesDe(fichas: readonly Ficha[], codigo: string): Ficha[] {
  return fichas.filter((f) => f.codigo === codigo).sort((a, b) => compararRevisao(a.revisao, b.revisao))
}

/**
 * O nome da próxima revisão: "0" → "1", "R03" → "R04" (mantém o zero à esquerda). Sem número no fim, acrescenta
 * ".1". Nunca repete uma que já existe.
 */
export function proximaRevisao(existentes: readonly string[]): string {
  if (!existentes.length) return '0'
  const ultima = [...existentes].sort(compararRevisao).at(-1)!
  const m = /^(.*?)(\d+)$/.exec(ultima)
  let nova = m ? `${m[1]}${String(Number(m[2]) + 1).padStart(m[2].length, '0')}` : `${ultima}.1`
  while (existentes.includes(nova)) nova = `${nova}.1`
  return nova.slice(0, 10)
}

/** O próximo número de item livre: o maior de todas as revisões + 1 (número que saiu não volta). */
export function proximoNumero(revisoes: readonly Ficha[]): number {
  let max = 0
  for (const f of revisoes) for (const i of f.itens) max = Math.max(max, i.n)
  return max + 1
}

let seq = 0
const novaChave = () => `i${++seq}`

/** O rascunho que começa igual à revisão vigente. */
export function rascunhoDe(vigente: Ficha): Rascunho {
  return {
    titulo: vigente.titulo,
    itens: vigente.itens.map((i) => ({ ...i, chave: `n${i.n}` })),
  }
}

/** Item novo no rascunho, na etapa do último item (ou na etapa dada). */
export function itemNovo(etapa = ''): ItemDoRascunho {
  return { n: null, chave: novaChave(), etapa, titulo: '' }
}

/** Os itens da revisão nova, com os números dos novos dados agora (sem reaproveitar nenhum). */
export function numerar(r: Rascunho, revisoes: readonly Ficha[]): ItemFicha[] {
  let proximo = proximoNumero(revisoes)
  return r.itens.map(({ chave: _chave, n, ...resto }) => {
    const item: ItemFicha = {
      ...resto,
      n: n ?? proximo++,
      etapa: (resto.etapa ?? '').trim(),
      titulo: resto.titulo.trim(),
    }
    const descricao = resto.descricao?.trim()
    if (descricao) item.descricao = descricao
    else delete item.descricao
    return item
  })
}

export type Mudanca =
  | { tipo: 'titulo'; antes: string; depois: string }
  | { tipo: 'incluido'; n: number; depois: ItemFicha }
  | { tipo: 'tirado'; n: number; antes: ItemFicha }
  | {
      tipo: 'texto'
      n: number
      campo: 'titulo' | 'etapa' | 'descricao'
      antes: string
      depois: string
    }
  | { tipo: 'ordem'; ns: number[] }

/** "O quê" mudou de uma revisão para a outra: título, item incluído, tirado, texto antes/depois e ordem. */
export function diferenca(antes: Pick<Ficha, 'titulo' | 'itens'>, depois: Pick<Ficha, 'titulo' | 'itens'>): Mudanca[] {
  const m: Mudanca[] = []
  if (antes.titulo.trim() !== depois.titulo.trim()) m.push({ tipo: 'titulo', antes: antes.titulo, depois: depois.titulo })
  const deA = new Map(antes.itens.map((i) => [i.n, i]))
  const deD = new Map(depois.itens.map((i) => [i.n, i]))
  for (const i of antes.itens) if (!deD.has(i.n)) m.push({ tipo: 'tirado', n: i.n, antes: i })
  for (const d of depois.itens) {
    const a = deA.get(d.n)
    if (!a) {
      m.push({ tipo: 'incluido', n: d.n, depois: d })
      continue
    }
    for (const campo of ['titulo', 'etapa', 'descricao'] as const) {
      const x = (a[campo] ?? '').trim()
      const y = (d[campo] ?? '').trim()
      if (x !== y) m.push({ tipo: 'texto', n: d.n, campo, antes: x, depois: y })
    }
  }
  // ordem: a dos itens que ficaram nas duas
  const ficaramA = antes.itens.filter((i) => deD.has(i.n)).map((i) => i.n)
  const ficaramD = depois.itens.filter((i) => deA.has(i.n)).map((i) => i.n)
  if (ficaramA.join(',') !== ficaramD.join(',')) m.push({ tipo: 'ordem', ns: ficaramD })
  return m
}

const ROTULO_CAMPO = {
  titulo: 'texto',
  etapa: 'etapa',
  descricao: 'descrição',
} as const

/** A mudança em uma linha, para a tela, o histórico e o PDF. */
export function textoDaMudanca(x: Mudanca): string {
  switch (x.tipo) {
    case 'titulo':
      return `Título da ficha: "${x.antes}" → "${x.depois}"`
    case 'incluido':
      return `Item ${x.n} incluído: ${x.depois.titulo}${x.depois.etapa ? ` (${x.depois.etapa})` : ''}`
    case 'tirado':
      return `Item ${x.n} tirado: ${x.antes.titulo} (o número ${x.n} não volta)`
    case 'texto':
      return `Item ${x.n}, ${ROTULO_CAMPO[x.campo]}: "${x.antes || '—'}" → "${x.depois || '—'}"`
    case 'ordem':
      return `Ordem dos itens: ${x.ns.join(', ')}`
  }
}

/** O que impede publicar, em português (lista vazia = pode). */
export function problemasDoRascunho(r: Rascunho, vigente: Ficha, motivo: string): string[] {
  const p: string[] = []
  const titulo = r.titulo.trim()
  if (!titulo) p.push('A ficha precisa de título.')
  else if (titulo.length > LIMITES.tituloFicha) p.push(`O título da ficha passa de ${LIMITES.tituloFicha} letras.`)
  if (!r.itens.length) p.push('A ficha precisa de pelo menos um item.')
  if (r.itens.length > LIMITES.itens) p.push(`A ficha passa de ${LIMITES.itens} itens.`)
  r.itens.forEach((i, k) => {
    const nome = i.n ? `Item ${i.n}` : `Item novo (${k + 1}º da lista)`
    if (!i.titulo.trim()) p.push(`${nome} está sem texto.`)
    else if (i.titulo.trim().length > LIMITES.titulo) p.push(`${nome}: o texto passa de ${LIMITES.titulo} letras.`)
    if ((i.etapa ?? '').trim().length > LIMITES.etapa) p.push(`${nome}: a etapa passa de ${LIMITES.etapa} letras.`)
    if ((i.descricao ?? '').trim().length > LIMITES.descricao) p.push(`${nome}: a descrição passa de ${LIMITES.descricao} letras.`)
  })
  // número que saiu numa revisão não volta (o rascunho só traz os da vigente, mas confere)
  const daVigente = new Set(vigente.itens.map((i) => i.n))
  for (const i of r.itens) if (i.n !== null && !daVigente.has(i.n)) p.push(`O item ${i.n} saiu numa revisão anterior e o número não volta: inclua como item novo.`)
  const m = motivo.trim()
  if (m.length < MOTIVO_MIN) p.push('Escreva o motivo da revisão.')
  else if (m.length > MOTIVO_MAX) p.push(`O motivo passa de ${MOTIVO_MAX} letras.`)
  return p
}

/** As colunas da linha nova de fichas_modelo (a revisão nova), para o sincronizador.registrar. */
export function linhaDaRevisao(vigente: Ficha & { tipo_modelo?: string | null }, r: Rascunho, revisoes: readonly Ficha[], motivo: string): Record<string, unknown> {
  return {
    codigo: vigente.codigo,
    titulo: r.titulo.trim(),
    revisao: proximaRevisao(revisoes.map((f) => f.revisao)),
    tipo_modelo: vigente.tipo_modelo ?? null,
    aplica_a: vigente.aplica_a,
    itens: numerar(r, revisoes),
    origem: ORIGEM_DO_APP,
    motivo: motivo.trim(),
  }
}
