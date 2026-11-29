// Chave de teste do protótipo das abas de Projetos (29/11/2026): o desenho novo (telas/TelaAbas.tsx) só
// aparece no build de testes (VITE_TESTE_MODULOS_FORA_DO_MENU=1, como NOMES_RECINTO_LIGADO da FVS) e, na
// bancada do PC (npm run dev), com ?abas=1 no endereço. No site do canteiro fica desligada: as telas de antes
// seguem como estão até o Nicolas aprovar.
export function abasLigadas(env: { DEV?: boolean; VITE_TESTE_MODULOS_FORA_DO_MENU?: string } = import.meta.env, busca: string = typeof location === 'undefined' ? '' : location.search): boolean {
  if (env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1') return true
  return !!env.DEV && new URLSearchParams(busca).get('abas') === '1'
}
