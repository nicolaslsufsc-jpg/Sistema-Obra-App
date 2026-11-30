// Menu com conta: cópia da fila parada (S6, 29/11/2026; nucleo/copia_fila.ts).
// - AvisoFilaParada: registros esperando envio há mais de 1 dia → "Guardar uma cópia" (arquivo .obra).
// - RestaurarCopia: dentro de "Este aparelho", traz a cópia de volta para a fila (só a da própria pessoa).
import { useEffect, useRef, useState } from 'preact/hooks'
import { banco } from '../nucleo/servicos'
import { filaParada, restaurarCopiaComConta } from '../nucleo/copia_fila'
import { desempacotar } from '../nucleo/salvamento'
import type { ObraLocal, UsuarioLocal } from '../nucleo/conta'
import { salvarArquivoDaObra } from './faixa_local'

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function AvisoFilaParada({ usuario, obra, pendentes }: { usuario: UsuarioLocal; obra: ObraLocal; pendentes: number }) {
  const [parada, setParada] = useState<{ quantos: number; desde: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensagem, setMensagem] = useState('')

  useEffect(() => {
    filaParada(banco, usuario.id, obra.id).then(setParada, () => setParada(null))
  }, [usuario.id, obra.id, pendentes])

  if (!parada) return null
  const n = `${parada.quantos} ${parada.quantos === 1 ? 'registro está esperando' : 'registros estão esperando'}`
  return (
    <section class="barra atencao" aria-live="polite" data-testid="fila-parada">
      <p>
        {n} envio desde {quando(parada.desde)}. Eles só existem neste aparelho: se os dados do navegador forem apagados, se perdem. Guarde uma
        cópia (arquivo .obra) até a internet voltar.
      </p>
      <p class="discreto" data-testid="fila-parada-cuidado">
        O arquivo leva as fotos e o seu e-mail: guarde com você e não mande por grupo.
      </p>
      {mensagem && <p role="status">{mensagem}</p>}
      <div class="acoes-linha">
        <button
          type="button"
          class="principal"
          disabled={ocupado}
          onClick={async () => {
            setOcupado(true)
            try {
              await salvarArquivoDaObra(banco, usuario, obra)
              setMensagem('Cópia salva em Downloads. Para trazer de volta: menu da obra, "Este aparelho", "Restaurar uma cópia".')
            } catch (e) {
              setMensagem(`Não foi possível salvar: ${e instanceof Error ? e.message : String(e)}`)
            } finally {
              setOcupado(false)
            }
          }}
        >
          Guardar uma cópia
        </button>
      </div>
    </section>
  )
}

export function RestaurarCopia({ usuario, aoRestaurar }: { usuario: UsuarioLocal; aoRestaurar: () => void }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [mensagem, setMensagem] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function restaurar(arquivo: File) {
    setOcupado(true)
    setMensagem('')
    try {
      const salvo = await desempacotar(arquivo)
      // só obra da conta, sem papel nem fichas do arquivo, registros todos da mesma pessoa (copia_fila.ts)
      const obras = (await banco.lerMeta<ObraLocal[]>('obras')) ?? []
      const r = await restaurarCopiaComConta(banco, salvo, usuario, obras, await banco.lerMeta<string>('usuario_local_id'))
      if ('recusa' in r) {
        setMensagem(r.recusa)
        return
      }
      setMensagem(
        `${r.novos} ${r.novos === 1 ? 'registro voltou' : 'registros voltaram'} para a fila de envio, ${r.repetidos} já ${r.repetidos === 1 ? 'estava' : 'estavam'} aqui.`,
      )
      aoRestaurar()
    } catch (e) {
      setMensagem(e instanceof Error ? e.message : String(e))
    } finally {
      setOcupado(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  return (
    <div data-testid="restaurar-copia">
      <button type="button" onClick={() => entrada.current?.click()} disabled={ocupado}>
        Restaurar uma cópia (.obra)
      </button>
      <input
        ref={entrada}
        type="file"
        accept=".obra,.json,application/gzip,application/json"
        hidden
        aria-label="Cópia da fila"
        onChange={(e) => {
          const f = (e.target as HTMLInputElement).files?.[0]
          if (f) restaurar(f)
        }}
      />
      {mensagem && <p role="status">{mensagem}</p>}
    </div>
  )
}
