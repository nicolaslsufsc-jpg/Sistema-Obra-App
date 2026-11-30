// Mapa do canteiro: a pessoa escolhe uma figura na paleta (por categoria ou pela busca) e toca na folha
// para colocar; depois arrasta, gira, muda o tamanho, renomeia, duplica, muda a ordem, trava ou apaga.
// Também escreve texto livre, desenha caminhos, setas, linhas e áreas coloridas, ponto a ponto, e
// retângulos de setor. Fundo: a planta do pavimento que já está no aparelho ou a folha em
// branco com grade. Cada folha pode ter mais de um mapa. Tudo fica guardado no aparelho (../banco.ts).
// Uma tela só: o "voltar" do Android cai direto no menu (casca do app).
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { PropsModulo } from '../../modulos'
import { plantasDoPavimento } from '../../fvs/plantas'
import { baixarBlob } from '../../nucleo/baixar'
import { sincronizador } from '../../nucleo/servicos'
import { usarSincronizacao } from '../../nucleo/usarSincronizacao'
import { Cabecalho } from '../../telas/Cabecalho'
import {
  FOLHA_GERAL,
  FUNDO_GRADE,
  MAPA_PRINCIPAL,
  NOME_DE_MAPA_MAX,
  NOME_DO_PRINCIPAL,
  apagarMapa,
  guardarMapa,
  lerMapa,
  mapasDaFolha,
  renomearMapa,
  type MapaDaLista,
} from '../banco'
import { nomeDoArquivo, pdfDoMapa, pngDoMapa, svgDoItem, svgDosItens, type PedidoDeImagem } from '../exportar'
import { CATEGORIAS, FIGURAS, figuraPorId, semAcento, svgDaFigura, type IdCategoria } from '../figuras'
import { pedacosDoFundo, svgDaGrade, svgDasPecas, type PlantaDeFundo } from '../fundo'
import {
  ALTURA_EM_BRANCO,
  CORES,
  LARGURA,
  LETRAS,
  NOME_MAX,
  TEXTO,
  TRACADOS,
  ajustarVista,
  alternarFundo,
  alturaDoItem,
  apagar,
  aplicar,
  arrastarVista,
  colorir,
  desfazer,
  doItem,
  duplicar,
  ehTexto,
  ehTracado,
  escalar,
  larguraDoItem,
  mudarLetra,
  podeRefazer,
  proximaLetra,
  puxarCantoDoSetor,
  refazer,
  travar,
  folhaDe,
  girar,
  girarPara,
  giroParaOPonto,
  hexDaCor,
  itemNoPonto,
  mover,
  moverPonto,
  novoHistorico,
  paraFrente,
  paraTras,
  podeDesfazer,
  posicionar,
  redimensionar,
  renomear,
  tamanhoParaOPonto,
  telaParaFolha,
  tracar,
  zoomNoPonto,
  type Folha,
  type Historico,
  type ItemCanteiro,
  type Ponto,
  type TipoTracado,
  type Vista,
} from '../logica'
import '../canteiro.css'

/** Plantas de um pavimento que já estão no aparelho. A bancada de testes troca esta fonte. */
export type FonteDePlantas = (obraId: string, pavimento: { id: string; nome: string }) => Promise<PlantaDeFundo[]>

const plantasDaFvs: FonteDePlantas = (obraId, pavimento) => plantasDoPavimento(obraId, pavimento.id, pavimento.nome)

interface FolhaDaLista {
  id: string
  nome: string
}

type Gesto =
  | { tipo: 'mover'; id: string; dx: number; dy: number; x0: number; y0: number; andou: boolean; jaEscolhido: boolean }
  | { tipo: 'girar'; id: string }
  | { tipo: 'tamanho'; id: string }
  | { tipo: 'ponto'; id: string; indice: number }
  | { tipo: 'fundo'; x0: number; y0: number; ux: number; uy: number; andou: boolean; manter?: boolean }
  | { tipo: 'pinca'; d0: number; cx: number; cy: number; vista0: Vista }

/** Folga do toque, em pixels da tela: o dedo (com luva) pega a figura pequena e as alças. */
const FOLGA_PX = 14
const ALCA_PX = 22
/** Distância da alça de girar até a borda de cima da figura, em pixels da tela. */
const HASTE_PX = 30
const COR_SELECAO = '#1565c0'
const COR_TRAVADO = '#6b7280'

const ordem = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** Desenhos dos botões de traçado e do texto, na paleta. */
const ICONE_DO_TRACADO: Record<TipoTracado, string> = {
  caminho:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path d="M10 66 L38 30 L62 52 L82 20" fill="none" stroke="#e8772e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="14 9"/><path d="M92 8 L70 14 L86 30 Z" fill="#e8772e"/></svg>',
  seta: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path d="M10 64 L74 22" fill="none" stroke="#183951" stroke-width="7" stroke-linecap="round"/><path d="M92 10 L66 14 L80 34 Z" fill="#183951"/></svg>',
  linha: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path d="M10 62 L46 22 L90 46" fill="none" stroke="#183951" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  area: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path d="M14 20 L62 10 L90 40 L70 70 L20 62 Z" fill="#2f6fb5" fill-opacity="0.22" stroke="#2f6fb5" stroke-width="5" stroke-linejoin="round"/></svg>',
}
const ICONE_DO_TEXTO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect x="8" y="14" width="84" height="52" rx="6" fill="#ffffff" stroke="#183951" stroke-width="4"/><path d="M30 28 H70 M50 28 V56" fill="none" stroke="#183951" stroke-width="8" stroke-linecap="round"/><path d="M40 56 H60" stroke="#e8a317" stroke-width="6" stroke-linecap="round"/></svg>'

/** Uma entrada da paleta: figura, traçado ou texto. */
interface EntradaDaPaleta {
  id: string
  nome: string
  svg: string
  categoria: IdCategoria
}

/** A paleta inteira: na aba "Desenhar" vêm o texto, os traçados e o retângulo de setor. */
const PALETA: readonly EntradaDaPaleta[] = [
  { id: TEXTO, nome: 'Texto', svg: ICONE_DO_TEXTO, categoria: 'desenhar' },
  ...(Object.keys(TRACADOS) as TipoTracado[]).map((t) => ({ id: t, nome: TRACADOS[t].nome, svg: ICONE_DO_TRACADO[t], categoria: 'desenhar' as const })),
  ...FIGURAS.map((f) => ({ id: f.id, nome: f.nome, svg: svgDaFigura(f), categoria: f.categoria })),
]
const BUSCA_DA_PALETA = new Map(PALETA.map((e) => [e.id, semAcento(e.nome)]))

const icone = (d: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path d={d} />
  </svg>
)
const ICONES = {
  girarEsq: 'M4 5v5h5M4.6 10A8 8 0 1 1 5 16',
  girarDir: 'M20 5v5h-5M19.4 10A8 8 0 1 0 19 16',
  menor: 'M5 12h14',
  maior: 'M12 5v14M5 12h14',
  duplicar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  frente: 'M12 19V6M6 11l6-6 6 6M5 21h14',
  tras: 'M12 5v13M6 13l6 6 6-6M5 3h14',
  desfazer: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  refazer: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
  travado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  solto: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  fundo: 'M4 6h16v12H4z',
  semFundo: 'M4 6h16v12H4zM4 18L20 6',
}

export function ModuloCanteiro({ usuario, obra, aoSair, aoPerderObra, fontePlantas = plantasDaFvs }: PropsModulo & { fontePlantas?: FonteDePlantas }) {
  const { estado } = usarSincronizacao(usuario.id, obra.id, aoPerderObra)

  const [folhas, setFolhas] = useState<FolhaDaLista[]>([{ id: FOLHA_GERAL, nome: 'Canteiro geral' }])
  const [folhaId, setFolhaId] = useState<string>(() => (history.state?.canteiro?.folha as string | undefined) ?? FOLHA_GERAL)
  const [mapaId, setMapaId] = useState<string>(() => (history.state?.canteiro?.mapa as string | undefined) ?? MAPA_PRINCIPAL)
  const [mapas, setMapas] = useState<MapaDaLista[]>([{ id: MAPA_PRINCIPAL, nome: NOME_DO_PRINCIPAL, figuras: 0 }])
  const [plantas, setPlantas] = useState<PlantaDeFundo[]>([])
  const [fundoId, setFundoId] = useState<string>(FUNDO_GRADE)
  const [hist, setHistDaTela] = useState<Historico>(() => novoHistorico())
  // o histórico também fica numa referência, atualizada na hora: dois toques seguidos no mesmo botão
  // (girar, girar) partem sempre do passo anterior, mesmo antes de a tela redesenhar
  const histAtual = useRef(hist)
  const setHist = (h: Historico) => {
    histAtual.current = h
    setHistDaTela(h)
  }
  /** "<folha>|<mapa>" do mapa já lido (antes disso nada é desenhado nem gravado) */
  const [lida, setLida] = useState<string | null>(null)
  const [rascunho, setRascunho] = useState<readonly ItemCanteiro[] | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  /** figura da paleta esperando o toque na folha */
  const [armada, setArmada] = useState<string | null>(null)
  /** caminho ou área sendo desenhado, ponto a ponto */
  const [traco, setTraco] = useState<{ tipo: TipoTracado; pontos: Ponto[] } | null>(null)
  const [corDoTraco, setCorDoTraco] = useState<string>(CORES[0].id)
  const [vista, setVista] = useState<Vista | null>(null)
  const [area, setArea] = useState<{ w: number; h: number }>({ w: 0, h: 0 })
  const [ajuda, setAjuda] = useState(false)
  const [painelDeMapas, setPainelDeMapas] = useState(false)
  const [nomeDoMapaDigitado, setNomeDoMapaDigitado] = useState('')
  const [confirmarApagar, setConfirmarApagar] = useState(false)
  /** "Apagar" da figura escolhida pede um segundo toque ("Confirmar") */
  const [confirmarItem, setConfirmarItem] = useState(false)
  const [categoria, setCategoria] = useState<IdCategoria>('desenhar')
  const [busca, setBusca] = useState('')
  const [aviso, setAviso] = useState('')
  const [exportando, setExportando] = useState<'png' | 'pdf' | null>(null)

  const caixa = useRef<HTMLDivElement>(null)
  const palco = useRef<SVGSVGElement>(null)
  const gesto = useRef<Gesto | null>(null)
  const ponteiros = useRef(new Map<number, { x: number; y: number }>())
  const gravacao = useRef<Promise<void>>(Promise.resolve())
  const campoDoNome = useRef<HTMLInputElement>(null)
  /** depois de colocar um texto (ou tocar de novo nele), o campo abre para escrever */
  const [focarNome, setFocarNome] = useState(false)

  // ---------------- folhas (canteiro geral + pavimentos da obra) ----------------
  useEffect(() => {
    let vivo = true
    sincronizador
      .linhas('pavimentos', obra.id)
      .then((linhas) => {
        if (!vivo) return
        const pavs = linhas
          .map((l) => ({ id: l.id, nome: String(l.nome ?? ''), ordem: Number(l.ordem ?? 0) }))
          .sort((a, b) => a.ordem - b.ordem || ordem.compare(a.nome, b.nome))
        setFolhas([{ id: FOLHA_GERAL, nome: 'Canteiro geral' }, ...pavs.map(({ id, nome }) => ({ id, nome }))])
      })
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [obra.id, estado.versaoDados])

  const folhaAtual = folhas.find((f) => f.id === folhaId)
  const nomeDaFolha = folhaAtual?.nome ?? 'Canteiro geral'
  const mapaAtual = mapas.find((m) => m.id === mapaId)
  const nomeDoMapa = mapaAtual?.nome ?? NOME_DO_PRINCIPAL

  // ---------------- mapa e plantas da folha escolhida ----------------
  const chaveLida = `${folhaId}|${mapaId}`
  useEffect(() => {
    let vivo = true
    setLida(null)
    setSel(null)
    setArmada(null)
    setTraco(null)
    setRascunho(null)
    setConfirmarApagar(false)
    gesto.current = null
    const pav = folhaId === FOLHA_GERAL ? null : { id: folhaId, nome: nomeDaFolha }
    Promise.all([
      lerMapa(obra.id, folhaId, mapaId),
      pav ? fontePlantas(obra.id, pav).catch(() => [] as PlantaDeFundo[]) : Promise.resolve([] as PlantaDeFundo[]),
      mapasDaFolha(obra.id, folhaId),
    ])
      .then(([mapa, pls, lista]) => {
        if (!vivo) return
        setPlantas(pls)
        setMapas(lista)
        setHist(novoHistorico(mapa.itens))
        // fundo ainda não escolhido neste mapa: sugere a primeira planta do pavimento
        setFundoId(mapa.fundo ?? pls[0]?.id ?? FUNDO_GRADE)
        setLida(`${folhaId}|${mapaId}`)
      })
      .catch(() => {
        if (!vivo) return
        setPlantas([])
        setHist(novoHistorico())
        setFundoId(FUNDO_GRADE)
        setLida(`${folhaId}|${mapaId}`)
        setAviso('Não consegui ler o mapa guardado neste aparelho.')
      })
    return () => {
      vivo = false
    }
    // nomeDaFolha fica de fora: o nome chegar depois não pode reler o mapa por cima do que foi feito
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obra.id, folhaId, mapaId, fontePlantas])

  const pronta = lida === chaveLida
  const planta = plantas.find((p) => p.id === fundoId)
  const folha: Folha = useMemo(() => (planta ? folhaDe(planta.largura, planta.altura) : { largura: LARGURA, altura: ALTURA_EM_BRANCO }), [planta])
  const itens = rascunho ?? hist.atual
  const selecionado = sel ? itens.find((i) => i.id === sel) : undefined

  // ---------------- gravar no aparelho ----------------
  const gravar = useCallback(
    (lista: readonly ItemCanteiro[], fundo: string) => {
      gravacao.current = gravacao.current
        .then(() => guardarMapa(obra.id, folhaId, mapaId, { fundo, itens: lista }))
        .catch(() => setAviso('Não consegui guardar neste aparelho. Confira o espaço livre.'))
    },
    [obra.id, folhaId, mapaId],
  )

  /** Um passo: entra no "desfazer" e é guardado na hora. */
  const passo = (mudar: (itens: readonly ItemCanteiro[]) => readonly ItemCanteiro[]) => {
    const antes = histAtual.current
    const novo = aplicar(antes, mudar(antes.atual))
    if (novo === antes) return
    setHist(novo)
    gravar(novo.atual, fundoId)
    setAviso('')
  }

  /** Desfazer (`para` = desfazer) ou refazer (`para` = refazer) um passo. */
  const andarNoHistorico = (para: (h: Historico) => Historico) => {
    const antes = histAtual.current
    const novo = para(antes)
    if (novo === antes) return
    setHist(novo)
    setRascunho(null)
    setConfirmarItem(false)
    if (sel && !novo.atual.some((i) => i.id === sel)) setSel(null)
    gravar(novo.atual, fundoId)
  }
  const voltarPasso = () => andarNoHistorico(desfazer)
  const refazerPasso = () => andarNoHistorico(refazer)

  // trocou a figura escolhida: o "Confirmar" do apagar volta a ser "Apagar"
  useEffect(() => setConfirmarItem(false), [sel])

  useEffect(() => {
    if (!focarNome) return
    setFocarNome(false)
    const campo = campoDoNome.current
    if (campo && !campo.disabled) {
      campo.focus()
      campo.select()
    }
  }, [focarNome, sel])

  const lembrar = (folhaNova: string, mapaNovo: string) => history.replaceState({ ...(history.state ?? {}), tela: 'canteiro', canteiro: { folha: folhaNova, mapa: mapaNovo } }, '')

  const trocarFolha = (id: string) => {
    lembrar(id, MAPA_PRINCIPAL)
    setMapaId(MAPA_PRINCIPAL)
    setFolhaId(id)
    setPainelDeMapas(false)
  }

  const trocarMapa = (id: string) => {
    lembrar(folhaId, id)
    setMapaId(id)
  }

  const trocarFundo = (id: string) => {
    setFundoId(id)
    gravar(histAtual.current.atual, id)
  }

  // ---------------- mapas da folha (fases) ----------------
  const relerMapas = () => mapasDaFolha(obra.id, folhaId).then(setMapas)

  /** Nome livre para um mapa novo: "Mapa 2", "Mapa 3"... */
  const proximoNome = () => {
    const usados = new Set(mapas.map((m) => m.nome))
    let k = mapas.length + 1
    while (usados.has(`Mapa ${k}`)) k++
    return `Mapa ${k}`
  }

  /** Cria um mapa na mesma folha: vazio ou com as figuras do mapa atual (para a fase seguinte da obra). */
  const novoMapa = async (comCopia: boolean) => {
    const id = crypto.randomUUID()
    const nome = comCopia ? `${nomeDoMapa} (cópia)`.slice(0, NOME_DE_MAPA_MAX) : proximoNome()
    try {
      await gravacao.current
      await guardarMapa(obra.id, folhaId, id, { nome, fundo: fundoId, itens: comCopia ? histAtual.current.atual : [] })
      await relerMapas()
      setNomeDoMapaDigitado(nome)
      trocarMapa(id)
    } catch {
      setAviso('Não consegui guardar neste aparelho. Confira o espaço livre.')
    }
  }

  const salvarNomeDoMapa = async () => {
    try {
      await gravacao.current
      // garante que o mapa existe (o principal nunca usado ainda não tem registro)
      await guardarMapa(obra.id, folhaId, mapaId, { fundo: fundoId, itens: histAtual.current.atual })
      await renomearMapa(obra.id, folhaId, mapaId, nomeDoMapaDigitado)
      await relerMapas()
    } catch {
      setAviso('Não consegui guardar neste aparelho. Confira o espaço livre.')
    }
  }

  const apagarEsteMapa = async () => {
    try {
      await gravacao.current
      await apagarMapa(obra.id, folhaId, mapaId)
      setConfirmarApagar(false)
      if (mapaId === MAPA_PRINCIPAL) {
        // o principal não some: fica vazio
        setHist(novoHistorico())
        setSel(null)
        setNomeDoMapaDigitado(NOME_DO_PRINCIPAL)
        await relerMapas()
      } else {
        setNomeDoMapaDigitado(mapas.find((m) => m.id === MAPA_PRINCIPAL)?.nome ?? NOME_DO_PRINCIPAL)
        trocarMapa(MAPA_PRINCIPAL)
      }
    } catch {
      setAviso('Não consegui apagar neste aparelho.')
    }
  }

  const abrirPainelDeMapas = () => {
    setNomeDoMapaDigitado(nomeDoMapa)
    setConfirmarApagar(false)
    setPainelDeMapas(!painelDeMapas)
  }

  // ---------------- tamanho da área do desenho e vista ----------------
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setArea({ w: el.clientWidth, h: el.clientHeight })
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const temArea = area.w > 0 && area.h > 0
  // a folha inteira na tela ao abrir e ao trocar de folha, de mapa ou de fundo (girar o aparelho mantém o zoom)
  useEffect(() => {
    if (temArea) setVista(ajustarVista(folha, area.w, area.h))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temArea, folha.altura, folhaId, mapaId, fundoId])

  const limitesDeZoom = (): [number, number] => {
    const k = ajustarVista(folha, area.w || 1, area.h || 1).k
    return [k * 0.5, k * 14]
  }

  const zoom = (fator: number, px = area.w / 2, py = area.h / 2) => {
    const [min, max] = limitesDeZoom()
    setVista((v) => (v ? zoomNoPonto(v, fator, px, py, min, max) : v))
  }

  /** + e − da tela: com uma figura escolhida, o zoom é em volta dela (senão ela saía da tela). */
  const zoomDoBotao = (fator: number) => {
    if (!vista || !selecionado) return zoom(fator)
    const px = (selecionado.x - vista.x) * vista.k
    const py = (selecionado.y - vista.y) * vista.k
    // figura fora da tela: o zoom a traz para o meio
    if (px < 0 || py < 0 || px > area.w || py > area.h) {
      const [min, max] = limitesDeZoom()
      const k = Math.min(max, Math.max(min, vista.k * fator))
      return setVista({ k, x: selecionado.x - area.w / 2 / k, y: selecionado.y - area.h / 2 / k })
    }
    zoom(fator, px, py)
  }

  // ---------------- traçado (caminho, seta, linha e área) ----------------
  const armar = (id: string) => {
    setSel(null)
    setAviso('')
    if (id in TRACADOS) {
      setArmada(null)
      setTraco(traco?.tipo === id ? null : { tipo: id as TipoTracado, pontos: [] })
    } else {
      setTraco(null)
      setArmada(armada === id ? null : id)
    }
  }

  const concluirTraco = () => {
    if (!traco || traco.pontos.length < TRACADOS[traco.tipo].minimo) return
    const id = crypto.randomUUID()
    passo((l) => tracar(l, traco.tipo, traco.pontos, folha, id, corDoTraco))
    setTraco(null)
    setSel(id)
  }

  /** Cor seguinte da lista (no traçado escolhido ou no que está sendo desenhado). */
  const proximaCor = (atual: string | undefined) => CORES[(CORES.findIndex((c) => c.id === atual) + 1) % CORES.length].id

  // ---------------- toque, caneta e mouse ----------------
  const naCaixa = (e: PointerEvent | WheelEvent): [number, number] => {
    const r = palco.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  const alcas = (i: ItemCanteiro, k: number) => ({
    girar: doItem(i, 0, -(alturaDoItem(i) / 2 + HASTE_PX / k)),
    // o texto muda de tamanho pelo botão P / M / G, sem alça de canto
    tamanho: ehTexto(i) ? null : doItem(i, larguraDoItem(i) / 2, alturaDoItem(i) / 2),
  })

  const aoApertar = (e: PointerEvent) => {
    if (!vista || !pronta || (e.pointerType === 'mouse' && e.button !== 0)) return
    // botão lateral da caneta não desenha
    if (e.pointerType === 'pen' && e.button !== 0) return
    palco.current?.setPointerCapture(e.pointerId)
    const [px, py] = naCaixa(e)
    ponteiros.current.set(e.pointerId, { x: px, y: py })

    if (ponteiros.current.size === 2) {
      // dois dedos: pinça (o que estava no meio, sem ter virado passo, é descartado)
      const [a, b] = [...ponteiros.current.values()]
      setRascunho(null)
      gesto.current = { tipo: 'pinca', d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vista0: vista }
      return
    }
    if (ponteiros.current.size > 2) return

    const [fx, fy] = telaParaFolha(vista, px, py)
    if (!armada && !traco) {
      if (selecionado && !selecionado.travado) {
        const distancia = (p: readonly [number, number]) => Math.hypot(p[0] - fx, p[1] - fy)
        const perto = (p: readonly [number, number]) => distancia(p) <= ALCA_PX / vista.k
        const pontos = selecionado.pontos
        if (pontos) {
          // traçado: cada ponto é uma alça (a mais perto do dedo)
          let melhor = -1
          pontos.forEach((p, n) => {
            if (perto(p) && (melhor < 0 || distancia(p) < distancia(pontos[melhor]))) melhor = n
          })
          if (melhor >= 0) {
            gesto.current = { tipo: 'ponto', id: selecionado.id, indice: melhor }
            return
          }
        } else {
          const a = alcas(selecionado, vista.k)
          if (perto(a.girar)) {
            gesto.current = { tipo: 'girar', id: selecionado.id }
            return
          }
          if (a.tamanho && perto(a.tamanho)) {
            gesto.current = { tipo: 'tamanho', id: selecionado.id }
            return
          }
        }
      }
      const item = itemNoPonto(itens, fx, fy, FOLGA_PX / vista.k)
      if (item?.travado) {
        // travado: o toque escolhe (para destravar), mas o arrasto move a folha, não o item
        setSel(item.id)
        gesto.current = { tipo: 'fundo', x0: px, y0: py, ux: px, uy: py, andou: false, manter: true }
        return
      }
      if (item) {
        setSel(item.id)
        gesto.current = { tipo: 'mover', id: item.id, dx: item.x - fx, dy: item.y - fy, x0: px, y0: py, andou: false, jaEscolhido: item.id === sel }
        return
      }
    }
    gesto.current = { tipo: 'fundo', x0: px, y0: py, ux: px, uy: py, andou: false }
  }

  const aoMover = (e: PointerEvent) => {
    const g = gesto.current
    if (!g || !vista || !ponteiros.current.has(e.pointerId)) return
    const [px, py] = naCaixa(e)
    ponteiros.current.set(e.pointerId, { x: px, y: py })
    const [fx, fy] = telaParaFolha(vista, px, py)
    switch (g.tipo) {
      case 'pinca': {
        if (ponteiros.current.size < 2) return
        const [a, b] = [...ponteiros.current.values()]
        const cx = (a.x + b.x) / 2
        const cy = (a.y + b.y) / 2
        const [min, max] = limitesDeZoom()
        setVista(zoomNoPonto(arrastarVista(g.vista0, cx - g.cx, cy - g.cy), Math.hypot(a.x - b.x, a.y - b.y) / g.d0, cx, cy, min, max))
        return
      }
      case 'mover':
        if (!g.andou && Math.hypot(px - g.x0, py - g.y0) < 5) return
        g.andou = true
        setRascunho(mover(hist.atual, g.id, fx + g.dx, fy + g.dy, folha))
        return
      case 'girar': {
        const i = hist.atual.find((x) => x.id === g.id)
        if (i) setRascunho(girarPara(hist.atual, g.id, giroParaOPonto(i, fx, fy)))
        return
      }
      case 'tamanho': {
        const i = hist.atual.find((x) => x.id === g.id)
        // setor: largura e altura cada uma por si (canto oposto parado); figura: na proporção dela
        if (i) setRascunho(i.tipo === 'setor' ? puxarCantoDoSetor(hist.atual, g.id, fx, fy) : redimensionar(hist.atual, g.id, tamanhoParaOPonto(i, fx, fy)))
        return
      }
      case 'ponto':
        setRascunho(moverPonto(hist.atual, g.id, g.indice, fx, fy, folha))
        return
      case 'fundo':
        if (!g.andou && Math.hypot(px - g.x0, py - g.y0) < 6) return
        g.andou = true
        setVista(arrastarVista(vista, px - g.ux, py - g.uy))
        g.ux = px
        g.uy = py
        return
    }
  }

  const aoSoltar = (e: PointerEvent) => {
    if (!ponteiros.current.has(e.pointerId)) return
    ponteiros.current.delete(e.pointerId)
    const g = gesto.current
    if (!g) return
    if (g.tipo === 'pinca') {
      // só termina quando os dois dedos saem (o dedo que sobra não arrasta nada)
      if (ponteiros.current.size === 0) gesto.current = null
      return
    }
    gesto.current = null
    if (g.tipo === 'mover' && !g.andou && g.jaEscolhido && rascunho === null) {
      // segundo toque no texto já escolhido: abre o campo para escrever
      const i = hist.atual.find((x) => x.id === g.id)
      if (i && ehTexto(i)) setFocarNome(true)
    }
    if (g.tipo === 'fundo') {
      if (g.andou || !vista || g.manter) return
      const [fx, fy] = telaParaFolha(vista, g.x0, g.y0)
      const fora = fx < 0 || fy < 0 || fx > folha.largura || fy > folha.altura
      if (traco) {
        // cada toque na folha é mais um ponto do caminho ou da área
        if (!fora) setTraco({ tipo: traco.tipo, pontos: [...traco.pontos, [Math.round(fx), Math.round(fy)]] })
      } else if (armada) {
        // toque fora da folha não coloca nada
        if (fora) return
        const id = crypto.randomUUID()
        passo((l) => posicionar(l, armada, fx, fy, folha, id))
        setSel(id)
        // texto novo: o campo já abre para escrever
        if (armada === TEXTO) setFocarNome(true)
        setArmada(null)
      } else setSel(null)
      return
    }
    if (rascunho) {
      passo(() => rascunho)
      setRascunho(null)
    }
  }

  const aoCancelar = (e: PointerEvent) => {
    ponteiros.current.delete(e.pointerId)
    if (ponteiros.current.size === 0) gesto.current = null
    setRascunho(null)
  }

  const aoRolar = (e: WheelEvent) => {
    e.preventDefault()
    const [px, py] = naCaixa(e)
    zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, px, py)
  }

  /** Apagar pede confirmação: o primeiro toque arma, o segundo apaga. */
  const apagarEscolhido = () => {
    if (!selecionado || selecionado.travado) return
    if (!confirmarItem) return setConfirmarItem(true)
    const id = selecionado.id
    passo((l) => apagar(l, id))
    setSel(null)
    setConfirmarItem(false)
  }

  const duplicarEscolhido = () => {
    if (!sel) return
    const id = crypto.randomUUID()
    passo((l) => duplicar(l, sel, id, folha))
    setSel(id)
  }

  // teclado do PC: Delete apaga (duas vezes: confirma), Ctrl+Z desfaz, Ctrl+Y ou Ctrl+Shift+Z refaz,
  // Ctrl+D duplica, Enter conclui o traçado, Esc solta
  const teclas = useRef<(e: KeyboardEvent) => void>(() => {})
  teclas.current = (e) => {
    const alvo = e.target as HTMLElement | null
    if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT' || alvo.tagName === 'TEXTAREA')) return
    const comCtrl = e.ctrlKey || e.metaKey
    if ((comCtrl && e.key.toLowerCase() === 'y') || (comCtrl && e.shiftKey && e.key.toLowerCase() === 'z')) {
      e.preventDefault()
      refazerPasso()
    } else if (comCtrl && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      voltarPasso()
    } else if (comCtrl && e.key.toLowerCase() === 'd' && sel) {
      e.preventDefault()
      duplicarEscolhido()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
      e.preventDefault()
      apagarEscolhido()
    } else if (e.key === 'Enter' && traco) {
      e.preventDefault()
      concluirTraco()
    } else if (e.key === 'Escape') {
      setArmada(null)
      setTraco(null)
      setAjuda(false)
      setConfirmarItem(false)
    }
  }
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => teclas.current(e)
    window.addEventListener('keydown', ouvir)
    return () => window.removeEventListener('keydown', ouvir)
  }, [])

  // ---------------- exportar ----------------
  const exportar = async (formato: 'png' | 'pdf') => {
    if (exportando) return
    setExportando(formato)
    setAviso('')
    try {
      const hoje = new Date()
      // o nome do mapa só entra quando a folha tem mais de um ou ele foi renomeado
      const comMapa = mapas.length > 1 || nomeDoMapa !== NOME_DO_PRINCIPAL
      const pedido: PedidoDeImagem = {
        folha,
        itens: hist.atual,
        planta,
        titulo: `Mapa do canteiro · ${obra.nome}`,
        subtitulo: [nomeDaFolha, comMapa ? nomeDoMapa : '', hoje.toLocaleDateString('pt-BR')].filter(Boolean).join(' · '),
      }
      const blob = formato === 'pdf' ? await pdfDoMapa(pedido) : await pngDoMapa(pedido)
      const nome = nomeDoArquivo(obra.codigo, comMapa ? `${nomeDaFolha} ${nomeDoMapa}` : nomeDaFolha, hoje, formato)
      baixarBlob(nome, blob)
      setSel(null)
      setAviso(`Arquivo salvo: ${nome}`)
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'Não consegui montar o arquivo.')
    } finally {
      setExportando(null)
    }
  }

  // ---------------- desenho ----------------
  const pedacos = useMemo(() => (planta ? pedacosDoFundo(planta, Math.max(1600, area.w * 2)) : []), [planta, area.w])
  const fundoSvg = useMemo(() => (planta ? (planta.fundo ? '' : svgDasPecas(planta)) : svgDaGrade(folha)), [planta, folha])
  const k = vista?.k ?? 1
  // nome com pelo menos 11 px na tela (arredondado em passos, para não redesenhar a cada milímetro de pinça)
  const letraMin = Math.round((11 / k) * 2) / 2
  const itensSvg = useMemo(() => svgDosItens(itens, letraMin), [itens, letraMin])
  const alca = selecionado && !selecionado.pontos && vista ? alcas(selecionado, k) : null
  const nomeArmado = armada ? (armada === TEXTO ? 'Texto' : figuraPorId(armada)?.nome) : undefined
  // prévia do traçado: com dois pontos ou mais já aparece como vai ficar
  const tracoSvg = useMemo(() => {
    if (!traco || traco.pontos.length < 2) return ''
    return svgDoItem({ id: 'previa', tipo: traco.tipo, x: 0, y: 0, giro: 0, tamanho: 0, nome: '', pontos: traco.pontos, cor: corDoTraco })
  }, [traco, corDoTraco])
  const faltam = traco ? Math.max(0, TRACADOS[traco.tipo].minimo - traco.pontos.length) : 0
  const travado = !!selecionado?.travado

  // paleta: a aba escolhida, ou o que a busca achou em todas
  const termo = semAcento(busca)
  const naPaleta = termo ? PALETA.filter((e) => BUSCA_DA_PALETA.get(e.id)!.includes(termo)) : PALETA.filter((e) => e.categoria === categoria)

  const botao = (rotulo: string, testid: string, d: string, acao: () => void, desligado = travado) => (
    <button type="button" aria-label={rotulo} title={rotulo} data-testid={testid} disabled={desligado} onClick={acao}>
      {icone(d)}
    </button>
  )
  const botaoDaCor = (i: ItemCanteiro) => (
    <button
      type="button"
      class="ct-cor"
      aria-label={`Cor: ${CORES.find((c) => c.id === i.cor)?.nome}`}
      title="Trocar a cor"
      data-testid="canteiro-cor"
      disabled={travado}
      onClick={() => passo((l) => colorir(l, i.id, proximaCor(i.cor)))}
    >
      <span style={{ background: hexDaCor(i.cor) }} />
    </button>
  )
  const girarDir = (i: ItemCanteiro) => botao('Girar para a direita', 'canteiro-girar-dir', ICONES.girarDir, () => passo((l) => girar(l, i.id, 15)))
  const tamanhoMaisMenos = (i: ItemCanteiro) => (
    <>
      {botao('Diminuir', 'canteiro-menor', ICONES.menor, () => passo((l) => escalar(l, i.id, 1 / 1.2)))}
      {botao('Aumentar', 'canteiro-maior', ICONES.maior, () => passo((l) => escalar(l, i.id, 1.2)))}
    </>
  )
  /** Botões da figura escolhida: no máximo sete por fila (cabem em 375 px com alvo de 44 px). */
  const acoesDoItem = (i: ItemCanteiro) => {
    if (ehTracado(i)) return botaoDaCor(i)
    if (ehTexto(i))
      return (
        <>
          {botaoDaCor(i)}
          <button
            type="button"
            class="ct-letra"
            aria-label={`Tamanho do texto: ${LETRAS[i.letra ?? 'm'].nome}`}
            title="Tamanho do texto"
            data-testid="canteiro-letra"
            disabled={travado}
            onClick={() => passo((l) => mudarLetra(l, i.id, proximaLetra(i.letra)))}
          >
            {LETRAS[i.letra ?? 'm'].curto}
          </button>
          {botao(i.fundo ? 'Tirar o fundo branco' : 'Pôr fundo branco', 'canteiro-fundo-texto', i.fundo ? ICONES.semFundo : ICONES.fundo, () => passo((l) => alternarFundo(l, i.id)))}
          {girarDir(i)}
        </>
      )
    if (i.tipo === 'setor')
      return (
        <>
          {botaoDaCor(i)}
          {girarDir(i)}
          {tamanhoMaisMenos(i)}
        </>
      )
    return (
      <>
        {botao('Girar para a esquerda', 'canteiro-girar-esq', ICONES.girarEsq, () => passo((l) => girar(l, i.id, -15)))}
        {girarDir(i)}
        {tamanhoMaisMenos(i)}
      </>
    )
  }

  return (
    <div class="ct-tela" data-testid="canteiro">
      <div class="ct-topo">
        <Cabecalho titulo="Mapa do canteiro" sub={obra.nome} aoVoltar={aoSair} paraMenu classe="ct-cab">
          <button type="button" class="ct-ajuda-botao" aria-label="Ajuda" aria-expanded={ajuda} onClick={() => setAjuda(!ajuda)}>
            ?
          </button>
        </Cabecalho>
        {ajuda && (
          <p class="ct-ajuda" data-testid="canteiro-ajuda">
            Escolha a categoria (ou busque pelo nome), toque numa figura e depois na folha. Arraste para mover. Na figura escolhida, a bolinha de cima gira e o quadrado do canto muda o tamanho; o cadeado trava no
            lugar. Texto: toque em Texto, na folha, e escreva. Caminho, Seta, Linha e Área: toque nos pontos e depois em Concluir. Dois dedos: zoom. O mapa fica só neste aparelho.
          </p>
        )}
        <div class="ct-barra">
          <select aria-label="Folha" data-testid="canteiro-folha" value={folhaId} onChange={(e) => trocarFolha((e.target as HTMLSelectElement).value)}>
            {folhas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
            {!folhaAtual && <option value={folhaId}>{nomeDaFolha}</option>}
          </select>
          <select aria-label="Mapa" data-testid="canteiro-mapa" value={mapaId} onChange={(e) => trocarMapa((e.target as HTMLSelectElement).value)}>
            {mapas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
            {!mapaAtual && <option value={mapaId}>{nomeDoMapa}</option>}
          </select>
          {plantas.length > 0 && (
            <select aria-label="Fundo" data-testid="canteiro-fundo" value={planta ? fundoId : FUNDO_GRADE} onChange={(e) => trocarFundo((e.target as HTMLSelectElement).value)}>
              <option value={FUNDO_GRADE}>Folha em branco</option>
              {plantas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo}
                </option>
              ))}
            </select>
          )}
        </div>
        <div class="ct-barra ct-barra-botoes">
          <button type="button" class="ct-icone" aria-label="Desfazer" title="Desfazer" data-testid="canteiro-desfazer" disabled={!podeDesfazer(hist)} onClick={voltarPasso}>
            {icone(ICONES.desfazer)}
          </button>
          <button type="button" class="ct-icone" aria-label="Refazer" title="Refazer" data-testid="canteiro-refazer" disabled={!podeRefazer(hist)} onClick={refazerPasso}>
            {icone(ICONES.refazer)}
          </button>
          <button type="button" data-testid="canteiro-mapas" aria-expanded={painelDeMapas} disabled={!pronta} onClick={abrirPainelDeMapas}>
            Mapas
          </button>
          <span class="ct-folga" />
          <button type="button" class="principal" data-testid="canteiro-exportar" disabled={!pronta || !!exportando} onClick={() => exportar('png')}>
            {exportando === 'png' ? 'Montando…' : 'PNG'}
          </button>
          <button type="button" class="principal" data-testid="canteiro-pdf" disabled={!pronta || !!exportando} onClick={() => exportar('pdf')}>
            {exportando === 'pdf' ? 'Montando…' : 'PDF A4'}
          </button>
        </div>
        {painelDeMapas && pronta && (
          <div class="ct-mapas" data-testid="canteiro-painel-mapas">
            <div class="ct-mapas-linha">
              <input
                class="ct-nome"
                aria-label="Nome do mapa"
                data-testid="canteiro-nome-mapa"
                maxLength={NOME_DE_MAPA_MAX}
                value={nomeDoMapaDigitado}
                onInput={(e) => setNomeDoMapaDigitado((e.target as HTMLInputElement).value)}
              />
              <button type="button" data-testid="canteiro-salvar-nome-mapa" disabled={!nomeDoMapaDigitado.trim() || nomeDoMapaDigitado.trim() === nomeDoMapa} onClick={salvarNomeDoMapa}>
                Salvar nome
              </button>
            </div>
            <div class="ct-mapas-linha">
              <button type="button" data-testid="canteiro-novo-mapa" onClick={() => novoMapa(false)}>
                Novo mapa
              </button>
              <button type="button" data-testid="canteiro-copiar-mapa" onClick={() => novoMapa(true)}>
                Copiar este mapa
              </button>
              {confirmarApagar ? (
                <button type="button" class="ct-apagar" data-testid="canteiro-confirmar-apagar-mapa" onClick={apagarEsteMapa}>
                  Confirmar: apagar
                </button>
              ) : (
                <button type="button" class="ct-apagar" data-testid="canteiro-apagar-mapa" onClick={() => setConfirmarApagar(true)}>
                  Apagar este mapa
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div class={`ct-palco${armada || traco ? ' ct-armada' : ''}`} ref={caixa}>
        {vista && pronta && (
          <svg
            ref={palco}
            class="ct-desenho"
            data-testid="canteiro-palco"
            data-vx={vista.x}
            data-vy={vista.y}
            data-vk={vista.k}
            data-figuras={itens.length}
            width={area.w}
            height={area.h}
            viewBox={`${vista.x} ${vista.y} ${area.w / k} ${area.h / k}`}
            onPointerDown={aoApertar}
            onPointerMove={aoMover}
            onPointerUp={aoSoltar}
            onPointerCancel={aoCancelar}
            onWheel={aoRolar}
            onContextMenu={(e) => e.preventDefault()}
          >
            <defs>
              <clipPath id="ct-corte">
                <rect x="0" y="0" width={folha.largura} height={folha.altura} />
              </clipPath>
            </defs>
            <rect x="0" y="0" width={folha.largura} height={folha.altura} fill="#ffffff" stroke="#8a8a8a" stroke-width={1 / k} />
            <g clip-path="url(#ct-corte)">
              {pedacos.map((q) => (
                <image key={`${q.x}|${q.y}`} href={q.href} x={q.x} y={q.y} width={q.lado} height={q.lado} preserveAspectRatio="none" />
              ))}
              <g dangerouslySetInnerHTML={{ __html: fundoSvg }} />
            </g>
            <g data-testid="canteiro-itens" dangerouslySetInnerHTML={{ __html: itensSvg }} />
            {traco && (
              <g data-testid="canteiro-previa" pointer-events="none">
                <g dangerouslySetInnerHTML={{ __html: tracoSvg }} />
                {traco.pontos.map(([x, y], n) => (
                  <circle key={n} cx={x} cy={y} r={6 / k} fill="#ffffff" stroke={hexDaCor(corDoTraco)} stroke-width={2.5 / k} />
                ))}
              </g>
            )}
            {selecionado?.pontos && !travado && (
              <g data-testid="canteiro-selecao" pointer-events="none">
                {selecionado.pontos.map(([x, y], n) => (
                  <circle key={n} data-testid={`canteiro-ponto-${n}`} cx={x} cy={y} r={9 / k} fill="#ffffff" stroke={COR_SELECAO} stroke-width={2.5 / k} />
                ))}
              </g>
            )}
            {selecionado && alca && (
              <g data-testid="canteiro-selecao" pointer-events="none">
                <g transform={`translate(${selecionado.x} ${selecionado.y}) rotate(${selecionado.giro})`}>
                  <rect
                    x={-larguraDoItem(selecionado) / 2}
                    y={-alturaDoItem(selecionado) / 2}
                    width={larguraDoItem(selecionado)}
                    height={alturaDoItem(selecionado)}
                    fill="none"
                    stroke={travado ? COR_TRAVADO : COR_SELECAO}
                    stroke-width={1.5 / k}
                    stroke-dasharray={`${5 / k} ${4 / k}`}
                  />
                  {!travado && <line x1="0" y1={-alturaDoItem(selecionado) / 2} x2="0" y2={-(alturaDoItem(selecionado) / 2 + HASTE_PX / k)} stroke={COR_SELECAO} stroke-width={1.5 / k} />}
                </g>
                {!travado && <circle data-testid="canteiro-alca-girar" cx={alca.girar[0]} cy={alca.girar[1]} r={10 / k} fill="#ffffff" stroke={COR_SELECAO} stroke-width={2.5 / k} />}
                {!travado && alca.tamanho && (
                  <rect
                    data-testid="canteiro-alca-tamanho"
                    x={alca.tamanho[0] - 9 / k}
                    y={alca.tamanho[1] - 9 / k}
                    width={18 / k}
                    height={18 / k}
                    fill={COR_SELECAO}
                    stroke="#ffffff"
                    stroke-width={2 / k}
                  />
                )}
              </g>
            )}
          </svg>
        )}
        {!pronta && <p class="ct-carregando">Carregando…</p>}
        <div class="ct-zoom">
          <button type="button" aria-label="Aproximar" data-testid="canteiro-mais-zoom" onClick={() => zoomDoBotao(1.4)}>
            +
          </button>
          <button type="button" aria-label="Afastar" onClick={() => zoomDoBotao(1 / 1.4)}>
            −
          </button>
          <button type="button" aria-label="Ver a folha inteira" data-testid="canteiro-inteira" onClick={() => temArea && setVista(ajustarVista(folha, area.w, area.h))}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      <div class="ct-pe">
        <div class="ct-linha" data-testid="canteiro-linha">
          {traco ? (
            <>
              <span class="ct-dica ct-linha-nome" role="status">
                {TRACADOS[traco.tipo].nome}: {faltam > 0 ? `toque na folha (${faltam === 1 ? 'falta 1 ponto' : `faltam ${faltam} pontos`})` : `${traco.pontos.length} pontos. Toque em mais ou conclua.`}
              </span>
              <div class="ct-acoes">
                <button type="button" class="ct-cor" aria-label={`Cor: ${CORES.find((c) => c.id === corDoTraco)?.nome}`} data-testid="canteiro-cor" onClick={() => setCorDoTraco(proximaCor(corDoTraco))}>
                  <span style={{ background: hexDaCor(corDoTraco) }} />
                </button>
                <button type="button" class="ct-texto" data-testid="canteiro-voltar-ponto" disabled={traco.pontos.length === 0} onClick={() => setTraco({ tipo: traco.tipo, pontos: traco.pontos.slice(0, -1) })}>
                  Voltar ponto
                </button>
                <button type="button" class="ct-texto principal" data-testid="canteiro-concluir" disabled={faltam > 0} onClick={concluirTraco}>
                  Concluir
                </button>
                <button type="button" class="ct-texto" data-testid="canteiro-cancelar" onClick={() => setTraco(null)}>
                  Cancelar
                </button>
              </div>
            </>
          ) : selecionado ? (
            <>
              <div class="ct-linha-nome">
                <input
                  key={selecionado.id}
                  ref={campoDoNome}
                  class="ct-nome"
                  aria-label={ehTexto(selecionado) ? 'Texto' : 'Nome da figura'}
                  data-testid="canteiro-nome"
                  maxLength={NOME_MAX}
                  value={selecionado.nome}
                  disabled={travado}
                  enterkeyhint="done"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                  }}
                  onChange={(e) => passo((l) => renomear(l, selecionado.id, (e.target as HTMLInputElement).value))}
                />
                {botao(travado ? 'Destravar' : 'Travar no lugar', 'canteiro-travar', travado ? ICONES.travado : ICONES.solto, () => passo((l) => travar(l, selecionado.id, !travado)), false)}
                <button type="button" class={`ct-texto ct-apagar${confirmarItem ? ' ct-confirmar' : ''}`} data-testid="canteiro-apagar" disabled={travado} onClick={apagarEscolhido}>
                  {confirmarItem ? 'Confirmar' : 'Apagar'}
                </button>
              </div>
              <div class="ct-acoes">
                {acoesDoItem(selecionado)}
                {botao('Duplicar', 'canteiro-duplicar', ICONES.duplicar, duplicarEscolhido, false)}
                {botao('Trazer para a frente', 'canteiro-frente', ICONES.frente, () => passo((l) => paraFrente(l, selecionado.id)), false)}
                {botao('Mandar para trás', 'canteiro-tras', ICONES.tras, () => passo((l) => paraTras(l, selecionado.id)), false)}
              </div>
            </>
          ) : (
            <span class="ct-dica" role="status">
              {aviso || (nomeArmado ? `Toque na folha: ${nomeArmado}` : `${itens.length} ${itens.length === 1 ? 'item' : 'itens'} no mapa`)}
            </span>
          )}
        </div>
        <div class="ct-cats">
          <input
            type="search"
            class="ct-busca"
            aria-label="Buscar figura pelo nome"
            placeholder="Buscar"
            data-testid="canteiro-busca"
            value={busca}
            onInput={(e) => setBusca((e.target as HTMLInputElement).value)}
          />
          <div class="ct-abas" role="tablist" aria-label="Categorias de figuras">
            {CATEGORIAS.map((c) => (
              <button
                type="button"
                key={c.id}
                role="tab"
                class="ct-aba"
                title={c.nome}
                aria-selected={!termo && categoria === c.id}
                data-testid={`canteiro-cat-${c.id}`}
                onClick={() => {
                  setBusca('')
                  setCategoria(c.id)
                }}
              >
                {c.curto}
              </button>
            ))}
          </div>
        </div>
        <div class="ct-paleta" data-testid="canteiro-paleta" role="toolbar" aria-label={termo ? 'Figuras achadas' : (CATEGORIAS.find((c) => c.id === categoria)?.nome ?? 'Figuras')}>
          {naPaleta.map((e) => {
            const apertado = e.id in TRACADOS ? traco?.tipo === e.id : armada === e.id
            return (
              <button type="button" key={e.id} class="ct-fig" data-testid={`fig-${e.id}`} aria-pressed={apertado} title={e.nome} onClick={() => armar(e.id)}>
                <span class="ct-fig-desenho" aria-hidden="true" dangerouslySetInnerHTML={{ __html: e.svg }} />
                <span class="ct-fig-nome">{e.nome}</span>
              </button>
            )
          })}
          {naPaleta.length === 0 && (
            <span class="ct-dica ct-sem-busca" role="status">
              Nenhuma figura com “{busca.trim()}”.
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
