// Integração do nome de recinto dado no app (28/11/2026): dois aparelhos contra o PostgREST de verdade
// (RLS de verdade). Um dá o nome, o outro baixa, troca de novo e volta ao nome do programa; quem só lê
// não dá nome. Rodar com: bash supabase/testes/rodar_integracao.sh
// Sem as variáveis SO_* (ex.: "npm test" sozinho) estes testes são pulados.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'
import { BancoLocal } from '../src/nucleo/banco_local'
import { Sincronizador } from '../src/nucleo/sincronizacao'
import { TABELAS_NUCLEO } from '../src/config'
import { TABELAS_FVS_NOMES_RECINTO } from '../src/fvs/tabelas'
import { linhaDeVoltar, linhaDoNome, nomesVigentes, type LinhaDeNomeDeRecinto } from '../src/fvs/nomes_recinto'
import { iniciarServidorTeste, tokenDe, type ServidorTeste, type UsuarioTeste } from './servidor_teste'
import { OBRA1, USUARIOS } from './dados'

const PGRST = process.env.SO_PGRST_URL
const SEGREDO = process.env.SO_JWT_SEGREDO ?? ''
const suite = PGRST ? describe : describe.skip
// as tabelas que o aparelho baixa com a função ligada (build de testes): o núcleo e o bloco do nome
const TABELAS = [...TABELAS_NUCLEO, ...TABELAS_FVS_NOMES_RECINTO]
const TABELA = TABELAS_FVS_NOMES_RECINTO[0]
const RECINTO = 'fa000000-0000-0000-0000-00000000a001'
const PILAR = 'fa000000-0000-0000-0000-00000000a002'
const { campo, gestor, leitura } = USUARIOS

let servidor: ServidorTeste
let sql: pg.Client
let contador = 0

function sincronizadorDe(u: UsuarioTeste) {
  const cliente = createClient(servidor.url, 'chave-publica-de-teste', { accessToken: async () => tokenDe(u, SEGREDO, 3600) })
  return new Sincronizador({ banco: new BancoLocal(`nomes-recinto-${++contador}`), cliente, tabelas: TABELAS })
}

const vigentes = async (s: Sincronizador) => nomesVigentes((await s.linhas(TABELA, OBRA1)) as unknown as LinhaDeNomeDeRecinto[])

suite('nome de recinto contra PostgREST real', () => {
  beforeAll(async () => {
    servidor = await iniciarServidorTeste({ pgrstUrl: PGRST!, segredoJwt: SEGREDO, usuarios: Object.values(USUARIOS) })
    sql = new pg.Client({ host: process.env.SO_PG_HOST, port: Number(process.env.SO_PG_PORT), user: 'postgres', database: 'postgres' })
    await sql.connect()
    // um recinto sem nome e um pilar no térreo da obra 1, como a publicação da planta faria
    await sql.query(
      `insert into public.elementos (id, obra_id, pavimento_id, tipo, nome, secao, usuario_id, dispositivo_id, criado_em_dispositivo)
       select x.id::uuid, $1, p.id, x.tipo, x.nome, null, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', now()
       from public.pavimentos p, (values ($2, 'A', 'Recinto sem nome 1'), ($3, 'P', 'P1')) as x (id, tipo, nome)
       where p.obra_id = $1 and p.nome = 'Térreo'
       on conflict do nothing`,
      [OBRA1, RECINTO, PILAR],
    )
  })

  afterAll(async () => {
    await sql?.end()
    await servidor?.fechar()
  })

  it('um aparelho dá o nome, o outro baixa, troca de novo e volta ao nome do programa', async () => {
    const a = sincronizadorDe(campo)
    const b = sincronizadorDe(gestor)

    // aparelho A (campo), sem internet: dá o nome; vale já no aparelho
    const primeiro = await a.registrar(TABELA, OBRA1, campo.id, linhaDoNome(RECINTO, '  Casa de bombas '))
    expect((await vigentes(a)).get(RECINTO)?.nome).toBe('Casa de bombas')
    expect(await a.enviar(campo.id)).toMatchObject({ enviados: 1, comErro: 0 })

    // aparelho B (gestor) baixa: vê o nome, com quem deu
    await b.baixar(OBRA1, gestor.id)
    const noB = (await vigentes(b)).get(RECINTO)
    expect(noB).toMatchObject({ id: primeiro.id, nome: 'Casa de bombas', usuario_id: campo.id })

    // B troca de novo (linha nova apontando para a de A); A baixa e fica com o nome de B
    await b.registrar(TABELA, OBRA1, gestor.id, linhaDoNome(RECINTO, 'Casa de máquinas', noB))
    expect(await b.enviar(gestor.id)).toMatchObject({ enviados: 1, comErro: 0 })
    await a.baixar(OBRA1, campo.id)
    const noA = (await vigentes(a)).get(RECINTO)
    expect(noA).toMatchObject({ nome: 'Casa de máquinas', usuario_id: gestor.id })

    // A volta ao nome do programa; B baixa e o recinto fica sem nome dado (volta a ser pendência)
    await a.registrar(TABELA, OBRA1, campo.id, linhaDeVoltar(noA!))
    expect(await a.enviar(campo.id)).toMatchObject({ enviados: 1, comErro: 0 })
    await b.baixar(OBRA1, gestor.id)
    expect((await vigentes(b)).has(RECINTO)).toBe(false)

    // nada se sobrescreve: as três linhas estão no servidor
    const n = await sql.query('select count(*)::int as n from public.fvs_nomes_recinto where elemento_id = $1', [RECINTO])
    expect(n.rows[0].n).toBe(3)
  })

  it('quem só lê não dá nome, e peça de estrutura não ganha nome no app', async () => {
    const l = sincronizadorDe(leitura)
    await l.registrar(TABELA, OBRA1, leitura.id, linhaDoNome(RECINTO, 'Sala'))
    expect(await l.enviar(leitura.id)).toMatchObject({ enviados: 0, comErro: 1 })

    const c = sincronizadorDe(campo)
    await c.registrar(TABELA, OBRA1, campo.id, linhaDoNome(PILAR, 'Pilar novo'))
    expect(await c.enviar(campo.id)).toMatchObject({ enviados: 0, comErro: 1 })
    const n = await sql.query('select count(*)::int as n from public.fvs_nomes_recinto where elemento_id = $1', [PILAR])
    expect(n.rows[0].n).toBe(0)
  })
})
