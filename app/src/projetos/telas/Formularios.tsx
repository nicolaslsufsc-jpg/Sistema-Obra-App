import { useMemo, useRef, useState } from 'preact/hooks'
import type { Linha } from '../../nucleo/banco_local'
import { guardarAssinatura } from '../assinatura'
import { registrarDevolucao, registrarEntrega } from '../dados'
import { COPIAS_MAXIMO, lerCopias, pessoasDaEmpresa } from '../entregar'
import { normalizar } from '../regras'
import { pessoaPeloNome } from '../cadastros'
import { copiasEmCampo } from '../abas'
import { QuadroAssinatura, type PegarAssinatura } from './Assinatura'
import type { Contexto } from './ModuloProjetos'
import { Campo, dataBR, rotuloRevisao, Topo } from './comum'
import { BotaoArquivo } from '../../telas/BotaoArquivo'

type Erros = Record<string, string>

const EMPRESAS_EM_BOTOES = 12
const PESSOAS_EM_BOTOES = 12

function CampoFoto({ foto, setFoto }: { foto: File | null; setFoto: (f: File | null) => void }) {
  return (
    <div class="pj-campo">
      <span>Foto do formulário assinado (opcional)</span>
      <BotaoArquivo
        rotulo="Importar foto"
        rotuloLeitor="Foto do formulário assinado"
        accept="image/*"
        capture="environment"
        nome={foto ? `${foto.name} · ${Math.round(foto.size / 1024)} KB` : null}
        aoEscolher={(arquivos) => setFoto(arquivos[0] ?? null)}
      />
    </div>
  )
}

// ---------------------------------------------------------------------
// Entrega
// ---------------------------------------------------------------------

export function FormEntrega({
  ctx,
  documentoId,
  empresaId,
  outras: outrasIniciais,
  colaborador: colaboradorInicial,
  devolver,
}: {
  ctx: Contexto
  documentoId: string
  empresaId?: string
  outras?: string[]
  /** quem recebe (a troca já sabe) */
  colaborador?: string
  /** troca (29/11/2026): entregas das cópias velhas que voltam na mesma hora; devolução sem assinatura, mesma data */
  devolver?: string[]
}) {
  const { dados, obra, usuario, voltar, trocar, recarregar, avisar } = ctx
  const doc = dados.documentoPorId.get(documentoId)
  const vigente = dados.vigentes.get(documentoId)
  const revisoes = (dados.revisoesDe.get(documentoId) ?? []).filter((r) => !r.obsoleta)
  const empresas = dados.empresas.filter((e) => e.ativa)

  const [empresa, setEmpresa] = useState(empresaId ?? (empresas.length === 1 ? empresas[0].id : ''))
  const [colaborador, setColaborador] = useState(colaboradorInicial ?? '')
  // troca: as cópias velhas que voltam junto (só as que ainda estão em campo)
  const velhas = useMemo(() => {
    const ids = new Set(devolver ?? [])
    return ids.size ? copiasEmCampo(dados).filter((c) => ids.has(c.entrega.id)) : []
  }, [dados, devolver])
  // quantas cópias de cada prancha: uma entrega por cópia, com a mesma assinatura (a entrega não tem quantidade)
  const [copias, setCopias] = useState('1')
  const [revisao, setRevisao] = useState(vigente?.id ?? '')
  const [data, setData] = useState(dados.hoje)
  const [foto, setFoto] = useState<File | null>(null)
  const [obs, setObs] = useState('')
  const [erros, setErros] = useState<Erros>({})
  const [salvando, setSalvando] = useState(false)
  // mais pranchas na mesma entrega (a pessoa leva várias de uma vez e assina uma vez só)
  // (as marcadas na lista do "Entregar cópia" já chegam aqui, 23/11)
  const [outras, setOutras] = useState<string[]>(() => (outrasIniciais ?? []).filter((id) => id !== documentoId && dados.vigentes.has(id)))
  const [buscaOutras, setBuscaOutras] = useState('')
  const pegar = useRef<PegarAssinatura | null>(null)
  const [assinado, setAssinado] = useState(false)
  const pessoas = empresa ? pessoasDaEmpresa(dados, empresa).slice(0, PESSOAS_EM_BOTOES) : []

  if (!doc) {
    return (
      <main class="tela">
        <Topo titulo="Entregar cópia" aoVoltar={voltar} />
        <p>Este projeto não está mais no aparelho.</p>
      </main>
    )
  }

  const salvar = async (ev: Event) => {
    ev.preventDefault()
    const e: Erros = {}
    if (!empresa) e.empresa = 'Escolha a empresa.'
    if (!revisao) e.revisao = 'Escolha a revisão.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) e.data = 'Informe a data.'
    const n = lerCopias(copias)
    if (!n) e.copias = `Informe de 1 a ${COPIAS_MAXIMO} cópias.`
    setErros(e)
    if (Object.keys(e).length > 0 || !n) return
    const rev = dados.revisaoPorId.get(revisao)
    const nomeEmpresa = dados.empresaPorId.get(empresa)?.nome ?? ''
    const alerta = rev && vigente && rev.id !== vigente.id ? `\n\nATENÇÃO: ${rotuloRevisao(rev)} não é a vigente (${rotuloRevisao(vigente)}). Só registre se for isso mesmo.` : ''
    // as outras pranchas vão na revisão vigente de cada uma
    const extras = outras.flatMap((id) => {
      const v = dados.vigentes.get(id)
      return v ? [{ documento_id: id, revisao_id: v.id }] : []
    })
    const semAssinatura = assinado ? '' : '\n\nSem assinatura de quem retira. É opcional, mas sem ela não há comprovante assinado.'
    const mais = extras.length ? ` e mais ${extras.length} ${extras.length === 1 ? 'prancha' : 'pranchas'}` : ''
    const quantas = n > 1 ? `${n} cópias de ` : ''
    const troca = velhas.length ? `

E a devolução de ${velhas.length === 1 ? '1 cópia velha' : `${velhas.length} cópias velhas`} (${velhas.map((c) => `${c.documento.codigo} ${rotuloRevisao(c.revisao)}`).join(', ')}), sem assinatura.` : ''
    if (!confirm(`Registrar a entrega de ${quantas}${doc.codigo} ${rotuloRevisao(rev)}${mais} para ${nomeEmpresa}${colaborador.trim() ? ` (${colaborador.trim()})` : ''} em ${dataBR(data)}?${troca}${alerta}${semAssinatura}`)) return
    setSalvando(true)
    // A empresa ainda tem outra cópia desta prancha? Lembrar de recolher (senão fica em CONFERIR).
    // Só revisão anterior: a vigente (ou a que está sendo entregue) em campo não é para recolher (achado de 22/11).
    const antigas = (dados.situacoesDe.get(doc.id) ?? [])
      .filter((s) => s.empresa_id === empresa)
      .flatMap((s) => s.entregas_abertas)
      .filter((a) => String(a.revisao_id) !== revisao && String(a.revisao_id) !== vigente?.id)
    try {
      // UMA assinatura por entrega: o mesmo arquivo vale para todas as pranchas
      const png = assinado ? await pegar.current?.() : null
      const assinatura_id = png ? await guardarAssinatura(obra.id, usuario.id, png) : null
      // nome igual ao de uma pessoa cadastrada da empresa: a entrega aponta para ela (cadastros, 29/11/2026)
      const pessoa_id = pessoaPeloNome(dados.pessoas, empresa, colaborador)?.id ?? null
      const base = { empresa_id: empresa, colaborador, data_evento: data, observacao: obs, assinatura_id, pessoa_id }
      // uma entrega por cópia (a foto do formulário vai só na primeira)
      for (let k = 0; k < n; k++) await registrarEntrega(obra.id, usuario.id, { ...base, documento_id: doc.id, revisao_id: revisao }, k === 0 ? foto : null)
      for (const x of extras) for (let k = 0; k < n; k++) await registrarEntrega(obra.id, usuario.id, { ...base, ...x })
      // troca: as velhas voltam no mesmo dia, sem assinatura (Nicolas, 29/11/2026)
      for (const c of velhas) await registrarDevolucao(obra.id, usuario.id, c.entrega, { data_evento: data, observacao: '' })
      await recarregar()
      const devolvidas = velhas.length ? ` Devolução de ${velhas.length === 1 ? '1 cópia velha' : `${velhas.length} cópias velhas`} registrada.` : ''
      const recolhidas = new Set(velhas.map((c) => c.entrega.id))
      const faltam = antigas.filter((a) => !recolhidas.has(a.id))
      const lembrete = faltam.length > 0 ? ` Falta recolher ${faltam.map((a) => rotuloRevisao(dados.revisaoPorId.get(String(a.revisao_id)))).join(', ')} de ${nomeEmpresa}.` : ''
      avisar(`Entrega registrada: ${quantas}${doc.codigo} ${rotuloRevisao(rev)}${mais} para ${nomeEmpresa}${assinatura_id ? ', com assinatura' : ''}.${devolvidas}${lembrete}`)
      if (assinatura_id) trocar({ nome: 'comprovante', assinaturaId: assinatura_id })
      else trocar({ nome: 'prancha', documentoId: doc.id })
    } catch (err) {
      setSalvando(false)
      avisar(`Não foi possível registrar: ${err instanceof Error ? err.message : String(err)}`, 'erro')
    }
  }

  return (
    <main class="tela">
      <Topo titulo={velhas.length ? 'Trocar cópias' : 'Entregar cópia'} sub={`${doc.codigo} · ${doc.titulo}`} aoVoltar={voltar} />
      {velhas.length > 0 && (
        <section class="pj-troca-velhas" data-testid="entrega-troca">
          <b>Voltam nesta troca ({velhas.length})</b>
          <ul>
            {velhas.map((c) => (
              <li key={c.entrega.id}>
                {c.documento.codigo} {rotuloRevisao(c.revisao)}
              </li>
            ))}
          </ul>
          <span class="discreto">A devolução fica registrada com a data da entrega, sem assinatura.</span>
        </section>
      )}
      {empresas.length === 0 && (
        <p class="aviso">Sem empresas cadastradas. Peça ao gestor para cadastrar em "Empresas".</p>
      )}
      <form onSubmit={salvar} class="pj-form" noValidate>
        <div class="pj-campos">
          {/* para quem: empresa e pessoa em botões (Nicolas, 22/11); com muitas empresas, volta a ser lista */}
          {empresas.length > 0 && empresas.length <= EMPRESAS_EM_BOTOES ? (
            <div class={`pj-campo${erros.empresa ? ' com-erro' : ''}`} role="group" aria-label="Empresa">
              <span>Para qual empresa</span>
              <div class="pj-filtros pj-escolha" data-testid="entrega-empresas">
                {empresas.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    aria-pressed={e.id === empresa}
                    data-testid="entrega-empresa"
                    onClick={() => {
                      if (e.id !== empresa) setColaborador('')
                      setEmpresa(e.id)
                    }}
                  >
                    {e.nome}
                  </button>
                ))}
              </div>
              {erros.empresa && <span class="erro">{erros.empresa}</span>}
            </div>
          ) : (
            <Campo rotulo="Empresa" erro={erros.empresa}>
              <select value={empresa} onChange={(e) => setEmpresa(e.currentTarget.value)}>
                <option value="">Escolher</option>
                {empresas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <div class="pj-campo" role="group" aria-label="Quem recebeu">
            <span>Quem recebeu</span>
            {pessoas.length > 0 && (
              <div class="pj-filtros pj-escolha" data-testid="entrega-pessoas">
                {pessoas.map((nome) => (
                  <button key={nome} type="button" aria-pressed={normalizar(nome) === normalizar(colaborador)} data-testid="entrega-pessoa" onClick={() => setColaborador(nome)}>
                    {nome}
                  </button>
                ))}
              </div>
            )}
            <input
              value={colaborador}
              onInput={(e) => setColaborador(e.currentTarget.value)}
              maxLength={120}
              placeholder={pessoas.length ? 'ou digite um nome novo' : 'nome de quem recebeu'}
              aria-label="Nome de quem recebeu"
              data-testid="entrega-nome"
            />
          </div>
          <Campo rotulo="Revisão entregue" erro={erros.revisao} dica={vigente ? `Vigente: ${rotuloRevisao(vigente)}` : undefined}>
            <select value={revisao} onChange={(e) => setRevisao(e.currentTarget.value)}>
              <option value="">Escolher</option>
              {revisoes.map((r) => (
                <option key={r.id} value={r.id}>
                  {rotuloRevisao(r)}
                  {r.id === vigente?.id ? ' (vigente)' : ''}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Data da entrega" erro={erros.data}>
            <input type="date" value={data} onInput={(e) => setData(e.currentTarget.value)} required />
          </Campo>
          <Campo rotulo="Quantas cópias" erro={erros.copias} dica={outras.length ? 'De cada prancha desta entrega.' : undefined}>
            <input type="number" inputMode="numeric" min={1} max={COPIAS_MAXIMO} step={1} value={copias} onInput={(e) => {
                setCopias(e.currentTarget.value)
                if (erros.copias && lerCopias(e.currentTarget.value)) setErros({ ...erros, copias: '' })
              }} data-testid="entrega-copias" />
          </Campo>
        </div>
        <MaisPranchas ctx={ctx} principal={doc.id} outras={outras} setOutras={setOutras} busca={buscaOutras} setBusca={setBuscaOutras} />
        {/* fora de <label> (Campo): dentro dele, tocar no quadro "clicava" no Limpar */}
        <div class="pj-campo" role="group" aria-label="Assinatura de quem retira">
          <span>Assinatura de quem retira</span>
          <QuadroAssinatura pegar={pegar} aoMudar={setAssinado} />
          <span class="discreto">Opcional. Uma assinatura vale para todas as pranchas desta entrega; data e hora ficam guardadas.</span>
        </div>
        {!assinado && <p class="discreto" data-testid="entrega-sem-assinatura">Sem assinatura: a entrega fica registrada, mas sem comprovante assinado.</p>}
        <CampoFoto foto={foto} setFoto={setFoto} />
        <Campo rotulo="Observação">
          <textarea value={obs} onInput={(e) => setObs(e.currentTarget.value)} maxLength={2000} rows={2} />
        </Campo>
        <button type="submit" class="principal" disabled={salvando || empresas.length === 0}>
          {velhas.length ? 'Registrar troca' : outras.length ? `Registrar entrega (${outras.length + 1} pranchas)` : 'Registrar entrega'}
        </button>
      </form>
    </main>
  )
}

/** Outras pranchas que vão na mesma entrega (na revisão vigente de cada uma). */
function MaisPranchas({
  ctx,
  principal,
  outras,
  setOutras,
  busca,
  setBusca,
}: {
  ctx: Contexto
  principal: string
  outras: string[]
  setOutras: (v: string[]) => void
  busca: string
  setBusca: (v: string) => void
}) {
  const { dados } = ctx
  const q = normalizar(busca.trim())
  const marcadas = new Set(outras)
  const candidatas = dados.documentos.filter((d) => d.id !== principal && dados.vigentes.has(d.id))
  // as marcadas sempre aparecem; as outras só com a busca (a lista inteira é grande demais no celular)
  const visiveis = candidatas.filter((d) => marcadas.has(d.id) || (q.length >= 2 && d.busca.includes(q))).slice(0, 40)
  const alternar = (id: string) => setOutras(marcadas.has(id) ? outras.filter((x) => x !== id) : [...outras, id])
  return (
    <details class="pj-disc" open={outras.length > 0} data-testid="entrega-mais-pranchas">
      <summary>
        <b>Mais pranchas nesta entrega</b> {outras.length > 0 && <span class="pj-selo rec">{outras.length}</span>}
      </summary>
      <input type="search" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} placeholder="Buscar código ou título" aria-label="Buscar outra prancha" />
      <ul class="pj-mais-pranchas">
        {visiveis.map((d) => (
          <li key={d.id}>
            <label>
              <input type="checkbox" checked={marcadas.has(d.id)} onChange={() => alternar(d.id)} />
              <span>
                <b>{d.codigo}</b> <span class="discreto">{d.titulo}</span> <span class="pj-selo ok">{rotuloRevisao(dados.vigentes.get(d.id))}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {q.length < 2 && outras.length === 0 && <p class="discreto">Digite parte do código ou do título para achar a prancha. Vai a revisão vigente.</p>}
    </details>
  )
}

// ---------------------------------------------------------------------
// Devolução (recolhimento)
// ---------------------------------------------------------------------

export function FormDevolucao({ ctx, documentoId, entregaId }: { ctx: Contexto; documentoId: string; entregaId?: string }) {
  const { dados, obra, usuario, voltar, trocar, recarregar, avisar } = ctx
  const doc = dados.documentoPorId.get(documentoId)
  const abertas: Linha[] = (dados.situacoesDe.get(documentoId) ?? []).flatMap((s) => s.entregas_abertas)
  const [entrega, setEntrega] = useState(entregaId ?? (abertas.length === 1 ? abertas[0].id : ''))
  const [data, setData] = useState(dados.hoje)
  const [foto, setFoto] = useState<File | null>(null)
  const [obs, setObs] = useState('')
  const [erros, setErros] = useState<Erros>({})
  const [salvando, setSalvando] = useState(false)

  if (!doc) {
    return (
      <main class="tela">
        <Topo titulo="Recolher cópia" aoVoltar={voltar} />
        <p>Este projeto não está mais no aparelho.</p>
      </main>
    )
  }
  const descrever = (e: Linha) => {
    const emp = dados.empresaPorId.get(String(e.empresa_id))?.nome ?? 'empresa?'
    const rev = rotuloRevisao(dados.revisaoPorId.get(String(e.revisao_id)))
    return `${emp} · ${rev} · entregue em ${dataBR(String(e.data_evento))}${e.colaborador ? ` a ${String(e.colaborador)}` : ''}`
  }

  const salvar = async (ev: Event) => {
    ev.preventDefault()
    const e: Erros = {}
    const alvo = abertas.find((x) => x.id === entrega)
    if (!alvo) e.entrega = 'Escolha qual cópia foi devolvida.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) e.data = 'Informe a data.'
    setErros(e)
    if (!alvo || Object.keys(e).length > 0) return
    if (!confirm(`Registrar a devolução de ${doc.codigo}: ${descrever(alvo)}, em ${dataBR(data)}?`)) return
    setSalvando(true)
    try {
      await registrarDevolucao(obra.id, usuario.id, alvo, { data_evento: data, observacao: obs }, foto)
      await recarregar()
      avisar(`Devolução registrada: ${doc.codigo} (${dados.empresaPorId.get(String(alvo.empresa_id))?.nome ?? ''}).`)
      trocar({ nome: 'prancha', documentoId: doc.id })
    } catch (err) {
      setSalvando(false)
      avisar(`Não foi possível registrar: ${err instanceof Error ? err.message : String(err)}`, 'erro')
    }
  }

  return (
    <main class="tela">
      <Topo titulo="Recolher cópia" sub={`${doc.codigo} · ${doc.titulo}`} aoVoltar={voltar} />
      {abertas.length === 0 ? (
        <p class="pj-vazio">Sem cópias desta prancha em campo</p>
      ) : (
        <form onSubmit={salvar} class="pj-form" noValidate>
          <Campo rotulo="Qual cópia foi devolvida" erro={erros.entrega}>
            <select value={entrega} onChange={(e) => setEntrega(e.currentTarget.value)}>
              <option value="">Escolher</option>
              {abertas.map((e) => (
                <option key={e.id} value={e.id}>
                  {descrever(e)}
                </option>
              ))}
            </select>
          </Campo>
          <div class="pj-campos">
            <Campo rotulo="Data da devolução" erro={erros.data}>
              <input type="date" value={data} onInput={(e) => setData(e.currentTarget.value)} required />
            </Campo>
          </div>
          <CampoFoto foto={foto} setFoto={setFoto} />
          <Campo rotulo="Observação">
            <textarea value={obs} onInput={(e) => setObs(e.currentTarget.value)} maxLength={2000} rows={2} />
          </Campo>
          <button type="submit" class="principal" disabled={salvando}>
            Registrar devolução
          </button>
        </form>
      )}
    </main>
  )
}
