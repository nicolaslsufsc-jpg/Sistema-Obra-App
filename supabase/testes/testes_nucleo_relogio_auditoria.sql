-- =====================================================================
-- Testes da auditoria da correção do relógio (20261130090000). Roda depois de testes_nucleo.sql (mesmo banco:
-- a1 admin, b1 gestor, c1 campo, a obra 1111... e a tabela teste_eventos). Ids deste arquivo: c5000000-...
-- O cabeçalho x-relogio-aparelho é posto à mão em request.headers, como em testes_nucleo_relogio_envio.sql.
-- =====================================================================

\set ON_ERROR_STOP 1
set client_min_messages = notice;

create function pg_temp.relogio(aparelho_agora timestamptz) returns void language sql as $$
  select set_config('request.headers',
    json_build_object('x-relogio-aparelho', to_char(aparelho_agora at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))::text, false)
$$;
create function pg_temp.perto(a timestamptz, b timestamptz) returns boolean language sql as $$
  select abs(extract(epoch from a - b)) < 5
$$;
-- quantas linhas de auditoria o registro tem (lido como dono, fora das regras)
create function pg_temp.anotacoes(p_id uuid) returns bigint language sql as $$
  select count(*) from nucleo.correcoes_relogio where registro_id = p_id
$$;

-- a hora que o aparelho 1 h atrasado manda (na hora dele: 1 h 10 min antes de agora)
create temp table hora_mandada as select now() - interval '1 hour 10 minutes' as h;
grant select on hora_mandada to public;

-- a pessoa de campo envia, como o app (as anotações são lidas depois, como dono)
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';

-- 1. aparelho 1 h atrasado: corrige e anota uma linha
select pg_temp.relogio(now() - interval '1 hour');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c5000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'AUD1', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', (select h from hora_mandada));

-- 2. relógio certo (erro de 30 s): não corrige, não anota
select pg_temp.relogio(now() - interval '30 seconds');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c5000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'AUD2', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '10 minutes');

-- 3. sem cabeçalho (app antigo, editor SQL) e cabeçalho torto: não anota
select set_config('request.headers', '{}', false);
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c5000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'AUD3', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '3 hours');
select set_config('request.headers', '{"x-relogio-aparelho": "2026-02-31T10:00:00.000Z"}', false);
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c5000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'AUD4', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '3 hours');

-- 4. quem não é admin não lê: nem a tabela, nem a função do backup
select teste.deve_falhar($$select count(*) from nucleo.correcoes_relogio$$, '42501',
  'auditoria do relógio: campo não lê a tabela');
select teste.deve_falhar($$select public.correcoes_relogio_para_backup()$$, '42501',
  'auditoria do relógio: campo não lê pela função do backup');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select teste.deve_falhar($$select public.correcoes_relogio_para_backup()$$, '42501',
  'auditoria do relógio: gestor não lê pela função do backup');
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select teste.ok(jsonb_array_length(public.correcoes_relogio_para_backup()) >= 1,
  'auditoria do relógio: admin lê pela função do backup');
select teste.ok(
  (select count(*) = 1 from jsonb_array_elements(public.correcoes_relogio_para_backup()) e
   where e ->> 'registro_id' = 'c5000000-0000-0000-0000-000000000001'),
  'auditoria do relógio: a função do backup traz a anotação do registro corrigido');
reset role;
set role anon;
select teste.deve_falhar($$select count(*) from nucleo.correcoes_relogio$$, '42501',
  'auditoria do relógio: anônimo não lê a tabela');
select teste.deve_falhar($$select public.correcoes_relogio_para_backup()$$, '42501',
  'auditoria do relógio: anônimo não chama a função do backup');
reset role;

-- conferências, como dono
select teste.ok(pg_temp.anotacoes('c5000000-0000-0000-0000-000000000001') = 1,
  'auditoria do relógio: corrigiu, uma linha');
select teste.ok(
  (select a.tabela = 'teste_eventos'
      and a.obra_id = '11111111-1111-1111-1111-111111111111'
      and a.usuario_id = '00000000-0000-0000-0000-0000000000c1'
      and a.dispositivo_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'
      and pg_temp.perto(a.hora_do_aparelho, (select h from hora_mandada))
      and abs(a.desvio_segundos - 3600) < 5
      and a.hora_corrigida = e.criado_em_dispositivo
      and pg_temp.perto(a.hora_corrigida, e.criado_em_servidor - interval '10 minutes')
   from nucleo.correcoes_relogio a join public.teste_eventos e on e.id = a.registro_id
   where a.registro_id = 'c5000000-0000-0000-0000-000000000001'),
  'auditoria do relógio: guarda a hora que o aparelho mandou, o desvio (1 h) e a hora que ficou');
select teste.ok(pg_temp.anotacoes('c5000000-0000-0000-0000-000000000002') = 0,
  'auditoria do relógio: relógio certo, nenhuma linha');
select teste.ok(pg_temp.anotacoes('c5000000-0000-0000-0000-000000000003') = 0
             and pg_temp.anotacoes('c5000000-0000-0000-0000-000000000004') = 0,
  'auditoria do relógio: sem cabeçalho ou com cabeçalho torto, nenhuma linha');

-- 5. a auditoria falha (regra que recusa toda linha): o registro entra do mesmo jeito, corrigido
alter table nucleo.correcoes_relogio add constraint teste_falha check (false) not valid;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.relogio(now() - interval '1 hour');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c5000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'AUD5', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '1 hour');
reset role;
alter table nucleo.correcoes_relogio drop constraint teste_falha;
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor) from public.teste_eventos
   where id = 'c5000000-0000-0000-0000-000000000005'),
  'auditoria do relógio: falha na auditoria não impede o registro (entra corrigido)');
select teste.ok(pg_temp.anotacoes('c5000000-0000-0000-0000-000000000005') = 0,
  'auditoria do relógio: falha na auditoria, nenhuma linha (e nenhum erro)');

-- 6. restauração (gatilhos desligados): nada é anotado
alter table public.teste_eventos disable trigger user;
insert into public.teste_eventos (id, obra_id, elemento, resultado, usuario_id, dispositivo_id, criado_em_dispositivo,
                                  criado_em_servidor, atualizado_em)
values ('c5000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'AUD6', 'C',
        '00000000-0000-0000-0000-0000000000c1', 'dddddddd-dddd-dddd-dddd-dddddddddddd',
        '2026-11-01 08:00+00', '2026-11-01 09:00+00', '2026-11-01 09:00+00');
alter table public.teste_eventos enable trigger user;
select teste.ok(pg_temp.anotacoes('c5000000-0000-0000-0000-000000000006') = 0,
  'auditoria do relógio: restauração não anota nada');

-- 7. a tabela fica fora do esquema public (API, sincronização e exportação por obra)
select teste.ok(to_regclass('public.correcoes_relogio') is null
             and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'correcoes_relogio'),
  'auditoria do relógio: fora do esquema da API e da exportação por obra (vai à parte no backup)');

select set_config('request.headers', '', false);

-- o próximo arquivo (testes_nucleo_relogio_envio.sql) roda na mesma sessão e cria funções com os mesmos nomes
drop function pg_temp.relogio(timestamptz);
drop function pg_temp.perto(timestamptz, timestamptz);
drop function pg_temp.anotacoes(uuid);
drop table hora_mandada;
