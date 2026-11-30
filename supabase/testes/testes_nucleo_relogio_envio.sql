-- =====================================================================
-- Testes da migração "relógio corrigido pela hora do envio" (S4, 20261129200000). Roda depois de
-- testes_nucleo.sql (mesmo banco: usa as pessoas, obras e a tabela teste_eventos criadas lá).
-- O app manda no cabeçalho x-relogio-aparelho a hora do aparelho no envio; o PostgREST põe os cabeçalhos
-- em request.headers. Aqui o teste põe a configuração à mão.
-- =====================================================================

\set ON_ERROR_STOP 1
set client_min_messages = notice;

create function pg_temp.hora_iso(t timestamptz) returns text language sql as $$
  select to_char(t at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;
create function pg_temp.relogio(aparelho_agora timestamptz) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-relogio-aparelho', pg_temp.hora_iso(aparelho_agora))::text, false)
$$;
create function pg_temp.perto(a timestamptz, b timestamptz) returns boolean language sql as $$
  select abs(extract(epoch from a - b)) < 5
$$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';

-- 1. aparelho 1 h atrasado marca agora (na hora dele: 1 h antes) e envia: vale a hora real
select pg_temp.relogio(now() - interval '1 hour');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'S4a', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '1 hour');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor) from public.teste_eventos where id = 'c4000000-0000-0000-0000-000000000001'),
  'relógio do envio: aparelho 1 h atrasado, a marcação fica com a hora real');

-- 2. o mesmo aparelho atrasado, marcação feita sem internet 3 h antes: fica 3 h antes da chegada
select pg_temp.relogio(now() - interval '1 hour');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'S4b', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '4 hours');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor - interval '3 hours') from public.teste_eventos
   where id = 'c4000000-0000-0000-0000-000000000002'),
  'relógio do envio: marcação sem internet num aparelho atrasado guarda a hora real (3 h antes)');

-- 3. aparelho 1 h adiantado, marcação sem internet 2 h antes (na hora dele, 1 h no passado): 2 h antes, e não a chegada
select pg_temp.relogio(now() + interval '1 hour');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'S4c', 'NC',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '1 hour');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor - interval '2 hours') from public.teste_eventos
   where id = 'c4000000-0000-0000-0000-000000000003'),
  'relógio do envio: aparelho adiantado também é corrigido (marcação sem internet fica na hora real)');

-- 4. diferença pequena (30 s, o tempo do pedido na rede): nada muda
select pg_temp.relogio(now() - interval '30 seconds');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'S4d', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '10 minutes');
select teste.ok(
  (select criado_em_servidor - criado_em_dispositivo between interval '9 minutes 59 seconds' and interval '10 minutes 1 second'
   from public.teste_eventos where id = 'c4000000-0000-0000-0000-000000000004'),
  'relógio do envio: erro de até 2 min não mexe na hora');

-- 5. sem o cabeçalho (app antigo, editor SQL): como antes (hora do passado fica; a do futuro vira a chegada)
select set_config('request.headers', '{}', false);
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'S4e', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '3 hours'),
       ('c4000000-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'S4f', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() + interval '1 hour');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor - interval '3 hours') from public.teste_eventos
   where id = 'c4000000-0000-0000-0000-000000000005')
  and (select criado_em_dispositivo = criado_em_servidor from public.teste_eventos where id = 'c4000000-0000-0000-0000-000000000006'),
  'relógio do envio: sem cabeçalho, a regra de antes (C3)');

-- 6. cabeçalho que não é uma hora: ignorado, o registro entra
select set_config('request.headers', '{"x-relogio-aparelho": "ontem"}', false);
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000007', '11111111-1111-1111-1111-111111111111', 'S4g', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '3 hours');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor - interval '3 hours') from public.teste_eventos
   where id = 'c4000000-0000-0000-0000-000000000007'),
  'relógio do envio: cabeçalho inválido é ignorado sem recusar');

-- 7. cabeçalho falso para "ganhar" (diz que o aparelho está 1 dia atrasado): nunca passa da chegada
select pg_temp.relogio(now() - interval '1 day');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111', 'S4h', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok(
  (select criado_em_dispositivo = criado_em_servidor from public.teste_eventos where id = 'c4000000-0000-0000-0000-000000000008'),
  'relógio do envio: correção nunca leva a hora para depois da chegada');

-- 8. cabeçalho torto de vários jeitos: o registro entra sempre, sem correção (hora do passado fica)
create function pg_temp.entra_sem_correcao(p_id uuid, p_cabecalhos text) returns boolean language plpgsql as $$
begin
  perform set_config('request.headers', p_cabecalhos, false);
  insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
  values (p_id, '11111111-1111-1111-1111-111111111111', 'S4i', 'C', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '3 hours');
  return (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor - interval '3 hours') from public.teste_eventos where id = p_id);
end;
$$;
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000011', '{"x-relogio-aparelho": "2026-02-31T10:00:00.000Z"}'),
  'relógio do envio: data que não existe (31/02) é ignorada, o registro entra');
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000012', '{"x-relogio-aparelho": "2026-02-30T25:61:00Z"}'),
  'relógio do envio: hora impossível é ignorada, o registro entra');
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000013', '{"x-relogio-aparelho": "yesterday"}'),
  'relógio do envio: texto que o Postgres aceitaria como hora (yesterday) é ignorado');
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000014', '{"x-relogio-aparelho": ""}'),
  'relógio do envio: cabeçalho vazio é ignorado');
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000015', '{"x-relogio-aparelho": '),
  'relógio do envio: cabeçalhos com JSON torto são ignorados');
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000016', '{"x-relogio-aparelho": 12345}'),
  'relógio do envio: cabeçalho com número é ignorado');
select teste.ok(pg_temp.entra_sem_correcao('c4000000-0000-0000-0000-000000000017', ''),
  'relógio do envio: sem cabeçalhos (fora do PostgREST) entra sem correção');

-- 9. limite de sanidade: erro de 10 anos não corrige (vale a regra de antes); 4 anos corrige
select pg_temp.relogio(now() - interval '10 years');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000021', '11111111-1111-1111-1111-111111111111', 'S4j', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '10 years');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor - interval '10 years') from public.teste_eventos
   where id = 'c4000000-0000-0000-0000-000000000021'),
  'relógio do envio: erro de mais de 5 anos (relógio zerado) não é corrigido');
select pg_temp.relogio(now() - interval '4 years');
insert into public.teste_eventos (id, obra_id, elemento, resultado, dispositivo_id, criado_em_dispositivo)
values ('c4000000-0000-0000-0000-000000000022', '11111111-1111-1111-1111-111111111111', 'S4k', 'C',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now() - interval '4 years');
select teste.ok(
  (select pg_temp.perto(criado_em_dispositivo, criado_em_servidor) from public.teste_eventos where id = 'c4000000-0000-0000-0000-000000000022'),
  'relógio do envio: erro de 4 anos (dentro do limite) é corrigido');

select set_config('request.headers', '', false);
reset role;

-- 10. tabela sem criado_em_dispositivo (obras usa o mesmo gatilho): com o cabeçalho, continua inserindo
select pg_temp.relogio(now() - interval '1 hour');
insert into public.obras (codigo, nome) values ('RELOGIO-ENVIO', 'Obra do teste do relógio do envio');
select teste.ok(
  (select pg_temp.perto(criado_em_servidor, now()) from public.obras where codigo = 'RELOGIO-ENVIO'),
  'relógio do envio: tabela sem criado_em_dispositivo não é afetada');

-- 11. restauração do backup: restaurar.sql desliga os gatilhos de usuário e carrega as horas como estão,
--     mesmo com o cabeçalho na sessão
alter table public.teste_eventos disable trigger user;
insert into public.teste_eventos (id, obra_id, elemento, resultado, usuario_id, dispositivo_id,
                                  criado_em_dispositivo, criado_em_servidor, atualizado_em)
values ('c4000000-0000-0000-0000-000000000031', '11111111-1111-1111-1111-111111111111', 'S4l', 'C',
        '00000000-0000-0000-0000-0000000000c1', 'dddddddd-dddd-dddd-dddd-dddddddddddd',
        '2026-11-01 08:00:00+00', '2026-11-01 09:00:00+00', '2026-11-01 09:00:00+00');
alter table public.teste_eventos enable trigger user;
select teste.ok(
  (select criado_em_dispositivo = '2026-11-01 08:00:00+00' and criado_em_servidor = '2026-11-01 09:00:00+00'
          and atualizado_em = '2026-11-01 09:00:00+00'
   from public.teste_eventos where id = 'c4000000-0000-0000-0000-000000000031'),
  'relógio do envio: restauração (gatilhos desligados) carrega as horas como estão');
select set_config('request.headers', '', false);
