// FVS no computador, aba "Documentos" (pedaço D de docs/modulos/1_fvs_pc.md; resposta 6 do Nicolas, 29/11/2026):
// guardar a LISTA do que foi emitido (o quê, filtro, até quando, quem, quando) e gerar de novo igual; o PDF não
// é guardado. Só contas, sem banco e sem tela (documentos.test.ts); a tela é a DocumentosFvs.tsx.
//
// - Pastas: obra → pavimento → grupo → ficha (o nível setor espera a resposta do Nicolas).
// - Cada documento é a folha padrão (telas/folha_pdf.ts, rodapé "VIGA · FVS"), montada de um RETRATO: só as
//   marcações feitas até `ate`. Os registros da FVS nunca se apagam, então o mesmo filtro e o mesmo `ate` dão o
//   mesmo documento. A ficha vai pela revisão (ficha_id), não pelo código.
// - Limite conhecido: o retrato usa a hora em que a marcação foi feita no aparelho. Marcação feita antes de `ate`
//   num aparelho que só sincronizou depois entra no "gerar de novo" (ela existia, só não tinha chegado).
import type { FolhaPdf } from '../../telas/folha_pdf'
import { dataHoraBR } from '../../telas/folha_pdf'
import type { DadosFvs } from '../dados'
import { daFichaAberta, maisNovo, ROTULO_SITUACAO, ultimosPorItem, type EventoFvs, type Ficha } from '../situacao'
import { fichasVigentes, montarArvore, type LocalNaArvore, type PavimentoNaArvore } from './arvore'

export type TipoDocumento = 'pavimento' | 'grupo' | 'ficha_local' | 'historico_local'

export const NOME_DO_TIPO: Record<TipoDocumento, string> = {
  pavimento: 'Relatório do pavimento',
  grupo: 'Relatório do grupo',
  ficha_local: 'Ficha do local',
  historico_local: 'Histórico do local',
}

export interface FiltroDocumento {
  /** a revisão da ficha (fichas_modelo.id) */
  ficha_id: string
  pavimento_id: string
  /** nome do grupo (apartamento, área comum, tipo de peça) */
  grupo?: string
  local_id?: string
}

/** Um documento: o que vai na linha de fvs_documentos_emitidos (menos as colunas do núcleo). */
export interface Documento {
  tipo: TipoDocumento
  titulo: string
  filtro: FiltroDocumento
  /** ISO: só entram as marcações feitas até aqui */
  ate: string
}

/** A linha de fvs_documentos_emitidos como chega do aparelho. */
export interface DocumentoEmitido extends Documento {
  id: string
  usuario_id: string
  criado_em_dispositivo: string
}

type DadosDoDoc = Pick<DadosFvs, 'pavimentos' | 'pecaPorId' | 'areaPorId' | 'eventosDe' | 'fichaPorId' | 'fichasCampoDe' | 'concretadas' | 'nomePorUsuario' | 'fichas'>

export interface Ajuda {
  grupoDe?: (id: string) => string | undefined
  nomeDe?: (p: { id: string; nome: string }) => string
  /** quem marcou (nome, "você"...) */
  quem: (e: Pick<EventoFvs, 'usuario_id' | 'verificado_por'>) => string
}

/** Os dados como estavam até `ate`: só os registros feitos até essa hora. */
export function retrato<D extends Pick<DadosFvs, 'eventosDe'>>(dados: D, ate: string): D {
  const t = Date.parse(ate)
  const eventosDe = new Map<string, EventoFvs[]>()
  for (const [id, evs] of dados.eventosDe) {
    const ate_ = evs.filter((e) => Date.parse(e.criado_em_dispositivo) <= t)
    if (ate_.length) eventosDe.set(id, ate_)
  }
  return { ...dados, eventosDe }
}

// ---------------------------------------------------------------------
// Pastas: obra → pavimento → grupo → ficha
// ---------------------------------------------------------------------

export interface PastaFicha {
  chave: string
  ficha: Ficha
  locais: LocalNaArvore[]
}
export interface PastaGrupo {
  chave: string
  nome: string
  fichas: PastaFicha[]
}
export interface PastaPavimento {
  id: string
  nome: string
  grupos: PastaGrupo[]
  /** as fichas que valem em algum local do pavimento (o relatório do pavimento é por ficha) */
  fichas: Ficha[]
}

const natural = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** A árvore de pastas da obra, com as fichas vigentes (a árvore de cada ficha, virada do avesso). */
export function pastasDaObra(dados: DadosDoDoc, ajuda: Pick<Ajuda, 'grupoDe' | 'nomeDe'> = {}): PastaPavimento[] {
  const porPav = new Map<string, { nome: string; grupos: Map<string, PastaGrupo>; fichas: Ficha[] }>()
  const ordem: string[] = []
  for (const ficha of fichasVigentes(dados.fichas)) {
    for (const p of montarArvore(dados, ficha, ajuda.grupoDe, ajuda.nomeDe)) {
      let pav = porPav.get(p.id)
      if (!pav) {
        porPav.set(p.id, (pav = { nome: p.nome, grupos: new Map(), fichas: [] }))
        ordem.push(p.id)
      }
      pav.fichas.push(ficha)
      for (const g of p.grupos) {
        let pg = pav.grupos.get(g.nome)
        if (!pg) pav.grupos.set(g.nome, (pg = { chave: `${p.id}|${g.nome}`, nome: g.nome, fichas: [] }))
        pg.fichas.push({ chave: `${p.id}|${g.nome}|${ficha.codigo}`, ficha, locais: g.locais })
      }
    }
  }
  const pos = new Map(dados.pavimentos.map((p) => [p.id, p.ordem]))
  return ordem
    .sort((a, b) => (pos.get(a) ?? 0) - (pos.get(b) ?? 0))
    .map((id) => {
      const p = porPav.get(id)!
      return { id, nome: p.nome, fichas: p.fichas, grupos: [...p.grupos.values()].sort((a, b) => natural.compare(a.nome, b.nome)) }
    })
}

/** Os emitidos que moram numa pasta (pavimento, grupo ou ficha do grupo). */
export function emitidosDaPasta(
  emitidos: readonly DocumentoEmitido[],
  pasta: { pavimento_id: string; grupo?: string; codigo?: string },
  fichaPorId: (id: string) => Ficha | undefined,
): DocumentoEmitido[] {
  return emitidos.filter((d) => {
    if (d.filtro.pavimento_id !== pasta.pavimento_id) return false
    if (pasta.grupo !== undefined && d.filtro.grupo !== pasta.grupo) return false
    if (pasta.codigo !== undefined && fichaPorId(d.filtro.ficha_id)?.codigo !== pasta.codigo) return false
    return true
  })
}

/** Os emitidos da obra, do mais novo para o mais velho (das linhas do aparelho). */
export function emitidosDasLinhas(linhas: ReadonlyArray<Record<string, unknown>>): DocumentoEmitido[] {
  return linhas
    .filter((l) => !l.apagado)
    .map((l) => ({
      id: String(l.id),
      tipo: l.tipo as TipoDocumento,
      titulo: String(l.titulo),
      filtro: (l.filtro ?? {}) as FiltroDocumento,
      ate: String(l.ate),
      usuario_id: String(l.usuario_id),
      criado_em_dispositivo: String(l.criado_em_dispositivo),
    }))
    .sort((a, b) => (a.criado_em_dispositivo < b.criado_em_dispositivo ? 1 : a.criado_em_dispositivo > b.criado_em_dispositivo ? -1 : 0))
}

// ---------------------------------------------------------------------
// O documento (título e folha)
// ---------------------------------------------------------------------

const quando = (iso: string | null | undefined) => (iso ? dataHoraBR(new Date(iso)) : '')
const rev = (f: Ficha) => `${f.codigo} rev. ${f.revisao}`
const RESULTADO: Record<string, string> = { C: 'C', NC: 'NC', NA: 'NA' }

/** O título do documento, como sai no PDF e na lista. */
export function tituloDoDocumento(
  tipo: TipoDocumento,
  f: FiltroDocumento,
  dados: Pick<DadosFvs, 'pavimentos' | 'fichaPorId' | 'pecaPorId'>,
  nomeDe: (p: { id: string; nome: string }) => string = (p) => p.nome,
): string {
  const ficha = dados.fichaPorId.get(f.ficha_id)
  const pav = dados.pavimentos.find((p) => p.id === f.pavimento_id)?.nome ?? 'Pavimento'
  const peca = f.local_id ? dados.pecaPorId.get(f.local_id) : undefined
  const local = peca ? nomeDe(peca) : 'Local'
  const fr = ficha ? rev(ficha) : 'Ficha'
  switch (tipo) {
    case 'pavimento':
      return `${pav} · ${fr}`
    case 'grupo':
      return `${pav} · ${f.grupo ?? ''} · ${fr}`
    case 'ficha_local':
      return `Ficha ${fr} · ${local} (${pav})`
    case 'historico_local':
      return `Histórico ${ficha?.codigo ?? ''} · ${local} (${pav})`
  }
}

function acharLocal(arv: readonly PavimentoNaArvore[], id: string | undefined): LocalNaArvore | undefined {
  for (const p of arv) for (const g of p.grupos) for (const l of g.locais) if (l.id === id) return l
  return undefined
}

/**
 * A folha do documento (folha padrão do "Exportar PDF"), montada do retrato até `ate`. Mesmo filtro e mesmo
 * `ate` = mesma folha.
 */
export function folhaDoDocumento(dados: DadosDoDoc, doc: Documento, ajuda: Ajuda): FolhaPdf {
  const vigente = dados.fichaPorId.get(doc.filtro.ficha_id)
  if (!vigente) throw new Error('A revisão da ficha deste documento não está neste aparelho.')
  const r = retrato(dados, doc.ate)
  const arv = montarArvore(r, vigente, ajuda.grupoDe, ajuda.nomeDe).filter((p) => p.id === doc.filtro.pavimento_id)
  const sub = `Retrato até ${quando(doc.ate)} · ficha ${rev(vigente)} (cópia de trabalho da obra; a PVS oficial fica na lista mestra)`
  if (doc.tipo === 'pavimento' || doc.tipo === 'grupo') {
    const grupos = arv.flatMap((p) => p.grupos).filter((g) => doc.tipo === 'pavimento' || g.nome === doc.filtro.grupo)
    const locais = grupos.flatMap((g) => g.locais.map((l) => ({ l, g: g.nome })))
    const conta = new Map<string, number>()
    for (const { l } of locais) conta.set(ROTULO_SITUACAO[l.situacao], (conta.get(ROTULO_SITUACAO[l.situacao]) ?? 0) + 1)
    return {
      modulo: 'FVS',
      titulo: doc.titulo,
      sub,
      resumo: [`${locais.length} ${locais.length === 1 ? 'local' : 'locais'}`, ...[...conta].map(([s, n]) => `${n} ${s.toLowerCase()}`)],
      tabelas: [
        {
          titulo: 'Locais',
          colunas: ['Local', 'Grupo', 'Situação', 'Revisão', 'Sem marcação', 'Última marcação', 'Quem', 'Em lote'],
          curtas: [3, 4, 5, 7],
          linhas: locais.map(({ l, g }) => [
            l.nome,
            g,
            ROTULO_SITUACAO[l.situacao],
            l.ficha.revisao,
            l.vazios,
            quando(l.ultima?.criado_em_dispositivo),
            l.ultima ? ajuda.quem(l.ultima) : '',
            l.ultima?.lote_id ? 'sim' : '',
          ]),
          vazio: 'Nenhum local desta ficha aqui.',
          nota: 'Situação com as marcações feitas até a hora do retrato. Revisão: a da ficha em que o local foi conferido.',
        },
      ],
      deitada: true,
    }
  }
  const local = acharLocal(arv, doc.filtro.local_id)
  if (!local) throw new Error('O local deste documento não está neste aparelho.')
  const doApp = daFichaAberta(r.eventosDe.get(local.id) ?? [], null)
  if (doc.tipo === 'ficha_local') {
    const daFicha = doApp.filter((e) => e.ficha_id === local.ficha.id)
    const ult = ultimosPorItem(daFicha)
    return {
      modulo: 'FVS',
      titulo: doc.titulo,
      sub: `Retrato até ${quando(doc.ate)} · ficha ${rev(local.ficha)} · ${ROTULO_SITUACAO[local.situacao]}`,
      resumo: [`${local.ficha.itens.length - local.vazios} de ${local.ficha.itens.length} itens marcados`, ROTULO_SITUACAO[local.situacao]],
      tabelas: [
        {
          titulo: 'Itens',
          colunas: ['Item', 'Etapa', 'O que se confere', 'Resultado', 'Rodada', 'Quando', 'Quem', 'Observação'],
          curtas: [0, 3, 4, 5],
          linhas: local.ficha.itens.map((i) => {
            const e = ult.get(i.n)
            const marcado = e?.resultado ? e : undefined
            return [
              i.n,
              i.etapa,
              i.titulo,
              marcado ? `${RESULTADO[marcado.resultado!] ?? marcado.resultado}${marcado.lote_id ? ' (em lote)' : ''}` : '',
              marcado ? `V${String(marcado.rodada).padStart(2, '0')}` : '',
              quando(marcado?.criado_em_dispositivo),
              marcado ? ajuda.quem(marcado) : '',
              marcado?.observacao ?? '',
            ]
          }),
          nota: 'C conforme · NC não conforme · NA não se aplica · vazio: sem marcação. "(em lote)": marcado na conferência em lote.',
        },
      ],
      deitada: true,
    }
  }
  // histórico: todas as marcações do local nas revisões desta ficha, inclusive as desfeitas e os lotes
  const doCodigo = doApp.filter((e) => dados.fichaPorId.get(e.ficha_id)?.codigo === vigente.codigo).sort((a, b) => (maisNovo(a, b) ? 1 : -1))
  return {
    modulo: 'FVS',
    titulo: doc.titulo,
    sub: `Retrato até ${quando(doc.ate)} · todas as marcações, inclusive as desfeitas`,
    resumo: [`${doCodigo.length} ${doCodigo.length === 1 ? 'registro' : 'registros'}`],
    tabelas: [
      {
        titulo: 'Registros, do mais antigo para o mais novo',
        colunas: ['Quando', 'Revisão', 'Item', 'Resultado', 'Rodada', 'Quem', 'Em lote', 'Observação'],
        curtas: [0, 1, 2, 3, 4, 6],
        linhas: doCodigo.map((e) => [
          quando(e.criado_em_dispositivo),
          dados.fichaPorId.get(e.ficha_id)?.revisao ?? '',
          e.item,
          e.resultado ? (RESULTADO[e.resultado] ?? e.resultado) : 'desmarcado',
          `V${String(e.rodada).padStart(2, '0')}`,
          ajuda.quem(e),
          e.lote_id ? 'sim' : '',
          e.observacao ?? '',
        ]),
        vazio: 'Nenhuma marcação até a hora do retrato.',
      },
    ],
    deitada: true,
  }
}

/** As colunas da linha nova de fvs_documentos_emitidos. */
export function linhaDoEmitido(doc: Documento): Record<string, unknown> {
  return { tipo: doc.tipo, titulo: doc.titulo.trim().slice(0, 200).trim(), filtro: doc.filtro, ate: doc.ate }
}
