// Nome de recinto dado pela pessoa no app (decisão do Nicolas, 28/11/2026: "Sim, pode criar"). As
// instalações acham recintos sem nome na prancha ("Recinto sem nome N", pendência de nome) ou adivinham o
// nome pelo texto da prancha; na planta, a pessoa troca. Parte pura, sem banco e sem tela (testada em
// nomes_recinto.test.ts).
//
// Tabela fvs_nomes_recinto (migração 20261128120000_fvs_nomes_recinto.sql), só inclusão: trocar de novo ou
// voltar ao nome do programa é uma linha nova com substitui_id = a que valia. Vale a ponta mais nova da
// cadeia, por recinto. O nome do programa continua no pacote e na tabela elementos: voltar a ele cancela.
//
// Ligado só onde a migração existe: ver NOMES_RECINTO_LIGADO em tabelas.ts.

import type { ElementoPacote, Manifest } from './pacote'

/** Até quantas letras o nome pode ter (a migração confere o mesmo). */
export const NOME_DO_RECINTO_MAX = 120

export interface NomeDeRecinto {
  /** a linha que está valendo (o substitui_id da próxima troca) */
  id: string
  elemento_id: string
  nome: string
  /** quem deu o nome e quando (no aparelho) */
  usuario_id: string
  criado_em_dispositivo: string
}

export interface LinhaDeNomeDeRecinto {
  id: string
  elemento_id?: unknown
  nome?: unknown
  substitui_id?: unknown
  cancelado?: unknown
  usuario_id: string
  criado_em_dispositivo: string
}

const maisNova = (a: LinhaDeNomeDeRecinto, b: LinhaDeNomeDeRecinto) =>
  a.criado_em_dispositivo === b.criado_em_dispositivo ? a.id > b.id : a.criado_em_dispositivo > b.criado_em_dispositivo

/**
 * Os nomes que valem hoje, por recinto. Linha que outra substitui não vale; das pontas que sobram (dois
 * aparelhos trocando o nome sem internet), vale a mais nova. Ponta cancelada = voltou ao nome do programa,
 * e o recinto fica fora do mapa.
 */
export function nomesVigentes(linhas: readonly LinhaDeNomeDeRecinto[]): Map<string, NomeDeRecinto> {
  const substituidas = new Set(linhas.map((l) => l.substitui_id).filter((s): s is string => typeof s === 'string' && !!s))
  const ponta = new Map<string, LinhaDeNomeDeRecinto>()
  for (const l of linhas) {
    if (substituidas.has(l.id) || !l.elemento_id) continue
    const k = String(l.elemento_id)
    const atual = ponta.get(k)
    if (!atual || maisNova(l, atual)) ponta.set(k, l)
  }
  const saida = new Map<string, NomeDeRecinto>()
  for (const [k, l] of ponta) {
    const nome = typeof l.nome === 'string' ? limparNome(l.nome) : null
    if (l.cancelado === true || !nome) continue
    saida.set(k, { id: l.id, elemento_id: k, nome, usuario_id: l.usuario_id, criado_em_dispositivo: l.criado_em_dispositivo })
  }
  return saida
}

/** O nome como a pessoa digitou, sem espaço nas pontas nem repetido; vazio ou longo demais = null. */
export function limparNome(texto: string): string | null {
  const t = texto.replace(/\s+/g, ' ').trim()
  return t && t.length <= NOME_DO_RECINTO_MAX ? t : null
}

/** Para comparar nomes (aviso de nome repetido): sem acento, sem maiúscula e sem espaço sobrando. */
export const chaveDoNome = (nome: string): string =>
  nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

/** "Recinto sem nome N": o nome provisório do programa (pipeline/fvs/instalacoes.py, RECINTO_SEM_NOME). */
export const ehNomeProvisorio = (nome: string | undefined | null): boolean => !!nome && /^Recinto sem nome \d+$/.test(nome)

/** "RC-01", "RC-02": o código estável do recinto (pipeline das instalações, 28/11); o nome vai em `comodo`. */
export const ehCodigoDeRecinto = (nome: string | undefined | null): boolean => !!nome && /^RC-\d+$/.test(nome)

/**
 * É recinto (ganha "Dar nome"): ambiente fora da grade de escavação com o código "RC-nn", com a pendência de
 * nome, com o nome provisório antigo ("Recinto sem nome N", pacotes de 26/11) ou que já ganhou nome no app.
 * O cômodo de apartamento e a casa ("UN-01 · Casa 1") ficam com o nome da tabela de cômodos.
 */
export function ehRecinto(id: string, e: Pick<ElementoPacote, 'tipo' | 'nome' | 'pendencia' | 'grade' | 'nome_do_programa'>, nomes: ReadonlyMap<string, NomeDeRecinto> | undefined): boolean {
  if (e.tipo !== 'A' || e.grade) return false
  return !!nomes?.has(id) || e.pendencia === 'nome' || ehCodigoDeRecinto(e.nome) || ehNomeProvisorio(e.nome_do_programa ?? e.nome)
}

/**
 * O recinto ainda está sem nome (pendência): o pacote marcou a pendência ou o nome é o provisório antigo, e
 * ninguém deu nome no app.
 */
export function faltaONome(id: string, nomeDoPacote: string | undefined, pendencia: 'nome' | undefined, nomes: ReadonlyMap<string, NomeDeRecinto> | undefined): boolean {
  if (nomes?.has(id)) return false
  return pendencia === 'nome' || ehNomeProvisorio(nomeDoPacote)
}

/**
 * O manifest da planta com os nomes dados no app (só recinto, tipo A). O nome dado vai no `comodo`, como o
 * "Infra" do "AC-01": o código (RC-01) continua o `nome`, e as telas e listas mostram o cômodo. Pacote antigo
 * com "Recinto sem nome N" no `nome`: o nome dado entra no lugar dele. `nome_do_programa` guarda o que o
 * programa tinha dado (sem ele, o programa não deu nome). A pendência sai do recinto que ganhou nome. Sem
 * nome dado na planta, devolve o mesmo objeto (a tela não refaz nada).
 */
export function comNomesDeRecinto<M extends Pick<Manifest, 'elementos'>>(manifest: M | undefined, nomes: ReadonlyMap<string, NomeDeRecinto> | undefined): M | undefined {
  if (!manifest || !nomes?.size) return manifest
  let elementos: Record<string, ElementoPacote> | null = null
  for (const [id, e] of Object.entries(manifest.elementos)) {
    const n = nomes.get(id)
    if (!n || e.tipo !== 'A' || e.grade) continue
    elementos ??= { ...manifest.elementos }
    const { pendencia: _pendencia, ...resto } = e
    elementos[id] = ehNomeProvisorio(e.nome)
      ? { ...resto, nome: n.nome, nome_do_programa: e.nome }
      : { ...resto, comodo: n.nome, ...(e.comodo ? { nome_do_programa: e.comodo } : {}) }
  }
  return elementos ? { ...manifest, elementos } : manifest
}

/**
 * As peças (tabela elementos) com o nome dado no app. Pacote antigo ("Recinto sem nome N"): no lugar do nome.
 * Recinto "RC-nn": o nome continua o código; o nome dado vai para as listas pelo cômodo (`nomesDadosDosRecintos`,
 * que comodos.ts consulta).
 */
export function pecasComNomes<P extends { id: string; tipo: string; nome: string }>(pecas: readonly P[], nomes: ReadonlyMap<string, NomeDeRecinto> | undefined): P[] {
  if (!nomes?.size) return pecas as P[]
  return pecas.map((p) => {
    const n = p.tipo === 'A' && ehNomeProvisorio(p.nome) ? nomes.get(p.id) : undefined
    return n && n.nome !== p.nome ? { ...p, nome: n.nome } : p
  })
}

/** "Nome dado por Ana em 27/11 às 10:15" ou "... às 10:15" (hoje): `quando` já diz o dia (formato.ts). */
export function textoDeQuemNomeou(n: Pick<NomeDeRecinto, 'usuario_id' | 'criado_em_dispositivo'>, quem: (usuarioId: string) => string | undefined, dataHora: (iso: string) => string): string {
  const pessoa = quem(n.usuario_id)
  return `Nome dado${pessoa ? ` por ${pessoa}` : ''} ${dataHora(n.criado_em_dispositivo)}`
}

/** A linha de fvs_nomes_recinto para dar (ou trocar) o nome: aponta para o nome que valia, se havia. */
export function linhaDoNome(elementoId: string, nome: string, atual?: Pick<NomeDeRecinto, 'id'>): Record<string, unknown> {
  const limpo = limparNome(nome)
  if (!limpo) throw new Error(`O nome precisa ter de 1 a ${NOME_DO_RECINTO_MAX} letras.`)
  return { elemento_id: elementoId, nome: limpo, substitui_id: atual?.id ?? null, cancelado: false }
}

/** A linha de fvs_nomes_recinto para voltar ao nome do programa: cancela o nome que valia. */
export function linhaDeVoltar(n: Pick<NomeDeRecinto, 'id' | 'elemento_id'>): Record<string, unknown> {
  return { elemento_id: n.elemento_id, nome: null, substitui_id: n.id, cancelado: true }
}
