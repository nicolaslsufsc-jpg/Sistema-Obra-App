// Cópia da fila parada (S6, 29/11/2026). Com conta, o que ainda não subiu só existe no banco do navegador: se a
// pessoa (ou o Chrome, sem o app instalado e sem espaço) apagar os dados do site, a fila some. Quando há registro
// esperando envio há mais de 1 dia, o menu oferece "Guardar uma cópia": o mesmo arquivo .obra do modo sem conta
// (salvamento.ts), que volta pelo "Restaurar uma cópia" do menu, no mesmo aparelho ou noutro.
import type { BancoLocal } from './banco_local'
import type { ObraLocal, UsuarioLocal } from './conta'
import { aplicarSalvamento, type Salvamento } from './salvamento'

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

/**
 * Restauração com conta (revisor, 30/11/2026). O .obra é JSON compactado: qualquer um abre, muda e recompacta.
 * O servidor barra o resto pelas regras de acesso, mas o aparelho não aceita lixo:
 * - só obra que já está na lista do login (a do servidor, guardada no aparelho); a obra entra como o login a
 *   conhece, e o papel que vier no arquivo não vale;
 * - fichas (fichas_modelo) do arquivo não entram: com conta, ficha vem do servidor;
 * - de quem é: o usuario.id do arquivo é só a primeira barreira (podeRestaurar). Cada registro tem de ser da
 *   mesma pessoa do arquivo (cópia com registros de duas pessoas foi mexida), e todos entram em nome de quem está
 *   logado (aplicarSalvamento troca o usuario_id): ninguém envia em nome de outro;
 * - registro de outra obra dentro do arquivo não entra.
 */
export async function restaurarCopiaComConta(
  banco: BancoLocal,
  salvo: Salvamento,
  usuario: UsuarioLocal,
  obrasDaConta: readonly ObraLocal[],
  semContaId?: string,
): Promise<{ recusa: string } | { novos: number; repetidos: number }> {
  const conferida = conferirCopia(salvo, usuario, obrasDaConta, semContaId)
  if (typeof conferida === 'string') return { recusa: conferida }
  return aplicarSalvamento(banco, salvo, usuario, { obra: conferida.obra, semFichas: true })
}

/** A cópia pode voltar neste login? Devolve a obra (como o login a conhece) ou o motivo da recusa. */
export function conferirCopia(
  salvo: Salvamento,
  usuario: UsuarioLocal,
  obrasDaConta: readonly ObraLocal[],
  semContaId?: string,
): string | { obra: ObraLocal } {
  const obra = obrasDaConta.find((o) => o.id === salvo.obra?.id)
  if (!obra) return 'Esta cópia é de uma obra que não está na sua conta. Peça ao administrador o acesso à obra e restaure de novo.'
  const deOutro = podeRestaurar(salvo, usuario, semContaId)
  if (deOutro) return deOutro
  const dono = salvo.usuario.id
  const misturada = salvo.itens.some(
    (i) => i.usuario_id !== dono || (typeof i.linha?.usuario_id === 'string' && i.linha.usuario_id !== dono),
  )
  if (misturada) return 'Esta cópia tem registros de outra pessoa (o arquivo foi alterado). Nada foi restaurado.'
  return { obra }
}
