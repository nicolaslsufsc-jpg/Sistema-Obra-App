// Tabelas do módulo FVS (supabase/migrations/20261104100000_fvs.sql), pais antes dos filhos.
import { FVS_PC_LIGADO } from './pc/ligado'

export const TABELAS_FVS = ['fichas_modelo', 'plantas', 'fvs_eventos', 'fvs_fotos'] as const

/**
 * Fichas abertas (histórico do sistema oficial) e áreas de laje. Ficam por último na lista do núcleo: a
 * baixa para na primeira tabela com erro, e estas dependem de migrações novas
 * (20261105120000_fvs_fichas_campo.sql, aplicada em 06/11, e 20261106130000_fvs_areas.sql, ainda
 * não). Enquanto faltar uma no servidor, o app avisa do erro, mas as outras tabelas chegam.
 */
export const TABELAS_FVS_HISTORICO = ['fvs_fichas_campo', 'fvs_areas'] as const

/**
 * Contorno de pilar ou viga redesenhado à mão (migração 20261123120000_fvs_redesenhos.sql, 23/11/2026).
 * Bloco à parte, no fim: num servidor sem a migração, só esta tabela dá erro e as outras continuam chegando.
 */
export const TABELAS_FVS_REDESENHOS = ['fvs_redesenhos'] as const

/**
 * Tratativa de NC: quem resolve, prazo, causa, concessão e eficácia (migração 20261125150000_fvs_tratativas.sql,
 * 25/11/2026). Bloco à parte, no fim: num servidor sem a migração, só esta tabela dá erro e as outras continuam chegando.
 */
export const TABELAS_FVS_TRATATIVAS = ['fvs_tratativas'] as const

/**
 * Liga o nome de recinto dado no app (migração 20261128120000_fvs_nomes_recinto.sql, 28/11/2026). O único
 * lugar que decide: desligado, a função some inteira (nem o bloco na sincronização nem o botão), para nenhum
 * nome ficar só no aparelho sem subir. Hoje só o build de testes liga (VITE_TESTE_MODULOS_FORA_DO_MENU=1,
 * servidor de testes com a migração). Quando a migração entrar no oficial, vira `true` fixo (esta linha).
 */
export const NOMES_RECINTO_LIGADO: boolean = import.meta.env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1'

/** Nome de recinto dado no app. Bloco à parte, no fim: num servidor sem a migração, só ele dá erro. */
export const TABELAS_FVS_NOMES_RECINTO = ['fvs_nomes_recinto'] as const

/**
 * Liga a lista de documentos emitidos da FVS no computador (migração 20261129180000_fvs_documentos_emitidos.sql,
 * 29/11/2026). A mesma chave da FVS no computador (FVS_PC_LIGADO, pc/ligado.ts): hoje só o build de testes
 * (VITE_TESTE_MODULOS_FORA_DO_MENU=1, servidor de testes com a migração). Desligada, a tabela fica fora da
 * sincronização e a aba não aparece.
 */
export const DOCUMENTOS_EMITIDOS_LIGADO: boolean = FVS_PC_LIGADO

/** Documentos emitidos da FVS. Bloco à parte, no fim: num servidor sem a migração, só ele dá erro. */
export const TABELAS_FVS_DOCUMENTOS = ['fvs_documentos_emitidos'] as const
