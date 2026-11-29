// Leitura e registro dos dados da FVS no aparelho (pelo núcleo: funciona sem internet).

import { caminhoesDasPecas, montarRastreioDasLajes, type AreaDeLajeFvs, type CaminhaoDaPeca, type RastreioDaLaje } from '../concreto/rastreio'
import { idsDasConcretagensDeExemplo } from '../concreto/exemplo'
import { chavesDasPlantas } from '../concreto/plantas_equivalentes'
import { pecasConcretadas } from './concretada'
import { datasDoConcreto, ehDoConcreto, registroDoRastreio } from './rastreio'
import type { Linha } from '../nucleo/banco_local'
import type { PapelNaObra } from '../nucleo/conta'
import { banco, cliente, sincronizador } from '../nucleo/servicos'
import { BUCKET_OBRAS } from '../config'
import { arquivoFaltaNoServidor } from '../nucleo/erros'
import { areasVigentes, type AreaDeLaje, type LinhaDeArea, type Ponto } from './areas'
import { dataHoraCompleta } from './formato'
import { paraLocal, type LocalSistema } from './locais'
import { aoTocar, daFichaAberta, fichaNaPeca, fichasPara, normalizarResultado, ultimosPorItem, type EventoFvs, type Ficha, type FichaCampo, type ItemFicha, type Resultado } from './situacao'
import { baixarPacote, pacoteIgualNoAparelho, comPrazo, escalaGuardada, partesGuardadas, soDetalheGuardado, DownloadParado, lerComProgresso, LIMITE_SEM_DADOS_MS, type ArquivoServidor, type Baixador, type DonoDoPacote, type PacoteGuardado } from './pacote'
import { listarParaLancar, type LinhaDeLancamento } from './lancamento'
import { linhasDaSituacao, type LinhaDaSituacao } from './planilha'
import { listarReprovacoes, type Reprovacao } from './reprovacoes'
import { cadeiaDeRevisoes, type RevisaoAnterior } from './revisoes'
import { NOMES_RECINTO_LIGADO, TABELAS_FVS } from './tabelas'
import { ehNomeProvisorio, linhaDeVoltar, linhaDoNome, nomesVigentes, pecasComNomes, type LinhaDeNomeDeRecinto, type NomeDeRecinto } from './nomes_recinto'
import { lembrarNomesDados } from './comodos'
import { refazerToques } from './toques'
import { regrasVigentes, type RegrasFvs } from './regras'
import { redesenhosVigentes, type LinhaDeRedesenho, type Redesenho } from './redesenhos'
import { agruparTratativas, camposLimpos, comTratativas, paraTratativa, type CamposDaTratativa, type Tratativa } from './tratativas'
import { alvosDaLigacao, alvosEntrePecas, observacaoDaLigacao, observacaoEntrePecas, temLigacaoEntrePecas, type PecaDaArea } from './ligacoes'
import { observacaoDoPrazo, prazoPendente, type PrazoDoItem } from './prazos'

export { TABELAS_FVS }

export interface Pavimento {
  id: string
  nome: string
  ordem: number
}

export interface Planta {
  id: string
  pavimento_id: string
  setor_id: string
  trecho: string
  /** "estrutura" (planta de forma: pilares e vigas) ou "arquitetura" (planta de ambientes) */
  disciplina: string
  prancha: string
  revisao: string
  elementos: number
  manifest: ArquivoServidor | null
  pacote: ArquivoServidor | null
  criado_em_dispositivo: string
}

export interface Peca {
  id: string
  pavimento_id: string
  tipo: string
  nome: string
  secao: string | null
}

export interface DadosFvs {
  pavimentos: Pavimento[]
  /** só as vigentes (que nenhuma revisão nova substituiu), por pavimento, em ordem de trecho */
  plantasDe: Map<string, Planta[]>
  plantaPorId: Map<string, Planta>
  /** planta vigente -> revisões anteriores do trecho (o pacote delas pode ainda estar no aparelho) */
  anterioresDe: Map<string, RevisaoAnterior[]>
  /** planta substituída -> planta vigente do trecho */
  vigenteDe: Map<string, string>
  fichas: Ficha[]
  fichaPorId: Map<string, Ficha>
  /** fichas abertas por peça (mais de uma = ficha duplicada) */
  fichasCampoDe: Map<string, FichaCampo[]>
  /**
   * fichas abertas num local que não é peça da planta (laje, bloco, peça fora da prancha) e que também
   * não está nos locais do sistema baixados (sem conta, o histórico do pacote só traz o nome do local)
   */
  fichasCampoSemPeca: FichaCampo[]
  /** locais do sistema oficial (locais_sistema): os que não são peça abrem na tela "Locais fora da planta" */
  localPorId: Map<string, LocalSistema>
  /** fichas abertas por local do sistema (fvs_fichas_campo.local_id) */
  fichasCampoDoLocal: Map<string, FichaCampo[]>
  /** peças das plantas e áreas de laje desenhadas (tipo L) */
  pecaPorId: Map<string, Peca>
  /** áreas de laje por pavimento (desenhadas no app, cada uma ligada a uma ficha) */
  areasDe: Map<string, AreaDeLaje[]>
  areaPorId: Map<string, AreaDeLaje>
  /** registros por peça, área, barra ou local do sistema */
  eventosDe: Map<string, EventoFvs[]>
  /** fotos (arquivo_id) por registro */
  fotosDe: Map<string, string[]>
  /** arquivos da obra por id (para achar a foto no armazenamento) */
  arquivoPorId: Map<string, ArquivoServidor>
  /** nome de cada pessoa (perfis.nome), guardado no aparelho para funcionar sem internet */
  nomePorUsuario: Map<string, string>
  /** quem está usando o app (para mostrar "você" enquanto o nome não chegou) */
  usuarioId?: string
  /** registros que a pessoa já disse ter lançado no sistema oficial (só neste aparelho) */
  lancados: Set<string>
  /** hora do servidor no registro mais novo que chegou dele: serve para notar relógio atrasado */
  servidorMaisNovo: string | null
  /** regras da obra entre itens das fichas: prazos e ligações (fvs_regras; sem linha, nenhuma) */
  regras: RegrasFvs
  /** pilares e vigas redesenhados à mão, por peça e trecho (chaveDoRedesenho; fvs_redesenhos, 23/11) */
  redesenhos: Map<string, Redesenho>
  /** nomes de recinto dados no app, por recinto (fvs_nomes_recinto, 28/11); vazio com NOMES_RECINTO_LIGADO desligado */
  nomesDeRecinto?: Map<string, NomeDeRecinto>
  /** tratativas de NC por registro NC (evento_nc_id; fvs_tratativas, 25/11). Vale a mais nova da rodada. */
  tratativasDe?: Map<string, Tratativa[]>
  /**
   * pilares, vigas e áreas de laje numa concretagem cadastrada no Concreto (concretada.ts, achado #2, 24/11):
   * verde só com ela. Só leitura do Concreto; sem Concreto na obra, vazio.
   */
  concretadas: ReadonlySet<string>
}

/** Diferença normal entre o relógio do aparelho e o do servidor: abaixo disto, não incomoda ninguém. */
const MARGEM_RELOGIO_MS = 10 * 60 * 1000

/** Aviso da sincronização, de uma linha, para o topo das telas. O registro recusado vem primeiro: esse não vai sozinho.
 *  Sem conta (`local`) não há servidor: nada de "esperando envio" nem de "quando a internet voltar" (obra de demonstração, 13/11). */
export function avisoDaSincronizacao(e: { online: boolean; pendentes: number; comErro: number; local?: boolean }): string {
  if (e.local) return ''
  if (e.comErro > 0) return `${e.comErro} registro(s) recusado(s) pelo servidor. Veja no menu da obra.`
  if (!e.online) return 'Sem internet: as marcações ficam no aparelho e vão quando a internet voltar.'
  return e.pendentes > 0 ? `${e.pendentes} registro(s) esperando envio.` : ''
}

/** O relógio do aparelho está atrasado: chegou do servidor registro feito "no futuro". */
export function relogioAtrasado(agora: number, servidorMaisNovo: string | null | undefined): boolean {
  return !!servidorMaisNovo && Date.parse(servidorMaisNovo) - agora > MARGEM_RELOGIO_MS
}

/**
 * "Vale o último registro": se o último registro de um item tem hora depois da hora deste aparelho
 * (relógio diferente entre aparelhos), a marcação nova é gravada com a hora real, mas o registro "do
 * futuro" continua valendo. A tela avisa, com quem marcou e quando (pedido 6 ao núcleo, docs/modulos/1_fvs.md).
 * Gravar com a hora ajustada mudaria o contrato do núcleo (docs/02): decisão do Nicolas, ainda aberta.
 */
export function horaNaFrente(atual: Pick<EventoFvs, 'criado_em_dispositivo'> | undefined, agora = Date.now()): boolean {
  return !!atual && Date.parse(atual.criado_em_dispositivo) > agora
}

/** Texto do aviso de um item cujo registro valendo tem hora depois da deste aparelho. */
export function avisoHoraNaFrente(quem: string, iso: string): string {
  return `Está valendo a marcação de ${quem}, de ${dataHoraCompleta(iso)}, depois da hora deste aparelho. A sua foi gravada, mas não aparece aqui até a data e a hora dos aparelhos serem acertadas.`
}

/** Como acertar o relógio do Android: o caminho que a pessoa segue no aparelho. */
export const COMO_ACERTAR_HORA =
  'No Android: Configurações > Sistema > Data e hora. Ligue "Data e hora automáticas" e "Fuso horário automático" (ou escolha Brasília, GMT-3). Faça o mesmo no aparelho de quem marcou com hora errada.'

/**
 * Registro mais à frente da hora deste aparelho, além da margem normal (10 min): ou este relógio está
 * atrasado, ou o do aparelho de quem marcou estava adiantado. Devolve o mais à frente, ou nada.
 */
export function registroNaFrente(d: Pick<DadosFvs, 'eventosDe'>, agora = Date.now()): EventoFvs | null {
  let mais: EventoFvs | null = null
  for (const evs of d.eventosDe.values()) {
    for (const e of evs) if (!mais || e.criado_em_dispositivo > mais.criado_em_dispositivo) mais = e
  }
  return mais && Date.parse(mais.criado_em_dispositivo) - agora > MARGEM_RELOGIO_MS ? mais : null
}

/** O relógio deste aparelho está antes da data em que o pacote da obra foi gerado (com a margem normal). */
export function relogioAntesDoPacote(agora: number, geradoEm: string | null | undefined): boolean {
  return !!geradoEm && Date.parse(geradoEm) - agora > MARGEM_RELOGIO_MS
}

const chaveLancados = (obraId: string) => `fvs_lancados:${obraId}`

const CHAVE_NOMES = 'fvs_nomes'

/** Quem marcou, pelo nome: o do sistema oficial, o do perfil ou, sem isso, "você" e "outra pessoa". */
export function quemMarcou(e: Pick<EventoFvs, 'verificado_por' | 'usuario_id'>, d: Pick<DadosFvs, 'nomePorUsuario'>, usuarioId: string): string {
  return e.verificado_por || d.nomePorUsuario.get(e.usuario_id) || (e.usuario_id === usuarioId ? 'você' : 'outra pessoa')
}

/** Reprovações da obra inteira (a mesma lista no início e na tela da lista). */
export function reprovacoesDaObra(d: DadosFvs): Reprovacao[] {
  return listarReprovacoes({
    pecas: d.pecaPorId.values(),
    eventosDe: d.eventosDe,
    fichaPorId: d.fichaPorId,
    fichasCampoDe: d.fichasCampoDe,
    fotosDe: d.fotosDe,
    tratativasDe: d.tratativasDe,
    quem: (e) => quemMarcou(e, d, d.usuarioId ?? ''),
  })
}

/** Guarda neste aparelho que estes registros já foram lançados no sistema oficial. */
export async function marcarLancados(obraId: string, ids: readonly string[]) {
  const antes = (await banco.lerMeta<string[]>(chaveLancados(obraId))) ?? []
  await banco.gravarMeta(chaveLancados(obraId), [...new Set([...antes, ...ids])])
}

/** O que foi marcado no app e falta lançar no sistema oficial. Sem lancados: tudo o que foi marcado no app. */
export function paraLancarDaObra(d: DadosFvs, lancados?: ReadonlySet<string> | null): LinhaDeLancamento[] {
  // o item calculado pelo Concreto não foi marcado por ninguém: não entra na lista do que lançar
  const eventosDe = new Map([...d.eventosDe].map(([k, l]) => [k, l.some(ehDoConcreto) ? l.filter((e) => !ehDoConcreto(e)) : l]))
  return listarParaLancar(
    {
      pecas: d.pecaPorId.values(),
      pavimentos: d.pavimentos,
      eventosDe,
      fichaPorId: d.fichaPorId,
      fichasCampoDe: d.fichasCampoDe,
      quem: (e) => quemMarcou(e, d, d.usuarioId ?? ''),
    },
    lancados,
  )
}

/** Situação de todas as peças da obra, uma linha por peça e ficha, para a planilha do escritório. */
export function situacaoDaObra(d: DadosFvs): LinhaDaSituacao[] {
  return linhasDaSituacao({
    concretadas: d.concretadas,
    // arranque do pilar de cima (só detalhe) fica de fora, como na aba Pilares e no início
    pecas: [...d.pecaPorId.values()].filter((p) => !soDetalheGuardado(p.id)),
    pavimentos: d.pavimentos,
    fichas: d.fichas,
    fichaPorId: d.fichaPorId,
    fichasCampoDe: d.fichasCampoDe,
    eventosDe: d.eventosDe,
    quem: (e) => quemMarcou(e, d, d.usuarioId ?? ''),
    areaDe: (id) => d.areaPorId?.get(id),
    escalaDe: (plantaId) => escalaDaArea(d, plantaId),
    partesDe: partesDoPilar,
  })
}

/**
 * Escala da planta em que a área foi desenhada, pelo manifest guardado no aparelho. Se aquela revisão
 * já saiu do aparelho, vale a da revisão vigente do mesmo trecho (a área fica no mesmo lugar).
 */
export function escalaDaArea(d: Pick<DadosFvs, 'vigenteDe'>, plantaId: string | null): number | undefined {
  return escalaGuardada(plantaId) ?? escalaGuardada(plantaId ? d.vigenteDe.get(plantaId) : null)
}

/** Consolo e capitel de um pilar pelo pacote guardado no aparelho (para os resumos fora da planta). */
export const partesDoPilar = (id: string): readonly string[] => partesGuardadas(id)

/** A ficha padrão de um local: a área de laje tem a sua, escolhida ao desenhar; a peça, a do tipo. */
export function fichaDoLocalNaObra(d: Pick<DadosFvs, 'areaPorId' | 'fichaPorId' | 'fichas'>, p: Pick<Peca, 'id' | 'tipo'>): Ficha | undefined {
  const area = d.areaPorId.get(p.id)
  if (area) return d.fichaPorId.get(area.ficha_id)
  return fichasPara(p.tipo, d.fichas)[0]
}

/**
 * Busca os nomes de quem divide obra com a pessoa e guarda no aparelho. Devolve true se mudou algo.
 * Sem internet ou sem permissão, fica com o que já tinha: nome é detalhe, não pode atrapalhar o campo.
 */
export async function atualizarNomes(): Promise<boolean> {
  try {
    const { data, error } = await cliente.from('perfis').select('id, nome')
    if (error || !data) return false
    const novos: Record<string, string> = {}
    for (const l of data as Array<{ id: string; nome: string | null }>) if (l.nome) novos[l.id] = l.nome
    const antes = (await banco.lerMeta<Record<string, string>>(CHAVE_NOMES)) ?? {}
    if (JSON.stringify(antes) === JSON.stringify(novos)) return false
    await banco.gravarMeta(CHAVE_NOMES, novos)
    return true
  } catch (e) {
    // sem internet ou sem permissão: fica com os nomes que já tinha (o erro fica no console)
    console.warn('FVS: nomes de quem marcou não atualizados', e)
    return false
  }
}

const ordemNatural = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** Planta de ambientes (fichas por ambiente: alvenaria, reboco...) e não de forma (pilares e vigas). */
export const ehDeAmbientes = (p: Pick<Planta, 'disciplina'>) => p.disciplina === 'arquitetura'

/** Planta de armadura de laje: uma por direção (longitudinal inferior...), com a prancha de armação no fundo e
 *  só as barras daquela direção, nas coordenadas da forma do pavimento (pipeline/fvs/armadura_laje.py). */
export const ehDeArmadura = (p: Pick<Planta, 'disciplina'>) => p.disciplina === 'armadura'

/** Planta de modulação do pavimento (20/11/2026): cada parede de alvenaria é um local "M", conferido pela ficha
 *  de alvenaria; o fundo é a prancha de 1ª fiada ou a de arquitetura (pipeline/fvs/vedacao.py). */
export const ehDeVedacao = (p: Pick<Planta, 'disciplina'>) => p.disciplina === 'vedacao'

/** Planta de blocos de fundação (23/11/2026): cada bloco da locação é um local "K" ("BL-P65"), conferido pela ficha
 *  de blocos; o fundo são as pranchas de locação (pipeline/fvs/blocos.py). */
export const ehDeFundacao = (p: Pick<Planta, 'disciplina'>) => p.disciplina === 'fundacao'

/** Planta de furos de laje de uma camada (21/11/2026): esgoto, água ou elétrica, com o fundo da forma e
 *  nas coordenadas dela (pipeline/fvs/furos.py). As áreas de laje da forma valem aqui. */
export const ehDeFuracao = (p: Pick<Planta, 'disciplina'>) => p.disciplina === 'furacao'

function agrupar<T>(itens: readonly T[], chave: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const i of itens) {
    const k = chave(i)
    const l = m.get(k)
    if (l) l.push(i)
    else m.set(k, [i])
  }
  return m
}

/**
 * Hora no formato único do app (UTC, milissegundos). "Vale o último registro" compara como texto, e o
 * servidor devolve a hora no fuso do banco ("-03:00"): sem isto, um registro antigo poderia ganhar.
 */
export function horaNormal(iso: string): string {
  if (iso.length === 24 && iso.endsWith('Z')) return iso
  const t = Date.parse(iso)
  return Number.isNaN(t) ? iso : new Date(t).toISOString()
}

/**
 * O local de um registro: a peça (elemento_id), a área de laje (area_id) ou a barra de laje (barra_id,
 * desde 20/11/2026; antes a barra ia em elemento_id, e esses registros continuam valendo).
 */
export const localDoRegistro = (l: Readonly<Record<string, unknown>>): string => String(l.elemento_id ?? l.area_id ?? l.barra_id ?? l.local_id)

function paraEvento(l: Linha): EventoFvs {
  return {
    id: l.id,
    // para a tela, a área de laje, a barra e o local do sistema são locais como a peça: os registros
    // deles ficam na mesma lista
    elemento_id: localDoRegistro(l),
    ficha_id: String(l.ficha_id),
    item: Number(l.item),
    resultado: normalizarResultado(l.resultado),
    rodada: Number(l.rodada ?? 1),
    observacao: (l.observacao as string | null) ?? null,
    lote_id: (l.lote_id as string | null) ?? null,
    planta_id: (l.planta_id as string | null) ?? null,
    usuario_id: l.usuario_id,
    criado_em_dispositivo: horaNormal(l.criado_em_dispositivo),
    ficha_campo_id: (l.ficha_campo_id as string | null) ?? null,
    verificado_por: (l.verificado_por as string | null) ?? null,
    origem_id: (l.origem_id as string | null) ?? null,
  }
}

/**
 * Dados com registros novos, sem reler o aparelho. Com milhares de registros (o histórico da obra),
 * reler tudo a cada toque passa do limite de resposta do campo (0,1 s).
 */
export function comRegistros(d: DadosFvs, linhas: readonly Linha[]): DadosFvs {
  const eventosDe = new Map(d.eventosDe)
  // a tratativa de NC (fvs_tratativas) aponta para o registro NC e não é marcação: vai para a lista dela
  const tratativas = linhas.filter((l) => l.evento_nc_id)
  for (const l of linhas) {
    if (l.evento_nc_id) continue
    const e = paraEvento(l)
    const atuais = eventosDe.get(e.elemento_id) ?? []
    // o registro pode já ter vindo na leitura do aparelho
    if (!atuais.some((x) => x.id === e.id)) eventosDe.set(e.elemento_id, [...atuais, e])
  }
  return { ...d, eventosDe, ...(tratativas.length ? { tratativasDe: comTratativas(d.tratativasDe, tratativas.map(paraTratativa)) } : {}) }
}

function paraFichaCampo(l: Linha): FichaCampo {
  return {
    id: l.id,
    elemento_id: (l.elemento_id as string | null) ?? null,
    local_id: (l.local_id as string | null) ?? null,
    ficha_id: (l.ficha_id as string | null) ?? null,
    codigo: String(l.codigo),
    local: String(l.local_construpoint ?? ''),
    ficha_codigo: (l.ficha_codigo as string | null) ?? null,
    ficha_titulo: (l.ficha_titulo as string | null) ?? null,
    status: String(l.status ?? ''),
    inspetor: (l.inspetor as string | null) ?? null,
    atualizada_em: (l.atualizada_em as string | null) ?? null,
    qtd_a: Number(l.qtd_a ?? 0),
    qtd_r: Number(l.qtd_r ?? 0),
    qtd_na: Number(l.qtd_na ?? 0),
  }
}

/** Tipos de elemento que a FVS confere (P pilar, V viga, L laje, A ambiente, F furo, E esquadria, M parede). */
export const TIPOS_DA_FVS: ReadonlySet<string> = new Set(['P', 'V', 'L', 'A', 'F', 'E', 'M', 'K', 'S'])

/**
 * Caminhões de cada área de laje da FVS (verde só concretada, achado #2, 24/11). Como o Concreto faz
 * (concreto/dados.ts): a área do caminhão guarda a planta em que foi desenhada, e a da FVS o trecho; as duas
 * casam pelo trecho e pelas revisões da mesma prancha (chavesDasPlantas). Só leitura.
 */
async function rastreioDasLajes(obraId: string, areas: readonly AreaDeLajeFvs[], plantas: readonly Linha[]): Promise<Map<string, RastreioDaLaje>> {
  if (!areas.length) return new Map()
  const [concretagens, caminhoes, caminhao_areas, exemplos] = await Promise.all([
    sincronizador.linhas('concretagens', obraId),
    sincronizador.linhas('caminhoes', obraId),
    sincronizador.linhas('caminhao_areas', obraId),
    idsDasConcretagensDeExemplo(obraId),
  ])
  if (!caminhao_areas.length) return new Map()
  return montarRastreioDasLajes({ concretagens, caminhoes, caminhao_areas, exemplos, chavePlanta: chavesDasPlantas(plantas) }, areas)
}

/** Lê tudo da FVS da obra (o que já foi baixado + o que foi registrado aqui). */
export async function carregar(obraId: string): Promise<DadosFvs> {
  // tudo de uma vez, inclusive os caminhões do Concreto (antes vinham depois, somando o tempo ao abrir)
  const [pav, set, elem, arqs, fic, pla, evs, fot, fcs, ars, nomes, lancados, regras, locs, caminhoes, reds, trats, nomesRec] = await Promise.all([
    sincronizador.linhas('pavimentos', obraId),
    sincronizador.linhas('setores', obraId),
    sincronizador.linhas('elementos', obraId),
    sincronizador.linhas('arquivos', obraId),
    sincronizador.linhas('fichas_modelo', obraId),
    sincronizador.linhas('plantas', obraId),
    sincronizador.linhas('fvs_eventos', obraId),
    sincronizador.linhas('fvs_fotos', obraId),
    sincronizador.linhas('fvs_fichas_campo', obraId),
    sincronizador.linhas('fvs_areas', obraId),
    banco.lerMeta<Record<string, string>>(CHAVE_NOMES),
    banco.lerMeta<string[]>(chaveLancados(obraId)),
    sincronizador.linhas('fvs_regras', obraId),
    sincronizador.linhas('locais_sistema', obraId),
    // caminhões do Concreto por peça (sem Concreto na obra, nenhum): o item do rastreio fica C, só calculado
    caminhoesDasPecas(obraId).catch(() => new Map<string, CaminhaoDaPeca[]>()),
    sincronizador.linhas('fvs_redesenhos', obraId),
    sincronizador.linhas('fvs_tratativas', obraId),
    // nome de recinto dado no app (28/11): desligado, nem se lê (a tabela não está na sincronização)
    NOMES_RECINTO_LIGADO ? sincronizador.linhas('fvs_nomes_recinto', obraId) : Promise.resolve([]),
  ])
  const nomesDeRecinto = nomesVigentes(nomesRec as unknown as LinhaDeNomeDeRecinto[])
  // as listas (busca, planilha, reprovações) mostram o nome dado pelo cômodo do recinto (comodos.ts)
  // (pacote antigo, com "Recinto sem nome N" no nome: o nome dado entra no lugar do nome, em pecasComNomes)
  const provisorios = new Set(elem.filter((e) => e.tipo === 'A' && ehNomeProvisorio(String(e.nome))).map((e) => e.id))
  lembrarNomesDados(new Map([...nomesDeRecinto].filter(([id]) => !provisorios.has(id)).map(([id, n]) => [id, n.nome])))
  const setor = new Map(set.map((s) => [s.id, { nome: String(s.nome_projeto), disciplina: String(s.disciplina ?? 'estrutura') }]))
  const arquivo = new Map(arqs.map((a) => [a.id, { id: a.id, caminho: String(a.caminho), hash: String(a.hash), tamanho: Number(a.tamanho) }]))
  const substituidas = new Set(pla.map((p) => p.substitui_id as string | null).filter(Boolean) as string[])
  const plantas: Planta[] = pla
    .filter((p) => !substituidas.has(p.id))
    .map((p) => ({
      id: p.id,
      pavimento_id: String(p.pavimento_id),
      setor_id: String(p.setor_id),
      trecho: setor.get(String(p.setor_id))?.nome ?? 'Trecho',
      disciplina: setor.get(String(p.setor_id))?.disciplina ?? 'estrutura',
      prancha: String(p.prancha),
      revisao: String(p.revisao),
      elementos: Number(p.elementos ?? 0),
      manifest: arquivo.get(String(p.manifest_id)) ?? null,
      pacote: arquivo.get(String(p.pacote_id)) ?? null,
      criado_em_dispositivo: p.criado_em_dispositivo,
    }))
  const plantasDe = new Map<string, Planta[]>()
  for (const [k, l] of agrupar(plantas, (p) => p.pavimento_id)) {
    // duas plantas vigentes no mesmo trecho (publicadas em paralelo): fica a mais nova
    const porSetor = new Map<string, Planta>()
    for (const p of l) {
      const a = porSetor.get(p.setor_id)
      if (!a || Date.parse(p.criado_em_dispositivo) > Date.parse(a.criado_em_dispositivo)) porSetor.set(p.setor_id, p)
    }
    // estrutura primeiro (é a ordem da obra), depois a armadura de laje, depois as plantas de ambientes
    const ordem = (p: Planta) => (ehDeAmbientes(p) ? 2 : ehDeArmadura(p) || ehDeFuracao(p) ? 1 : 0)
    plantasDe.set(k, [...porSetor.values()].sort((a, b) => ordem(a) - ordem(b) || ordemNatural.compare(a.trecho, b.trecho)))
  }
  const fichas: Ficha[] = fic.map((f) => ({
    id: f.id,
    codigo: String(f.codigo),
    titulo: String(f.titulo),
    revisao: String(f.revisao ?? '0'),
    aplica_a: (f.aplica_a as string[]) ?? [],
    itens: ((f.itens as ItemFicha[]) ?? []).map((i) => ({ ...i, n: Number(i.n), etapa: i.etapa ?? '' })),
  }))
  // peça de exemplo (a laje que os exemplos do Concreto criam, `exemplo: true`) não é peça da FVS:
  // não conta nos totais nem aparece no mapa (obra de demonstração, 13/11)
  // Só os tipos que a FVS confere: estaca (S) do Concreto (fundações, 22/11) e qualquer tipo novo ficam de
  // fora, sem erro (não contam, não aparecem na navegação, no PDF nem na planilha). O bloco (K) é peça da FVS
  // desde 23/11 (planta de blocos), mas só no pavimento que tem planta de fundação: o bloco que o Concreto
  // cadastra sem desenho, num pavimento sem essa planta, continua de fora. A estaca (S) segue a mesma regra
  // desde 24/11 (planta de estacas: as estacas da locação dentro dos blocos)
  const comBlocos = new Set(plantas.filter(ehDeFundacao).map((p) => p.pavimento_id))
  const daFvs = (e: Linha) => TIPOS_DA_FVS.has(String(e.tipo)) && ((e.tipo !== 'K' && e.tipo !== 'S') || comBlocos.has(String(e.pavimento_id)))
  // recinto de pacote antigo ("Recinto sem nome N") com nome dado no app: o nome entra no lugar (pecasComNomes)
  const pecas: Peca[] = pecasComNomes(elem.filter((e) => e.exemplo !== true && daFvs(e)).map((e) => ({
    id: e.id,
    pavimento_id: String(e.pavimento_id),
    tipo: String(e.tipo),
    nome: String(e.nome),
    secao: (e.secao as string | null) ?? null,
  })), nomesDeRecinto)
  const areas = areasVigentes(ars as unknown as LinhaDeArea[])
  // laje: quanto da área da FVS as áreas dos caminhões cobrem (sem Concreto na obra, nada)
  const lajes = await rastreioDasLajes(obraId, areas, pla).catch(() => new Map<string, RastreioDaLaje>())
  for (const a of areas) pecas.push({ id: a.id, pavimento_id: a.pavimento_id, tipo: 'L', nome: a.nome, secao: null })
  const fichasCampo = fcs.map(paraFichaCampo)
  const localPorId = new Map(locs.map((l) => [l.id, paraLocal(l)]))
  // ficha num local do sistema que é peça da planta: aparece na peça (o importador já põe elemento_id)
  const localDaFicha = (f: FichaCampo) => (!f.elemento_id && f.local_id && localPorId.has(f.local_id) ? f.local_id : null)
  const fotosDe = new Map<string, string[]>()
  for (const f of fot) {
    const k = String(f.evento_id)
    fotosDe.set(k, [...(fotosDe.get(k) ?? []), String(f.arquivo_id)])
  }
  const { anterioresDe, vigenteDe } = cadeiaDeRevisoes(pla)
  let servidorMaisNovo: string | null = null
  for (const l of [...pla, ...evs]) {
    const s = l.criado_em_servidor as string | undefined
    if (s && (!servidorMaisNovo || s > servidorMaisNovo)) servidorMaisNovo = s
  }
  const fichaPorId = new Map(fichas.map((f) => [f.id, f]))
  const areaPorId = new Map(areas.map((a) => [a.id, a]))
  const eventosDe = agrupar(evs.map(paraEvento), (e) => e.elemento_id)
  for (const p of pecas) {
    const lista = caminhoes.get(p.id)
    if (!lista) continue
    const ficha = fichaDoLocalNaObra({ areaPorId, fichaPorId, fichas }, p)
    const calculado = registroDoRastreio(p.id, ficha, lista, eventosDe.get(p.id) ?? [])
    if (calculado) eventosDe.set(p.id, [...(eventosDe.get(p.id) ?? []), calculado])
  }
  return {
    pavimentos: pav.map((p) => ({ id: p.id, nome: String(p.nome), ordem: Number(p.ordem) })).sort((a, b) => a.ordem - b.ordem),
    plantasDe,
    plantaPorId: new Map(plantas.map((p) => [p.id, p])),
    anterioresDe,
    vigenteDe,
    fichas,
    fichaPorId,
    fichasCampoDe: agrupar(fichasCampo.filter((f) => f.elemento_id), (f) => String(f.elemento_id)),
    fichasCampoSemPeca: fichasCampo.filter((f) => !f.elemento_id && !localDaFicha(f)).sort((a, b) => ordemNatural.compare(a.local, b.local)),
    localPorId,
    fichasCampoDoLocal: agrupar(fichasCampo.filter(localDaFicha), (f) => localDaFicha(f)!),
    pecaPorId: new Map(pecas.map((p) => [p.id, p])),
    concretadas: pecasConcretadas(caminhoes, lajes),
    areasDe: agrupar(areas, (a) => a.pavimento_id),
    areaPorId,
    eventosDe,
    fotosDe,
    arquivoPorId: arquivo,
    nomePorUsuario: new Map(Object.entries(nomes ?? {})),
    lancados: new Set(lancados ?? []),
    servidorMaisNovo,
    regras: regrasVigentes(regras),
    redesenhos: redesenhosVigentes(reds as unknown as LinhaDeRedesenho[]),
    nomesDeRecinto,
    tratativasDe: agruparTratativas(trats),
  }
}

export function podeRegistrar(papel: PapelNaObra): boolean {
  return papel !== 'leitura'
}

// ---------------------------------------------------------------------
// Registro (sempre inclusão)
// ---------------------------------------------------------------------

export interface Contexto {
  obraId: string
  usuarioId: string
  plantaId: string | null
  /** ficha aberta em que a pessoa está marcando (peça com ficha do sistema oficial) */
  fichaCampoId?: string | null
  /** ids das áreas de laje: o registro delas vai em area_id, e não em elemento_id */
  areas?: { has(id: string): boolean }
  /**
   * ids das barras de laje do pacote da planta: o registro delas vai em barra_id (a barra não está em
   * elementos; migração 20261120140000_fvs_eventos_barra.sql), sempre com planta_id
   */
  barras?: { has(id: string): boolean }
  /**
   * ids dos locais do sistema oficial que não são peça (locais_sistema): o registro vai em local_id
   * (migração 20261121130000_sistema_oficial_leitura.sql), sem planta
   */
  locais?: { has(id: string): boolean }
}

/**
 * Texto para a tela quando uma marcação não foi gravada. Erro do banco do navegador vem em inglês e
 * não ajuda; a pessoa precisa saber que aquele toque não valeu.
 */
export function textoDoErroDeGravacao(e: unknown): string {
  const erro = e as { name?: string; message?: string; inner?: { name?: string } } | null
  if (erro?.name === 'QuotaExceededError' || erro?.inner?.name === 'QuotaExceededError') {
    return 'O aparelho está sem espaço: esta marcação não foi gravada. Libere espaço e marque de novo.'
  }
  // só erro nosso (Error comum) tem texto para mostrar
  if (erro?.name === 'Error' && erro.message) return erro.message
  return 'Esta marcação não foi gravada no aparelho. Tente de novo.'
}

/** Só leva a coluna quando há ficha aberta. */
const daFichaAbertaDe = (c: Contexto) => (c.fichaCampoId ? { ficha_campo_id: c.fichaCampoId } : {})

/** A coluna que diz onde foi marcado: a peça, a área de laje, a barra de laje ou o local do sistema. */
const doLocal = (c: Contexto, id: string) =>
  c.areas?.has(id) ? { area_id: id } : c.barras?.has(id) ? { barra_id: id } : c.locais?.has(id) ? { local_id: id } : { elemento_id: id }

/**
 * Toque num botão C / NC / NA de um item. Devolve o registro gravado. `observacao`: o NC do modo "Por
 * item" já vai com o que está errado (escrito antes de Confirmar).
 */
export async function tocarItem(c: Contexto, pecaId: string, ficha: Ficha, item: number, resultado: Resultado, eventos: readonly EventoFvs[], id?: string, observacao?: string | null) {
  return sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, camposDoToque(c, pecaId, ficha, item, resultado, eventos, id, observacao))
}

/** As colunas do registro de um toque no item (o de `tocarItem`). */
function camposDoToque(c: Contexto, pecaId: string, ficha: Ficha, item: number, resultado: Resultado, eventos: readonly EventoFvs[], id?: string, observacao?: string | null) {
  const atual = ultimosPorItem(eventos.filter((e) => e.ficha_id === ficha.id)).get(item)
  const novo = aoTocar(atual, resultado)
  return {
    // o id anotado no diário de toques (toques.ts): refeito depois de recarregar, não duplica
    ...(id ? { id } : {}),
    ...doLocal(c, pecaId),
    ficha_id: ficha.id,
    item,
    resultado: novo.resultado,
    rodada: novo.rodada,
    // a observação de um R continua no R seguinte da mesma rodada; reinspeção começa limpa. No C, só a
    // que a tela manda (o "Marcado antes do prazo" das regras da obra)
    observacao: ((novo.resultado === 'NC' || novo.resultado === 'C') && observacao?.trim()) || null,
    planta_id: c.plantaId,
    ...daFichaAbertaDe(c),
  }
}

/** Tira o NC de um item marcado por engano (mesma rodada, sem resultado). */
export async function desmarcarR(c: Contexto, pecaId: string, ficha: Ficha, item: number, eventos: readonly EventoFvs[], id?: string) {
  const atual = ultimosPorItem(eventos.filter((e) => e.ficha_id === ficha.id)).get(item)
  return sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
    ...(id ? { id } : {}),
    ...doLocal(c, pecaId),
    ficha_id: ficha.id,
    item,
    resultado: null,
    rodada: atual?.rodada ?? 1,
    observacao: null,
    planta_id: c.plantaId,
    ...daFichaAbertaDe(c),
  })
}

/**
 * Desfazer de um toque só (o furo): volta o item ao que estava antes, se o registro mais novo ainda
 * é o que o toque gravou. Devolve o registro novo, ou undefined se o item já mudou depois.
 */
export async function voltarItem(c: Contexto, gravado: Linha, anterior: EventoFvs | undefined, eventos: readonly EventoFvs[]): Promise<Linha | undefined> {
  const doItem = daFichaAberta(eventos, (gravado.ficha_campo_id as string | null) ?? null).filter((e) => e.ficha_id === gravado.ficha_id)
  if (ultimosPorItem(doItem).get(Number(gravado.item))?.id !== gravado.id) return undefined
  return sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
    ...doLocal(c, localDoRegistro(gravado)),
    ficha_id: gravado.ficha_id,
    item: gravado.item,
    resultado: anterior?.resultado ?? null,
    rodada: anterior?.rodada ?? Number(gravado.rodada ?? 1),
    observacao: anterior?.observacao ?? null,
    planta_id: c.plantaId,
    ...daFichaAbertaDe(c),
  })
}

/**
 * Item de furação da viga, marcado pelos furos dela: grava o resultado que os furos dão (C, NC ou
 * pendente). Sair do NC para outro resultado é a reinspeção (rodada seguinte); a observação do NC diz
 * qual furo está errado.
 */
export async function marcarPelosFuros(c: Contexto, vigaId: string, ficha: Ficha, item: number, resultado: Resultado | null, observacao: string | null, eventos: readonly EventoFvs[]) {
  return sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, camposPelosFuros(c, vigaId, ficha, item, resultado, observacao, eventos))
}

/** As colunas do registro de `marcarPelosFuros`. */
function camposPelosFuros(c: Contexto, vigaId: string, ficha: Ficha, item: number, resultado: Resultado | null, observacao: string | null, eventos: readonly EventoFvs[]) {
  const atual = ultimosPorItem(eventos.filter((e) => e.ficha_id === ficha.id)).get(item)
  const rodada = atual?.resultado === 'NC' && resultado && resultado !== 'NC' ? atual.rodada + 1 : (atual?.rodada ?? 1)
  return {
    ...doLocal(c, vigaId),
    ficha_id: ficha.id,
    item,
    resultado,
    rodada,
    observacao,
    planta_id: c.plantaId,
    ...daFichaAbertaDe(c),
  }
}

/**
 * "Confirmar OK em todos" do "+ Área" (24/11/2026): o C de muitos pontos (como `marcarPelosFuros`) ou furos
 * (como `tocarItem`) numa transação só no aparelho. Os registros são os mesmos de um por um, na mesma ordem.
 */
export function marcarVariosC(
  c: Contexto,
  como: 'pontos' | 'furos',
  lista: readonly { id: string; ficha: Ficha; item: number; eventos: readonly EventoFvs[] }[],
): Promise<Linha[]> {
  const campos = lista.map((x) => (como === 'pontos' ? camposPelosFuros(c, x.id, x.ficha, x.item, 'C', null, x.eventos) : camposDoToque(c, x.id, x.ficha, x.item, 'C', x.eventos)))
  return sincronizador.registrarVarios('fvs_eventos', c.obraId, c.usuarioId, campos)
}

/**
 * Ligação entre fichas (regras da obra): depois do C em `item`, marca C nos itens ligados da mesma peça
 * que ainda estão vazios, com a origem na observação. Todos com o mesmo lote_id: o "Desfazer" do toque
 * os desfaz juntos (desfazerLote). Devolve os registros gravados (vazio sem ligação).
 */
export async function marcarPelasLigacoes(
  c: Contexto,
  regras: RegrasFvs,
  pecaId: string,
  ficha: Ficha,
  item: number,
  fichasDaPeca: readonly Ficha[],
  eventos: readonly EventoFvs[],
): Promise<Linha[]> {
  const alvos = alvosDaLigacao(regras, { ficha, item }, fichasDaPeca, eventos)
  if (!alvos.length) return []
  const lote = crypto.randomUUID()
  const gravados: Linha[] = []
  for (const a of alvos) {
    const atual = ultimosPorItem(eventos.filter((e) => e.ficha_id === a.ficha.id)).get(a.item)
    gravados.push(
      await sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
        ...doLocal(c, pecaId),
        ficha_id: a.ficha.id,
        item: a.item,
        resultado: 'C',
        rodada: atual?.rodada ?? 1,
        observacao: observacaoDaLigacao(a),
        planta_id: c.plantaId,
        lote_id: lote,
        ...daFichaAbertaDe(c),
      }),
    )
  }
  return gravados
}

/**
 * Ligações depois de vários C na mesma peça (Etapa C, pincel, "Por item"): um item depois do outro, cada
 * um vendo o que os anteriores marcaram. Devolve tudo o que as ligações gravaram.
 */
export async function ligarDepoisDe(
  c: Contexto,
  regras: RegrasFvs,
  pecaId: string,
  ficha: Ficha,
  itens: readonly number[],
  eventos: readonly EventoFvs[],
): Promise<Linha[]> {
  if (!regras.ligacoes.length || !itens.length) return []
  let evs = [...eventos]
  const todos: Linha[] = []
  for (const item of itens) {
    const g = await marcarPelasLigacoes(c, regras, pecaId, ficha, item, [ficha], evs)
    todos.push(...g)
    evs = [...evs, ...g.map(paraEvento)]
  }
  return todos
}

/** Uma peça de dentro da área de laje, para a ligação gravar nela: mais a ficha aberta em uso na peça. */
export interface PecaParaLigar extends PecaDaArea {
  fichaCampoId: string | null
}

/**
 * Ligação entre peças (regras com `entre: 'area'`, 20/11/2026): depois do C nos `itens` da ficha da
 * área de laje, marca C nos itens ligados, ainda vazios, de cada pilar e viga de dentro dela, com a
 * área na observação. Todos com o mesmo lote_id: o "Desfazer" do toque os desfaz juntos
 * (desfazerLote). Devolve os registros gravados (vazio sem ligação entre peças).
 */
export async function ligarEntrePecas(
  c: Contexto,
  regras: RegrasFvs,
  nomeDaArea: string,
  ficha: Ficha,
  itens: readonly number[],
  pecas: readonly PecaParaLigar[],
): Promise<Linha[]> {
  if (!itens.length || !pecas.length || !temLigacaoEntrePecas(regras)) return []
  // cada item vê o que o anterior marcou
  const vivas = new Map(pecas.map((p) => [p.id, { ...p, eventos: [...p.eventos] }]))
  const lote = crypto.randomUUID()
  const gravados: Linha[] = []
  for (const item of itens) {
    for (const a of alvosEntrePecas(regras, { ficha, item }, [...vivas.values()])) {
      const p = vivas.get(a.peca.id)!
      const atual = ultimosPorItem(p.eventos.filter((e) => e.ficha_id === a.ficha.id)).get(a.item)
      const g = await sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
        elemento_id: p.id,
        ficha_id: a.ficha.id,
        item: a.item,
        resultado: 'C',
        rodada: atual?.rodada ?? 1,
        observacao: observacaoEntrePecas(nomeDaArea, a),
        planta_id: c.plantaId,
        lote_id: lote,
        ...(p.fichaCampoId ? { ficha_campo_id: p.fichaCampoId } : {}),
      })
      gravados.push(g)
      p.eventos.push(paraEvento(g))
    }
  }
  return gravados
}

/** O prazo das regras da obra que ainda segura este item da peça (null = nenhum). */
export function prazoDoItemNaPeca(
  d: Pick<DadosFvs, 'regras' | 'fichaPorId'>,
  ficha: Ficha,
  eventos: readonly EventoFvs[],
  item: number,
  agora = new Date(),
): PrazoDoItem | null {
  if (!d.regras.prazos.length) return null
  return prazoPendente(d.regras, { eventos, ficha, fichaPorId: (id) => d.fichaPorId.get(id), datasDoConcreto: datasDoConcreto(eventos) }, item, agora)
}

/**
 * Itens de um lote (Etapa C, pincel) ainda vazios e dentro do prazo das regras da obra: `peça#item` →
 * a observação que vai no registro. Vazio sem prazos.
 */
export function prazosDoLote(
  d: Pick<DadosFvs, 'regras' | 'fichaPorId'>,
  pecas: ReadonlyArray<{ id: string; ficha: Ficha; eventos: readonly EventoFvs[] }>,
  etapa: string | null,
  agora = new Date(),
): Map<string, string> {
  const m = new Map<string, string>()
  if (!d.regras.prazos.length) return m
  for (const p of pecas) {
    const ult = ultimosPorItem(p.eventos.filter((e) => e.ficha_id === p.ficha.id))
    for (const it of p.ficha.itens) {
      if ((etapa && it.etapa !== etapa) || ult.get(it.n)?.resultado) continue
      const prazo = prazoDoItemNaPeca(d, p.ficha, p.eventos, it.n, agora)
      if (prazo) m.set(`${p.id}#${it.n}`, observacaoDoPrazo(prazo))
    }
  }
  return m
}

/**
 * Tratativa de um NC (25/11): linha nova em fvs_tratativas com todos os campos (só inclusão; vale a mais nova).
 * `eventoNcId`: um registro NC da rodada (tratativas.ts, eventoDaTratativa).
 */
export async function registrarTratativa(c: Pick<Contexto, 'obraId' | 'usuarioId'>, eventoNcId: string, campos: Partial<CamposDaTratativa>) {
  return sincronizador.registrar('fvs_tratativas', c.obraId, c.usuarioId, { evento_nc_id: eventoNcId, ...camposLimpos(campos) })
}

/** "O que fazer?" de um item reprovado: registro novo igual ao atual, com a observação. */
export async function observar(c: Contexto, atual: EventoFvs, observacao: string) {
  return sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
    ...doLocal(c, atual.elemento_id),
    ficha_id: atual.ficha_id,
    item: atual.item,
    resultado: atual.resultado,
    rodada: atual.rodada,
    observacao: observacao.trim() || null,
    planta_id: c.plantaId,
    ...daFichaAbertaDe(c),
    // continua o R de quem marcou: a pessoa só acrescentou o texto
    ...(atual.verificado_por ? { verificado_por: atual.verificado_por } : {}),
  })
}

/**
 * Marcação em lote (etapa inteira ou pincel): marca `resultado` nos itens ainda vazios
 * de cada peça. Todos os registros levam o mesmo lote_id. Devolve os registros gravados.
 */
export async function marcarLote(
  c: Contexto,
  pecas: ReadonlyArray<{ id: string; ficha: Ficha; eventos: readonly EventoFvs[] }>,
  etapa: string | null,
  resultado: 'C' | 'NA',
  /** o lote anotado no diário de toques: refeito depois de recarregar, completa o mesmo lote */
  loteId?: string,
  /** observação de alguns itens (`peça#item`): o "Marcado antes do prazo" das regras da obra */
  observacoes?: ReadonlyMap<string, string>,
  /** só estes itens (o C de um item que vale para o grupo inteiro: unidade de conferência, ideia 14) */
  soItens?: ReadonlySet<number>,
): Promise<Linha[]> {
  const lote = loteId ?? crypto.randomUUID()
  const aMarcar: Array<{ peca: string; ficha: string; item: number; rodada: number }> = []
  for (const p of pecas) {
    const ult = ultimosPorItem(p.eventos.filter((e) => e.ficha_id === p.ficha.id))
    for (const it of p.ficha.itens) {
      if (etapa && it.etapa !== etapa) continue
      if (soItens && !soItens.has(it.n)) continue
      // consolo e capitel: o pincel sem etapa não marca; com a etapa da parte, só no pilar que a tem
      if (it.parte && (!etapa || !p.ficha.partesDaPeca?.includes(it.parte))) continue
      const atual = ult.get(it.n)
      if (atual?.resultado) continue
      aMarcar.push({ peca: p.id, ficha: p.ficha.id, item: it.n, rodada: atual?.rodada ?? 1 })
    }
  }
  const gravados: Linha[] = []
  for (const m of aMarcar) {
    gravados.push(
      await sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
        ...doLocal(c, m.peca),
        ficha_id: m.ficha,
        item: m.item,
        resultado,
        rodada: m.rodada,
        observacao: (resultado === 'C' && observacoes?.get(`${m.peca}#${m.item}`)) || null,
        planta_id: c.plantaId,
        lote_id: lote,
        ...daFichaAbertaDe(c),
      }),
    )
  }
  return gravados
}

/**
 * Desfaz uma marcação em lote (toque errado no pincel, por exemplo): limpa os itens que ainda estão
 * como o lote deixou. Item que mudou depois do lote fica como está. Devolve os registros gravados.
 */
export async function desfazerLote(c: Contexto, lote: readonly Linha[], eventosDe: (id: string) => readonly EventoFvs[]): Promise<Linha[]> {
  const gravados: Linha[] = []
  for (const l of lote) {
    const doItem = daFichaAberta(eventosDe(localDoRegistro(l)), (l.ficha_campo_id as string | null) ?? null).filter((e) => e.ficha_id === l.ficha_id)
    if (ultimosPorItem(doItem).get(Number(l.item))?.id !== l.id) continue
    gravados.push(
      await sincronizador.registrar('fvs_eventos', c.obraId, c.usuarioId, {
        ...(l.area_id ? { area_id: l.area_id } : l.barra_id ? { barra_id: l.barra_id } : { elemento_id: l.elemento_id }),
        ficha_id: l.ficha_id,
        item: l.item,
        resultado: null,
        rodada: l.rodada,
        observacao: null,
        planta_id: l.planta_id,
        lote_id: l.lote_id,
        ...(l.ficha_campo_id ? { ficha_campo_id: l.ficha_campo_id } : {}),
      }),
    )
  }
  return gravados
}

/** Área de laje nova: a primeira linha aponta para si mesma (area_id = id). Funciona sem internet. */
export async function criarArea(
  c: Contexto,
  dados: { pavimentoId: string; setorId: string; nome: string; fichaId: string; codigoFicha: string; contorno: readonly Ponto[] },
): Promise<Linha> {
  const id = crypto.randomUUID()
  return sincronizador.registrar('fvs_areas', c.obraId, c.usuarioId, {
    id,
    area_id: id,
    pavimento_id: dados.pavimentoId,
    setor_id: dados.setorId,
    planta_id: c.plantaId,
    nome: dados.nome.trim(),
    ficha_id: dados.fichaId,
    codigo_ficha: dados.codigoFicha.trim() || null,
    contorno: dados.contorno,
    cancelada: false,
  })
}

/** Muda uma área (contorno novo ou apagar): linha nova com o mesmo area_id; as marcações continuam valendo. */
export async function mudarArea(c: Contexto, a: AreaDeLaje, mudanca: { contorno?: readonly Ponto[]; cancelada?: boolean }): Promise<Linha> {
  return sincronizador.registrar('fvs_areas', c.obraId, c.usuarioId, {
    area_id: a.id,
    pavimento_id: a.pavimento_id,
    setor_id: a.setor_id,
    planta_id: c.plantaId,
    nome: a.nome,
    ficha_id: a.ficha_id,
    codigo_ficha: a.codigo_ficha,
    contorno: mudanca.contorno ?? a.contorno,
    cancelada: mudanca.cancelada ?? false,
  })
}

/**
 * Redesenho de pilar ou viga (23/11): linha nova em fvs_redesenhos. Se a peça já tinha redesenho neste
 * trecho, a nova aponta para ele (substitui_id); nada se sobrescreve. Funciona sem internet.
 */
export async function redesenharPeca(c: Contexto, dados: { elementoId: string; setorId: string; contorno: readonly Ponto[]; atual?: Pick<Redesenho, 'id'> }): Promise<Linha> {
  return sincronizador.registrar('fvs_redesenhos', c.obraId, c.usuarioId, {
    elemento_id: dados.elementoId,
    setor_id: dados.setorId,
    planta_id: c.plantaId,
    contorno: dados.contorno,
    substitui_id: dados.atual?.id ?? null,
    cancelado: false,
  })
}

/** Voltar ao contorno original do projeto: linha nova cancelando o redesenho que valia. */
export async function voltarAoOriginal(c: Contexto, r: Pick<Redesenho, 'id' | 'elemento_id' | 'setor_id'>): Promise<Linha> {
  return sincronizador.registrar('fvs_redesenhos', c.obraId, c.usuarioId, {
    elemento_id: r.elemento_id,
    setor_id: r.setor_id,
    planta_id: c.plantaId,
    contorno: null,
    substitui_id: r.id,
    cancelado: true,
  })
}

/**
 * Nome de recinto dado no app (28/11): linha nova em fvs_nomes_recinto, apontando para o nome que valia.
 * Funciona sem internet. Só com NOMES_RECINTO_LIGADO (a tela nem mostra o botão sem ele).
 */
export async function darNomeAoRecinto(c: Contexto, dados: { elementoId: string; nome: string; atual?: Pick<NomeDeRecinto, 'id'> }): Promise<Linha> {
  if (!NOMES_RECINTO_LIGADO) throw new Error('Nome de recinto no app ainda não está ligado neste servidor.')
  return sincronizador.registrar('fvs_nomes_recinto', c.obraId, c.usuarioId, linhaDoNome(dados.elementoId, dados.nome, dados.atual))
}

/** Voltar ao nome do programa: linha nova cancelando o nome que valia. */
export async function voltarAoNomeDoPrograma(c: Contexto, n: Pick<NomeDeRecinto, 'id' | 'elemento_id'>): Promise<Linha> {
  if (!NOMES_RECINTO_LIGADO) throw new Error('Nome de recinto no app ainda não está ligado neste servidor.')
  return sincronizador.registrar('fvs_nomes_recinto', c.obraId, c.usuarioId, linhaDeVoltar(n))
}

/** Foto de uma não conformidade: guarda no aparelho e liga ao registro, numa gravação só (S7, 29/11/2026). */
export async function anexarFoto(c: Contexto, eventoId: string, foto: Blob) {
  const { arquivo } = await sincronizador.registrarArquivoCom(c.obraId, c.usuarioId, 'fvs', foto, `nc-${eventoId}.jpg`, [
    { tabela: 'fvs_fotos', campos: (arq) => ({ evento_id: eventoId, arquivo_id: arq.id }) },
  ])
  return arquivo
}

/** Reduz a foto (lado maior 1600 px, JPEG) para não encher o aparelho nem a internet da obra. */
export async function reduzirFoto(arquivo: Blob, lado = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(arquivo)
    const k = Math.min(1, lado / Math.max(bmp.width, bmp.height))
    const tela = document.createElement('canvas')
    tela.width = Math.round(bmp.width * k)
    tela.height = Math.round(bmp.height * k)
    tela.getContext('2d')!.drawImage(bmp, 0, 0, tela.width, tela.height)
    bmp.close()
    const b = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.82))
    return b ?? arquivo
  } catch (e) {
    // navegador que não reduz a imagem: vai a foto original, maior, mas não se perde
    console.warn('FVS: foto guardada sem reduzir', e)
    return arquivo
  }
}

const urlsDeFoto = new Map<string, string>()

/**
 * Endereço para mostrar uma foto: do aparelho, se ela ainda está esperando envio; senão, do
 * armazenamento (precisa de internet). Sem os dois, null: a tela mostra que há foto, sem a imagem.
 */
export async function urlDaFoto(arquivoId: string, arquivo?: ArquivoServidor): Promise<string | null> {
  const ja = urlsDeFoto.get(arquivoId)
  if (ja) return ja
  const local = await banco.conteudos.get(arquivoId)
  let foto: Blob | null = local ? new Blob([local.bytes]) : null
  if (!foto && arquivo && navigator.onLine) foto = await baixarArquivo(arquivo.caminho).catch((e) => {
      console.warn('FVS: foto não baixou', e)
      return null
    })
  if (!foto) return null
  const url = URL.createObjectURL(foto)
  urlsDeFoto.set(arquivoId, url)
  return url
}

/** De onde vêm os arquivos das plantas: o armazenamento do servidor. */
let baixarArquivo: Baixador = async (caminho, aoBytes) => {
  // conexão parada não tem alternativa: avisa logo, em vez de tentar o outro caminho e esperar de novo
  const seNaoParou = (e: unknown) => {
    if (e instanceof DownloadParado) throw e
    return null
  }
  if (aoBytes) {
    // por endereço assinado dá para acompanhar o progresso; se não der, baixa direto, sem progresso
    const assinado = await comPrazo(cliente.storage.from(BUCKET_OBRAS).createSignedUrl(caminho, 3600), LIMITE_SEM_DADOS_MS).catch(seNaoParou)
    const controle = new AbortController()
    const resposta = assinado?.data?.signedUrl ? await comPrazo(fetch(assinado.data.signedUrl, { signal: controle.signal }), LIMITE_SEM_DADOS_MS, () => controle.abort()).catch(seNaoParou) : null
    if (resposta?.ok) return lerComProgresso(resposta, aoBytes)
  }
  // sem contar os bytes não dá para ver se parou: o prazo é o do arquivo inteiro numa internet fraca
  const { data, error } = await comPrazo(cliente.storage.from(BUCKET_OBRAS).download(caminho), 10 * LIMITE_SEM_DADOS_MS)
  if (error && arquivoFaltaNoServidor(error)) {
    // S5 (29/11/2026): a linha chegou e o arquivo não está no servidor. Não é a internet; as outras plantas seguem.
    throw Object.assign(new Error('O arquivo desta planta não está no servidor. Avise o escritório.'), { semArquivoNoServidor: true })
  }
  if (error || !data) throw new Error('Não consegui baixar a planta. Confira a internet e tente de novo.')
  return data
}

/** Só para a bancada e os testes: troca a origem dos arquivos das plantas (ex.: um servidor local). */
export function usarFonteDeArquivos(fonte: Baixador) {
  baixarArquivo = fonte
}

/** Downloads de planta em andamento nesta página, por planta: quem pedir a mesma espera o mesmo. */
const baixandoPlanta = new Map<string, Promise<PacoteGuardado>>()

/**
 * Baixa o pacote de uma planta (precisa de internet uma vez) e guarda no aparelho. Se ele já está no
 * aparelho, igual ao do servidor, não baixa nada (24/11/2026: a organização passou do limite de dados
 * do plano grátis). A mesma planta pedida duas vezes ao mesmo tempo (menu e FVS, ou duas abas) baixa
 * uma vez só: a outra espera e lê do aparelho.
 */
export async function baixarPlanta(p: Planta, dono: DonoDoPacote, aoProgresso?: (fracao: number) => void): Promise<PacoteGuardado> {
  const { manifest, pacote } = p
  if (!manifest || !pacote) throw new Error('Os arquivos desta planta ainda não chegaram ao aparelho. Sincronize e tente de novo.')
  const pronto = await pacoteIgualNoAparelho(p.id, pacote, dono)
  if (pronto) {
    aoProgresso?.(1)
    return pronto
  }
  const emCurso = baixandoPlanta.get(p.id)
  if (emCurso) return emCurso
  const baixar = async () =>
    (await pacoteIgualNoAparelho(p.id, pacote, dono)) ??
    (await baixarPacote((caminho, aoBytes) => baixarArquivo(caminho, aoBytes), manifest, pacote, dono, aoProgresso))
  // outra aba do app baixando a mesma planta: espera a vez e confere de novo antes de baixar
  const travas = typeof navigator !== 'undefined' ? navigator.locks : undefined
  const feito = (travas ? travas.request(`sistema-obra-planta-${p.id}`, baixar) : baixar()).finally(() => baixandoPlanta.delete(p.id))
  baixandoPlanta.set(p.id, feito)
  return feito
}

/**
 * Ao abrir a FVS: refaz os toques anotados no diário (toques.ts) que não chegaram ao banco porque a
 * página recarregou no meio da gravação. Na ordem, cada um sobre os dados com o anterior já gravado.
 */
export async function refazerToquesDaObra(obraId: string, dados: DadosFvs, registrados: (l: readonly Linha[]) => DadosFvs): Promise<number> {
  let d = dados
  return refazerToques(
    obraId,
    async (id) => !!(await banco.registros.get(['fvs_eventos', id])),
    async (t) => {
      const c: Contexto = { obraId: t.obraId, usuarioId: t.usuarioId, plantaId: t.plantaId, fichaCampoId: t.fichaCampoId, areas: d.areaPorId, locais: d.localPorId }
      let feito: Linha | Linha[]
      if (t.tipo === 'lote') {
        const pecas = t.pecas.flatMap((p) => {
          // lote do grupo da unidade de conferência (ideia 14): o local que ganhou ficha aberta do sistema
          // oficial depois do toque fica de fora (a marcação dele é na ficha aberta)
          if (t.itens && !p.fichaCampoId && (d.fichasCampoDe.get(p.id) ?? []).length) return []
          const ficha = fichaNaPeca(d.fichaPorId.get(p.fichaId), partesGuardadas(p.id))
          return ficha ? [{ id: p.id, ficha, eventos: daFichaAberta(d.eventosDe.get(p.id) ?? [], p.fichaCampoId) }] : []
        })
        const obs = t.obs ? new Map(pecas.flatMap((p) => Object.entries(t.obs!).map(([n, o]) => [`${p.id}#${n}`, o] as const))) : undefined
        feito = await marcarLote(c, pecas, t.etapa, t.resultado, t.id, obs, t.itens ? new Set(t.itens) : undefined)
      } else {
        const ficha = d.fichaPorId.get(t.fichaId)
        if (!ficha) throw new Error('a ficha do toque não está mais no aparelho')
        const evs = daFichaAberta(d.eventosDe.get(t.pecaId) ?? [], t.fichaCampoId)
        feito = t.tipo === 'item' ? await tocarItem(c, t.pecaId, ficha, t.item, t.resultado, evs, t.id, t.observacao) : await desmarcarR(c, t.pecaId, ficha, t.item, evs, t.id)
      }
      const linhas = Array.isArray(feito) ? feito : [feito]
      if (linhas.length) d = registrados(linhas)
      return feito
    },
  )
}
