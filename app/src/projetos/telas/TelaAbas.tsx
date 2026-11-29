// Projetos em abas (PROTÓTIPO de 29/11/2026, para o Nicolas aprovar). Pedido dele: "precisa que tenham abas e a
// pessoa vai escolhendo o que vai fazer, abas claras"; "as coisas têm que vir em lote: grupos, não uma lista de
// projetos enorme". A aba é a tarefa:
//   Trocar         quem tem revisão velha: retirar a velha e entregar a nova (tela de entrada)
//   Entregar       escolher o grupo (ou parte dele) e entregar de uma vez, com uma assinatura
//   Quem tem o quê empresa › pessoa › grupos, o desatualizado em destaque; daqui se registra a devolução
//   Entregas       o histórico, com o selo assinada / sem assinatura e o comprovante
//   Pranchas       a lista mestra em grupos, com a revisão em vigor
// O resto (painel antigo, importar base, distribuição, empresas, a entregar) fica em "Mais".
// Só telas e contas em cima do que já está no aparelho: nenhum dado novo no banco. As contas são projetos/abas.ts;
// a chave de teste é projetos/chave_abas.ts (no site fica desligada).
import { useMemo, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { podeRegistrar, registrarDevolucao } from '../dados'
import { agruparPranchas, copiasDaFicha, copiasEmCampo, gruposATrocar, porEmpresa, quemTemOQue, rotuloDeQuem, type CopiaEmCampo, type Grupo } from '../abas'
import { normalizar } from '../regras'
import type { Contexto, TelaProjetos } from './ModuloProjetos'
import { tocavel } from './baseComum'
import { Campo, dataBR, plural, rotuloRevisao, Topo } from './comum'
import { FaixaAutodoc } from './FaixaAutodoc'
import { ListaEntregas } from './TelaEntregas'
import { usarBase } from './baseComum'
import { AbaCadastros, cadastrosVisiveis, usarTelaDePC } from './TelaCadastros'
import '../../telas/cabecalho.css'

export type AbaProjetos = 'trocar' | 'entregar' | 'quem' | 'entregas' | 'pranchas' | 'cadastros'

const ABAS: { aba: AbaProjetos; rotulo: string }[] = [
  { aba: 'trocar', rotulo: 'Trocar' },
  { aba: 'entregar', rotulo: 'Entregar' },
  { aba: 'quem', rotulo: 'Quem tem o quê' },
  { aba: 'entregas', rotulo: 'Entregas' },
  { aba: 'pranchas', rotulo: 'Pranchas' },
]

const MAIS: { rotulo: string; tela: TelaProjetos }[] = [
  { rotulo: 'Painel da obra', tela: { nome: 'obra' } },
  { rotulo: 'Canteiro (painel de antes)', tela: { nome: 'painel' } },
  { rotulo: 'A entregar', tela: { nome: 'a-entregar' } },
  { rotulo: 'Distribuição', tela: { nome: 'distribuicao' } },
  { rotulo: 'Empresas', tela: { nome: 'empresas' } },
  { rotulo: 'Importar base', tela: { nome: 'painel', importar: true } },
]

export function TelaAbas({ ctx, aoSair, aba, grupo }: { ctx: Contexto; aoSair: () => void; aba: AbaProjetos; grupo?: string }) {
  const { dados, obra, trocar, voltar } = ctx
  // a ficha importada no aparelho entra nas contas (29/11): mesma regra do canteiro, só sem entregas no servidor
  const { cruzadas } = usarBase(ctx)
  const ficha = useMemo(() => copiasDaFicha(dados, cruzadas ?? []), [dados, cruzadas])
  const copias = useMemo(() => [...copiasEmCampo(dados), ...ficha.copias], [dados, ficha])
  const grupos = useMemo(() => agruparPranchas(dados, copias), [dados, copias])
  // Cadastros (pedido de 29/11): só no computador e só para o gestor
  const pc = usarTelaDePC()
  const abas = cadastrosVisiveis(pc, obra.papel) ? [...ABAS, { aba: 'cadastros' as const, rotulo: 'Cadastros' }] : ABAS
  const velhas = copias.filter((c) => c.desatualizada).length
  const aberto = grupo !== undefined ? grupos.find((g) => g.chave === grupo) : undefined

  return (
    <main class={`tela pj-painel pj-ab${aba === 'cadastros' && grupo === undefined ? ' pj-ab-largo' : ''}`}>
      <header class="so-cabecalho pj-topo">
        <button type="button" class="pj-voltar so-cab-voltar" onClick={grupo !== undefined ? voltar : aoSair} aria-label="Voltar">
          <span aria-hidden="true">‹</span>
        </button>
        <div class="pj-titulo so-cab-titulo">
          <h1>
            Projetos <span class="selo-beta">protótipo</span>
          </h1>
          <p class="discreto">
            {obra.codigo} · {plural(copias.length, 'cópia em campo', 'cópias em campo')}
          </p>
        </div>
      </header>

      {!ctx.semConta && <FaixaAutodoc obraId={obra.id} />}
      {ficha.copias.length + ficha.semPrancha > 0 && (
        <p class="discreto pj-ab-ficha" data-testid="abas-ficha">
          {plural(ficha.copias.length, 'cópia vem', 'cópias vêm')} da ficha importada neste aparelho
          {ficha.semPrancha > 0 ? `; ${plural(ficha.semPrancha, 'cópia não achou', 'cópias não acharam')} a prancha e não entra${ficha.semPrancha > 1 ? 'm' : ''} nas contas` : ''}.
        </p>
      )}

      <nav class="pj-abas pj-ab-abas" aria-label="O que fazer">
        {abas.map((a) => (
          <button key={a.aba} type="button" class={aba === a.aba ? 'ativa' : ''} aria-current={aba === a.aba ? 'page' : undefined} data-testid={`aba-${a.aba}`} onClick={() => trocar({ nome: 'abas', aba: a.aba })}>
            {a.rotulo}
            {a.aba === 'trocar' && velhas > 0 && <span class="pj-ab-num">{velhas}</span>}
          </button>
        ))}
        <details class="pj-ab-mais" data-testid="abas-mais">
          <summary>Mais</summary>
          <ul>
            {MAIS.map((m) => (
              <li key={m.rotulo}>
                <button type="button" onClick={() => ctx.ir(m.tela)}>
                  {m.rotulo}
                </button>
              </li>
            ))}
          </ul>
        </details>
      </nav>

      {grupo !== undefined ? (
        aberto ? (
          <GrupoAberto ctx={ctx} aba={aba} g={aberto} />
        ) : (
          <p class="pj-vazio">Este grupo não tem mais pranchas.</p>
        )
      ) : aba === 'trocar' ? (
        <AbaTrocar ctx={ctx} grupos={grupos} />
      ) : aba === 'entregar' ? (
        <AbaGrupos ctx={ctx} aba="entregar" grupos={grupos.filter((g) => g.pranchas.length > 0)} titulo="Entregar" dica="Escolha o grupo. Dentro dele, marque as pranchas e entregue de uma vez, com uma assinatura." />
      ) : aba === 'quem' ? (
        <AbaQuem ctx={ctx} copias={copias} />
      ) : aba === 'cadastros' ? (
        <AbaCadastros ctx={ctx} />
      ) : aba === 'entregas' ? (
        <section class="pj-bloco">
          <h2>Entregas</h2>
          <ListaEntregas ctx={ctx} />
        </section>
      ) : (
        <AbaGrupos ctx={ctx} aba="pranchas" grupos={grupos} titulo="Pranchas" dica="A lista mestra em grupos, com a revisão em vigor. Toque no grupo para ver as pranchas." />
      )}
    </main>
  )
}

// ---------------------------------------------------------------------
// Cartão de grupo (o mesmo em todas as abas)
// ---------------------------------------------------------------------

function CartaoGrupo({ g, abrir, children }: { g: Grupo; abrir: () => void; children?: ComponentChildren }) {
  const [disciplina, ...resto] = g.partes
  return (
    <li class={`pj-ab-grupo pj-tocavel${g.velhas.length ? ' com-velha' : ''}`} data-testid="abas-grupo" {...tocavel(abrir)}>
      <div class="pj-ab-grupo-titulo">
        <b>{disciplina}</b>
        {resto.length > 0 && <span> · {resto.join(' · ')}</span>}
      </div>
      <div class="pj-ab-contas">
        <ContasDoGrupo g={g} />
      </div>
      {children}
      <span class="pj-ab-seta" aria-hidden="true">
        ›
      </span>
    </li>
  )
}

/** Os contadores do grupo: pranchas em vigor, cópias em campo, cópias velhas. */
function ContasDoGrupo({ g }: { g: Grupo }) {
  return (
    <>
      <span class="pj-ab-conta">{g.pranchas.length ? plural(g.pranchas.length, 'prancha', 'pranchas') : 'saiu de uso'}</span>
      <span class="pj-ab-conta">{g.emCampo.length} em campo</span>
      {g.velhas.length > 0 && <span class="pj-ab-conta velha">{plural(g.velhas.length, 'velha', 'velhas')}</span>}
    </>
  )
}

function Busca({ valor, mudar, rotulo }: { valor: string; mudar: (v: string) => void; rotulo: string }) {
  return (
    <div class="pj-busca">
      <input type="search" aria-label={rotulo} placeholder={rotulo} value={valor} onInput={(e) => mudar(e.currentTarget.value)} />
    </div>
  )
}

/** O grupo serve à busca pelo nome dele ou pelo código / título de uma prancha dele. */
function casa(g: Grupo, q: string): boolean {
  if (!q) return true
  if (normalizar(g.titulo).includes(q)) return true
  return g.pranchas.some((d) => normalizar(`${d.codigo} ${d.titulo}`).includes(q))
}

// ---------------------------------------------------------------------
// Abas
// ---------------------------------------------------------------------

function AbaTrocar({ ctx, grupos }: { ctx: Contexto; grupos: Grupo[] }) {
  const lista = gruposATrocar(grupos)
  const velhas = lista.reduce((n, g) => n + g.velhas.length, 0)
  return (
    <section class="pj-bloco">
      <h2>Trocar</h2>
      <p class="discreto" data-testid="abas-trocar-resumo">
        {velhas
          ? `${plural(velhas, 'cópia velha', 'cópias velhas')} em campo, em ${plural(lista.length, 'grupo', 'grupos')}. Em cada grupo: retire a velha e entregue a nova.`
          : 'Nenhuma cópia velha em campo: quem tem prancha está com a revisão em vigor.'}
      </p>
      <ul class="pj-ab-grupos">
        {lista.map((g) => (
          <CartaoGrupo key={g.chave} g={g} abrir={() => ctx.ir({ nome: 'abas', aba: 'trocar', grupo: g.chave })}>
            <p class="pj-ab-quem">
              {plural(g.pranchasATrocar, 'prancha a trocar', 'pranchas a trocar')} · com {g.comQuem.join(', ')}
            </p>
          </CartaoGrupo>
        ))}
      </ul>
    </section>
  )
}

function AbaGrupos({ ctx, aba, grupos, titulo, dica }: { ctx: Contexto; aba: AbaProjetos; grupos: Grupo[]; titulo: string; dica: string }) {
  const [busca, setBusca] = useState('')
  const q = normalizar(busca).trim()
  const lista = grupos.filter((g) => casa(g, q))
  const pranchas = grupos.reduce((n, g) => n + g.pranchas.length, 0)
  return (
    <section class="pj-bloco">
      <h2>{titulo}</h2>
      <p class="discreto" data-testid={`abas-${aba}-resumo`}>
        {plural(pranchas, 'prancha', 'pranchas')} em {plural(grupos.length, 'grupo', 'grupos')}. {dica}
      </p>
      <Busca valor={busca} mudar={setBusca} rotulo="Buscar grupo ou prancha" />
      {lista.length === 0 && <p class="discreto">Nenhum grupo com essa busca</p>}
      <ul class="pj-ab-grupos">
        {lista.map((g) => (
          <CartaoGrupo key={g.chave} g={g} abrir={() => ctx.ir({ nome: 'abas', aba, grupo: g.chave })} />
        ))}
      </ul>
    </section>
  )
}

function AbaQuem({ ctx, copias }: { ctx: Contexto; copias: CopiaEmCampo[] }) {
  const empresas = useMemo(() => porEmpresa(quemTemOQue(copias)), [copias])
  const registra = podeRegistrar(ctx.obra.papel)
  if (empresas.length === 0)
    return (
      <section class="pj-bloco">
        <h2>Quem tem o quê</h2>
        <p class="pj-vazio">Nenhuma cópia em campo</p>
      </section>
    )
  return (
    <section class="pj-bloco">
      <h2>Quem tem o quê</h2>
      <p class="discreto" data-testid="abas-quem-resumo">
        {plural(empresas.length, 'empresa', 'empresas')} com cópia em campo. Quem tem revisão velha vem primeiro.
      </p>
      {empresas.map((e) => (
        <article key={e.empresaId} class={`pj-ab-empresa${e.velhas ? ' com-velha' : ''}`} data-testid="abas-empresa">
          <h3>
            {e.empresa}
            {e.velhas > 0 && <span class="pj-ab-conta velha">{plural(e.velhas, 'velha', 'velhas')}</span>}
          </h3>
          {e.pessoas.map((p) => (
            <div key={p.chave} class="pj-ab-pessoa">
              <p class="pj-ab-pessoa-nome">
                <b>{p.colaborador || 'sem nome'}</b> <span class="discreto">· {plural(p.copias.length, 'cópia', 'cópias')}</span>
              </p>
              <ul class="pj-ab-linhas">
                {p.grupos.map((g) => (
                  <li key={g.chave} class={g.velhas ? 'com-velha' : ''}>
                    <span class="pj-ab-linha-texto">
                      {g.titulo} <span class="discreto">· {g.copias.length}</span>
                      {g.velhas > 0 && <span class="pj-ab-conta velha">{plural(g.velhas, 'velha', 'velhas')}</span>}
                    </span>
                    {registra && g.copias.some((c) => !c.daFicha) && (
                      <button
                        type="button"
                        class="pj-ab-botao-linha"
                        onClick={() => ctx.ir({ nome: 'retirar-lote', entregas: g.copias.filter((c) => !c.daFicha).map((c) => c.entrega.id), titulo: `${rotuloDeQuem(p)} · ${g.titulo}` })}
                      >
                        Devolução
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </article>
      ))}
    </section>
  )
}

// ---------------------------------------------------------------------
// O grupo aberto: a lista inteira, com as ações em lote
// ---------------------------------------------------------------------

function GrupoAberto({ ctx, aba, g }: { ctx: Contexto; aba: AbaProjetos; g: Grupo }) {
  return (
    <section class="pj-bloco" data-testid="abas-grupo-aberto">
      <p class="pj-ab-caminho discreto">{ABAS.find((a) => a.aba === aba)?.rotulo}</p>
      <h2>{g.titulo}</h2>
      <div class="pj-ab-contas">
        <ContasDoGrupo g={g} />
      </div>
      {aba === 'trocar' ? <GrupoTrocar ctx={ctx} g={g} /> : aba === 'entregar' ? <GrupoEntregar ctx={ctx} g={g} /> : <GrupoPranchas ctx={ctx} g={g} />}
    </section>
  )
}

/** Trocar: por pessoa, as cópias velhas do grupo; retirar o lote e entregar a nova. */
function GrupoTrocar({ ctx, g }: { ctx: Contexto; g: Grupo }) {
  const { dados } = ctx
  const registra = podeRegistrar(ctx.obra.papel)
  const porQuem = new Map<string, CopiaEmCampo[]>()
  for (const c of g.velhas) {
    const k = `${c.empresaId}|${normalizar(c.colaborador)}`
    porQuem.set(k, [...(porQuem.get(k) ?? []), c])
  }
  if (porQuem.size === 0) return <p class="pj-vazio">Nenhuma cópia velha neste grupo</p>
  return (
    <>
      <p class="discreto">Para cada pessoa: Trocar registra a volta das velhas e a entrega da revisão em vigor, com uma assinatura.</p>
      {[...porQuem.values()].map((cs) => {
        const novas = [...new Set(cs.filter((c) => c.vigente).map((c) => c.documento.id))]
        // só as entregas do app voltam pelo app; as da ficha importada se marcam na ficha (Mais › Canteiro)
        const doApp = cs.filter((c) => !c.daFicha).map((c) => c.entrega.id)
        const daFicha = cs.length - doApp.length
        const empresaId = dados.empresaPorId.has(cs[0].empresaId) ? cs[0].empresaId : undefined
        return (
          <article key={cs[0].empresaId + cs[0].colaborador} class="pj-ab-empresa com-velha" data-testid="abas-trocar-pessoa">
            <h3>
              {rotuloDeQuem(cs[0])}
              <span class="pj-ab-conta velha">{plural(cs.length, 'velha', 'velhas')}</span>
            </h3>
            <ul class="pj-ab-linhas">
              {cs.map((c) => (
                <li key={c.entrega.id}>
                  <span class="pj-ab-linha-texto">
                    <b>{c.documento.codigo}</b>{' '}
                    <span class="discreto">
                      tem {rotuloRevisao(c.revisao)} · {c.vigente ? `em vigor ${rotuloRevisao(c.vigente)}` : 'saiu de uso'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            {registra && (
              <div class="pj-ab-acoes">
                {novas.length > 0 ? (
                  <>
                    {/* troca (Nicolas, 29/11/2026): retira a velha e entrega a nova na mesma hora, uma assinatura */}
                    <button
                      type="button"
                      class="principal"
                      data-testid="abas-trocar"
                      onClick={() =>
                        ctx.ir({
                          nome: 'entregar',
                          documentoId: novas[0],
                          outras: novas.slice(1),
                          empresaId,
                          colaborador: cs[0].colaborador || undefined,
                          devolver: doApp,
                        })
                      }
                    >
                      {doApp.length ? `Trocar ${plural(cs.length, 'cópia', 'cópias')}` : `Entregar a nova (${novas.length})`}
                    </button>
                    {doApp.length > 0 && (
                      <button type="button" class="pj-ab-so-retirar" data-testid="abas-retirar-lote" onClick={() => ctx.ir({ nome: 'retirar-lote', entregas: doApp, titulo: `${rotuloDeQuem(cs[0])} · ${g.titulo}` })}>
                        Só retirar
                      </button>
                    )}
                  </>
                ) : (
                  // prancha que saiu de uso: não há nova para entregar, só retirar
                  doApp.length > 0 && (
                    <button type="button" data-testid="abas-retirar-lote" onClick={() => ctx.ir({ nome: 'retirar-lote', entregas: doApp, titulo: `${rotuloDeQuem(cs[0])} · ${g.titulo}` })}>
                      Retirar {plural(doApp.length, 'cópia velha', 'cópias velhas')}
                    </button>
                  )
                )}
              </div>
            )}
            {daFicha > 0 && (
              <p class="discreto" data-testid="abas-troca-ficha">
                {plural(daFicha, 'cópia é', 'cópias são')} da ficha importada: a volta se marca na ficha (Mais › Canteiro).
              </p>
            )}
          </article>
        )
      })}
      {dados.vigentes.size === 0 && <p class="discreto">Sem revisão vigente no aparelho.</p>}
    </>
  )
}

/** Entregar: a lista inteira do grupo, todas marcadas; desmarque o que não vai. */
function GrupoEntregar({ ctx, g }: { ctx: Contexto; g: Grupo }) {
  const { dados } = ctx
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(g.pranchas.map((d) => d.id)))
  const registra = podeRegistrar(ctx.obra.papel)
  const emCampo = (id: string) => g.emCampo.filter((c) => c.documento.id === id).length
  const todas = marcadas.size === g.pranchas.length
  const alternar = (id: string) =>
    setMarcadas((m) => {
      const n = new Set(m)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const ids = g.pranchas.filter((d) => marcadas.has(d.id)).map((d) => d.id)
  return (
    <>
      <div class="pj-ab-acoes">
        <button type="button" data-testid="abas-marcar-todas" onClick={() => setMarcadas(todas ? new Set() : new Set(g.pranchas.map((d) => d.id)))}>
          {todas ? 'Desmarcar todas' : 'Marcar todas'}
        </button>
      </div>
      <ul class="pj-ab-linhas pj-ab-marcar">
        {g.pranchas.map((d) => (
          <li key={d.id}>
            <label>
              <input type="checkbox" checked={marcadas.has(d.id)} onChange={() => alternar(d.id)} />
              <span class="pj-ab-linha-texto">
                <b>{d.codigo}</b> <span class="discreto">{d.titulo}</span>
              </span>
              <span class="pj-selo ok">{rotuloRevisao(dados.vigentes.get(d.id))}</span>
              {emCampo(d.id) > 0 && <span class="discreto pj-ab-em-campo">{emCampo(d.id)} em campo</span>}
            </label>
          </li>
        ))}
      </ul>
      {registra && (
        <div class="pj-ab-rodape">
          <button type="button" class="principal" disabled={ids.length === 0} data-testid="abas-entregar-lote" onClick={() => ctx.ir({ nome: 'entregar', documentoId: ids[0], outras: ids.slice(1) })}>
            {ids.length ? `Entregar ${plural(ids.length, 'prancha', 'pranchas')}` : 'Marque as pranchas'}
          </button>
          <p class="discreto">Depois: a pessoa, quantas cópias e uma assinatura para o lote.</p>
        </div>
      )}
    </>
  )
}

/** Pranchas: a lista do grupo com a revisão em vigor; tocar abre a prancha. */
function GrupoPranchas({ ctx, g }: { ctx: Contexto; g: Grupo }) {
  const { dados } = ctx
  const docs = [...g.pranchas, ...g.emCampo.map((c) => c.documento).filter((d) => !dados.vigentes.has(d.id))].filter((d, i, a) => a.findIndex((x) => x.id === d.id) === i)
  return (
    <ul class="pj-lista-painel">
      {docs.map((d) => {
        const cs = g.emCampo.filter((c) => c.documento.id === d.id)
        const velhas = cs.filter((c) => c.desatualizada).length
        return (
          <li key={d.id} class="pj-linha-painel pj-tocavel" data-testid="abas-prancha" {...tocavel(() => ctx.ir({ nome: 'prancha', documentoId: d.id }))}>
            <div>
              <b>{d.codigo}</b>
              <div class="discreto">
                {d.titulo} · {cs.length} em campo
              </div>
            </div>
            {velhas > 0 ? <span class="pj-selo rec">{plural(velhas, 'velha', 'velhas')}</span> : <span class="pj-selo ok">{rotuloRevisao(dados.vigentes.get(d.id))}</span>}
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------------
// Devolução em lote: várias cópias, uma data
// ---------------------------------------------------------------------

export function FormDevolucaoLote({ ctx, entregas, titulo }: { ctx: Contexto; entregas: string[]; titulo?: string }) {
  const { dados, obra, usuario, voltar, recarregar, avisar } = ctx
  const abertas = useMemo(() => {
    const ids = new Set(entregas)
    return copiasEmCampo(dados).filter((c) => ids.has(c.entrega.id))
  }, [dados, entregas])
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(abertas.map((c) => c.entrega.id)))
  const [data, setData] = useState(dados.hoje)
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const alternar = (id: string) =>
    setMarcadas((m) => {
      const n = new Set(m)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const escolhidas = abertas.filter((c) => marcadas.has(c.entrega.id))

  const salvar = async (ev: Event) => {
    ev.preventDefault()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErro('Informe a data.')
    if (escolhidas.length === 0) return setErro('Marque as cópias que voltaram.')
    setErro('')
    if (!confirm(`Registrar a devolução de ${plural(escolhidas.length, 'cópia', 'cópias')}${titulo ? ` (${titulo})` : ''} em ${dataBR(data)}?`)) return
    setSalvando(true)
    try {
      for (const c of escolhidas) await registrarDevolucao(obra.id, usuario.id, c.entrega, { data_evento: data, observacao: obs })
      await recarregar()
      avisar(`Devolução registrada: ${plural(escolhidas.length, 'cópia', 'cópias')}.`)
      voltar()
    } catch (err) {
      setSalvando(false)
      avisar(`Não foi possível registrar: ${err instanceof Error ? err.message : String(err)}`, 'erro')
    }
  }

  return (
    <main class="tela">
      <Topo titulo="Retirar cópias" sub={titulo} aoVoltar={voltar} />
      {abertas.length === 0 ? (
        <p class="pj-vazio">Essas cópias já voltaram</p>
      ) : (
        <form onSubmit={salvar} class="pj-form" noValidate data-testid="abas-form-retirar">
          <p class="discreto">Marque as cópias que voltaram. Uma data para todas.</p>
          <ul class="pj-ab-linhas pj-ab-marcar">
            {abertas.map((c) => (
              <li key={c.entrega.id} class={c.desatualizada ? 'com-velha' : ''}>
                <label>
                  <input type="checkbox" checked={marcadas.has(c.entrega.id)} onChange={() => alternar(c.entrega.id)} />
                  <span class="pj-ab-linha-texto">
                    <b>{c.documento.codigo}</b> <span class="discreto">{rotuloRevisao(c.revisao)} · entregue em {dataBR(String(c.entrega.data_evento ?? ''))}</span>
                  </span>
                  {c.desatualizada ? <span class="pj-selo rec">velha</span> : <span class="pj-selo ok">em vigor</span>}
                </label>
              </li>
            ))}
          </ul>
          <div class="pj-campos">
            <Campo rotulo="Data da devolução" erro={erro && !/^\d{4}-\d{2}-\d{2}$/.test(data) ? erro : undefined}>
              <input type="date" value={data} onInput={(e) => setData(e.currentTarget.value)} required />
            </Campo>
          </div>
          <Campo rotulo="Observação (opcional)">
            <input type="text" value={obs} onInput={(e) => setObs(e.currentTarget.value)} />
          </Campo>
          {erro && <p class="erro">{erro}</p>}
          <button type="submit" class="principal" disabled={salvando || escolhidas.length === 0} data-testid="abas-confirmar-retirada">
            {salvando ? 'Registrando…' : `Registrar devolução de ${plural(escolhidas.length, 'cópia', 'cópias')}`}
          </button>
        </form>
      )}
    </main>
  )
}
