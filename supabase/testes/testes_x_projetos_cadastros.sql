-- =====================================================================
-- Testes dos cadastros do Projetos (20261129120000_projetos_cadastros.sql).
-- Roda depois de testes_nucleo.sql e testes_projetos.sql (usa as obras, pessoas, empresas, documentos,
-- revisões e entregas de lá: entrega f1..01 de João na Empreiteira A, devolução f1..06).
--   ...b1 gestor na obra 1   ...c1 campo na obra 1   ...d1 leitura na obra 1   ...e1 sem acesso
-- =====================================================================

\set ON_ERROR_STOP 1
set client_min_messages = notice;

select teste.ok(
  (select count(*) from nucleo.tabelas_sincronizadas
   where tabela in ('public.pessoas_obra', 'public.empresas_correcoes', 'public.distribuicao_correcoes')
     and inclusao = 'gestor' and alteracao = 'nenhuma') = 3,
  'cadastros: as três tabelas registradas no núcleo, gestor inclui, ninguém altera');

-- ---------------------------------------------------------------------
-- gestor (b1): pessoa nova, corrige nome, muda de empresa, saiu da obra
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';

insert into public.pessoas_obra (id, obra_id, empresa_id, nome, dispositivo_id, criado_em_dispositivo)
values ('f6000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'e1000000-0000-0000-0000-000000000001', 'Joao', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select usuario_id from public.pessoas_obra where id = 'f6000000-0000-0000-0000-000000000001')
                = '00000000-0000-0000-0000-0000000000b1', 'pessoas_obra: gestor cadastra, e fica quem cadastrou');

insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, motivo, dispositivo_id, criado_em_dispositivo) values
  ('f6000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001',
   'João', 'f6000000-0000-0000-0000-000000000001', 'nome digitado errado', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now()),
  ('f6000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000002',
   'João', 'f6000000-0000-0000-0000-000000000002', 'mudou de empresa', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
insert into public.pessoas_obra (id, obra_id, empresa_id, nome, saiu_em, substitui_id, dispositivo_id, criado_em_dispositivo)
values ('f6000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000002',
        'João', '2026-11-29', 'f6000000-0000-0000-0000-000000000003', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select count(*) from public.pessoas_obra where obra_id = '11111111-1111-1111-1111-111111111111') = 4,
  'pessoas_obra: corrigir nome, mudar de empresa e sair da obra são linhas novas');

select teste.deve_falhar($$
  update public.pessoas_obra set nome = 'Outro' where id = 'f6000000-0000-0000-0000-000000000001'
$$, '42501', 'pessoas_obra: não se altera no lugar');
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f6000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'e1000000-0000-0000-0000-000000000001', '  ', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'pessoas_obra: nome só de espaço é recusado');
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f6000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'e1000000-0000-0000-0000-0000000000ff', 'Ana', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'pessoas_obra: a empresa tem que existir na obra');

-- empresa: corrige o nome e inativa
insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, motivo, dispositivo_id, criado_em_dispositivo)
values ('f7000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000002',
        'Empreiteira B Ltda', true, 'nome completo', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, substitui_id, dispositivo_id, criado_em_dispositivo)
values ('f7000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000002',
        'Empreiteira B Ltda', false, 'f7000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select nome from public.empresas where id = 'e1000000-0000-0000-0000-000000000002') = 'Empreiteira B',
  'empresas_correcoes: a empresa original não muda');
-- conferido no fim da transação (gatilho adiado, 20261129150000): aqui na hora, desfeito no fim
begin;
set constraints all immediate;
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, substitui_id, dispositivo_id, criado_em_dispositivo)
  values ('f7000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001',
          'Outra', true, 'f7000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'empresas_correcoes: só substitui correção da mesma empresa');
rollback;
select teste.deve_falhar($$
  update public.empresas_correcoes set ativa = true where id = 'f7000000-0000-0000-0000-000000000002'
$$, '42501', 'empresas_correcoes: não se altera no lugar');

-- entrega: corrige a revisão e a pessoa; depois anula
insert into public.distribuicao_correcoes (id, obra_id, entrega_id, empresa_id, colaborador, pessoa_id, documento_id, revisao_id, data_evento, motivo, dispositivo_id, criado_em_dispositivo)
values ('f8000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
        'e1000000-0000-0000-0000-000000000001', 'João', 'f6000000-0000-0000-0000-000000000002',
        'd1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', '2026-10-05',
        'entregue a LO 02, lançada a EX 05', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, substitui_id, dispositivo_id, criado_em_dispositivo)
values ('f8000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
        true, 'lançada duas vezes', 'f8000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select revisao_id from public.distribuicao_eventos where id = 'f1000000-0000-0000-0000-000000000001')
                = 'a1000000-0000-0000-0000-000000000001', 'distribuicao_correcoes: a entrega original não muda');

select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          true, '   ', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: motivo é obrigatório');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, empresa_id, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          true, 'e1000000-0000-0000-0000-000000000001', 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: anulada não leva dados novos');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, empresa_id, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          'e1000000-0000-0000-0000-000000000001', 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: corrigida leva empresa, prancha, revisão e data');
-- conferido no fim da transação (gatilho adiado, 20261129150000): aqui na hora, desfeito no fim
begin;
set constraints all immediate;
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000006',
          true, 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: a devolução não se corrige por aqui');
rollback;
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, empresa_id, documento_id, revisao_id, data_evento, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          'e1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001',
          '2026-10-05', 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'distribuicao_correcoes: a revisão tem que ser da prancha');
-- conferido no fim da transação (gatilho adiado, 20261129150000): aqui na hora, desfeito no fim
begin;
set constraints all immediate;
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, empresa_id, pessoa_id, documento_id, revisao_id, data_evento, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          'e1000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000001',
          'a1000000-0000-0000-0000-000000000002', '2026-10-05', 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: a pessoa tem que ser da empresa da correção');
rollback;
select teste.deve_falhar($$
  update public.distribuicao_correcoes set motivo = 'outro' where id = 'f8000000-0000-0000-0000-000000000001'
$$, '42501', 'distribuicao_correcoes: não se altera no lugar');

-- ---------------------------------------------------------------------
-- acertos de 29/11 (20261129150000): cadeias conferidas no fim da transação, sem bifurcar nem fechar em
-- círculo. Tudo desfeito no fim (rollback); "set constraints all immediate" traz a conferência para a hora.
-- ---------------------------------------------------------------------
begin;
set constraints all immediate;
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f8000000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001', true, 'a', 'f8000000-0000-0000-0000-000000000012', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now()),
    ('f8000000-0000-0000-0000-000000000012', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000002', true, 'b', null, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: cadeia que cruza entregas num insert só é recusada');
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f7000000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'A', true, 'f7000000-0000-0000-0000-000000000012', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now()),
    ('f7000000-0000-0000-0000-000000000012', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000002', 'B', true, null, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'empresas_correcoes: cadeia que cruza empresas num insert só é recusada');
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f7000000-0000-0000-0000-000000000013', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'A', true, 'f7000000-0000-0000-0000-000000000014', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now()),
    ('f7000000-0000-0000-0000-000000000014', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'A', true, 'f7000000-0000-0000-0000-000000000013', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'empresas_correcoes: cadeia em círculo (A, B, A) é recusada');
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f7000000-0000-0000-0000-000000000015', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'A', true, 'f7000000-0000-0000-0000-000000000015', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'empresas_correcoes: a correção não substitui a si mesma');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f8000000-0000-0000-0000-000000000013', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001', true, 'a', 'f8000000-0000-0000-0000-000000000013', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: a correção não substitui a si mesma');

select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f6000000-0000-0000-0000-000000000012', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'X', 'f6000000-0000-0000-0000-000000000013', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now()),
    ('f6000000-0000-0000-0000-000000000013', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'Y', 'f6000000-0000-0000-0000-000000000012', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'pessoas_obra: cadeia em círculo é recusada');
-- a ponta da cadeia se corrige (e pode mudar de empresa)
insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, motivo, dispositivo_id, criado_em_dispositivo) values
  ('f6000000-0000-0000-0000-000000000014', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'João', 'f6000000-0000-0000-0000-000000000004', 'voltou', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok(true, 'pessoas_obra: a linha que vale (a ponta) se corrige, inclusive mudando de empresa');
rollback;

-- 30/11 (20261130100000): dois gestores sem internet corrigem a mesma pessoa; no envio, as duas entram
-- (o app fica com a mais nova). d1 vira gestor da obra 1 só dentro deste bloco.
begin;
set constraints all immediate;
reset role;
update public.acessos set papel = 'gestor'
 where usuario_id = '00000000-0000-0000-0000-0000000000d1' and obra_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, motivo, dispositivo_id, criado_em_dispositivo) values
  ('f6000000-0000-0000-0000-000000000031', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000002', 'João B', 'f6000000-0000-0000-0000-000000000004', 'PC 1', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, motivo, dispositivo_id, criado_em_dispositivo) values
  ('f6000000-0000-0000-0000-000000000032', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'João A', 'f6000000-0000-0000-0000-000000000004', 'PC 2', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select count(*) from public.pessoas_obra where substitui_id = 'f6000000-0000-0000-0000-000000000004') = 2,
  'pessoas_obra: dois gestores corrigem a mesma pessoa e as duas correções entram');
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f6000000-0000-0000-0000-000000000033', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'X', 'f6000000-0000-0000-0000-000000000034', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now()),
    ('f6000000-0000-0000-0000-000000000034', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'Y', 'f6000000-0000-0000-0000-000000000033', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'pessoas_obra: com a bifurcação aceita, o círculo continua recusado');
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, dispositivo_id, criado_em_dispositivo) values
    ('f6000000-0000-0000-0000-000000000035', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'Z', 'f6000000-0000-0000-0000-0000000000ff', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'pessoas_obra: a pessoa corrigida tem que existir na obra');
rollback;

-- outra obra: d1 vira gestor da obra 2 só dentro deste bloco (desfeito no fim)
begin;
set constraints all immediate;
reset role;
insert into public.acessos (usuario_id, obra_id, papel) values ('00000000-0000-0000-0000-0000000000d1', '22222222-2222-2222-2222-222222222222', 'gestor');
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
insert into public.empresas (id, obra_id, nome, dispositivo_id, criado_em_dispositivo)
values ('e2000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Empreiteira da obra 2', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f6000000-0000-0000-0000-000000000021', '22222222-2222-2222-2222-222222222222', 'e1000000-0000-0000-0000-000000000001', 'Ana', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'outra obra: gestor da obra 2 não usa empresa da obra 1');
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, substitui_id, dispositivo_id, criado_em_dispositivo)
  values ('f6000000-0000-0000-0000-000000000022', '22222222-2222-2222-2222-222222222222', 'e2000000-0000-0000-0000-000000000001', 'Ana', 'f6000000-0000-0000-0000-000000000004', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'outra obra: gestor da obra 2 não corrige pessoa da obra 1');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000021', '22222222-2222-2222-2222-222222222222', 'f1000000-0000-0000-0000-000000000001', true, 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'outra obra: gestor da obra 2 não corrige entrega da obra 1');
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, dispositivo_id, criado_em_dispositivo)
  values ('f7000000-0000-0000-0000-000000000021', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001', 'Outra', true, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'outra obra: gestor da obra 2 não grava na obra 1');
rollback;
reset role;

-- ---------------------------------------------------------------------
-- campo (c1): entrega com pessoa cadastrada; não cadastra nem corrige
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
-- desfeita no fim (rollback): os testes que rodam depois contam as entregas da obra
begin;
set constraints all immediate;
insert into public.distribuicao_eventos (id, obra_id, tipo, empresa_id, colaborador, pessoa_id, documento_id, revisao_id, data_evento, dispositivo_id, criado_em_dispositivo)
values ('f1000000-0000-0000-0000-000000000090', '11111111-1111-1111-1111-111111111111', 'entrega', 'e1000000-0000-0000-0000-000000000001',
        'João', 'f6000000-0000-0000-0000-000000000002', 'd1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000004',
        '2026-11-29', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now());
select teste.ok((select pessoa_id from public.distribuicao_eventos where id = 'f1000000-0000-0000-0000-000000000090')
                = 'f6000000-0000-0000-0000-000000000002', 'distribuicao_eventos: a entrega pode apontar para a pessoa cadastrada');
select teste.ok((select count(*) from public.distribuicao_eventos where pessoa_id is null) > 0,
  'distribuicao_eventos: entrega sem pessoa cadastrada continua valendo (só o nome)');
rollback;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
begin;
set constraints all immediate;
select teste.deve_falhar($$
  insert into public.distribuicao_eventos (id, obra_id, tipo, empresa_id, colaborador, pessoa_id, documento_id, revisao_id, data_evento, dispositivo_id, criado_em_dispositivo)
  values ('f1000000-0000-0000-0000-000000000091', '11111111-1111-1111-1111-111111111111', 'entrega', 'e1000000-0000-0000-0000-000000000001',
          'João', 'f6000000-0000-0000-0000-000000000004', 'd1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000004',
          '2026-11-29', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_eventos: a pessoa tem que ser da empresa da entrega');
rollback;
select teste.deve_falhar($$
  insert into public.pessoas_obra (id, obra_id, empresa_id, nome, dispositivo_id, criado_em_dispositivo)
  values ('f6000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111',
          'e1000000-0000-0000-0000-000000000001', 'Ana', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'pessoas_obra: campo não cadastra pessoa');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000002',
          true, 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'distribuicao_correcoes: campo não corrige entrega');
select teste.ok((select count(*) from public.pessoas_obra) = 4, 'pessoas_obra: campo vê as pessoas da obra');
reset role;

-- ---------------------------------------------------------------------
-- leitura (d1) vê e não inclui; sem acesso (e1) não vê
-- ---------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select teste.ok((select count(*) from public.distribuicao_correcoes) = 2, 'distribuicao_correcoes: leitura vê');
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, dispositivo_id, criado_em_dispositivo)
  values ('f7000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001',
          'Outra', true, 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '42501', 'empresas_correcoes: leitura não corrige');
reset role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
select teste.ok((select count(*) from public.pessoas_obra) = 0
                and (select count(*) from public.empresas_correcoes) = 0
                and (select count(*) from public.distribuicao_correcoes) = 0, 'cadastros: quem não tem acesso à obra não vê nada');
reset role;
