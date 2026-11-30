// Detalhe hidrossanitário do cômodo (docs/modulos/7_instalacoes_detalhe_hidro.md; respostas do Nicolas de 30/11/2026).
// Abre por cima da planta, pelo botão "Conferir no detalhe (x de y OK)" do painel do cômodo. A conta fica em
// detalhe_hidro.ts.
//
// - A planta ampliada (água ou esgoto, conforme a ficha: resposta 4) com os pontos por cima. O toque é o mesmo da planta
//   de pontos (ciclo_do_toque.ts): 1º OK, 2º errado (pede a observação e o Confirmar), 3º tira a verificação. Só OK ou
//   errado; a altura aparece só como informação (resposta 3).
// - O isométrico fica embaixo, só para ver (resposta 2).
// - O registro vai em fvs_eventos.barra_id = o id do ponto NESTE cômodo (pontos_detalhe), com planta_id = a planta de
//   ambientes, no item da ficha com "pontos": "hidro" ou "sanitario". Sem migração.
// - "Ampliar": a imagem cresce dentro da caixa (rola com o dedo); os pontos ficam do mesmo tamanho para o dedo.
import { useMemo, useRef, useState } from 'preact/hooks'
import { passoDoToque } from '../ciclo_do_toque'
import { situacaoDaBarra, observacaoDaBarra } from '../barras'
import { marcarPelosFuros, type Contexto } from '../dados'
import {
  avancoDoDetalhe,
  isometricosDoDetalhe,
  itemDoPontoDoDetalhe,
  nomeDoPontoDoDetalhe,
  plantasDoDetalhe,
  pontosQueAFichaConfere,
  textoDoAvancoDoDetalhe,
  type PontoDoDetalhe,
} from '../detalhe_hidro'
import type { ElementoPacote, PacoteAberto } from '../pacote'
import { daFichaAberta, type EventoFvs, type Ficha, type Situacao } from '../situacao'
import type { Linha } from '../../nucleo/banco_local'
import './detalhe_hidro.css'

interface Props {
  peca: ElementoPacote
  pacote: PacoteAberto
  /** a ficha escolhida no painel (água ou esgoto) */
  ficha: Ficha | undefined
  c: Contexto
  eventosDe: (barraId: string) => readonly EventoFvs[]
  /** a fila de gravação da planta (o registro novo entra direto nos dados da tela) */
  executar: (passo: (eventosDe: (id: string) => EventoFvs[]) => Promise<Linha | Linha[] | void>) => Promise<unknown>
  pode: boolean
  avisar: (t: string) => void
  aoZoom: (src: string) => void
  aoFechar: () => void
}

/** o que o ponto mostra: a situação gravada, ou "em edição" enquanto a caixa do "errado" dele está aberta */
type Vista = Situacao | 'editando'
const ROTULO: Record<Vista, string> = {
  liberado: 'OK',
  reprovado: 'errado',
  nada: 'sem conferir',
  andamento: 'sem conferir',
  concretagem: 'sem conferir',
  editando: 'em edição',
}
const AMPLIACOES = [1, 2, 3] as const

export function TelaDetalheHidro(p: Props) {
  const { peca, pacote, ficha } = p
  const plantas = useMemo(() => plantasDoDetalhe(peca, pacote.manifest.detalhes, ficha?.codigo), [peca, pacote, ficha?.codigo])
  const isos = useMemo(() => isometricosDoDetalhe(peca, pacote.manifest.detalhes, ficha?.codigo), [peca, pacote, ficha?.codigo])
  const conferidos = pontosQueAFichaConfere(plantas, ficha)
  const confere = new Set(conferidos.map((q) => q.barraId))
  // o registro do ponto vai em barra_id (doLocal): estes ids são "barras" da planta de ambientes
  const c: Contexto = useMemo(() => {
    const ids = new Set(plantas.flatMap((pl) => pl.pontos.map((q) => q.barraId)))
    return { ...p.c, fichaCampoId: null, barras: { has: (id: string) => ids.has(id) || !!p.c.barras?.has(id) } }
  }, [p.c, plantas])
  const [ampliar, setAmpliar] = useState<Record<string, number>>({})
  const [nc, setNc] = useState<{ q: PontoDoDetalhe; texto: string } | null>(null)
  /** a situação pedida e ainda gravando (toques rápidos: o 2º toque não vê a situação velha), como na planta */
  const previsto = useRef(new Map<string, { s: Situacao }>())
  const situacao = (q: PontoDoDetalhe): Situacao => previsto.current.get(q.barraId)?.s ?? situacaoDaBarra(p.eventosDe(q.barraId))
  // com a caixa do "errado" aberta o ponto fica "em edição": não conta como OK nem como errado até o Confirmar, e o
  // Cancelar volta ao que estava gravado
  const vista = (q: PontoDoDetalhe): Vista => (nc?.q.barraId === q.barraId ? 'editando' : situacao(q))
  const avanco = avancoDoDetalhe(conferidos, p.eventosDe, nc?.q.barraId)

  const gravar = (q: PontoDoDetalhe, resultado: 'C' | 'NC' | null, obs: string | null) => {
    const it = itemDoPontoDoDetalhe(ficha, q.ponto)
    if (!ficha || !it) return
    const ent = { s: (resultado === 'C' ? 'liberado' : resultado === 'NC' ? 'reprovado' : 'nada') as Situacao }
    previsto.current.set(q.barraId, ent)
    const feito = p.executar((evs) => marcarPelosFuros(c, q.barraId, ficha, it.n, resultado, obs, daFichaAberta(evs(q.barraId), null)))
    feito.finally(() => {
      if (previsto.current.get(q.barraId) === ent) previsto.current.delete(q.barraId)
    })
    p.avisar(`${nomeDoPontoDoDetalhe(q.ponto)}: ${resultado === 'C' ? 'OK' : resultado === 'NC' ? 'errado' : 'sem conferir'}`)
  }

  const tocar = (q: PontoDoDetalhe) => {
    const s = situacao(q)
    if (!p.pode || !confere.has(q.barraId)) return p.avisar(`${nomeDoPontoDoDetalhe(q.ponto)}: ${ROTULO[vista(q)]}${p.pode ? ' · só consulta' : ''}`)
    const aberto = nc?.q.barraId === q.barraId
    const passo = passoDoToque(aberto ? 'reprovado' : s, aberto)
    if (passo === 'ok') return gravar(q, 'C', null)
    if (passo === 'abrir_nc') return setNc({ q, texto: '' })
    setNc(null)
    gravar(q, null, null)
  }

  const confirmarNc = () => {
    if (!nc || !nc.texto.trim()) return
    gravar(nc.q, 'NC', nc.texto.trim())
    setNc(null)
  }

  return (
    <div class="fv-hidro" role="dialog" aria-modal="true" aria-label={`Detalhe de ${peca.nome}`} data-testid="fvs-hidro">
      <div class="fv-hidro-topo">
        <button type="button" class="fv-hidro-voltar" data-testid="fvs-hidro-fechar" onClick={p.aoFechar}>
          ‹ Voltar
        </button>
        <div class="fv-hidro-tit">
          <b>
            {peca.nome}
            {peca.comodo ? ` · ${peca.comodo}` : ''}
          </b>
          <span>
            {ficha ? `${ficha.codigo} rev. ${ficha.revisao}` : 'sem ficha'} ·{' '}
            <span data-testid="fvs-hidro-avanco">{textoDoAvancoDoDetalhe(avanco)}</span>
          </span>
        </div>
      </div>
      <p class="fv-dica fv-hidro-dica">
        {p.pode ? 'Toque no ponto: 1 toque OK, 2 toques errado, 3 toques tira. A altura é só informação.' : 'Só para ver: o seu acesso não marca.'}
      </p>
      {plantas.map((pl) => {
        const img = pacote.url(`d:${pl.chave}`)
        const [w, h] = pl.detalhe.tamanho ?? [1, 1]
        const z = ampliar[pl.chave] ?? 1
        return (
          <section key={pl.chave} class="fv-hidro-planta" data-testid="fvs-hidro-planta">
            <h3>
              <span>{pl.detalhe.titulo}</span>
              <span class="fv-hidro-amp" role="group" aria-label="Ampliar">
                {AMPLIACOES.map((a) => (
                  <button key={a} type="button" aria-pressed={z === a} data-testid="fvs-hidro-ampliar" onClick={() => setAmpliar({ ...ampliar, [pl.chave]: a })}>
                    {a}×
                  </button>
                ))}
              </span>
            </h3>
            <div class="fv-hidro-caixa">
              <div class="fv-hidro-folha" style={{ width: `${z * 100}%`, aspectRatio: `${w} / ${h}` }}>
                {img && <img src={img} alt={pl.detalhe.titulo} draggable={false} />}
                {pl.pontos.map((q) => {
                  const s = vista(q)
                  const conta = confere.has(q.barraId)
                  return (
                    <button
                      type="button"
                      key={q.id}
                      class={`fv-hidro-ponto s-${s}${conta ? '' : ' consulta'}${nc?.q.barraId === q.barraId ? ' on' : ''}`}
                      style={{ left: `${(q.ponto.ponto[0] / w) * 100}%`, top: `${(q.ponto.ponto[1] / h) * 100}%` }}
                      aria-label={`${nomeDoPontoDoDetalhe(q.ponto)}: ${ROTULO[s]}`}
                      data-testid="fvs-hidro-ponto"
                      data-ponto={q.id}
                      data-sit={s}
                      onClick={() => tocar(q)}
                    />
                  )
                })}
              </div>
            </div>
            <p class="fv-dica">{pl.detalhe.prancha}</p>
            <ol class="fv-hidro-lista">
              {pl.pontos.map((q) => {
                const s = vista(q)
                const obs = s === 'reprovado' ? observacaoDaBarra(p.eventosDe(q.barraId)) : null
                return (
                  <li key={q.id} class={`s-${s}`} data-testid="fvs-hidro-item">
                    <button type="button" onClick={() => tocar(q)} aria-label={`${nomeDoPontoDoDetalhe(q.ponto)}: ${ROTULO[s]}`}>
                      <span class="fv-hidro-bola" aria-hidden="true" />
                      <span class="fv-hidro-nome">{nomeDoPontoDoDetalhe(q.ponto)}</span>
                      <span class="fv-hidro-sit">{ROTULO[s]}</span>
                    </button>
                    {obs && <span class="fv-hidro-obs">{obs}</span>}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      {isos.map(({ chave, detalhe }) => {
        const img = pacote.url(`d:${chave}`)
        return (
          <section key={chave} class="fv-hidro-iso" data-testid="fvs-hidro-iso">
            <h3>
              <span>{detalhe.titulo}</span>
              <span class="discreto">só para ver</span>
            </h3>
            {img && <img src={img} alt={detalhe.titulo} onClick={() => p.aoZoom(img)} />}
            <p class="fv-dica">{detalhe.prancha} · toque na imagem para ampliar</p>
          </section>
        )
      })}
      {nc && (
        <div class="fv-hidro-nc" role="group" aria-label="Ponto errado" data-testid="fvs-hidro-nc">
          <b>Ponto errado: {nomeDoPontoDoDetalhe(nc.q.ponto)}</b>
          <textarea
            rows={2}
            maxLength={2000}
            placeholder="O que está errado (obrigatório)"
            value={nc.texto}
            data-testid="fvs-hidro-nc-texto"
            onInput={(e) => setNc({ ...nc, texto: (e.target as HTMLTextAreaElement).value })}
          />
          <div class="fv-hidro-nc-botoes">
            <button type="button" data-testid="fvs-hidro-nc-cancelar" onClick={() => setNc(null)}>
              Cancelar
            </button>
            <button type="button" class="primario" disabled={!nc.texto.trim()} data-testid="fvs-hidro-nc-confirmar" onClick={confirmarNc}>
              Confirmar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
