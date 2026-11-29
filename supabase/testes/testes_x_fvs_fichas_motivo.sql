-- =====================================================================
-- Testes do motivo da revisão de ficha feita no app (20261129170000_fvs_fichas_motivo.sql).
-- Roda depois de testes_nucleo.sql e testes_x_fvs.sql (ficha TESTE-PVS-1, revisão 0).
--   ...b1 gestor da obra 1   ...c1 campo na obra 1   ...d1 leitura na obra 1   ...e1 sem acesso
-- =====================================================================

\set ON_ERROR_STOP 1
set client_min_messages = notice;

select teste.ok(
  (select count(*) from information_schema.columns
   where table_schema = 'public' and table_name = 'fichas_modelo' and column_name = 'motivo') = 1,
  'fichas_modelo.motivo: a coluna existe');
select teste.ok(
  (select count(*) from public.fichas_modelo where motivo is not null) = 0,
  'fichas_modelo.motivo: as fichas que já existiam ficam sem motivo (vieram do script ou da Nova obra)');

-- ---------------------------------------------------------------------
-- gestor (b1) publica a revisão nova pelo app, com o motivo; a anterior fica inteira
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';

insert into public.fichas_modelo (id, obra_id, codigo, titulo, revisao, tipo_modelo, aplica_a, itens, origem, motivo,
                                  dispositivo_id, criado_em_dispositivo)
values ('f1000000-0000-0000-0000-0000000000a1', '11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT',
        'Ficha de teste do motivo', '0', 'ESTRUTURA', '{P}',
        '[{"n":1,"etapa":"INÍCIO","titulo":"Local limpo"},{"n":2,"etapa":"EXECUÇÃO","titulo":"Prumo"}]',
        'legado', null, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
insert into public.fichas_modelo (id, obra_id, codigo, titulo, revisao, tipo_modelo, aplica_a, itens, origem, motivo,
                                  dispositivo_id, criado_em_dispositivo)
values ('f1000000-0000-0000-0000-0000000000a2', '11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT',
        'Ficha de teste do motivo', '1', 'ESTRUTURA', '{P}',
        '[{"n":2,"etapa":"EXECUÇÃO","titulo":"Prumo e alinhamento"},{"n":3,"etapa":"EXECUÇÃO","titulo":"Espaçadores"}]',
        'app', 'Incluir espaçadores; item 1 saiu (vai na ficha de forma)',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok(
  (select usuario_id = '00000000-0000-0000-0000-0000000000b1' and motivo like 'Incluir espaçadores%'
   from public.fichas_modelo where id = 'f1000000-0000-0000-0000-0000000000a2'),
  'fichas_modelo.motivo: gestor publica revisão nova com motivo, e fica quem publicou');
select teste.ok(
  (select count(*) from public.fichas_modelo where codigo = 'TESTE-PVS-MOT' and not apagado) = 2,
  'fichas_modelo.motivo: revisão nova é linha nova; a revisão 0 continua');
select teste.ok(
  (select motivo is null from public.fichas_modelo where id = 'f1000000-0000-0000-0000-0000000000a1'),
  'fichas_modelo.motivo: ficha que não é do app entra sem motivo, como antes');

select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Sem motivo', '2', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fichas_modelo.motivo: revisão feita no app sem motivo é recusada');
select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, motivo, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Motivo curto', '2', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', 'ok', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fichas_modelo.motivo: motivo com menos de 3 letras é recusado');
select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, motivo, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Motivo com espaço', '2', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', ' Mudou a norma ', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fichas_modelo.motivo: motivo chega sem espaço nas pontas');
select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, motivo, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Motivo longo', '2', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', repeat('a', 501), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fichas_modelo.motivo: motivo com mais de 500 letras é recusado');
select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, motivo, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Mesma revisão', '1', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', 'Dois computadores ao mesmo tempo', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23505', 'fichas_modelo.motivo: dois computadores não publicam a mesma revisão');
reset role;

-- ---------------------------------------------------------------------
-- campo (c1) e leitura (d1) veem e não publicam revisão; sem acesso (e1) não vê
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select teste.ok((select motivo from public.fichas_modelo where id = 'f1000000-0000-0000-0000-0000000000a2') like 'Incluir%',
  'fichas_modelo.motivo: campo vê o motivo da revisão');
select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, motivo, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Pelo campo', '2', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', 'Campo tentando', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'fichas_modelo.motivo: campo não publica revisão de ficha');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select teste.deve_falhar($$
  insert into public.fichas_modelo (obra_id, codigo, titulo, revisao, aplica_a, itens, origem, motivo, dispositivo_id, criado_em_dispositivo)
  values ('11111111-1111-1111-1111-111111111111', 'TESTE-PVS-MOT', 'Pela leitura', '2', '{P}', '[{"n":2,"titulo":"x"}]',
          'app', 'Leitura tentando', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'fichas_modelo.motivo: leitura não publica revisão de ficha');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select teste.ok((select count(*) from public.fichas_modelo where motivo is not null) = 0,
  'fichas_modelo.motivo: sem acesso à obra não vê');
reset role;

\echo 'TESTES DO MOTIVO DA REVISÃO DE FICHA PASSARAM'
