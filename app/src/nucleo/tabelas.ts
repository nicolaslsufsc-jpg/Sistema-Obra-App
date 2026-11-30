// Tabelas que o aparelho baixa para cada obra, na ordem (pais antes dos filhos).
// Módulo novo: acrescente aqui as tabelas que ele precisa ter offline
// (e chame nucleo.preparar_tabela() nelas na migração do módulo).
// A baixa para na primeira tabela com erro: tabela cuja migração ainda não foi aplicada no
// servidor vai para o fim, para não travar as que já existem.
import { TABELAS_NUCLEO } from '../config'
import { TABELAS_CONCRETO } from '../concreto/tabelas'
import { TABELAS_DOCUMENTOS } from '../documentos/tabelas'
import { DOCUMENTOS_EMITIDOS_LIGADO, TABELAS_FVS, TABELAS_FVS_DOCUMENTOS, TABELAS_FVS_HISTORICO, TABELAS_FVS_NOMES_RECINTO, TABELAS_FVS_REDESENHOS, TABELAS_FVS_TRATATIVAS, NOMES_RECINTO_LIGADO } from '../fvs/tabelas'
import { CADASTROS_LIGADOS, TABELAS_PROJETOS, TABELAS_PROJETOS_CADASTROS, TABELAS_PROJETOS_DISTRIBUICAO, TABELAS_PROJETOS_FORMULARIOS } from '../projetos/tabelas'
import { TABELAS_RELATORIOS } from '../relatorios/tabelas'

/**
 * Regras da obra para a FVS (prazos e ligações entre itens): migração 20261119120000_fvs_regras.sql.
 * Bloco à parte, no fim: enquanto a migração não estiver aplicada num servidor, só esta tabela dá erro
 * e as outras continuam chegando.
 */
export const TABELAS_FVS_REGRAS = ['fvs_regras'] as const

/**
 * Dados lidos do sistema oficial da obra (migração 20261121130000_sistema_oficial_leitura.sql, 21/11/2026):
 * os locais que não são peça da planta (as verificações da FVS apontam para eles em `local_id`) e cada
 * leitura publicada. Bloco à parte, no fim: num servidor sem a migração, só este bloco dá erro.
 */
export const TABELAS_SISTEMA_OFICIAL = ['locais_sistema', 'importacoes'] as const

export const TABELAS_SINCRONIZADAS: readonly string[] = [
  ...TABELAS_NUCLEO,
  ...TABELAS_FVS,
  ...TABELAS_CONCRETO,
  ...TABELAS_PROJETOS,
  ...TABELAS_RELATORIOS,
  ...TABELAS_FVS_REGRAS,
  ...TABELAS_DOCUMENTOS,
  ...TABELAS_PROJETOS_DISTRIBUICAO,
  // em 07/11 a migração das áreas de laje (20261106130000_fvs_areas.sql) ainda não estava aplicada
  ...TABELAS_FVS_HISTORICO,
  ...TABELAS_SISTEMA_OFICIAL,
  ...TABELAS_FVS_REDESENHOS,
  ...TABELAS_PROJETOS_FORMULARIOS,
  ...TABELAS_FVS_TRATATIVAS,
  // cadastros do Projetos no computador (29/11/2026): só onde a migração existe (CADASTROS_LIGADOS)
  ...(CADASTROS_LIGADOS ? TABELAS_PROJETOS_CADASTROS : []),
  // documentos emitidos da FVS no computador (29/11/2026): só onde a migração existe (DOCUMENTOS_EMITIDOS_LIGADO)
  ...(DOCUMENTOS_EMITIDOS_LIGADO ? TABELAS_FVS_DOCUMENTOS : []),
  // nome de recinto dado no app (28/11/2026): só onde a migração existe (NOMES_RECINTO_LIGADO)
  ...(NOMES_RECINTO_LIGADO ? TABELAS_FVS_NOMES_RECINTO : []),
]

/**
 * As mesmas tabelas em blocos: o núcleo baixa primeiro (os módulos apontam para ele) e depois
 * os módulos baixam ao mesmo tempo, cada um na própria ordem. Módulo só aponta para o núcleo
 * e para as próprias tabelas, então "pais antes dos filhos" continua valendo. Módulo novo:
 * acrescente a lista dele aqui também.
 */
export const BLOCOS_SINCRONIZADOS: readonly (readonly string[])[] = [
  TABELAS_NUCLEO,
  TABELAS_FVS,
  TABELAS_CONCRETO,
  TABELAS_PROJETOS,
  TABELAS_RELATORIOS,
  // Bloco à parte: a tabela cuja migração ainda não foi aplicada no servidor só para este bloco.
  TABELAS_FVS_HISTORICO,
  TABELAS_FVS_REGRAS,
  TABELAS_DOCUMENTOS,
  TABELAS_PROJETOS_DISTRIBUICAO,
  TABELAS_SISTEMA_OFICIAL,
  TABELAS_FVS_REDESENHOS,
  // formulário próprio da obra para a entrega (23/11/2026): só esta tabela para num servidor sem a migração
  TABELAS_PROJETOS_FORMULARIOS,
  // tratativa de NC da FVS (25/11/2026): só esta tabela para num servidor sem a migração
  TABELAS_FVS_TRATATIVAS,
  // cadastros do Projetos no computador (29/11/2026): só onde a migração existe (CADASTROS_LIGADOS)
  ...(CADASTROS_LIGADOS ? [TABELAS_PROJETOS_CADASTROS] : []),
  // documentos emitidos da FVS no computador (29/11/2026): só onde a migração existe (DOCUMENTOS_EMITIDOS_LIGADO)
  ...(DOCUMENTOS_EMITIDOS_LIGADO ? [TABELAS_FVS_DOCUMENTOS] : []),
  // nome de recinto dado no app (28/11/2026): só onde a migração existe (NOMES_RECINTO_LIGADO)
  ...(NOMES_RECINTO_LIGADO ? [TABELAS_FVS_NOMES_RECINTO] : []),
]
