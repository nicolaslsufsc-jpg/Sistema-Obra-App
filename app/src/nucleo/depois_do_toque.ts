// Envio logo depois do toque (S9, 29/11/2026). Antes, a marcação só subia na rodada seguinte da sincronização
// (a cada 1 min na planta, 5 min fora dela): o "1 registro esperando envio" ficava uns 2 min na tela e o outro
// aparelho demorava para ver. Agora cada registro reagenda uma rodada para ESPERA_DEPOIS_DO_TOQUE_MS depois do
// último: toques seguidos (um lote de marcações) vão juntos numa rodada só.

export const ESPERA_DEPOIS_DO_TOQUE_MS = 3_000

/** `tocar()` (re)agenda `f` para `ms` depois do último toque; `parar()` desiste do que estiver agendado. */
export function esperaDepoisDoToque(f: () => void, ms = ESPERA_DEPOIS_DO_TOQUE_MS) {
  let relogio: ReturnType<typeof setTimeout> | undefined
  return {
    tocar() {
      clearTimeout(relogio)
      relogio = setTimeout(() => {
        relogio = undefined
        f()
      }, ms)
    },
    parar() {
      clearTimeout(relogio)
      relogio = undefined
    },
  }
}
