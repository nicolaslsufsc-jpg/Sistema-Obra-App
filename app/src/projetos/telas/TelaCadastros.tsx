// Cadastros do Projetos (29/11/2026). Pedido do Nicolas: "tudo isso tem que ter uma forma de cadastrar a informação
// também manualmente. Cadastrar um funcionário a mais, cadastrar uma empresa nova, corrigir a informação. Isso pode
// ir só para o aplicativo do computador." Só no PC (tela larga e mouse) e só para o gestor; no celular e no tablet
// não aparece (lá só se usa: entregar com pessoa cadastrada ou nome novo, como antes).
//
// Grava de verdade (migração 20261129120000_projetos_cadastros.sql, aprovada pelo Professor para o servidor de
// testes; só com a chave de teste ligada): empresa nova, correção de empresa (nome, ativa), pessoa (nova, corrigir
// nome, mudar de empresa, saiu da obra) e correção de entrega lançada errada. Nada se apaga nem se altera no lugar:
// cada correção é uma linha nova, com quem e quando. As contas estão em projetos/cadastros.ts.
import { Fragment } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Linha } from '../../nucleo/banco_local'
import { podeGerir, registrarEmpresa, type Empresa } from '../dados'
import { CADASTROS_LIGADOS } from '../tabelas'
import { correcaoDaEmpresa, correcaoDaEntrega, nomeDeQuem, pessoaPeloNome, registrarCorrecaoEmpresa, registrarCorrecaoEntrega, registrarPessoa, type Pessoa } from '../cadastros'
import { pessoasDaEmpresa } from '../entregas'
import { normalizar } from '../regras'
import type { Contexto } from './ModuloProjetos'
import { Campo, dataBR, plural, rotuloRevisao } from './comum'

/** Tela de computador: larga e com mouse (o tablet deitado é largo, mas é de toque). */
export const CONSULTA_PC = '(min-width: 1100px) and (hover: hover) and (pointer: fine)'

export function usarTelaDePC(): boolean {
  const consulta = typeof matchMedia === 'undefined' ? null : matchMedia(CONSULTA_PC)
  const [pc, setPc] = useState(!!consulta?.matches)
  useEffect(() => {
    if (!consulta) return
    const mudou = () => setPc(consulta.matches)
    consulta.addEventListener('change', mudou)
    return () => consulta.removeEventListener('change', mudou)
  }, [])
  return pc
}

/** A aba Cadastros aparece só com a chave de teste (as tabelas novas), só no PC e só para o gestor. */
export function cadastrosVisiveis(pc: boolean, papel: Parameters<typeof podeGerir>[0], ligado: boolean = CADASTROS_LIGADOS): boolean {
  return ligado && pc && podeGerir(papel)
}

type Parte = 'empresas' | 'pessoas' | 'correcoes'

const dataHora = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

/** Grava e avisa; o erro do servidor (ou do banco do aparelho) vira aviso. */
async function gravar(ctx: Contexto, fazer: () => Promise<unknown>, ok: string): Promise<boolean> {
  try {
    await fazer()
    await ctx.recarregar()
    ctx.avisar(ok)
    return true
  } catch (err) {
    ctx.avisar(`Não foi possível gravar: ${err instanceof Error ? err.message : String(err)}`, 'erro')
    return false
  }
}

export function AbaCadastros({ ctx }: { ctx: Contexto }) {
  const pc = usarTelaDePC()
  const [parte, setParte] = useState<Parte>('empresas')
  if (!cadastrosVisiveis(pc, ctx.obra.papel))
    return (
      <section class="pj-bloco">
        <h2>Cadastros</h2>
        <p class="pj-vazio">Os cadastros ficam no computador, para o gestor.</p>
      </section>
    )
  return (
    <section class="pj-bloco pj-cad" data-testid="cad">
      <h2>Cadastros</h2>
      <p class="discreto">Empresas, pessoas e correção de entrega lançada errada. Nada se apaga: cada correção fica guardada, com quem e quando.</p>
      <div class="pj-filtros" role="group" aria-label="Cadastro">
        {(
          [
            ['empresas', 'Empresas'],
            ['pessoas', 'Pessoas'],
            ['correcoes', 'Corrigir entrega'],
          ] as const
        ).map(([p, r]) => (
          <button key={p} type="button" class={parte === p ? 'ativa' : ''} aria-pressed={parte === p} data-testid={`cad-${p}`} onClick={() => setParte(p)}>
            {r}
          </button>
        ))}
      </div>
      {parte === 'empresas' ? <CadEmpresas ctx={ctx} /> : parte === 'pessoas' ? <CadPessoas ctx={ctx} /> : <CadCorrecoes ctx={ctx} />}
    </section>
  )
}

const nomeRepetido = (empresas: readonly Empresa[], nome: string, fora?: string) => empresas.some((e) => e.id !== fora && normalizar(e.nome.trim()) === normalizar(nome.trim()))

// ---------------------------------------------------------------------
// Empresas: nova, corrigir nome, inativar / reativar
// ---------------------------------------------------------------------

function CadEmpresas({ ctx }: { ctx: Contexto }) {
  const { dados, obra, usuario } = ctx
  const [nome, setNome] = useState('')
  const [contato, setContato] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [editando, setEditando] = useState<string | null>(null)
  const [novoNome, setNovoNome] = useState('')
  const [motivo, setMotivo] = useState('')
  const [erroEd, setErroEd] = useState('')
  const correcoes = dados.correcoesEmpresas ?? []

  const salvar = async (ev: Event) => {
    ev.preventDefault()
    const n = nome.trim()
    if (!n) return setErro('Informe o nome da empresa.')
    if (nomeRepetido(dados.empresas, n)) return setErro('Já existe empresa com esse nome nesta obra.')
    setErro('')
    setSalvando(true)
    if (await gravar(ctx, () => registrarEmpresa(obra.id, usuario.id, { nome: n, contato }), `Empresa ${n} cadastrada.`)) {
      setNome('')
      setContato('')
    }
    setSalvando(false)
  }

  const corrigir = async (e: Empresa, ev: Event) => {
    ev.preventDefault()
    const n = novoNome.trim()
    if (!n) return setErroEd('Informe o nome certo.')
    if (n === e.nome) return setErroEd('O nome é o mesmo.')
    if (nomeRepetido(dados.empresas, n, e.id)) return setErroEd('Já existe empresa com esse nome nesta obra.')
    setErroEd('')
    const ok = await gravar(
      ctx,
      () => registrarCorrecaoEmpresa(obra.id, usuario.id, { empresa_id: e.id, nome: n, ativa: e.ativa, substitui_id: correcaoDaEmpresa(correcoes, e.id)?.id, motivo }),
      `Nome corrigido: ${e.nome} → ${n}. As entregas continuam ligadas à mesma empresa.`,
    )
    if (ok) setEditando(null)
  }

  const alternarAtiva = async (e: Empresa) => {
    if (!confirm(`${e.ativa ? 'Inativar' : 'Reativar'} ${e.nome}? ${e.ativa ? 'Ela some da escolha na entrega; as entregas dela continuam.' : 'Ela volta para a escolha na entrega.'}`)) return
    await gravar(
      ctx,
      () => registrarCorrecaoEmpresa(obra.id, usuario.id, { empresa_id: e.id, nome: e.nome, ativa: !e.ativa, substitui_id: correcaoDaEmpresa(correcoes, e.id)?.id }),
      `${e.nome} ${e.ativa ? 'inativada' : 'reativada'}.`,
    )
  }

  return (
    <>
      <form class="pj-cad-form" onSubmit={salvar} noValidate data-testid="cad-empresa-nova">
        <h3>Empresa nova</h3>
        <div class="pj-cad-campos">
          <Campo rotulo="Nome" erro={erro || undefined}>
            <input type="text" value={nome} onInput={(e) => setNome(e.currentTarget.value)} />
          </Campo>
          <Campo rotulo="Contato (opcional)">
            <input type="text" value={contato} onInput={(e) => setContato(e.currentTarget.value)} />
          </Campo>
          <button type="submit" class="principal" disabled={salvando}>
            {salvando ? 'Cadastrando…' : 'Cadastrar empresa'}
          </button>
        </div>
      </form>

      <h3>Empresas da obra</h3>
      <table class="pj-cad-tabela" data-testid="cad-empresas">
        <thead>
          <tr>
            <th>Empresa</th>
            <th>Contato</th>
            <th>Pessoas</th>
            <th>Situação</th>
            <th>Última correção</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {dados.empresas.map((e) => {
            const c = correcaoDaEmpresa(correcoes, e.id)
            return (
              <Fragment key={e.id}>
                <tr class={e.ativa ? '' : 'inativa'} data-testid="cad-empresa-linha">
                  <td>
                    <b>{e.nome}</b>
                  </td>
                  <td class="discreto">{e.contato || '—'}</td>
                  <td>{pessoasDaEmpresa(dados, e.id).length}</td>
                  <td>{e.ativa ? <span class="pj-selo ok">ativa</span> : <span class="pj-selo des">inativa</span>}</td>
                  <td class="discreto">{c ? `${dataHora(String(c.criado_em_dispositivo))}${c.motivo ? ` · ${String(c.motivo)}` : ''}` : '—'}</td>
                  <td class="pj-cad-acoes">
                    <button
                      type="button"
                      onClick={() => {
                        setEditando(e.id)
                        setNovoNome(e.nome)
                        setMotivo('')
                        setErroEd('')
                      }}
                    >
                      Corrigir
                    </button>
                    <button type="button" onClick={() => alternarAtiva(e)}>
                      {e.ativa ? 'Inativar' : 'Reativar'}
                    </button>
                  </td>
                </tr>
                {editando === e.id && (
                  <tr class="pj-cad-editar">
                    <td colSpan={6}>
                      <form class="pj-cad-campos" noValidate onSubmit={(ev) => corrigir(e, ev)} data-testid="cad-empresa-corrigir">
                        <Campo rotulo="Nome certo" erro={erroEd || undefined}>
                          <input type="text" value={novoNome} onInput={(x) => setNovoNome(x.currentTarget.value)} />
                        </Campo>
                        <Campo rotulo="Motivo (opcional)">
                          <input type="text" value={motivo} placeholder="ex.: nome digitado errado" onInput={(x) => setMotivo(x.currentTarget.value)} />
                        </Campo>
                        <button type="submit" class="principal">
                          Registrar correção
                        </button>
                        <button type="button" onClick={() => setEditando(null)}>
                          Cancelar
                        </button>
                      </form>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

// ---------------------------------------------------------------------
// Pessoas: cadastradas (nova, corrigir nome, mudar de empresa, saiu / voltou) e os nomes só das entregas
// ---------------------------------------------------------------------

interface LinhaPessoa {
  chave: string
  empresa: Empresa
  nome: string
  pessoa?: Pessoa
  emCampo: number
  ultimaEntrega: string
}

function CadPessoas({ ctx }: { ctx: Contexto }) {
  const { dados, obra, usuario } = ctx
  const ativas = dados.empresas.filter((e) => e.ativa)
  const pessoas = dados.pessoas ?? []
  const [nova, setNova] = useState({ empresa: '', nome: '' })
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState<{ chave: string; modo: 'nome' | 'empresa' } | null>(null)
  const [valor, setValor] = useState('')

  // uma linha por pessoa cadastrada e por nome que só aparece nas entregas (o histórico de antes do cadastro)
  const linhas: LinhaPessoa[] = []
  for (const e of dados.empresas) {
    const doHistorico = pessoasDaEmpresa(dados, e.id)
    const cadastradas = pessoas.filter((p) => p.empresaId === e.id)
    for (const p of cadastradas) {
      const h = doHistorico.find((x) => normalizar(x.colaborador) === normalizar(p.nome))
      linhas.push({ chave: p.id, empresa: e, nome: p.nome, pessoa: p, emCampo: h?.emCampo ?? 0, ultimaEntrega: h?.ultimaEntrega ?? '' })
    }
    for (const h of doHistorico) {
      if (h.colaborador === 'sem nome' || cadastradas.some((p) => normalizar(p.nome) === normalizar(h.colaborador))) continue
      linhas.push({ chave: `${e.id}|${h.colaborador}`, empresa: e, nome: h.colaborador, emCampo: h.emCampo, ultimaEntrega: h.ultimaEntrega })
    }
  }

  const cadastrar = async (ev: Event) => {
    ev.preventDefault()
    const n = nova.nome.trim()
    if (!nova.empresa || !n) return setErro('Escolha a empresa e escreva o nome.')
    if (pessoaPeloNome(pessoas, nova.empresa, n)) return setErro('Essa pessoa já está cadastrada nesta empresa.')
    setErro('')
    if (await gravar(ctx, () => registrarPessoa(obra.id, usuario.id, { empresa_id: nova.empresa, nome: n }), `${n} cadastrado(a) em ${dados.empresaPorId.get(nova.empresa)?.nome ?? ''}.`)) setNova({ empresa: nova.empresa, nome: '' })
  }

  const mudar = (p: Pessoa, mudanca: { nome?: string; empresa_id?: string; saiu_em?: string | null }, ok: string) =>
    gravar(
      ctx,
      () =>
        registrarPessoa(obra.id, usuario.id, {
          empresa_id: mudanca.empresa_id ?? p.empresaId,
          nome: mudanca.nome ?? p.nome,
          saiu_em: mudanca.saiu_em === undefined ? p.saiuEm : mudanca.saiu_em,
          substitui_id: p.id,
        }),
      ok,
    ).then((x) => {
      if (x) setEditando(null)
    })

  return (
    <>
      <form class="pj-cad-form" data-testid="cad-pessoa-nova" noValidate onSubmit={cadastrar}>
        <h3>Pessoa nova</h3>
        <div class="pj-cad-campos">
          <Campo rotulo="Empresa">
            <select value={nova.empresa} onChange={(e) => setNova({ ...nova, empresa: e.currentTarget.value })}>
              <option value="">Escolher</option>
              {ativas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Nome" erro={erro || undefined}>
            <input type="text" value={nova.nome} onInput={(e) => setNova({ ...nova, nome: e.currentTarget.value })} />
          </Campo>
          <button type="submit" class="principal">
            Cadastrar pessoa
          </button>
        </div>
      </form>
      <p class="discreto">Quem só aparece nas entregas (nome escrito na hora) fica marcado; "Cadastrar" passa a pessoa para a lista de escolha.</p>

      <table class="pj-cad-tabela" data-testid="cad-pessoas">
        <thead>
          <tr>
            <th>Pessoa</th>
            <th>Empresa</th>
            <th>Situação</th>
            <th>Em campo</th>
            <th>Última entrega</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => {
            const p = l.pessoa
            const ed = editando?.chave === l.chave ? editando.modo : null
            return (
              <tr key={l.chave} class={p?.saiuEm ? 'inativa' : ''} data-testid="cad-pessoa-linha">
                <td>
                  {ed === 'nome' && p ? (
                    <form
                      class="pj-cad-inline"
                      onSubmit={(ev) => {
                        ev.preventDefault()
                        if (valor.trim() && valor.trim() !== p.nome) void mudar(p, { nome: valor.trim() }, `Nome corrigido: ${p.nome} → ${valor.trim()}.`)
                      }}
                    >
                      <input type="text" aria-label="Nome certo" value={valor} onInput={(x) => setValor(x.currentTarget.value)} />
                      <button type="submit" class="principal">
                        Gravar
                      </button>
                    </form>
                  ) : (
                    <b>{l.nome}</b>
                  )}
                </td>
                <td>
                  {ed === 'empresa' && p ? (
                    <select
                      aria-label="Nova empresa"
                      onChange={(x) => {
                        const destino = dados.empresaPorId.get(x.currentTarget.value)
                        if (destino && confirm(`${p.nome} passa de ${l.empresa.nome} para ${destino.nome} a partir de hoje. As cópias que já estão com ${p.nome} continuam na conta de ${l.empresa.nome} até voltarem. Confirmar?`))
                          void mudar(p, { empresa_id: destino.id }, `${p.nome} agora é de ${destino.nome}.`)
                      }}
                    >
                      <option value="">Para qual empresa</option>
                      {ativas
                        .filter((x) => x.id !== l.empresa.id)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nome}
                          </option>
                        ))}
                    </select>
                  ) : (
                    l.empresa.nome
                  )}
                </td>
                <td>
                  {!p ? (
                    <span class="pj-selo conf">só nas entregas</span>
                  ) : p.saiuEm ? (
                    <span class="pj-selo des">saiu em {dataBR(p.saiuEm)}</span>
                  ) : (
                    <span class="pj-selo ok">cadastrada</span>
                  )}
                  {p && p.cadeia.length - 1 + (p.outrasPontas?.length ?? 0) > 0 && <span class="discreto"> · {plural(p.cadeia.length - 1 + (p.outrasPontas?.length ?? 0), 'mudança', 'mudanças')}</span>}
                </td>
                <td>{l.emCampo}</td>
                <td>{l.ultimaEntrega ? dataBR(l.ultimaEntrega) : '—'}</td>
                <td class="pj-cad-acoes">
                  {!p ? (
                    <button type="button" data-testid="cad-pessoa-cadastrar" onClick={() => gravar(ctx, () => registrarPessoa(obra.id, usuario.id, { empresa_id: l.empresa.id, nome: l.nome }), `${l.nome} cadastrado(a).`)}>
                      Cadastrar
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditando({ chave: l.chave, modo: 'nome' })
                          setValor(p.nome)
                        }}
                      >
                        Corrigir nome
                      </button>
                      <button type="button" onClick={() => setEditando({ chave: l.chave, modo: 'empresa' })}>
                        Mudar de empresa
                      </button>
                      {p.saiuEm ? (
                        <button type="button" onClick={() => mudar(p, { saiu_em: null }, `${p.nome} voltou para a obra.`)}>
                          Voltou
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="cad-pessoa-saiu"
                          onClick={() => {
                            if (confirm(`${p.nome} saiu da obra hoje? Some da escolha na entrega.${l.emCampo ? ` Ainda tem ${plural(l.emCampo, 'cópia', 'cópias')} em campo para recolher.` : ''}`))
                              void mudar(p, { saiu_em: dados.hoje }, `${p.nome} saiu da obra.`)
                          }}
                        >
                          Saiu da obra
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

// ---------------------------------------------------------------------
// Corrigir entrega lançada errada
// ---------------------------------------------------------------------

function CadCorrecoes({ ctx }: { ctx: Contexto }) {
  const { dados, usuario } = ctx
  const [busca, setBusca] = useState('')
  const [alvoId, setAlvoId] = useState<string | null>(null)
  const originais = dados.eventosOriginais ?? dados.eventos
  const correcoes = dados.correcoesEntregas ?? []
  const valendo = useMemo(() => new Map(dados.eventos.map((e) => [e.id, e])), [dados])
  const entregas = useMemo(
    () =>
      originais
        .filter((e) => e.tipo === 'entrega' && !e.apagado)
        .map((e) => valendo.get(e.id) ?? e)
        .sort((a, b) => String(b.data_evento).localeCompare(String(a.data_evento)) || String(b.criado_em_dispositivo).localeCompare(String(a.criado_em_dispositivo))),
    [originais, valendo],
  )
  const q = normalizar(busca).trim()
  const lista = entregas
    .filter((e) => {
      if (!q) return true
      const doc = dados.documentoPorId.get(String(e.documento_id))
      return normalizar(`${doc?.codigo ?? ''} ${e.colaborador ?? ''} ${dados.empresaPorId.get(String(e.empresa_id))?.nome ?? ''}`).includes(q)
    })
    .slice(0, 30)
  const alvo = alvoId ? valendo.get(alvoId) : undefined
  const historico = [...correcoes].sort((a, b) => String(b.criado_em_dispositivo).localeCompare(String(a.criado_em_dispositivo)))
  const original = (id: string) => originais.find((e) => e.id === id)

  return (
    <div class="pj-cad-duas">
      <div>
        <h3>Escolha a entrega</h3>
        <div class="pj-busca">
          <input type="search" aria-label="Buscar prancha, pessoa ou empresa" placeholder="Buscar prancha, pessoa ou empresa" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
        </div>
        <table class="pj-cad-tabela" data-testid="cad-entregas">
          <thead>
            <tr>
              <th>Data</th>
              <th>Prancha</th>
              <th>Revisão</th>
              <th>Quem recebeu</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => (
              <tr key={e.id} class={`pj-tocavel${alvoId === e.id ? ' marcada' : ''}${e.apagado ? ' inativa' : ''}`} onClick={() => setAlvoId(e.id)}>
                <td>{dataBR(String(e.data_evento))}</td>
                <td>
                  {dados.documentoPorId.get(String(e.documento_id))?.codigo ?? '?'}
                  {e.corrigida_por ? <span class={`pj-selo ${e.apagado ? 'des' : 'conf'}`}>{e.apagado ? 'anulada' : 'corrigida'}</span> : null}
                </td>
                <td>{rotuloRevisao(dados.revisaoPorId.get(String(e.revisao_id)))}</td>
                <td>
                  {dados.empresaPorId.get(String(e.empresa_id))?.nome ?? '?'}
                  {e.colaborador ? ` (${String(e.colaborador)})` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        {alvo ? <FormCorrecao key={`${alvo.id}:${String(alvo.corrigida_por ?? '')}`} ctx={ctx} entrega={alvo} anterior={correcaoDaEntrega(correcoes, alvo.id)} /> : <p class="pj-vazio">Escolha uma entrega na lista para corrigir.</p>}
        <h3>Correções registradas</h3>
        {historico.length === 0 ? (
          <p class="discreto">Nenhuma correção ainda.</p>
        ) : (
          <table class="pj-cad-tabela" data-testid="cad-historico">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Quem</th>
                <th>O que mudou</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((c) => (
                <tr key={c.id}>
                  <td>{dataHora(String(c.criado_em_dispositivo))}</td>
                  <td>{nomeDeQuem(c.usuario_id, dados.nomePorUsuario, usuario.id)}</td>
                  <td>{oQueMudou(ctx, original(String(c.entrega_id)), c)}</td>
                  <td class="discreto">{String(c.motivo ?? '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

/** "revisão: EX R03 → EX R04 · pessoa: Joao → João" (comparado com o registro original da entrega). */
function oQueMudou(ctx: Contexto, e: Linha | undefined, c: Linha): string {
  const { dados } = ctx
  const codigo = (id: unknown) => dados.documentoPorId.get(String(id))?.codigo ?? '?'
  if (c.anulada) return `${e ? codigo(e.documento_id) : 'entrega'}: cópia anulada`
  if (!e) return 'entrega corrigida'
  const partes: string[] = []
  if (String(e.empresa_id) !== String(c.empresa_id)) partes.push(`empresa: ${dados.empresaPorId.get(String(e.empresa_id))?.nome ?? '?'} → ${dados.empresaPorId.get(String(c.empresa_id))?.nome ?? '?'}`)
  if (String(e.colaborador ?? '') !== String(c.colaborador ?? '')) partes.push(`pessoa: ${String(e.colaborador ?? '—')} → ${String(c.colaborador ?? '—')}`)
  if (String(e.documento_id) !== String(c.documento_id)) partes.push(`prancha: ${codigo(e.documento_id)} → ${codigo(c.documento_id)}`)
  if (String(e.revisao_id) !== String(c.revisao_id)) partes.push(`revisão: ${rotuloRevisao(dados.revisaoPorId.get(String(e.revisao_id)))} → ${rotuloRevisao(dados.revisaoPorId.get(String(c.revisao_id)))}`)
  if (String(e.data_evento) !== String(c.data_evento)) partes.push(`data: ${dataBR(String(e.data_evento))} → ${dataBR(String(c.data_evento))}`)
  return `${codigo(c.documento_id)}: ${partes.join(' · ') || 'sem mudança nos dados'}`
}

function FormCorrecao({ ctx, entrega, anterior }: { ctx: Contexto; entrega: Linha; anterior?: Linha }) {
  const { dados, obra, usuario } = ctx
  const docId = String(entrega.documento_id)
  const [empresa, setEmpresa] = useState(String(entrega.empresa_id))
  const [pessoa, setPessoa] = useState(String(entrega.colaborador ?? ''))
  const [prancha, setPrancha] = useState(dados.documentoPorId.get(docId)?.codigo ?? '')
  const [revisao, setRevisao] = useState(String(entrega.revisao_id))
  const [data, setData] = useState(String(entrega.data_evento))
  const [anular, setAnular] = useState(!!entrega.apagado)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const doc = dados.documentos.find((d) => d.codigo === prancha.trim())
  const revisoes = doc ? (dados.revisoesDe.get(doc.id) ?? []).filter((r) => !r.apagado) : []
  // trocou a prancha: a revisão volta para a vigente dela
  useEffect(() => {
    if (doc && !revisoes.some((r) => r.id === revisao)) setRevisao(dados.vigentes.get(doc.id)?.id ?? revisoes[0]?.id ?? '')
  }, [doc?.id])

  const salvar = async (ev: Event) => {
    ev.preventDefault()
    if (!motivo.trim()) return setErro('Diga o motivo da correção.')
    if (!anular && !doc) return setErro('Prancha não encontrada.')
    if (!anular && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErro('Informe a data.')
    setErro('')
    const codigo = doc?.codigo ?? prancha
    if (!confirm(anular ? `Anular esta cópia de ${codigo}? O registro original continua guardado.` : `Registrar a correção da entrega de ${codigo}? O registro original continua guardado.`)) return
    setSalvando(true)
    await gravar(
      ctx,
      () =>
        registrarCorrecaoEntrega(
          obra.id,
          usuario.id,
          anular
            ? { entrega_id: entrega.id, anulada: true, motivo, substitui_id: anterior?.id }
            : {
                entrega_id: entrega.id,
                empresa_id: empresa,
                colaborador: pessoa,
                pessoa_id: pessoaPeloNome(dados.pessoas, empresa, pessoa)?.id ?? null,
                documento_id: doc!.id,
                revisao_id: revisao,
                data_evento: data,
                motivo,
                substitui_id: anterior?.id,
              },
        ),
      anular ? `Cópia anulada: ${codigo}.` : `Entrega corrigida: ${codigo}.`,
    )
    setSalvando(false)
  }

  return (
    <form class="pj-cad-form" data-testid="cad-form-correcao" noValidate onSubmit={salvar}>
      <h3>Corrigir esta entrega</h3>
      {anterior && <p class="discreto">Já corrigida em {dataHora(String(anterior.criado_em_dispositivo))}. A correção nova substitui aquela.</p>}
      <div class="pj-cad-campos">
        <Campo rotulo="Empresa">
          <select value={empresa} disabled={anular} onChange={(e) => setEmpresa(e.currentTarget.value)}>
            {dados.empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Quem recebeu">
          <input type="text" list="cad-pessoas-da-empresa" value={pessoa} disabled={anular} onInput={(e) => setPessoa(e.currentTarget.value)} />
        </Campo>
        <datalist id="cad-pessoas-da-empresa">
          {(dados.pessoas ?? [])
            .filter((p) => p.empresaId === empresa && !p.saiuEm)
            .map((p) => (
              <option key={p.id} value={p.nome} />
            ))}
        </datalist>
        <Campo rotulo="Prancha (código)">
          <input type="text" list="cad-codigos" value={prancha} disabled={anular} onInput={(e) => setPrancha(e.currentTarget.value)} />
        </Campo>
        <datalist id="cad-codigos">
          {dados.documentos.map((d) => (
            <option key={d.id} value={d.codigo} />
          ))}
        </datalist>
        <Campo rotulo="Revisão">
          <select value={revisao} disabled={anular || !doc} onChange={(e) => setRevisao(e.currentTarget.value)}>
            {revisoes.map((r) => (
              <option key={r.id} value={r.id}>
                {rotuloRevisao(r)}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Data da entrega">
          <input type="date" value={data} disabled={anular} onInput={(e) => setData(e.currentTarget.value)} />
        </Campo>
      </div>
      <label class="pj-cad-anular">
        <input type="checkbox" checked={anular} onChange={() => setAnular(!anular)} /> Esta cópia foi lançada a mais: anular
      </label>
      <p class="discreto">Cópia lançada a menos: registre a entrega que faltou, pela aba Entregar.</p>
      <Campo rotulo="Motivo (obrigatório)" erro={erro || undefined}>
        <input type="text" value={motivo} placeholder="ex.: revisão lançada errada" onInput={(e) => setMotivo(e.currentTarget.value)} />
      </Campo>
      <button type="submit" class="principal" disabled={salvando} data-testid="cad-registrar-correcao">
        {salvando ? 'Registrando…' : 'Registrar correção'}
      </button>
    </form>
  )
}
