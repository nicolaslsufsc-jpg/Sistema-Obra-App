// Marca VIGA (identidade do designer, 28/11/2026; o Nicolas: "a parte da logo vai ser essa", com ajuste depois).
// O logo e os ícones são arquivos próprios em app/public/marca/, tirados do PDF do designer como vetor:
// para trocar o logo, troque o .svg (mesmo nome), sem mexer em tela nenhuma.
//   logo.svg              logo para fundo escuro (a barra do topo, nos dois temas)
//   logo-fundo-claro.svg  logo para fundo claro (ainda sem uso no app)
//   modulo-<id>.svg       ícone de cada módulo, desenhado para o quadrado azul do cartão
//   modulo-medicao.svg    régua do cartão "em breve"
// O ícone do app (favicon, PWA, Apple) fica em app/public/icone*.{svg,png} e apple-touch-icon.png.
import type { IdModulo } from '../modulos'
import { IconeModulo } from './icones'

const MARCA = '/marca/'

/** Módulos com ícone desenhado no PDF. O que não tem (Mapa do canteiro) usa o ícone de traço do app. */
const COM_DESENHO: ReadonlySet<IdModulo> = new Set<IdModulo>(['fvs', 'projetos', 'concreto', 'documentos', 'ifc'])

/** Logo "VIGA" (o I é o perfil da viga), para a barra azul. */
export function LogoViga() {
  return <img class="logo-viga" src={`${MARCA}logo.svg`} alt="VIGA" width="550" height="145" />
}

/** Título "VIGA" das telas de entrar e de preparar a obra, no fundo da tela: o logo de fundo claro no tema claro,
 *  o de fundo escuro no tema escuro (o CSS troca). O nome do título para o leitor de tela é "VIGA". */
export function TituloViga() {
  return (
    <h1 class="titulo-viga">
      <img class="titulo-viga-claro" src={`${MARCA}logo-fundo-claro.svg`} alt="VIGA" width="544" height="143" />
      <img class="titulo-viga-escuro" src={`${MARCA}logo.svg`} alt="" width="550" height="145" />
    </h1>
  )
}

/** Ícone do módulo no quadrado azul do menu. */
export function IconeModuloViga({ id }: { id: IdModulo }) {
  return (
    <span class={`viga-icone${COM_DESENHO.has(id) ? ' viga-icone-desenho' : ''}`} aria-hidden="true">
      {COM_DESENHO.has(id) ? <img src={`${MARCA}modulo-${id}.svg`} alt="" width="79" height="79" /> : <IconeModulo id={id} />}
    </span>
  )
}

/** Régua do cartão "Medição" (em breve). */
export function IconeMedicao() {
  return (
    <span class="viga-icone viga-icone-desenho viga-icone-apagado" aria-hidden="true">
      <img src={`${MARCA}modulo-medicao.svg`} alt="" width="84" height="84" />
    </span>
  )
}
