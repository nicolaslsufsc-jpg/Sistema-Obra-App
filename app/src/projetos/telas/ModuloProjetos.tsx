// Módulo Projetos: navegação interna (o botão voltar do Android volta uma tela).
import { useCallback, useEffect, useState } from 'preact/hooks'
import type { ObraLocal, UsuarioLocal } from '../../nucleo/conta'
import { usarSincronizacao } from '../../nucleo/usarSincronizacao'
import { carregar, type DadosProjetos } from '../dados'
import { TelaInicio } from './TelaInicio'
import { TelaLista } from './TelaLista'
import { TelaPrancha } from './TelaPrancha'
import { FormDevolucao, FormEntrega } from './Formularios'
import { TelaEntregarCopia } from './TelaEntregarCopia'
import { TelaEmpresas } from './TelaEmpresas'
import { TelaAcoes } from './TelaAcoes'
import { TelaPainel } from './TelaPainel'
import { TelaObra } from './TelaObra'
import { TelaComprovante } from './TelaComprovante'
import { TelaEntregas } from './TelaEntregas'
import { TelaEntregasBase, TelaPranchasBase, type FiltroEntrega, type FiltroPrancha } from './TelaListasBase'
import { TelaAEntregar, TelaDistribuicao } from './TelaDistribuicao'
import { TelaAgora } from './TelaAgora'
import { TelaPessoa, TelaPessoas } from './TelaPessoas'
import { TelaPranchaBase, type AlvoPrancha } from './TelaPranchaBase'
import { FormDevolucaoLote, TelaAbas, type AbaProjetos } from './TelaAbas'
import { abasLigadas, telaPermitida } from '../chave_abas'
import { CADASTROS_LIGADOS } from '../tabelas'
import { atualizarNomesProjetos } from '../cadastros'
import { Mensagem } from './comum'
import { avisoDoEnvio } from '../aviso_sync'
import '../projetos.css'

export type TelaProjetos =
  | { nome: 'obra' }
  | { nome: 'painel'; importar?: boolean }
  | { nome: 'pranchas-base'; filtro?: FiltroPrancha }
  | { nome: 'entregas-base'; filtro?: FiltroEntrega; busca?: string }
  | { nome: 'a-entregar' }
  | { nome: 'agora' }
  | { nome: 'pessoas' }
  | { nome: 'pessoa'; chave: string }
  | { nome: 'distribuicao' }
  | { nome: 'inicio' }
  | ({ nome: 'prancha-base' } & AlvoPrancha)
  | { nome: 'lista'; ids?: string[]; titulo?: string; pasta?: string[] }
  | { nome: 'prancha'; documentoId: string }
  | { nome: 'entregar-copia'; disciplina?: string; pavimento?: string; marcadas?: string[] }
  | { nome: 'entregar'; documentoId: string; empresaId?: string; outras?: string[]; colaborador?: string; devolver?: string[] }
  | { nome: 'comprovante'; assinaturaId?: string; chave?: string }
  | { nome: 'entregas-lista'; busca?: string }
  | { nome: 'recolher'; documentoId: string; entregaId?: string }
  | { nome: 'empresas' }
  | { nome: 'acoes' }
  // protótipo em abas (29/11/2026), só com a chave de teste ligada (projetos/chave_abas.ts)
  | { nome: 'abas'; aba: AbaProjetos; grupo?: string }
  | { nome: 'retirar-lote'; entregas: string[]; titulo?: string }

export interface Contexto {
  usuario: UsuarioLocal
  obra: ObraLocal
  dados: DadosProjetos
  ir: (t: TelaProjetos) => void
  /** Troca a tela atual sem empilhar (ex.: depois de salvar um formulário). */
  trocar: (t: TelaProjetos) => void
  voltar: () => void
  /** Relê o banco do aparelho (depois de registrar algo). */
  recarregar: () => Promise<void>
  /** Sincroniza com o servidor agora (ex.: o pedido ao Autodoc ficou pronto). */
  sincronizar: () => Promise<void>
  /** Mensagem no alto da próxima tela ("Entrega registrada."). */
  avisar: (texto: string, tipo?: 'ok' | 'erro') => void
  /** App sem conta (um usuário, sem servidor): nada chega pela sincronização. */
  semConta: boolean
}

export function ModuloProjetos({
  usuario,
  obra,
  aoSair,
  aoPerderObra,
}: {
  usuario: UsuarioLocal
  obra: ObraLocal
  aoSair: () => void
  aoPerderObra: () => void
}) {
  const { estado, sincronizarAgora } = usarSincronizacao(usuario.id, obra.id, aoPerderObra)
  // com a chave de teste ligada, o módulo abre nas abas novas (Trocar); sem ela, no painel da obra, como antes
  const entrada: TelaProjetos = abasLigadas() ? { nome: 'abas', aba: 'trocar' } : { nome: 'obra' }
  const [tela, setTela] = useState<TelaProjetos>(() => (history.state?.projetos as TelaProjetos) ?? entrada)
  const [dados, setDados] = useState<DadosProjetos | null>(null)
  const [mensagem, setMensagem] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null)

  const recarregar = useCallback(async () => {
    setDados(await carregar(obra.id))
  }, [obra.id])

  useEffect(() => {
    recarregar()
  }, [recarregar, estado.versaoDados])

  // Cadastros (chave de teste): o nome de quem corrigiu vem de perfis, guardado no aparelho; sem internet, fica o guardado
  useEffect(() => {
    if (!CADASTROS_LIGADOS || estado.local) return
    atualizarNomesProjetos().then((mudou) => {
      if (mudou) recarregar()
    })
  }, [recarregar, estado.local])

  useEffect(() => {
    const aoVoltar = (e: PopStateEvent) => {
      if (e.state?.tela === 'projetos') {
        setMensagem(null)
        setTela((e.state.projetos as TelaProjetos) ?? entrada)
      }
    }
    window.addEventListener('popstate', aoVoltar)
    return () => window.removeEventListener('popstate', aoVoltar)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tela])

  const ir = (t: TelaProjetos) => {
    setMensagem(null)
    history.pushState({ tela: 'projetos', projetos: t }, '')
    setTela(t)
  }
  const trocar = (t: TelaProjetos) => {
    history.replaceState({ tela: 'projetos', projetos: t }, '')
    setTela(t)
  }
  const voltar = () => {
    if (history.state?.tela === 'projetos') history.back()
    else aoSair()
  }
  const avisar = (texto: string, tipo: 'ok' | 'erro' = 'ok') => setMensagem({ texto, tipo })

  if (!dados) return <main class="tela">Carregando…</main>
  const ctx: Contexto = { usuario, obra, dados, ir, trocar, voltar, recarregar, sincronizar: async () => void (await sincronizarAgora()), avisar, semConta: estado.local }

  // sem conta (estado.local) não há servidor: nenhum aviso de envio (projetos/aviso_sync.ts)
  const avisoSync = avisoDoEnvio(estado)

  let conteudo
  // com a chave desligada, as telas do protótipo das abas não abrem (nem por um history.state antigo)
  const vista = telaPermitida(tela) as TelaProjetos
  switch (vista.nome) {
    case 'obra':
      conteudo = <TelaObra ctx={ctx} aoSair={aoSair} />
      break
    case 'painel':
      conteudo = <TelaPainel ctx={ctx} aoSair={aoSair} importar={vista.importar} />
      break
    case 'pranchas-base':
      conteudo = <TelaPranchasBase ctx={ctx} aoSair={aoSair} filtroInicial={vista.filtro} />
      break
    case 'entregas-lista':
      conteudo = <TelaEntregas ctx={ctx} aoSair={aoSair} buscaInicial={vista.busca} />
      break
    case 'entregas-base':
      conteudo = <TelaEntregasBase ctx={ctx} aoSair={aoSair} filtroInicial={vista.filtro} buscaInicial={vista.busca} />
      break
    case 'a-entregar':
      conteudo = <TelaAEntregar ctx={ctx} aoSair={aoSair} />
      break
    case 'agora':
      conteudo = <TelaAgora ctx={ctx} aoSair={aoSair} />
      break
    case 'pessoas':
      conteudo = <TelaPessoas ctx={ctx} aoSair={aoSair} />
      break
    case 'pessoa':
      conteudo = <TelaPessoa ctx={ctx} chave={vista.chave} />
      break
    case 'distribuicao':
      conteudo = <TelaDistribuicao ctx={ctx} aoSair={aoSair} />
      break
    case 'prancha-base':
      conteudo = <TelaPranchaBase ctx={ctx} alvo={vista} />
      break
    case 'inicio':
      conteudo = <TelaInicio ctx={ctx} aoSair={voltar} />
      break
    case 'lista':
      conteudo = <TelaLista ctx={ctx} ids={vista.ids} titulo={vista.titulo} pasta={vista.pasta} />
      break
    case 'prancha':
      conteudo = <TelaPrancha ctx={ctx} documentoId={vista.documentoId} />
      break
    case 'entregar-copia':
      conteudo = <TelaEntregarCopia ctx={ctx} disciplina={vista.disciplina} pavimento={vista.pavimento} marcadas={vista.marcadas} />
      break
    case 'entregar':
      conteudo = <FormEntrega ctx={ctx} documentoId={vista.documentoId} empresaId={vista.empresaId} outras={vista.outras} colaborador={vista.colaborador} devolver={vista.devolver} />
      break
    case 'comprovante':
      conteudo = <TelaComprovante ctx={ctx} assinaturaId={vista.assinaturaId} chave={vista.chave} />
      break
    case 'recolher':
      conteudo = <FormDevolucao ctx={ctx} documentoId={vista.documentoId} entregaId={vista.entregaId} />
      break
    case 'empresas':
      conteudo = <TelaEmpresas ctx={ctx} />
      break
    case 'acoes':
      conteudo = <TelaAcoes ctx={ctx} />
      break
    case 'abas':
      conteudo = <TelaAbas ctx={ctx} aoSair={aoSair} aba={vista.aba} grupo={vista.grupo} />
      break
    case 'retirar-lote':
      conteudo = <FormDevolucaoLote ctx={ctx} entregas={vista.entregas} titulo={vista.titulo} />
      break
  }
  return (
    <>
      {avisoSync && (
        <p class="faixa-aviso pj-sync" data-testid="projetos-sync">
          {avisoSync}
        </p>
      )}
      {mensagem && <Mensagem texto={mensagem.texto} tipo={mensagem.tipo} />}
      {conteudo}
    </>
  )
}
