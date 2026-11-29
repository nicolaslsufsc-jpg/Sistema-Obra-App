// Tabelas do módulo Projetos que o aparelho baixa (supabase/migrations/20261103234000_projetos.sql),
// pais antes dos filhos. listas_autodoc fica só no servidor (é do script do PC).
export const TABELAS_PROJETOS = ['empresas', 'documentos', 'revisoes', 'escritorio_eventos', 'distribuicao_eventos'] as const

/**
 * Lista de distribuição (quem recebe cada projeto): migração 20261120130000_projetos_destinatarios.sql.
 * Bloco à parte, no fim (como as regras da FVS): servidor sem a migração só para esta tabela.
 * Gestor inclui; os outros só leem (regra do servidor; a tela de Distribuição também esconde).
 */
export const TABELA_DESTINATARIOS = 'distribuicao_destinatarios'
export const TABELAS_PROJETOS_DISTRIBUICAO = [TABELA_DESTINATARIOS] as const

/**
 * Formulário próprio da obra para a entrega (modelo da ficha, 23/11/2026): migração
 * 20261123120000_projetos_formularios.sql. Bloco à parte, no fim: servidor sem a migração só para esta
 * tabela. Gestor inclui; os outros só leem. Ver projetos/ficha_entrega.ts.
 */
export const TABELAS_PROJETOS_FORMULARIOS = ['projetos_formularios'] as const

/**
 * Cadastros feitos no computador (29/11/2026): migração 20261129120000_projetos_cadastros.sql, aprovada pelo
 * Professor para o servidor de testes. O único lugar que decide: desligado, a função some inteira (nem o bloco na
 * sincronização nem os botões que gravam). Hoje só o build de testes liga (VITE_TESTE_MODULOS_FORA_DO_MENU=1,
 * como NOMES_RECINTO_LIGADO da FVS). Quando a migração entrar no oficial, vira `true` fixo (esta linha).
 */
export const CADASTROS_LIGADOS: boolean = import.meta.env.VITE_TESTE_MODULOS_FORA_DO_MENU === '1'

/** Pessoas, correções de empresa e de entrega. Bloco à parte, no fim: num servidor sem a migração, só ele dá erro. */
export const TABELAS_PROJETOS_CADASTROS = ['pessoas_obra', 'empresas_correcoes', 'distribuicao_correcoes'] as const
