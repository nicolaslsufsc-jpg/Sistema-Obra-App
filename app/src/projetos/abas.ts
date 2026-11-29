// Projetos em abas e em grupos (protótipo de 29/11/2026, pedido do Nicolas: "abas claras, a pessoa vai
// escolhendo o que vai fazer"; "as coisas têm que vir em lote: grupos, não uma lista de projetos enorme").
// Só contas, puras, em cima do que já está no aparelho (documentos, revisões, entregas e devoluções): nada
// de dado novo no banco. As telas são telas/TelaAbas.tsx.
//
// O GRUPO é o ponto central: "Estrutura · LO/Formas · Pilotis · 12 pranchas". A regra de agrupar é UMA função
// (`RegraDeGrupo`); a padrão é disciplina › pasta do Autodoc › pavimento. Se o Nicolas montar os lotes de outro
// jeito, troca-se só a regra.
import type { Linha } from '../nucleo/banco_local'
import { pastasRetiradas } from './canteiro'
import type { DadosProjetos, Documento } from './dados'
import type { CopiaCruzada } from './painel'
import { ordemPavimento, pavimentoDe } from './obra'
import { pastasDaPrancha } from './pastas'
import { normalizar } from './regras'

/** As partes do nome do grupo de uma prancha (da mais geral para a mais fina). */
export type RegraDeGrupo = (d: Documento, fase: string | null) => string[]

const FASE_CURTA: Record<string, string> = { 'LIBERADO OBRA': 'LO', 'PROJETO EXECUTIVO': 'EX' }

/** Disciplina › pasta do Autodoc (curta: "LO/Formas") › pavimento. */
export const grupoPadrao: RegraDeGrupo = (d, fase) => {
  const pastas = pastasDaPrancha(d, fase).map((p) => FASE_CURTA[normalizar(p).toUpperCase()] ?? p)
  return [d.disciplina || 'Sem disciplina', pastas.join('/') || String(fase ?? '').toUpperCase() || 'Sem pasta', pavimentoDe(d)]
}

/** Uma cópia de uma prancha na mão de alguém (entrega sem devolução). */
export interface CopiaEmCampo {
  entrega: Linha
  documento: Documento
  empresaId: string
  empresa: string
  /** quem recebeu; vazio = "qualquer pessoa da empresa" */
  colaborador: string
  revisao: Linha | undefined
  vigente: Linha | undefined
  /** a revisão em campo não é a vigente (ou a prancha não tem mais vigente): trocar */
  desatualizada: boolean
  /** veio da ficha importada no aparelho (não é entrega do app): entra nas contas, mas a volta se marca na ficha */
  daFicha?: boolean
}

/**
 * As cópias em campo da obra. Fora: entregas devolvidas, apagadas e as de pastas retiradas do Autodoc (todas as
 * pranchas obsoletas, 24/11). Uma linha por registro de entrega (uma cópia de uma prancha).
 */
export function copiasEmCampo(d: Pick<DadosProjetos, 'eventos' | 'documentoPorId' | 'documentos' | 'revisoesDe' | 'revisaoPorId' | 'vigentes' | 'empresaPorId'>): CopiaEmCampo[] {
  const retiradas = pastasRetiradas(d)
  const vivos = d.eventos.filter((e) => !e.apagado)
  const devolvidas = new Set(vivos.filter((e) => e.tipo === 'devolucao' && e.entrega_id).map((e) => String(e.entrega_id)))
  const saida: CopiaEmCampo[] = []
  for (const e of vivos) {
    if (e.tipo !== 'entrega' || devolvidas.has(e.id)) continue
    const documento = d.documentoPorId.get(String(e.documento_id))
    if (!documento || retiradas.has((documento.pasta_autodoc ?? '').trim())) continue
    const vigente = d.vigentes.get(documento.id)
    const empresaId = String(e.empresa_id ?? '')
    saida.push({
      entrega: e,
      documento,
      empresaId,
      empresa: d.empresaPorId.get(empresaId)?.nome ?? 'empresa sem cadastro',
      colaborador: String(e.colaborador ?? '').trim(),
      revisao: d.revisaoPorId.get(String(e.revisao_id)),
      vigente,
      desatualizada: !vigente || String(e.revisao_id) !== vigente.id,
    })
  }
  return saida
}

/**
 * As cópias da ficha importada no aparelho (29/11/2026), como cópias em campo das abas. Recebe o cruzamento da
 * base (usarBase: a ficha com as correções por cima e a regra de copiasDoCanteiro, ou seja, havendo entregas no
 * servidor a ficha não vem e nada entra aqui). Só conta: a cópia acha a prancha pelo código da vigente cruzada;
 * a que não acha prancha no aparelho fica de fora (e é contada em `semPrancha`).
 */
export function copiasDaFicha(
  d: Pick<DadosProjetos, 'documentos' | 'revisoesDe' | 'vigentes' | 'empresas'>,
  cruzadas: readonly CopiaCruzada[],
): { copias: CopiaEmCampo[]; semPrancha: number } {
  const porCodigo = new Map<string, Documento>()
  for (const doc of d.documentos) {
    porCodigo.set(doc.codigo, doc)
    const v = d.vigentes.get(doc.id)
    // o mesmo código que vigentesDoServidor monta (obra.sigla.fase.numero.nome)
    if (v) porCodigo.set(`${doc.codigo.split('.')[0]}.${doc.disciplina_sigla.toUpperCase()}.${String(v.fase ?? 'EX').toUpperCase()}.${doc.numero}.${doc.nome_curto}`, doc)
  }
  const empresaPorNome = new Map(d.empresas.map((e) => [normalizar(e.nome), e]))
  const saida: CopiaEmCampo[] = []
  let semPrancha = 0
  for (const x of cruzadas) {
    const c = x.copia
    if (c.app || x.situacao !== 'em campo') continue
    const documento = x.vigente ? porCodigo.get(x.vigente.codigo) : undefined
    if (!documento) {
      semPrancha++
      continue
    }
    const fase = String(c.fase ?? 'EX').toUpperCase() === 'LO' ? 'LO' : 'EX'
    const revisao =
      (d.revisoesDe.get(documento.id) ?? []).find((r) => Number(r.numero) === c.revisao && (String(r.fase ?? 'EX').toUpperCase() === 'LO' ? 'LO' : 'EX') === fase) ??
      ({ id: `ficha-rev:${c.linha}`, numero: c.revisao, fase } as unknown as Linha)
    const empresa = empresaPorNome.get(normalizar(c.empresa))
    const empresaId = empresa?.id ?? `ficha:${normalizar(c.empresa)}`
    const entrega = {
      id: `ficha:${c.linha}`,
      tipo: 'entrega',
      documento_id: documento.id,
      revisao_id: revisao.id,
      empresa_id: empresaId,
      colaborador: c.colaborador,
      data_evento: c.entrega,
    } as unknown as Linha
    saida.push({
      entrega,
      documento,
      empresaId,
      empresa: empresa?.nome ?? c.empresa,
      colaborador: c.colaborador.trim(),
      revisao,
      vigente: d.vigentes.get(documento.id),
      desatualizada: x.resultado === 'desatualizada',
      daFicha: true,
    })
  }
  return { copias: saida, semPrancha }
}

export interface Grupo {
  /** as partes do nome, juntas: a chave da rota */
  chave: string
  partes: string[]
  /** "Estrutura · LO/Formas · Pilotis" */
  titulo: string
  /** as pranchas do grupo com revisão vigente (as que se entregam), em ordem de código */
  pranchas: Documento[]
  /** cópias em campo das pranchas do grupo */
  emCampo: CopiaEmCampo[]
  /** as cópias em campo com revisão velha (trocar) */
  velhas: CopiaEmCampo[]
  /** pranchas do grupo com alguma cópia velha em campo */
  pranchasATrocar: number
  /** empresas (e pessoas) com cópia velha: "Empreiteira Alfa (João)" */
  comQuem: string[]
}

export const SEP_GRUPO = ' · '

const quem = (c: Pick<CopiaEmCampo, 'empresa' | 'colaborador'>) => (c.colaborador ? `${c.empresa} (${c.colaborador})` : c.empresa)

/**
 * As pranchas em grupos, com as cópias em campo de cada um. Entram as pranchas com revisão vigente e as que,
 * sem vigente, ainda têm cópia em campo (saíram de uso: a cópia tem de voltar).
 */
export function agruparPranchas(
  d: Pick<DadosProjetos, 'documentos' | 'vigentes'>,
  copias: readonly CopiaEmCampo[],
  regra: RegraDeGrupo = grupoPadrao,
): Grupo[] {
  const porDoc = new Map<string, CopiaEmCampo[]>()
  for (const c of copias) porDoc.set(c.documento.id, [...(porDoc.get(c.documento.id) ?? []), c])
  const grupos = new Map<string, Grupo>()
  for (const doc of d.documentos) {
    const vig = d.vigentes.get(doc.id)
    const cs = porDoc.get(doc.id) ?? []
    if (!vig && cs.length === 0) continue
    const partes = regra(doc, vig ? String(vig.fase ?? '') : null)
    const chave = partes.join(SEP_GRUPO)
    let g = grupos.get(chave)
    if (!g) grupos.set(chave, (g = { chave, partes, titulo: chave, pranchas: [], emCampo: [], velhas: [], pranchasATrocar: 0, comQuem: [] }))
    if (vig) g.pranchas.push(doc)
    g.emCampo.push(...cs)
    const velhas = cs.filter((c) => c.desatualizada)
    g.velhas.push(...velhas)
    if (velhas.length) g.pranchasATrocar++
  }
  for (const g of grupos.values()) {
    g.pranchas.sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
    g.comQuem = [...new Set(g.velhas.map(quem))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }
  return [...grupos.values()].sort(ordemDosGrupos)
}

/** Disciplina e pasta em ordem alfabética (LO antes de EX), pavimento na ordem da obra. */
function ordemDosGrupos(a: Grupo, b: Grupo): number {
  for (let i = 0; i < Math.max(a.partes.length, b.partes.length); i++) {
    const x = a.partes[i] ?? ''
    const y = b.partes[i] ?? ''
    if (x === y) continue
    const px = ordemPavimento(x)
    const py = ordemPavimento(y)
    if (px < 1099 || py < 1099) return px - py
    const fx = x.startsWith('LO') ? 0 : x.startsWith('EX') ? 1 : 2
    const fy = y.startsWith('LO') ? 0 : y.startsWith('EX') ? 1 : 2
    if (fx !== fy) return fx - fy
    return x.localeCompare(y, 'pt-BR', { numeric: true })
  }
  return 0
}

/** A aba "Trocar": os grupos com cópia velha em campo, os que têm mais a trocar primeiro. */
export function gruposATrocar(grupos: readonly Grupo[]): Grupo[] {
  return grupos.filter((g) => g.velhas.length > 0).sort((a, b) => b.velhas.length - a.velhas.length || ordemDosGrupos(a, b))
}

export interface PessoaComCopias {
  /** "empresa|pessoa" */
  chave: string
  empresaId: string
  empresa: string
  colaborador: string
  copias: CopiaEmCampo[]
  velhas: number
  /** os grupos que a pessoa tem, com quantas cópias e quantas velhas em cada */
  grupos: { chave: string; titulo: string; copias: CopiaEmCampo[]; velhas: number }[]
}

/** A aba "Quem tem o quê": empresa › pessoa › grupos. Quem tem cópia velha vem primeiro. */
export function quemTemOQue(copias: readonly CopiaEmCampo[], regra: RegraDeGrupo = grupoPadrao): PessoaComCopias[] {
  const pessoas = new Map<string, PessoaComCopias>()
  for (const c of copias) {
    const chave = `${c.empresaId}|${normalizar(c.colaborador)}`
    let p = pessoas.get(chave)
    if (!p) pessoas.set(chave, (p = { chave, empresaId: c.empresaId, empresa: c.empresa, colaborador: c.colaborador, copias: [], velhas: 0, grupos: [] }))
    p.copias.push(c)
    if (c.desatualizada) p.velhas++
    const partes = regra(c.documento, c.vigente ? String(c.vigente.fase ?? '') : c.revisao ? String(c.revisao.fase ?? '') : null)
    const gk = partes.join(SEP_GRUPO)
    let g = p.grupos.find((x) => x.chave === gk)
    if (!g) p.grupos.push((g = { chave: gk, titulo: gk, copias: [], velhas: 0 }))
    g.copias.push(c)
    if (c.desatualizada) g.velhas++
  }
  const lista = [...pessoas.values()]
  for (const p of lista) p.grupos.sort((a, b) => b.velhas - a.velhas || a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))
  return lista.sort((a, b) => b.velhas - a.velhas || a.empresa.localeCompare(b.empresa, 'pt-BR') || a.colaborador.localeCompare(b.colaborador, 'pt-BR'))
}

/** As empresas da aba "Quem tem o quê", na ordem das pessoas (quem tem cópia velha primeiro). */
export function porEmpresa(pessoas: readonly PessoaComCopias[]): { empresaId: string; empresa: string; velhas: number; pessoas: PessoaComCopias[] }[] {
  const m = new Map<string, { empresaId: string; empresa: string; velhas: number; pessoas: PessoaComCopias[] }>()
  for (const p of pessoas) {
    const e = m.get(p.empresaId) ?? { empresaId: p.empresaId, empresa: p.empresa, velhas: 0, pessoas: [] }
    e.pessoas.push(p)
    e.velhas += p.velhas
    m.set(p.empresaId, e)
  }
  return [...m.values()].sort((a, b) => b.velhas - a.velhas || a.empresa.localeCompare(b.empresa, 'pt-BR'))
}

/** Rótulo de quem tem a cópia, para as listas. */
export const rotuloDeQuem = quem
