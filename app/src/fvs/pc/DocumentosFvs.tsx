// FVS no computador, aba "Documentos" (pedaço D de docs/modulos/1_fvs_pc.md; resposta 6 do Nicolas, 29/11/2026).
// Duas abas: "Pastas" (obra → pavimento → grupo → ficha, com os documentos que dá para tirar em cada pasta e os
// já emitidos nela) e "Emitidos" (a lista de tudo o que saiu, com filtro por tipo, pessoa e dia, e "Gerar de
// novo"). Cada PDF tirado vira uma linha em fvs_documentos_emitidos (o quê, filtro, até quando; quem e quando
// pelo núcleo). O arquivo não é guardado: "Gerar de novo" monta o mesmo documento com o mesmo filtro e o mesmo
// "até quando". O PDF é a folha padrão (rodapé "VIGA · FVS"), pelo Imprimir do navegador.
import { useEffect, useMemo, useState } from 'preact/hooks'
import { sincronizador } from '../../nucleo/servicos'
import { imprimirFolha, quemGera } from '../../telas/ExportarPdf'
import { dataHoraBR } from '../../telas/folha_pdf'
import { nomeDaPeca } from '../comodos'
import { textoDoErroDeGravacao, type DadosFvs } from '../dados'
import { grupoDoAmbienteGuardado } from '../pacote'
import { ROTULO_SITUACAO, type EventoFvs } from '../situacao'
import type { ContextoFvs } from '../telas/ModuloFvs'
import { TABELAS_FVS_DOCUMENTOS } from '../tabelas'
import {
  emitidosDaPasta,
  emitidosDasLinhas,
  folhaDoDocumento,
  linhaDoEmitido,
  NOME_DO_TIPO,
  pastasDaObra,
  tituloDoDocumento,
  type Documento,
  type DocumentoEmitido,
  type FiltroDocumento,
  type TipoDocumento,
} from './documentos'

const TABELA = TABELAS_FVS_DOCUMENTOS[0]
type Pasta = { pavimento_id: string; grupo?: string; codigo?: string }
const mesmaPasta = (a: Pasta | null, b: Pasta) => !!a && a.pavimento_id === b.pavimento_id && a.grupo === b.grupo && a.codigo === b.codigo
const dois = (n: number) => String(n).padStart(2, '0')
/** O dia (na hora do aparelho) no formato do campo de data: "2026-11-29". */
const dia = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
}

export function DocumentosFvs({ ctx, dados }: { ctx: ContextoFvs; dados: DadosFvs }) {
  const { props } = ctx
  const [aba, setAba] = useState<'pastas' | 'emitidos'>('pastas')
  const pastas = useMemo(() => pastasDaObra(dados, { grupoDe: grupoDoAmbienteGuardado, nomeDe: nomeDaPeca }), [dados])
  const [pasta, setPasta] = useState<Pasta | null>(() => (pastas[0] ? { pavimento_id: pastas[0].id } : null))
  const [emitidos, setEmitidos] = useState<DocumentoEmitido[]>([])
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroQuem, setFiltroQuem] = useState('')
  const [filtroDia, setFiltroDia] = useState('')

  const lerEmitidos = async () => setEmitidos(emitidosDasLinhas(await sincronizador.linhas(TABELA, props.obra.id)))
  useEffect(() => {
    void lerEmitidos()
  }, [props.obra.id])

  const fichaPorId = (id: string) => dados.fichaPorId.get(id)
  const quemDoEvento = (e: Pick<EventoFvs, 'usuario_id' | 'verificado_por'>) =>
    e.verificado_por || dados.nomePorUsuario.get(e.usuario_id) || (e.usuario_id === props.usuario.id ? 'você' : 'outra pessoa')
  // quem emitiu, como sai no cabeçalho do PDF (o mesmo texto ao gerar de novo)
  const quemEmitiu = async (usuarioId: string) => dados.nomePorUsuario.get(usuarioId) || (usuarioId === props.usuario.id ? await quemGera(props.usuario) : 'outra pessoa')
  const ajuda = { grupoDe: grupoDoAmbienteGuardado, nomeDe: nomeDaPeca, quem: quemDoEvento }

  const imprimir = async (doc: Documento, usuarioId: string) => {
    const folha = folhaDoDocumento(dados, doc, ajuda)
    await imprimirFolha(folha, props.obra, await quemEmitiu(usuarioId), new Date(doc.ate))
  }

  const emitir = async (tipo: TipoDocumento, filtro: FiltroDocumento) => {
    setOcupado(true)
    setMsg(null)
    try {
      const doc: Documento = { tipo, filtro, titulo: tituloDoDocumento(tipo, filtro, dados, nomeDaPeca), ate: new Date().toISOString() }
      // monta antes de gravar: documento que não sai não entra na lista
      folhaDoDocumento(dados, doc, ajuda)
      await sincronizador.registrar(TABELA, props.obra.id, props.usuario.id, linhaDoEmitido(doc))
      await lerEmitidos()
      setMsg({ texto: `Emitido: ${doc.titulo}. No Imprimir, escolha "Salvar como PDF".` })
      await imprimir(doc, props.usuario.id)
    } catch (e) {
      setMsg({ texto: textoDoErroDeGravacao(e), erro: true })
    } finally {
      setOcupado(false)
    }
  }

  const deNovo = async (d: DocumentoEmitido) => {
    setOcupado(true)
    setMsg(null)
    try {
      await imprimir(d, d.usuario_id)
      setMsg({ texto: `Gerado de novo, igual: ${d.titulo} (retrato até ${dataHoraBR(new Date(d.ate))}).` })
    } catch (e) {
      setMsg({ texto: e instanceof Error ? e.message : String(e), erro: true })
    } finally {
      setOcupado(false)
    }
  }

  const quemDoEmitido = (id: string) => dados.nomePorUsuario.get(id) || (id === props.usuario.id ? 'você' : 'outra pessoa')

  function ListaDeEmitidos({ lista, testid }: { lista: readonly DocumentoEmitido[]; testid: string }) {
    if (!lista.length) return <p class="discreto">Nada emitido aqui ainda.</p>
    return (
      <table class="fp-tabela" data-testid={testid}>
        <thead>
          <tr>
            <th scope="col">Emitido</th>
            <th scope="col">Quem</th>
            <th scope="col">Documento</th>
            <th scope="col">Retrato até</th>
            <th scope="col">Ação</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((d) => (
            <tr key={d.id} data-testid="fvs-pc-emitido">
              <td>{dataHoraBR(new Date(d.criado_em_dispositivo))}</td>
              <td>{quemDoEmitido(d.usuario_id)}</td>
              <td>
                <span class="fp-etiqueta">{NOME_DO_TIPO[d.tipo] ?? d.tipo}</span> {d.titulo}
              </td>
              <td>{dataHoraBR(new Date(d.ate))}</td>
              <td>
                <button type="button" class="fv-link" data-testid="fvs-pc-de-novo" disabled={ocupado} onClick={() => void deNovo(d)}>
                  Gerar de novo
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  // o que está na pasta escolhida
  const pav = pastas.find((p) => p.id === pasta?.pavimento_id)
  const grupo = pav?.grupos.find((g) => g.nome === pasta?.grupo)
  const fichaDaPasta = grupo?.fichas.find((f) => f.ficha.codigo === pasta?.codigo)
  const daPasta = pasta ? emitidosDaPasta(emitidos, pasta, fichaPorId) : []
  const tituloDaPasta = [pav?.nome, grupo?.nome, fichaDaPasta ? `${fichaDaPasta.ficha.codigo} rev. ${fichaDaPasta.ficha.revisao}` : ''].filter(Boolean).join(' / ')

  const pessoas = [...new Set(emitidos.map((d) => d.usuario_id))]
  const filtrados = emitidos.filter((d) => (!filtroTipo || d.tipo === filtroTipo) && (!filtroQuem || d.usuario_id === filtroQuem) && (!filtroDia || dia(d.criado_em_dispositivo) === filtroDia))

  const Pastinha = ({ p, nome, testid }: { p: Pasta; nome: string; testid: string }) => (
    <button type="button" class={`fp-pasta${mesmaPasta(pasta, p) ? ' on' : ''}`} aria-pressed={mesmaPasta(pasta, p)} data-testid={testid} onClick={() => setPasta(p)}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
        <path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      </svg>
      {nome}
    </button>
  )

  return (
    <div class="fp-docs" data-testid="fvs-pc-documentos">
      <nav class="fp-subabas" role="tablist" aria-label="Documentos">
        <button type="button" role="tab" aria-selected={aba === 'pastas'} class={aba === 'pastas' ? 'on' : ''} data-testid="fvs-pc-docs-pastas" onClick={() => setAba('pastas')}>
          Pastas
        </button>
        <button type="button" role="tab" aria-selected={aba === 'emitidos'} class={aba === 'emitidos' ? 'on' : ''} data-testid="fvs-pc-docs-emitidos" onClick={() => setAba('emitidos')}>
          Emitidos ({emitidos.length})
        </button>
      </nav>
      <p class="discreto">
        O PDF não fica guardado: fica a lista do que saiu (o quê, de onde, até que hora, quem e quando). "Gerar de novo" monta o mesmo documento, igual. No Imprimir, "Salvar como PDF".
      </p>
      {msg && (
        <p class={msg.erro ? 'erro' : 'fp-ok'} role="status" data-testid="fvs-pc-docs-aviso">
          {msg.texto}
        </p>
      )}

      {aba === 'pastas' ? (
        <div class="fp-grade fp-grade-2">
          <nav class="fp-arvore" aria-label="Pastas da obra" data-testid="fvs-pc-pastas">
            <p class="fp-raiz">
              <b>{props.obra.codigo}</b> · {props.obra.nome}
            </p>
            {pastas.length === 0 && <p class="discreto">Nenhum local com ficha neste aparelho.</p>}
            {pastas.map((p) => (
              <details key={p.id} open>
                <summary>
                  <Pastinha p={{ pavimento_id: p.id }} nome={p.nome} testid="fvs-pc-pasta-pavimento" />
                </summary>
                {p.grupos.map((g) => (
                  <details key={g.chave} class="fp-sub">
                    <summary>
                      <Pastinha p={{ pavimento_id: p.id, grupo: g.nome }} nome={g.nome} testid="fvs-pc-pasta-grupo" />
                    </summary>
                    <ul>
                      {g.fichas.map((f) => (
                        <li key={f.chave}>
                          <Pastinha p={{ pavimento_id: p.id, grupo: g.nome, codigo: f.ficha.codigo }} nome={`${f.ficha.codigo} · ${f.ficha.titulo}`} testid="fvs-pc-pasta-ficha" />
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </details>
            ))}
          </nav>

          <section class="fp-meio" aria-label="Documentos da pasta">
            {pav && (
              <>
                <h2 data-testid="fvs-pc-pasta-titulo">{tituloDaPasta}</h2>
                <h3>Para tirar agora</h3>
                <ul class="fp-docs-lista" data-testid="fvs-pc-para-tirar">
                  {!grupo &&
                    pav.fichas.map((f) => (
                      <li key={f.id}>
                        <span>
                          {NOME_DO_TIPO.pavimento} · {f.codigo} rev. {f.revisao}
                        </span>
                        <button type="button" data-testid="fvs-pc-gerar" disabled={ocupado} onClick={() => void emitir('pavimento', { ficha_id: f.id, pavimento_id: pav.id })}>
                          Gerar PDF
                        </button>
                      </li>
                    ))}
                  {grupo &&
                    (fichaDaPasta ? [fichaDaPasta] : grupo.fichas).map((f) => (
                      <li key={f.chave}>
                        <span>
                          {NOME_DO_TIPO.grupo} · {f.ficha.codigo} rev. {f.ficha.revisao}
                        </span>
                        <button type="button" data-testid="fvs-pc-gerar" disabled={ocupado} onClick={() => void emitir('grupo', { ficha_id: f.ficha.id, pavimento_id: pav.id, grupo: grupo.nome })}>
                          Gerar PDF
                        </button>
                      </li>
                    ))}
                  {fichaDaPasta &&
                    fichaDaPasta.locais.map((l) => (
                      <li key={l.id} data-testid="fvs-pc-doc-local">
                        <span>
                          <i class={`fp-ponto s-${l.situacao}`} aria-hidden="true" /> {l.nome} <span class="discreto">· {ROTULO_SITUACAO[l.situacao]}</span>
                        </span>
                        <span class="fp-docs-acoes">
                          <button
                            type="button"
                            data-testid="fvs-pc-gerar-ficha"
                            disabled={ocupado}
                            onClick={() => void emitir('ficha_local', { ficha_id: fichaDaPasta.ficha.id, pavimento_id: pav.id, grupo: grupo!.nome, local_id: l.id })}
                          >
                            Ficha
                          </button>
                          <button
                            type="button"
                            data-testid="fvs-pc-gerar-historico"
                            disabled={ocupado}
                            onClick={() => void emitir('historico_local', { ficha_id: fichaDaPasta.ficha.id, pavimento_id: pav.id, grupo: grupo!.nome, local_id: l.id })}
                          >
                            Histórico
                          </button>
                        </span>
                      </li>
                    ))}
                </ul>
                <h3>Emitidos nesta pasta</h3>
                <ListaDeEmitidos lista={daPasta} testid="fvs-pc-emitidos-pasta" />
              </>
            )}
          </section>
        </div>
      ) : (
        <section aria-label="Documentos emitidos">
          <div class="fp-filtros">
            <label>
              Tipo{' '}
              <select data-testid="fvs-pc-filtro-tipo" value={filtroTipo} onChange={(ev) => setFiltroTipo((ev.target as HTMLSelectElement).value)}>
                <option value="">Todos</option>
                {(Object.keys(NOME_DO_TIPO) as TipoDocumento[]).map((t) => (
                  <option key={t} value={t}>
                    {NOME_DO_TIPO[t]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quem{' '}
              <select value={filtroQuem} onChange={(ev) => setFiltroQuem((ev.target as HTMLSelectElement).value)}>
                <option value="">Todos</option>
                {pessoas.map((u) => (
                  <option key={u} value={u}>
                    {quemDoEmitido(u)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Dia <input type="date" value={filtroDia} onInput={(ev) => setFiltroDia((ev.target as HTMLInputElement).value)} />
            </label>
          </div>
          <ListaDeEmitidos lista={filtrados} testid="fvs-pc-emitidos" />
        </section>
      )}
    </div>
  )
}
