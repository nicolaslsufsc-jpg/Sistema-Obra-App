// Chave de teste do protótipo das abas de Projetos (29/11/2026): o desenho novo (telas/TelaAbas.tsx) só
// aparece no build de testes (VITE_TESTE_MODULOS_FORA_DO_MENU=1, como NOMES_RECINTO_LIGADO da FVS) e, na
// bancada do PC (npm run dev), com ?abas=1 no endereço. No site do canteiro fica desligada: as telas de antes
// seguem como estão até o Nicolas aprovar.
export function abasLigadas(env: { DEV?: boolean; VITE_TESTE_MODULOS_FORA_DO_MENU?: string } = import.meta.env, busca: string = typeof location === 'undefined' ? '' : location.search): boolean {
  if (env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1') return true
  return !!env.DEV && new URLSearchParams(busca).get('abas') === '1'
}

/** Telas que só existem no protótipo das abas (revisor de segurança, 29/11/2026). */
const SO_COM_AS_ABAS = new Set<string>(['abas', 'retirar-lote'])

/**
 * A tela que vale de fato. Com a chave desligada, as telas do protótipo (vindas de um history.state antigo ou
 * mexido) caem no painel da obra, e a entrega não traz devolução junto (a troca é das abas).
 */
export function telaPermitida<T extends { nome: string; devolver?: string[] }>(tela: T, ligado: boolean = abasLigadas()): T | { nome: 'obra' } {
  if (ligado) return tela
  if (SO_COM_AS_ABAS.has(tela.nome)) return { nome: 'obra' }
  if (tela.devolver) {
    const { devolver: _fora, ...resto } = tela
    return resto as T
  }
  return tela
}
