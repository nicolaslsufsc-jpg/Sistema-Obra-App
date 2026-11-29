// FVS no computador (protótipo de 29/11/2026, desenho em docs/modulos/1_fvs_pc.md; pedido do Nicolas: "uma
// coisa mais completa no PC"). Três colunas: a árvore da obra (pavimento → grupo → local) com a situação de
// cada um na ficha escolhida (C), a tabela do que está em foco e, à direita, a conferência em lote (B) e os
// lotes já feitos, cada um com "Desfazer o lote". Grava pelas mesmas funções da planta (marcarLote,
// desfazerLote): cada local ganha o seu registro normal, com o mesmo lote_id. Sem tabela nova.
import { useMemo, useState } from 'preact/hooks'
import type { Linha } from '../../nucleo/banco_local'
import { desfazerLote, marcarLote, quemMarcou, textoDoErroDeGravacao, type Contexto, type DadosFvs } from '../dados'
import { dataHoraCompleta } from '../formato'
import { grupoDoAmbienteGuardado } from '../pacote'
import { nomeDaPeca } from '../comodos'
import { ROTULO_SITUACAO, type Situacao } from '../situacao'
import type { ContextoFvs } from '../telas/ModuloFvs'
import { fichaLembrada, lembrarFicha } from '../ficha_lembrada'
import { podeConferirEmLote, ROTULO_DO_LOTE, type ResultadoDoLote } from './ligado'
import { fichasVigentes, lotesDaObra, montarArvore, planoDoLote, type Contagem, type LocalNaArvore, type LoteDaObra, type PlanoDoLote } from './arvore'
import { DocumentosFvs } from './DocumentosFvs'
import { EditorFichas } from './EditorFichas'
import '../../telas/cabecalho.css'
import './fvs_pc.css'

const ORDEM: readonly Situacao[] = ['reprovado', 'andamento', 'concretagem', 'liberado', 'nada']

/** A barra de cores da contagem (vermelho, laranja, azul, verde, cinza) e o número de cada uma. */
function Barra({ c }: { c: Contagem }) {
  return (
    <span class="fp-barra" title={ORDEM.filter((s) => c[s]).map((s) => `${ROTULO_SITUACAO[s]}: ${c[s]}`).join(' · ')}>
      {ORDEM.map((s) => (c[s] ? <i key={s} class={`s-${s}`} style={{ flexGrow: c[s] }} /> : null))}
    </span>
  )
}

function Numeros({ c }: { c: Contagem }) {
  return (
    <span class="fp-num">
      {c.liberado + c.concretagem}/{c.total}
      {c.reprovado > 0 && <b class="fv-txt-r"> · {c.reprovado} NC</b>}
    </span>
  )
}

/** Caixa de marcar de um nível: marcada se todos estão, "meio" se alguns. */
function Escolha({ ids, escolhidos, trocar, rotulo }: { ids: readonly string[]; escolhidos: ReadonlySet<string>; trocar: (ids: readonly string[], ligar: boolean) => void; rotulo: string }) {
  const n = ids.filter((i) => escolhidos.has(i)).length
  return (
    <input
      type="checkbox"
      aria-label={rotulo}
      checked={n > 0 && n === ids.length}
      ref={(el) => {
        if (el) el.indeterminate = n > 0 && n < ids.length
      }}
      onClick={(ev) => ev.stopPropagation()}
      onChange={() => trocar(ids, n < ids.length)}
    />
  )
}

type Aba = 'locais' | 'fichas' | 'documentos'
const ABAS: ReadonlyArray<readonly [Aba, string]> = [
  ['locais', 'Por local e lote'],
  ['fichas', 'Fichas'],
  ['documentos', 'Documentos'],
]

type Pergunta = { tipo: 'lote'; plano: PlanoDoLote; itens: string[]; resultado: ResultadoDoLote } | { tipo: 'desfazer'; lote: LoteDaObra }

export function TelaFvsPc({ ctx }: { ctx: ContextoFvs }) {
  const { props, voltar } = ctx
  const [dados, setDados] = useState<DadosFvs>(ctx.dados)
  const [aba, setAba] = useState<Aba>('locais')
  const fichas = useMemo(() => fichasVigentes(dados.fichas).filter((f) => f.aplica_a.length), [dados.fichas])
  const [codigo, setCodigo] = useState(() => {
    const l = fichaLembrada(props.obra.id)
    return fichas.find((f) => f.codigo === l)?.codigo ?? fichas[0]?.codigo ?? ''
  })
  const ficha = fichas.find((f) => f.codigo === codigo)
  const arvore = useMemo(() => (ficha ? montarArvore(dados, ficha, grupoDoAmbienteGuardado, nomeDaPeca) : []), [dados, ficha])
  const localPorId = useMemo(() => new Map(arvore.flatMap((p) => p.grupos.flatMap((g) => g.locais.map((l) => [l.id, l] as const)))), [arvore])
  const [foco, setFoco] = useState<string | null>(null)
  const [escolhidos, setEscolhidos] = useState<ReadonlySet<string>>(new Set())
  const [itens, setItens] = useState<ReadonlySet<number> | null>(null)
  const [pergunta, setPergunta] = useState<Pergunta | null>(null)
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null)
  const [gravando, setGravando] = useState(false)
  // só o engenheiro (gestor ou admin) confere em lote (29/11); a tela já só abre para ele, e confere de novo aqui
  const loteLiberado = podeConferirEmLote(props.obra.papel)
  const lotes = useMemo(() => lotesDaObra(dados.eventosDe).slice(0, 20), [dados])

  const itensDaFicha = ficha?.itens.filter((i) => !i.parte) ?? []
  const itensEscolhidos = itens ?? new Set(itensDaFicha.map((i) => i.n))
  const etapas = [...new Set(itensDaFicha.map((i) => i.etapa))]

  const trocarFicha = (c: string) => {
    setCodigo(c)
    lembrarFicha(props.obra.id, c)
    setEscolhidos(new Set())
    setItens(null)
    setMsg(null)
  }
  const trocar = (ids: readonly string[], ligar: boolean) => {
    const n = new Set(escolhidos)
    for (const i of ids) {
      if (ligar) n.add(i)
      else n.delete(i)
    }
    setEscolhidos(n)
  }
  const trocarItens = (ns: readonly number[], ligar: boolean) => {
    const n = new Set(itensEscolhidos)
    for (const i of ns) {
      if (ligar) n.add(i)
      else n.delete(i)
    }
    setItens(n)
  }

  // o que está em foco no meio: um pavimento ou um grupo (sem foco, o primeiro pavimento)
  const emFoco = useMemo(() => {
    for (const p of arvore) {
      if (!foco || p.id === foco) return { titulo: p.nome, locais: p.grupos.flatMap((g) => g.locais.map((l) => ({ l, grupo: g.nome }))) }
      for (const g of p.grupos) if (g.chave === foco) return { titulo: `${p.nome} · ${g.nome}`, locais: g.locais.map((l) => ({ l, grupo: g.nome })) }
    }
    return null
  }, [arvore, foco])

  const c: Contexto = { obraId: props.obra.id, usuarioId: props.usuario.id, plantaId: null, areas: dados.areaPorId }
  const eventosDe = (id: string) => dados.eventosDe.get(id) ?? []
  const quem = (usuarioId: string) => quemMarcou({ usuario_id: usuarioId }, dados, props.usuario.id)
  const hora = (iso: string) => dataHoraCompleta(iso)

  const pedirLote = () => {
    const locais = [...escolhidos].map((i) => localPorId.get(i)).filter((l): l is LocalNaArvore => !!l)
    const plano = planoDoLote(locais, itensEscolhidos, eventosDe)
    const titulos = itensDaFicha.filter((i) => itensEscolhidos.has(i.n)).map((i) => `${i.n}. ${i.titulo}`)
    setPergunta({ tipo: 'lote', plano, itens: titulos, resultado: 'C' })
  }

  const gravarLote = async (plano: PlanoDoLote, resultado: ResultadoDoLote) => {
    if (!loteLiberado) return
    setGravando(true)
    try {
      const lote = crypto.randomUUID()
      const pecas = plano.porLocal.map(({ local }) => ({ id: local.id, ficha: local.ficha, eventos: eventosDe(local.id) }))
      const gravados = await marcarLote(c, pecas, null, resultado, lote, undefined, itensEscolhidos)
      setDados(await ctx.recarregar())
      setEscolhidos(new Set())
      setMsg({ texto: `Lote gravado: ${gravados.length} ${gravados.length === 1 ? 'marcação' : 'marcações'} ${resultado} em ${plano.porLocal.length} ${plano.porLocal.length === 1 ? 'local' : 'locais'}.` })
    } catch (e) {
      setMsg({ texto: textoDoErroDeGravacao(e), erro: true })
    } finally {
      setGravando(false)
      setPergunta(null)
    }
  }

  const desfazer = async (lote: LoteDaObra) => {
    setGravando(true)
    try {
      // o registro novo aponta para o mesmo lugar da marcação do lote (área de laje em area_id)
      const linhas = lote.vigentes.map((e) => ({ ...e, ...(dados.areaPorId.has(e.elemento_id) ? { area_id: e.elemento_id, elemento_id: null } : {}) }) as unknown as Linha)
      const gravados = await desfazerLote(c, linhas, eventosDe)
      setDados(await ctx.recarregar())
      setMsg({ texto: `Lote desfeito: ${gravados.length} ${gravados.length === 1 ? 'item voltou' : 'itens voltaram'} a ficar sem marcação. Os itens que mudaram depois do lote ficaram como estão.` })
    } catch (e) {
      setMsg({ texto: textoDoErroDeGravacao(e), erro: true })
    } finally {
      setGravando(false)
      setPergunta(null)
    }
  }

  return (
    <main class="tela fv-inicio fp-tela" data-testid="fvs-pc">
      <header class="so-cabecalho fv-topo-inicio">
        <button type="button" class="fv-voltar so-cab-voltar" onClick={voltar} aria-label="Voltar">
          <span aria-hidden="true">‹</span>
        </button>
        <div class="so-cab-titulo">
          <h1>FVS no computador</h1>
          <p class="discreto">A obra por local, a conferência em lote, as fichas e os documentos</p>
        </div>
      </header>

      <nav class="fp-abas" role="tablist" aria-label="FVS no computador">
        {ABAS.map(([id, nome]) => (
          <button key={id} type="button" role="tab" aria-selected={aba === id} class={aba === id ? 'on' : ''} data-testid={`fvs-pc-aba-${id}`} onClick={() => setAba(id)}>
            {nome}
          </button>
        ))}
      </nav>
      {aba === 'fichas' && <EditorFichas ctx={ctx} dados={dados} aoGravar={setDados} />}
      {aba === 'documentos' && <DocumentosFvs ctx={ctx} dados={dados} />}
      {aba === 'locais' && (
        <>
          <div class="fp-barra-topo">
            <label>
              Ficha{' '}
              <select data-testid="fvs-pc-ficha" value={codigo} onChange={(ev) => trocarFicha((ev.target as HTMLSelectElement).value)}>
                {fichas.map((f) => (
                  <option key={f.codigo} value={f.codigo}>
                    {f.codigo} · {f.titulo} (rev. {f.revisao})
                  </option>
                ))}
              </select>
            </label>
            <span class="fp-legenda">
              {ORDEM.map((s) => (
                <span key={s}>
                  <i class={`s-${s}`} /> {ROTULO_SITUACAO[s]}
                </span>
              ))}
            </span>
          </div>
          {msg && (
            <p class={msg.erro ? 'erro' : 'fp-ok'} role="status" data-testid="fvs-pc-aviso">
              {msg.texto}
            </p>
          )}

          <div class="fp-grade">
            <nav class="fp-arvore" aria-label="A obra por local" data-testid="fvs-pc-arvore">
              {arvore.length === 0 && <p class="discreto">Nenhum local desta ficha neste aparelho.</p>}
              {arvore.map((p) => {
                const idsPav = p.grupos.flatMap((g) => g.locais.map((l) => l.id))
                return (
                  <details key={p.id} open data-testid="fvs-pc-pavimento">
                    <summary class={foco === p.id ? 'on' : ''} onClick={() => setFoco(p.id)}>
                      <Escolha ids={idsPav} escolhidos={escolhidos} trocar={trocar} rotulo={`Escolher ${p.nome} inteiro`} />
                      <span class="fp-nome">{p.nome}</span>
                      <Numeros c={p.conta} />
                      <Barra c={p.conta} />
                    </summary>
                    {p.grupos.map((g) => (
                      <details key={g.chave} data-testid="fvs-pc-grupo" data-grupo={g.nome}>
                        <summary class={foco === g.chave ? 'on' : ''} onClick={() => setFoco(g.chave)}>
                          <Escolha ids={g.locais.map((l) => l.id)} escolhidos={escolhidos} trocar={trocar} rotulo={`Escolher ${g.nome} inteiro`} />
                          <span class="fp-nome">{g.nome}</span>
                          <Numeros c={g.conta} />
                          <Barra c={g.conta} />
                        </summary>
                        <ul>
                          {g.locais.map((l) => (
                            <li key={l.id}>
                              <label>
                                <input type="checkbox" checked={escolhidos.has(l.id)} onChange={() => trocar([l.id], !escolhidos.has(l.id))} />
                                <i class={`fp-ponto s-${l.situacao}`} aria-hidden="true" />
                                <span class="fp-nome">{l.nome}</span>
                              </label>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ))}
                  </details>
                )
              })}
            </nav>

            <section class="fp-meio" aria-label="Locais em foco">
              {emFoco && (
                <>
                  <h2>{emFoco.titulo}</h2>
                  <table class="fp-tabela" data-testid="fvs-pc-tabela">
                    <thead>
                      <tr>
                        <th scope="col">Local</th>
                        <th scope="col">Grupo</th>
                        <th scope="col">Situação</th>
                        <th scope="col" class="fp-n">Sem marcação</th>
                        <th scope="col">Última marcação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {emFoco.locais.map(({ l, grupo }) => (
                        <tr key={l.id} class={escolhidos.has(l.id) ? 'on' : ''} data-testid="fvs-pc-linha">
                          <td>
                            <label>
                              <input type="checkbox" checked={escolhidos.has(l.id)} onChange={() => trocar([l.id], !escolhidos.has(l.id))} /> {l.nome}
                            </label>
                          </td>
                          <td>{grupo}</td>
                          <td>
                            <i class={`fp-ponto s-${l.situacao}`} aria-hidden="true" /> {ROTULO_SITUACAO[l.situacao]}
                            {l.ficha.revisao !== ficha?.revisao && <span class="discreto"> · rev. {l.ficha.revisao}</span>}
                            {l.comFichaAberta && <span class="discreto"> · ficha aberta</span>}
                          </td>
                          <td class="fp-n">{l.vazios}</td>
                          <td>
                            {l.ultima ? (
                              <>
                                {quem(l.ultima.usuario_id)}, {hora(l.ultima.criado_em_dispositivo)}
                                {l.ultima.lote_id && <span class="fp-etiqueta">em lote</span>}
                              </>
                            ) : (
                              <span class="discreto">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </section>

            <aside class="fp-lado" aria-label="Conferir em lote">
              <h2>Conferir em lote</h2>
              <p data-testid="fvs-pc-escolhidos">
                <b>{escolhidos.size}</b> {escolhidos.size === 1 ? 'local escolhido' : 'locais escolhidos'}
              </p>
              <p class="discreto">Em lote só conforme (C) ou não se aplica (NA), um dos dois por lote, nos itens ainda sem marcação. Reprovação nunca em lote: uma a uma, na planta, com o motivo.</p>
              {!loteLiberado && (
                <p class="aviso" data-testid="fvs-pc-sem-lote">
                  Só o engenheiro (gestor da obra) confere em lote.
                </p>
              )}
              <fieldset class="fp-itens">
                <legend>Itens</legend>
                {etapas.map((et) => {
                  const ns = itensDaFicha.filter((i) => i.etapa === et).map((i) => i.n)
                  const todos = ns.every((n) => itensEscolhidos.has(n))
                  return (
                    <div key={et}>
                      <label class="fp-etapa">
                        <input type="checkbox" checked={todos} onChange={() => trocarItens(ns, !todos)} /> {et || 'Sem etapa'}
                      </label>
                      {itensDaFicha
                        .filter((i) => i.etapa === et)
                        .map((i) => (
                          <label key={i.n} class="fp-item">
                            <input type="checkbox" checked={itensEscolhidos.has(i.n)} onChange={() => trocarItens([i.n], !itensEscolhidos.has(i.n))} /> {i.n}. {i.titulo}
                          </label>
                        ))}
                    </div>
                  )
                })}
              </fieldset>
              <button type="button" class="principal" data-testid="fvs-pc-lote" disabled={!loteLiberado || !escolhidos.size || !itensEscolhidos.size || gravando} onClick={pedirLote}>
                Conferir em lote…
              </button>

              <h2>Lotes da obra</h2>
              {lotes.length === 0 && <p class="discreto">Nenhum lote ainda.</p>}
              <ul class="fp-lotes" data-testid="fvs-pc-lotes">
                {lotes.map((l) => (
                  <li key={l.id} data-testid="fvs-pc-lote-feito">
                    <b>
                      Em lote por {quem(l.usuarioId)}, {hora(l.quando)}
                    </b>
                    <span class="discreto">
                      {l.resultados.join(' e ')} ·{' '}
                      {l.fichaIds.map((f) => dados.fichaPorId.get(f)?.codigo ?? '?').join(', ')} · {l.locais} {l.locais === 1 ? 'local' : 'locais'} · {l.marcacoes} {l.marcacoes === 1 ? 'marcação' : 'marcações'}
                      {l.desfeito && ' · desfeito'}
                    </span>
                    {l.vigentes.length > 0 && (
                      <button type="button" class="fv-link" data-testid="fvs-pc-desfazer" disabled={gravando} onClick={() => setPergunta({ tipo: 'desfazer', lote: l })}>
                        Desfazer o lote ({l.vigentes.length})
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          {pergunta && (
            <div class="fp-fundo" role="dialog" aria-modal="true" aria-labelledby="fp-pergunta" data-testid="fvs-pc-confirmar">
              <div class="fp-caixa">
                {pergunta.tipo === 'lote' ? (
                  <>
                    <h2 id="fp-pergunta">Gravar em lote?</h2>
                    <fieldset class="fp-resultado" data-testid="fvs-pc-resultado">
                      <legend>Marcar como</legend>
                      {(['C', 'NA'] as const).map((r) => (
                        <label key={r}>
                          <input type="radio" name="fp-resultado" value={r} checked={pergunta.resultado === r} onChange={() => setPergunta({ ...pergunta, resultado: r })} /> {ROTULO_DO_LOTE[r]}
                        </label>
                      ))}
                    </fieldset>
                    <p>
                      <b>{pergunta.plano.marcacoes}</b> {pergunta.plano.marcacoes === 1 ? 'marcação' : 'marcações'} em <b>{pergunta.plano.porLocal.length}</b>{' '}
                      {pergunta.plano.porLocal.length === 1 ? 'local' : 'locais'}, na ficha {codigo}. Cada local ganha o seu registro, com a marca "em lote por {quem(props.usuario.id)}".
                    </p>
                    <details>
                      <summary>Itens ({pergunta.itens.length})</summary>
                      <ul>
                        {pergunta.itens.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </details>
                    <details>
                      <summary>Locais ({pergunta.plano.porLocal.length})</summary>
                      <ul>
                        {pergunta.plano.porLocal.map(({ local, itens: ns }) => (
                          <li key={local.id}>
                            {local.nome}: {ns.length} {ns.length === 1 ? 'item' : 'itens'}
                          </li>
                        ))}
                      </ul>
                    </details>
                    {pergunta.plano.comFichaAberta.length > 0 && (
                      <p class="aviso">
                        {pergunta.plano.comFichaAberta.length} com ficha aberta no sistema oficial {pergunta.plano.comFichaAberta.length === 1 ? 'fica' : 'ficam'} de fora: marque na planta.
                      </p>
                    )}
                    {pergunta.plano.nadaAMarcar.length > 0 && (
                      <p class="discreto">
                        {pergunta.plano.nadaAMarcar.length} {pergunta.plano.nadaAMarcar.length === 1 ? 'local já tem' : 'locais já têm'} esses itens marcados e não {pergunta.plano.nadaAMarcar.length === 1 ? 'muda' : 'mudam'}.
                      </p>
                    )}
                    <div class="fp-acoes">
                      <button type="button" class="principal" data-testid="fvs-pc-gravar" disabled={!loteLiberado || !pergunta.plano.marcacoes || gravando} onClick={() => void gravarLote(pergunta.plano, pergunta.resultado)}>
                        Gravar {pergunta.resultado} em {pergunta.plano.porLocal.length} {pergunta.plano.porLocal.length === 1 ? 'local' : 'locais'}
                      </button>
                      <button type="button" onClick={() => setPergunta(null)}>
                        Cancelar
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 id="fp-pergunta">Desfazer o lote?</h2>
                    <p>
                      Lote de {quem(pergunta.lote.usuarioId)}, {hora(pergunta.lote.quando)}: <b>{pergunta.lote.vigentes.length}</b> {pergunta.lote.vigentes.length === 1 ? 'item volta' : 'itens voltam'} a
                      ficar sem marcação. Nada se apaga: fica um registro novo em cada item, com o mesmo lote.
                    </p>
                    <div class="fp-acoes">
                      <button type="button" class="principal" data-testid="fvs-pc-desfazer-sim" disabled={gravando} onClick={() => void desfazer(pergunta.lote)}>
                        Desfazer o lote
                      </button>
                      <button type="button" onClick={() => setPergunta(null)}>
                        Cancelar
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}
