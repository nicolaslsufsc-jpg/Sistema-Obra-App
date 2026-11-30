// Cópia da fila parada (S6, 29/11/2026). Com conta, o que ainda não subiu só existe no banco do navegador: se a
// pessoa (ou o Chrome, sem o app instalado e sem espaço) apagar os dados do site, a fila some. Quando há registro
// esperando envio há mais de 1 dia, o menu oferece "Guardar uma cópia": o mesmo arquivo .obra do modo sem conta
// (salvamento.ts), que volta pelo "Restaurar uma cópia" do menu, no mesmo aparelho ou noutro.
import type { BancoLocal } from './banco_local'
import type { UsuarioLocal } from './conta'
import type { Salvamento } from './salvamento'

export const FILA_PARADA_MS = 24 * 60 * 60 * 1000

/** Registros desta pessoa nesta obra esperando há mais de `limiteMs` (pendentes ou recusados); null = nenhum. */
export async function filaParada(
  banco: BancoLocal,
  usuarioId: string,
  obraId: string,
  agora = new Date(),
  limiteMs = FILA_PARADA_MS,
): Promise<{ quantos: number; desde: string } | null> {
  let quantos = 0
  let desde: string | undefined
  await banco.fila
    .where('obra_id')
    .equals(obraId)
    .filter((i) => i.usuario_id === usuarioId)
    .each((i) => {
      quantos++
      if (!desde || i.criado_em < desde) desde = i.criado_em
    })
  if (!desde || agora.getTime() - Date.parse(desde) < limiteMs) return null
  return { quantos, desde }
}

/**
 * A cópia pode voltar neste login? Só a da própria pessoa, ou a do modo sem conta deste aparelho (a mesma regra
 * do C1: o que foi feito sem conta sobe em nome de quem entrou). Cópia de outra pessoa subiria com o nome errado.
 */
export function podeRestaurar(salvo: Pick<Salvamento, 'usuario'>, usuario: UsuarioLocal, semContaId?: string): string | null {
  if (salvo.usuario.id === usuario.id || (semContaId && salvo.usuario.id === semContaId)) return null
  return `Esta cópia é de outra pessoa (${salvo.usuario.email || 'sem e-mail'}). Ela precisa entrar com o e-mail dela neste aparelho e restaurar.`
}
