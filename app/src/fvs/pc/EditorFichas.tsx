// FVS no computador, aba "Fichas" (pedaço A de docs/modulos/1_fvs_pc.md; respostas do Nicolas de 29/11/2026).
// Editar uma ficha publica uma REVISÃO NOVA (linha nova em fichas_modelo, com o motivo): a anterior fica inteira
// e o local já começado termina nela. À esquerda as fichas; no meio os itens editáveis (texto, etapa,
// descrição, incluir, tirar, ordem); à direita a diferença para a revisão vigente, o motivo e "Publicar"; embaixo
// o histórico das revisões (quem, quando, motivo e o quê). É cópia de trabalho da obra: a tela diz isso.
// Contas em editor_ficha.ts (com teste).
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Linha } from '../../nucleo/banco_local'
import { sincronizador } from '../../nucleo/servicos'
import { quemMarcou, textoDoErroDeGravacao, type DadosFvs } from '../dados'
import { dataHoraCompleta } from '../formato'
import type { ContextoFvs } from '../telas/ModuloFvs'
import {
  AVISO_COPIA_DE_TRABALHO,
  diferenca,
  itemNovo,
  LIMITES,
  linhaDaRevisao,
  MOTIVO_MAX,
  numerar,
  problemasDoRascunho,
  rascunhoDe,
  revisoesDe,
  textoDaMudanca,
  type ItemDoRascunho,
  type Rascunho,
} from './editor_ficha'
import { fichasVigentes, montarArvore } from './arvore'
import { podeConferirEmLote } from './ligado'

interface Props {
  ctx: ContextoFvs
  dados: DadosFvs
  aoGravar: (d: DadosFvs) => void
}

export function EditorFichas({ ctx, dados, aoGravar }: Props) {
  const { props } = ctx
  const pode = podeConferirEmLote(props.obra.papel)
  const vigentes = useMemo(() => fichasVigentes(dados.fichas), [dados.fichas])
  const [codigo, setCodigo] = useState(vigentes[0]?.codigo ?? '')
  const vigente = vigentes.find((f) => f.codigo === codigo)
  const revisoes = useMemo(() => revisoesDe(dados.fichas, codigo), [dados.fichas, codigo])
  // as linhas inteiras de fichas_modelo: tipo_modelo, motivo, quem e quando (o DadosFvs só traz o que a planta usa)
  const [linhas, setLinhas] = useState<Map<string, Linha>>(new Map())
  // Junta, não troca: uma leitura que demorou não apaga a linha recém-publicada (o PR #84 falhou no GitHub com a
  // revisão nova saindo "—, —" até a leitura chegar). fichas_modelo não apaga linha, então juntar é seguro.
  const juntarLinhas = (ls: readonly Linha[]) =>
    setLinhas((antes) => {
      const m = new Map(antes)
      for (const l of ls) m.set(l.id, l)
      return m
    })
  useEffect(() => {
    let vale = true
    void sincronizador.linhas('fichas_modelo', props.obra.id).then((ls) => {
      if (vale) juntarLinhas(ls)
    })
    return () => {
      vale = false
    }
  }, [dados.fichas, props.obra.id])
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [motivo, setMotivo] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null)

  const r = rascunho ?? (vigente ? rascunhoDe(vigente) : null)
  const itensNovos = useMemo(() => (r && vigente ? numerar(r, revisoes) : []), [r, vigente, revisoes])
  const mudancas = useMemo(() => (r && vigente ? diferenca(vigente, { titulo: r.titulo, itens: itensNovos }) : []), [r, vigente, itensNovos])
  const problemas = r && vigente ? problemasDoRascunho(r, vigente, motivo) : []
  // locais já começados na revisão vigente: terminam nela (regra de hoje, resposta 4 do Nicolas)
  const comecados = useMemo(() => {
    if (!vigente) return 0
    return montarArvore(dados, vigente)
      .flatMap((p) => p.grupos.flatMap((g) => g.locais))
      .filter((l) => l.ficha.id === vigente.id && l.vazios < l.ficha.itens.length).length
  }, [dados, vigente])

  const trocarFicha = (c: string) => {
    setCodigo(c)
    setRascunho(null)
    setMotivo('')
    setMsg(null)
  }
  const mudar = (f: (r: Rascunho) => Rascunho) => {
    if (r) setRascunho(f({ titulo: r.titulo, itens: [...r.itens] }))
  }
  const mudarItem = (k: number, campos: Partial<ItemDoRascunho>) =>
    mudar((x) => {
      x.itens[k] = { ...x.itens[k], ...campos }
      return x
    })
  const mover = (k: number, d: -1 | 1) =>
    mudar((x) => {
      const j = k + d
      if (j < 0 || j >= x.itens.length) return x
      ;[x.itens[k], x.itens[j]] = [x.itens[j], x.itens[k]]
      return x
    })
  const tirados = vigente && r ? vigente.itens.filter((i) => !r.itens.some((x) => x.n === i.n)) : []

  const publicar = async () => {
    if (!vigente || !r || problemas.length || !pode) return
    setGravando(true)
    try {
      const campos = linhaDaRevisao(
        {
          ...vigente,
          tipo_modelo: (linhas.get(vigente.id)?.tipo_modelo as string | null) ?? null,
        },
        r,
        revisoes,
        motivo,
      )
      // a linha gravada entra na tela antes da revisão aparecer na lista: quem, quando e motivo já na primeira vez
      juntarLinhas([await sincronizador.registrar('fichas_modelo', props.obra.id, props.usuario.id, campos)])
      aoGravar(await ctx.recarregar())
      setRascunho(null)
      setMotivo('')
      setMsg({
        texto: `Revisão ${String(campos.revisao)} publicada. Vale para os locais novos e os que ainda não começaram; os já começados terminam na revisão ${vigente.revisao}.`,
      })
    } catch (e) {
      setMsg({ texto: textoDoErroDeGravacao(e), erro: true })
    } finally {
      setGravando(false)
      setConfirmar(false)
    }
  }

  const quem = (usuarioId: unknown) => (typeof usuarioId === 'string' ? quemMarcou({ usuario_id: usuarioId }, dados, props.usuario.id) : '—')

  return (
    <div class="fp-editor" data-testid="fvs-pc-editor">
      <p class="fp-copia" role="note" data-testid="fvs-pc-copia">
        {AVISO_COPIA_DE_TRABALHO}
      </p>
      {msg && (
        <p class={msg.erro ? 'erro' : 'fp-ok'} role="status" data-testid="fvs-pc-editor-aviso">
          {msg.texto}
        </p>
      )}
      <div class="fp-grade">
        <nav class="fp-arvore" aria-label="Fichas da obra">
          <ul class="fp-fichas">
            {vigentes.map((f) => (
              <li key={f.codigo}>
                <button type="button" class={f.codigo === codigo ? 'on' : ''} aria-pressed={f.codigo === codigo} data-testid="fvs-pc-ficha-editar" onClick={() => trocarFicha(f.codigo)}>
                  <b>{f.codigo}</b>
                  <span>
                    {f.titulo} · rev. {f.revisao}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section class="fp-meio" aria-label="Itens da ficha">
          {r && vigente && (
            <>
              <label class="fp-campo">
                Título da ficha
                <input
                  data-testid="fvs-pc-titulo"
                  value={r.titulo}
                  maxLength={LIMITES.tituloFicha}
                  disabled={!pode}
                  onInput={(ev) =>
                    mudar((x) => ({
                      ...x,
                      titulo: (ev.target as HTMLInputElement).value,
                    }))
                  }
                />
              </label>
              <ol class="fp-itens-ed" data-testid="fvs-pc-itens">
                {r.itens.map((i, k) => (
                  <li key={i.chave} data-testid="fvs-pc-item">
                    <span class="fp-n-item">{i.n ?? 'novo'}</span>
                    <div class="fp-campos">
                      <input
                        aria-label="Etapa"
                        placeholder="Etapa"
                        value={i.etapa}
                        maxLength={LIMITES.etapa}
                        disabled={!pode}
                        onInput={(ev) =>
                          mudarItem(k, {
                            etapa: (ev.target as HTMLInputElement).value,
                          })
                        }
                      />
                      <input
                        aria-label={`Texto do item ${i.n ?? 'novo'}`}
                        placeholder="O que se confere"
                        value={i.titulo}
                        maxLength={LIMITES.titulo}
                        disabled={!pode}
                        data-testid="fvs-pc-item-texto"
                        onInput={(ev) =>
                          mudarItem(k, {
                            titulo: (ev.target as HTMLInputElement).value,
                          })
                        }
                      />
                      <textarea
                        aria-label="Descrição"
                        placeholder="Descrição (opcional)"
                        rows={1}
                        value={i.descricao ?? ''}
                        maxLength={LIMITES.descricao}
                        disabled={!pode}
                        onInput={(ev) =>
                          mudarItem(k, {
                            descricao: (ev.target as HTMLTextAreaElement).value,
                          })
                        }
                      />
                    </div>
                    <div class="fp-botoes-item">
                      <button type="button" aria-label="Subir" disabled={!pode || k === 0} onClick={() => mover(k, -1)}>
                        ↑
                      </button>
                      <button type="button" aria-label="Descer" disabled={!pode || k === r.itens.length - 1} onClick={() => mover(k, 1)}>
                        ↓
                      </button>
                      <button
                        type="button"
                        class="fv-link"
                        data-testid="fvs-pc-tirar"
                        disabled={!pode}
                        onClick={() =>
                          mudar((x) => ({
                            ...x,
                            itens: x.itens.filter((_, j) => j !== k),
                          }))
                        }
                      >
                        Tirar
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
              {tirados.length > 0 && (
                <div class="fp-tirados">
                  <b>Tirados nesta revisão</b>
                  {tirados.map((i) => (
                    <span key={i.n}>
                      <s>
                        {i.n}. {i.titulo}
                      </s>{' '}
                      <button
                        type="button"
                        class="fv-link"
                        disabled={!pode}
                        onClick={() =>
                          mudar((x) => ({
                            ...x,
                            itens: [...x.itens, { ...i, chave: `n${i.n}` }],
                          }))
                        }
                      >
                        Pôr de volta
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <button
                type="button"
                data-testid="fvs-pc-incluir"
                disabled={!pode}
                onClick={() =>
                  mudar((x) => ({
                    ...x,
                    itens: [...x.itens, itemNovo(x.itens.at(-1)?.etapa ?? '')],
                  }))
                }
              >
                + Incluir item
              </button>
            </>
          )}
        </section>

        <aside class="fp-lado" aria-label="Publicar revisão">
          <h2>Mudanças sobre a rev. {vigente?.revisao}</h2>
          {mudancas.length === 0 ? (
            <p class="discreto">Nenhuma mudança ainda.</p>
          ) : (
            <ul class="fp-mudancas" data-testid="fvs-pc-mudancas">
              {mudancas.map((m, k) => (
                <li key={k}>{textoDaMudanca(m)}</li>
              ))}
            </ul>
          )}
          <label class="fp-campo">
            Motivo da revisão
            <textarea data-testid="fvs-pc-motivo" rows={3} maxLength={MOTIVO_MAX} value={motivo} disabled={!pode} onInput={(ev) => setMotivo((ev.target as HTMLTextAreaElement).value)} />
          </label>
          {!pode && <p class="aviso">Só o engenheiro (gestor da obra) edita fichas.</p>}
          {mudancas.length > 0 && problemas.length > 0 && (
            <ul class="fp-problemas" data-testid="fvs-pc-problemas">
              {problemas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <button type="button" class="principal" data-testid="fvs-pc-publicar" disabled={!pode || !mudancas.length || problemas.length > 0 || gravando} onClick={() => setConfirmar(true)}>
            Publicar revisão nova…
          </button>

          <h2>Revisões</h2>
          <ol class="fp-revisoes" data-testid="fvs-pc-revisoes" reversed>
            {[...revisoes].reverse().map((f, k, lista) => {
              const l = linhas.get(f.id)
              const anterior = lista[k + 1]
              const oQue = anterior ? diferenca(anterior, f) : []
              return (
                <li key={f.id} data-testid="fvs-pc-revisao">
                  <b>
                    Rev. {f.revisao}
                    {k === 0 && ' (vigente)'}
                  </b>
                  <span class="discreto">
                    {quem(l?.usuario_id)}, {l?.criado_em_dispositivo ? dataHoraCompleta(String(l.criado_em_dispositivo)) : '—'}
                    {l?.origem === 'app' ? ' · no app' : ''}
                  </span>
                  {l?.motivo ? <span>Motivo: {String(l.motivo)}</span> : null}
                  {oQue.length > 0 && (
                    <details>
                      <summary>O que mudou ({oQue.length})</summary>
                      <ul>
                        {oQue.map((m, j) => (
                          <li key={j}>{textoDaMudanca(m)}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              )
            })}
          </ol>
        </aside>
      </div>

      {confirmar && vigente && (
        <div class="fp-fundo" role="dialog" aria-modal="true" aria-labelledby="fp-pub" data-testid="fvs-pc-confirmar-revisao">
          <div class="fp-caixa">
            <h2 id="fp-pub">Publicar a revisão nova de {vigente.codigo}?</h2>
            <p>
              {mudancas.length} {mudancas.length === 1 ? 'mudança' : 'mudanças'}. A revisão {vigente.revisao} fica inteira.{' '}
              {comecados > 0 ? (
                <>
                  <b>{comecados}</b> {comecados === 1 ? 'local já começado nela termina' : 'locais já começados nela terminam'} na revisão {vigente.revisao}; os outros abrem na nova.
                </>
              ) : (
                'Nenhum local começou nesta revisão: todos abrem na nova.'
              )}
            </p>
            <p class="discreto">{AVISO_COPIA_DE_TRABALHO}</p>
            <div class="fp-acoes">
              <button type="button" class="principal" data-testid="fvs-pc-publicar-sim" disabled={gravando} onClick={() => void publicar()}>
                Publicar
              </button>
              <button type="button" onClick={() => setConfirmar(false)}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
