-- =====================================================================
-- Testes do nome de recinto dado no app (20261128120000_fvs_nomes_recinto.sql).
-- Roda depois de testes_nucleo.sql, testes_x_fvs.sql (peça P900) e testes_x_fvs_elementos_a_f_e.sql
-- (recinto 101-01, tipo A).
--   ...c1 campo na obra 1   ...d1 leitura na obra 1   ...e1 sem acesso
-- =====================================================================

\set ON_ERROR_STOP 1
set client_min_messages = notice;

select teste.ok(
  (select count(*) from nucleo.tabelas_sincronizadas
   where tabela = 'public.fvs_nomes_recinto' and inclusao = 'campo' and alteracao = 'nenhuma') = 1,
  'fvs_nomes_recinto: registrada no núcleo, campo inclui, ninguém altera');

-- ---------------------------------------------------------------------
-- campo (c1) dá nome ao recinto, troca de novo e volta ao nome do programa
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';

insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
values ('f9000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'fa000000-0000-0000-0000-000000000001', 'Casa de bombas', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select usuario_id from public.fvs_nomes_recinto where id = 'f9000000-0000-0000-0000-000000000001')
                = '00000000-0000-0000-0000-0000000000c1', 'fvs_nomes_recinto: campo dá o nome, e fica quem deu');

insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, substitui_id, dispositivo_id, criado_em_dispositivo)
values ('f9000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'fa000000-0000-0000-0000-000000000001', 'Casa de bombas 2', 'f9000000-0000-0000-0000-000000000001',
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, substitui_id, cancelado, dispositivo_id, criado_em_dispositivo)
values ('f9000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
        'fa000000-0000-0000-0000-000000000001', 'f9000000-0000-0000-0000-000000000002', true,
        'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select count(*) from public.fvs_nomes_recinto where elemento_id = 'fa000000-0000-0000-0000-000000000001') = 3,
  'fvs_nomes_recinto: trocar de novo e voltar ao nome do programa são linhas novas');

select teste.deve_falhar($$
  update public.fvs_nomes_recinto set nome = 'Outro' where id = 'f9000000-0000-0000-0000-000000000001'
$$, '42501', 'fvs_nomes_recinto: nome não se altera: corrigir é linha nova');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-000000000001', '   ', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: nome só de espaço é recusado');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-000000000001', repeat('a', 121), 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: nome com mais de 120 letras é recusado');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-000000000001', ' Sala ', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: nome chega sem espaço nas pontas');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, cancelado, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-000000000001', true, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: voltar ao nome do programa aponta para o nome que valia');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-000000000001', null, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: sem nome só ao voltar ao nome do programa');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fe000000-0000-0000-0000-000000000001', 'P900 novo', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: peça de estrutura não ganha nome no app');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-0000000000ff', 'Sala', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'fvs_nomes_recinto: aponta para um recinto que existe');
reset role;

-- ---------------------------------------------------------------------
-- leitura (d1) vê e não dá nome; sem acesso (e1) não vê
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select teste.ok((select count(*) from public.fvs_nomes_recinto) = 3, 'fvs_nomes_recinto: leitura vê os nomes da obra');
select teste.deve_falhar($$
  insert into public.fvs_nomes_recinto (id, obra_id, elemento_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f9000000-0000-0000-0000-000000000008', '11111111-1111-1111-1111-111111111111',
          'fa000000-0000-0000-0000-000000000001', 'Sala', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'fvs_nomes_recinto: leitura não dá nome');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select teste.ok((select count(*) from public.fvs_nomes_recinto) = 0, 'fvs_nomes_recinto: sem acesso à obra não vê');
reset role;

\echo 'TESTES DO NOME DE RECINTO DA FVS PASSARAM'
