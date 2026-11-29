-- =====================================================================
-- Testes da lista de documentos emitidos da FVS (20261129180000_fvs_documentos_emitidos.sql).
-- Roda depois de testes_nucleo.sql (pessoas e obras).
--   ...b1 gestor da obra 1   ...c1 campo na obra 1   ...d1 leitura na obra 1   ...e1 sem acesso
-- =====================================================================

\set ON_ERROR_STOP 1
set client_min_messages = notice;

select teste.ok(
  (select count(*) from nucleo.tabelas_sincronizadas
   where tabela = 'public.fvs_documentos_emitidos' and inclusao = 'campo' and alteracao = 'nenhuma') = 1,
  'fvs_documentos_emitidos: registrada no núcleo, campo inclui, ninguém altera');

-- ---------------------------------------------------------------------
-- gestor (b1) emite; campo (c1) também; fica quem e quando
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';

insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, filtro, ate, dispositivo_id, criado_em_dispositivo)
values ('fd000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'pavimento',
        'Pavimento de teste · EXE-PVS-ALV rev. 0',
        '{"ficha_id": "f0000000-0000-0000-0000-000000000003", "pavimento_id": "a0000000-0000-0000-0000-000000000001"}',
        '2026-11-29 18:00-03', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '2026-11-29 18:00-03');
select teste.ok(
  (select usuario_id = '00000000-0000-0000-0000-0000000000b1' and filtro ->> 'pavimento_id' = 'a0000000-0000-0000-0000-000000000001'
   from public.fvs_documentos_emitidos where id = 'fd000000-0000-0000-0000-000000000001'),
  'fvs_documentos_emitidos: gestor emite, e ficam quem, o filtro e o retrato');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, filtro, ate, dispositivo_id, criado_em_dispositivo)
values ('fd000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'ficha_local',
        'Ficha do local 101-01', '{"local_id": "fa000000-0000-0000-0000-000000000001"}', now(),
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select count(*) from public.fvs_documentos_emitidos) = 2, 'fvs_documentos_emitidos: campo também emite');

select teste.deve_falhar($$
  update public.fvs_documentos_emitidos set titulo = 'Outro' where id = 'fd000000-0000-0000-0000-000000000002'
$$, '42501', 'fvs_documentos_emitidos: o que saiu não se altera');
select teste.deve_falhar($$
  delete from public.fvs_documentos_emitidos where id = 'fd000000-0000-0000-0000-000000000002'
$$, '42501', 'fvs_documentos_emitidos: o que saiu não se apaga');
select teste.deve_falhar($$
  insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, ate, dispositivo_id, criado_em_dispositivo)
  values ('fd000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'planta_inteira', 'Tipo que não existe',
          now(), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_documentos_emitidos: só os tipos conhecidos');
select teste.deve_falhar($$
  insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, ate, dispositivo_id, criado_em_dispositivo)
  values ('fd000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'pavimento', '  ',
          now(), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_documentos_emitidos: título vazio é recusado');
select teste.deve_falhar($$
  insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, filtro, ate, dispositivo_id, criado_em_dispositivo)
  values ('fd000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'pavimento', 'Filtro em lista',
          '["a"]', now(), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_documentos_emitidos: o filtro é um objeto');
select teste.deve_falhar($$
  insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, dispositivo_id, criado_em_dispositivo)
  values ('fd000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'pavimento', 'Sem retrato',
          'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23502', 'fvs_documentos_emitidos: sem o "até quando" não entra');
select teste.deve_falhar($$
  insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, ate, dispositivo_id, criado_em_dispositivo)
  values ('fd000000-0000-0000-0000-000000000009', '22222222-2222-2222-2222-222222222222', 'pavimento', 'Outra obra',
          now(), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'fvs_documentos_emitidos: não emite em obra de que não participa');
reset role;

-- ---------------------------------------------------------------------
-- leitura (d1) vê e não emite; sem acesso (e1) não vê
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select teste.ok((select count(*) from public.fvs_documentos_emitidos) = 2, 'fvs_documentos_emitidos: leitura vê a lista');
select teste.deve_falhar($$
  insert into public.fvs_documentos_emitidos (id, obra_id, tipo, titulo, ate, dispositivo_id, criado_em_dispositivo)
  values ('fd000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111', 'pavimento', 'Pela leitura',
          now(), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'fvs_documentos_emitidos: leitura não emite');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select teste.ok((select count(*) from public.fvs_documentos_emitidos) = 0, 'fvs_documentos_emitidos: sem acesso à obra não vê');
reset role;

\echo 'TESTES DOS DOCUMENTOS EMITIDOS DA FVS PASSARAM'
