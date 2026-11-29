// S12 (29/11/2026, docs/modulos/0_nucleo_sincronizacao.md, seção 5; regra em docs/02_CONTRATO_NUCLEO.md,
// "Migração de tabela sincronizada só acrescenta"). O app só se atualiza quando a pessoa toca em "Atualizar":
// um celular pode passar dias com o app antigo, mandando as colunas de antes. Se uma migração tirar ou renomear
// coluna (ou tabela), mudar o tipo, ou criar coluna obrigatória sem valor padrão, o que esse celular marca é
// recusado para sempre. Este teste lê as migrações e recusa essas mudanças nas tabelas sincronizadas.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TABELAS_FVS_NOMES_RECINTO } from '../src/fvs/tabelas'
import { TABELAS_PROJETOS_CADASTROS } from '../src/projetos/tabelas'
import { TABELAS_SINCRONIZADAS } from '../src/nucleo/tabelas'

const PASTA = join(__dirname, '..', '..', 'supabase', 'migrations')

/** Todas as tabelas sincronizadas, inclusive as que estão atrás de chave neste build. */
const SINCRONIZADAS = new Set<string>([...TABELAS_SINCRONIZADAS, ...TABELAS_FVS_NOMES_RECINTO, ...TABELAS_PROJETOS_CADASTROS])

/**
 * Exceções conferidas à mão: "arquivo.sql: o que" → por que não quebra o app antigo. Hoje nenhuma.
 * Acrescentar aqui só com o ok do Professor, explicando por que o app antigo não manda aquela coluna.
 */
const EXCECOES: Record<string, string> = {}

/** Comandos SQL da migração, sem comentários, com os espaços juntados, em minúsculas. */
function comandos(sql: string): string[] {
  const semComentario = sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ')
  // corpo de função ($$ ... $$) não é mudança de tabela
  const semCorpo = semComentario.replace(/\$([a-z_]*)\$[\s\S]*?\$\1\$/gi, ' ')
  return semCorpo
    .split(';')
    .map((c) => c.replace(/\s+/g, ' ').trim().toLowerCase())
    .filter(Boolean)
}

/** O que a migração faz de proibido numa tabela sincronizada. */
export function problemas(sql: string, sincronizadas: ReadonlySet<string>): string[] {
  const achados: string[] = []
  for (const c of comandos(sql)) {
    const drop = /^drop table (?:if exists )?(?:public\.)?([a-z_0-9]+)/.exec(c)
    if (drop && sincronizadas.has(drop[1])) achados.push(`apaga a tabela ${drop[1]}`)
    const alter = /^alter table (?:if exists )?(?:only )?(?:public\.)?([a-z_0-9]+) (.*)$/.exec(c)
    if (!alter || !sincronizadas.has(alter[1])) continue
    const [, tabela, resto] = alter
    // "drop constraint/trigger/default/not null" não tira coluna; o que sobrar com "drop" tira
    const semDropsPermitidos = resto.replace(/\bdrop (constraint|trigger|policy|default|not null|identity|expression)( if exists)?( [a-z_0-9]+)?/g, '')
    if (/\bdrop (column )?(if exists )?[a-z_0-9]+/.test(semDropsPermitidos)) achados.push(`tira coluna de ${tabela}`)
    if (/\brename column\b/.test(resto) || /^rename [a-z_0-9]+ to\b/.test(resto)) achados.push(`renomeia coluna de ${tabela}`)
    if (/^rename to\b/.test(resto)) achados.push(`renomeia a tabela ${tabela}`)
    if (/\balter (column )?[a-z_0-9]+ (set data )?type\b/.test(resto)) achados.push(`muda o tipo de uma coluna de ${tabela}`)
    if (/\balter (column )?[a-z_0-9]+ set not null\b/.test(resto)) achados.push(`torna obrigatória uma coluna de ${tabela}`)
    for (const add of resto.split(/,(?![^(]*\))/)) {
      if (/\badd (column )?(if not exists )?[a-z_0-9]+ /.test(add) && !/\badd constraint\b/.test(add) && /\bnot null\b/.test(add) && !/\bdefault\b/.test(add)) {
        achados.push(`cria coluna obrigatória sem valor padrão em ${tabela}`)
      }
    }
  }
  return achados
}

describe('migração de tabela sincronizada só acrescenta (S12)', () => {
  it('nenhuma migração tira, renomeia, muda o tipo ou cria coluna obrigatória sem padrão numa tabela sincronizada', () => {
    const arquivos = readdirSync(PASTA).filter((n) => n.endsWith('.sql'))
    expect(arquivos.length).toBeGreaterThan(30)
    const ruins = arquivos.flatMap((n) =>
      problemas(readFileSync(join(PASTA, n), 'utf-8'), SINCRONIZADAS)
        .map((p) => `${n}: ${p}`)
        .filter((p) => !(p in EXCECOES)),
    )
    expect(ruins).toEqual([])
  })

  it('o teste pega cada mudança proibida (e deixa passar as permitidas)', () => {
    const t = new Set(['fvs_eventos'])
    expect(problemas('alter table public.fvs_eventos drop column observacao;', t)).toEqual(['tira coluna de fvs_eventos'])
    expect(problemas('alter table fvs_eventos rename column item to numero;', t)).toEqual(['renomeia coluna de fvs_eventos'])
    expect(problemas('alter table public.fvs_eventos rename to fvs_ev;', t)).toEqual(['renomeia a tabela fvs_eventos'])
    expect(problemas('alter table public.fvs_eventos alter column item type bigint;', t)).toEqual(['muda o tipo de uma coluna de fvs_eventos'])
    expect(problemas('alter table public.fvs_eventos alter column etapa set not null;', t)).toEqual(['torna obrigatória uma coluna de fvs_eventos'])
    expect(problemas('alter table public.fvs_eventos\n  add column lote uuid not null;', t)).toEqual(['cria coluna obrigatória sem valor padrão em fvs_eventos'])
    expect(problemas('drop table if exists public.fvs_eventos;', t)).toEqual(['apaga a tabela fvs_eventos'])
    // permitidas
    expect(problemas('alter table public.fvs_eventos add column lote uuid;', t)).toEqual([])
    expect(problemas("alter table public.fvs_eventos add column etapa text not null default '';", t)).toEqual([])
    expect(problemas('alter table public.fvs_eventos drop constraint fvs_eventos_resultado_check;', t)).toEqual([])
    expect(problemas('alter table public.fvs_eventos add constraint x check (item > 0), add column y int;', t)).toEqual([])
    expect(problemas('alter table public.fvs_eventos disable trigger sinc_alterar;', t)).toEqual([])
    expect(problemas('alter table public.outra drop column x;', t)).toEqual([])
    expect(problemas('-- alter table public.fvs_eventos drop column x;\nselect 1;', t)).toEqual([])
  })
})
