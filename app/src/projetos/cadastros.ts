// Cadastros do Projetos feitos no computador (29/11/2026; migração 20261129120000_projetos_cadastros.sql, aprovada
// pelo Professor para o servidor de testes). Três tabelas só de inclusão; corrigir é linha nova:
//   pessoas_obra            a pessoa de uma empresa; substitui_id corrige nome, empresa ou saída (vale a ponta)
//   empresas_correcoes      nome certo e ativa/inativa (vale a mais nova de cada empresa; o id não muda)
//   distribuicao_correcoes  entrega lançada errada: dados certos ou anulada (vale a mais nova de cada entrega)
// Contas puras aqui; a gravação usa o sincronizador como as outras tabelas do módulo. A tela é
// telas/TelaCadastros.tsx. Ligado só com a chave de teste (chave_abas.ts / tabelas.ts).
import type { Linha } from '../nucleo/banco_local'
import { banco, cliente, sincronizador } from '../nucleo/servicos'
import type { Empresa } from './dados'
import { normalizar } from './regras'

export interface Pessoa {
  /** a linha que vale (a ponta da cadeia) */
  id: string
  empresaId: string
  nome: string
  /** AAAA-MM-DD; null = está na obra */
  saiuEm: string | null
  /** quem fez a última mudança e quando */
  usuarioId: string
  quando: string
  /** todas as linhas da cadeia, da primeira à que vale */
  cadeia: Linha[]
  /** correções da mesma pessoa que perderam para a mais nova (cadeia bifurcada sem internet): só histórico */
  outrasPontas?: Linha[]
}

const quando = (l: Linha) => String(l.criado_em_dispositivo ?? '')
/** A mais nova primeiro: pela hora do aparelho, depois pelo id (como a FVS faz com o nome do recinto). */
const maisNova = (a: Linha, b: Linha) => quando(b).localeCompare(quando(a)) || b.id.localeCompare(a.id)

/**
 * As pessoas da obra: uma por cadeia. A cadeia pode bifurcar (dois gestores sem internet corrigem a mesma
 * pessoa; o servidor aceita as duas, 30/11/2026): vale a ponta mais nova (criado_em_dispositivo, depois id),
 * como nas correções de empresa e de entrega; a outra ponta fica em `outrasPontas` (histórico). Cadeia com
 * dado ruim (aponta para si ou em círculo) termina: cada linha é visitada uma vez.
 */
export function pessoasVigentes(linhas: readonly Linha[]): Pessoa[] {
  const vivas = linhas.filter((l) => !l.apagado)
  const porId = new Map(vivas.map((l) => [l.id, l]))
  const substituidas = new Set(vivas.filter((l) => l.substitui_id).map((l) => String(l.substitui_id)))
  /** o caminho de uma ponta até a primeira linha, da primeira à ponta */
  const subir = (l: Linha): Linha[] => {
    const cadeia: Linha[] = [l]
    const vistos = new Set([l.id])
    let atual = l
    while (atual.substitui_id && porId.has(String(atual.substitui_id)) && !vistos.has(String(atual.substitui_id))) {
      atual = porId.get(String(atual.substitui_id))!
      vistos.add(atual.id)
      cadeia.unshift(atual)
    }
    return cadeia
  }
  // pontas da mesma pessoa = mesma primeira linha da cadeia
  const porPessoa = new Map<string, Linha[][]>()
  for (const l of vivas) {
    if (substituidas.has(l.id)) continue
    const cadeia = subir(l)
    const k = cadeia[0].id
    porPessoa.set(k, [...(porPessoa.get(k) ?? []), cadeia])
  }
  const saida: Pessoa[] = []
  for (const cadeias of porPessoa.values()) {
    cadeias.sort((x, y) => maisNova(x[x.length - 1], y[y.length - 1]))
    const [cadeia, ...outras] = cadeias
    const l = cadeia[cadeia.length - 1]
    const naCadeia = new Set(cadeia.map((x) => x.id))
    saida.push({
      id: l.id,
      empresaId: String(l.empresa_id),
      nome: String(l.nome ?? ''),
      saiuEm: l.saiu_em ? String(l.saiu_em).slice(0, 10) : null,
      usuarioId: String(l.usuario_id ?? ''),
      quando: quando(l),
      cadeia,
      outrasPontas: outras.flatMap((c) => c.filter((x) => !naCadeia.has(x.id))),
    })
  }
  return saida.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** A correção que vale de cada chave (a mais nova). */
function ultimaPor(linhas: readonly Linha[], chave: string): Map<string, Linha> {
  const m = new Map<string, Linha>()
  for (const l of [...linhas].filter((x) => !x.apagado).sort(maisNova)) {
    const k = String(l[chave])
    if (!m.has(k)) m.set(k, l)
  }
  return m
}

/** As empresas com a correção mais nova de cada uma por cima (nome e ativa). */
export function aplicarCorrecoesEmpresas(empresas: readonly Empresa[], correcoes: readonly Linha[]): Empresa[] {
  const ultima = ultimaPor(correcoes, 'empresa_id')
  return empresas
    .map((e) => {
      const c = ultima.get(e.id)
      return c ? { ...e, nome: String(c.nome), ativa: c.ativa !== false } : e
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/**
 * Os eventos de distribuição com as correções por cima: a entrega corrigida passa a valer com os dados certos;
 * a anulada sai das contas (como apagada). A linha original continua guardada no banco.
 */
export function aplicarCorrecoesEntregas(eventos: readonly Linha[], correcoes: readonly Linha[]): Linha[] {
  const ultima = ultimaPor(correcoes, 'entrega_id')
  if (ultima.size === 0) return [...eventos]
  return eventos.map((e) => {
    const c = e.tipo === 'entrega' ? ultima.get(e.id) : undefined
    if (!c) return e
    if (c.anulada) return { ...e, apagado: true, corrigida_por: c.id }
    return {
      ...e,
      empresa_id: c.empresa_id,
      colaborador: c.colaborador ?? null,
      pessoa_id: c.pessoa_id ?? null,
      documento_id: c.documento_id,
      revisao_id: c.revisao_id,
      data_evento: c.data_evento,
      corrigida_por: c.id,
    }
  })
}

/** A pessoa cadastrada da empresa com esse nome (para ligar a entrega à pessoa). */
export function pessoaPeloNome(pessoas: readonly Pessoa[] | undefined, empresaId: string, nome: string): Pessoa | undefined {
  const n = normalizar(nome.trim())
  if (!n || !pessoas) return undefined
  return pessoas.find((p) => p.empresaId === empresaId && !p.saiuEm && normalizar(p.nome) === n)
}

// ---------------------------------------------------------------------
// Nome de quem fez (29/11/2026): perfis.nome, guardado no aparelho como a FVS faz (fvs/dados.ts, atualizarNomes).
// Só leitura da tabela perfis com a sessão da pessoa; nada muda no núcleo.
// ---------------------------------------------------------------------

export const CHAVE_NOMES_PROJETOS = 'projetos_nomes'

/** Os nomes guardados no aparelho (usuário → nome). */
export async function nomesGuardados(): Promise<Map<string, string>> {
  try {
    return new Map(Object.entries((await banco.lerMeta<Record<string, string>>(CHAVE_NOMES_PROJETOS)) ?? {}))
  } catch {
    return new Map()
  }
}

/** Busca os nomes de quem divide obra com a pessoa e guarda no aparelho. true = mudou. Sem internet, fica como está. */
export async function atualizarNomesProjetos(): Promise<boolean> {
  try {
    const { data, error } = await cliente.from('perfis').select('id, nome')
    if (error || !data) return false
    const novos: Record<string, string> = {}
    for (const l of data as Array<{ id: string; nome: string | null }>) if (l.nome?.trim()) novos[l.id] = l.nome.trim()
    const antes = (await banco.lerMeta<Record<string, string>>(CHAVE_NOMES_PROJETOS)) ?? {}
    if (JSON.stringify(antes) === JSON.stringify(novos)) return false
    await banco.gravarMeta(CHAVE_NOMES_PROJETOS, novos)
    return true
  } catch (e) {
    console.warn('Projetos: nomes de quem corrigiu não atualizados', e)
    return false
  }
}

/** Quem fez a linha: o nome do perfil; sem ele, "você" ou "outra pessoa". */
export function nomeDeQuem(usuarioIdDaLinha: unknown, nomes: ReadonlyMap<string, string> | undefined, eu: string): string {
  const id = String(usuarioIdDaLinha ?? '')
  const nome = nomes?.get(id)
  if (nome) return id === eu ? `${nome} (você)` : nome
  return id === eu ? 'você' : 'outra pessoa'
}

// ---------------------------------------------------------------------
// Gravação (só inclusão)
// ---------------------------------------------------------------------

export function registrarPessoa(
  obraId: string,
  usuarioId: string,
  p: { empresa_id: string; nome: string; saiu_em?: string | null; substitui_id?: string | null; motivo?: string },
): Promise<Linha> {
  return sincronizador.registrar('pessoas_obra', obraId, usuarioId, {
    empresa_id: p.empresa_id,
    nome: p.nome.trim(),
    saiu_em: p.saiu_em ?? null,
    substitui_id: p.substitui_id ?? null,
    motivo: p.motivo?.trim() || null,
  })
}

export function registrarCorrecaoEmpresa(
  obraId: string,
  usuarioId: string,
  c: { empresa_id: string; nome: string; ativa: boolean; substitui_id?: string | null; motivo?: string },
): Promise<Linha> {
  return sincronizador.registrar('empresas_correcoes', obraId, usuarioId, {
    empresa_id: c.empresa_id,
    nome: c.nome.trim(),
    ativa: c.ativa,
    substitui_id: c.substitui_id ?? null,
    motivo: c.motivo?.trim() || null,
  })
}

export type CorrecaoEntrega =
  | { entrega_id: string; anulada: true; motivo: string; substitui_id?: string | null }
  | {
      entrega_id: string
      anulada?: false
      empresa_id: string
      colaborador: string
      pessoa_id?: string | null
      documento_id: string
      revisao_id: string
      data_evento: string
      motivo: string
      substitui_id?: string | null
    }

export function registrarCorrecaoEntrega(obraId: string, usuarioId: string, c: CorrecaoEntrega): Promise<Linha> {
  const base = { entrega_id: c.entrega_id, motivo: c.motivo.trim(), substitui_id: c.substitui_id ?? null }
  return sincronizador.registrar(
    'distribuicao_correcoes',
    obraId,
    usuarioId,
    c.anulada
      ? { ...base, anulada: true, empresa_id: null, colaborador: null, pessoa_id: null, documento_id: null, revisao_id: null, data_evento: null }
      : {
          ...base,
          anulada: false,
          empresa_id: c.empresa_id,
          colaborador: c.colaborador.trim() || null,
          pessoa_id: c.pessoa_id ?? null,
          documento_id: c.documento_id,
          revisao_id: c.revisao_id,
          data_evento: c.data_evento,
        },
  )
}

/** A correção que vale de uma entrega (para encadear a próxima com substitui_id). */
export function correcaoDaEntrega(correcoes: readonly Linha[], entregaId: string): Linha | undefined {
  return ultimaPor(correcoes, 'entrega_id').get(entregaId)
}
/** A correção que vale de uma empresa. */
export function correcaoDaEmpresa(correcoes: readonly Linha[], empresaId: string): Linha | undefined {
  return ultimaPor(correcoes, 'empresa_id').get(empresaId)
}
