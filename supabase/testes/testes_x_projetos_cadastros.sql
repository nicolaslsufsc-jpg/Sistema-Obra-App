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
select teste.deve_falhar($$
  insert into public.empresas_correcoes (id, obra_id, empresa_id, nome, ativa, substitui_id, dispositivo_id, criado_em_dispositivo)
  values ('f7000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'e1000000-0000-0000-0000-000000000001',
          'Outra', true, 'f7000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'empresas_correcoes: só substitui correção da mesma empresa');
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
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, anulada, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000006',
          true, 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: a devolução não se corrige por aqui');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, empresa_id, documento_id, revisao_id, data_evento, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          'e1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001',
          '2026-10-05', 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23503', 'distribuicao_correcoes: a revisão tem que ser da prancha');
select teste.deve_falhar($$
  insert into public.distribuicao_correcoes (id, obra_id, entrega_id, empresa_id, pessoa_id, documento_id, revisao_id, data_evento, motivo, dispositivo_id, criado_em_dispositivo)
  values ('f8000000-0000-0000-0000-000000000009', '11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000001',
          'e1000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000003', 'd1000000-0000-0000-0000-000000000001',
          'a1000000-0000-0000-0000-000000000002', '2026-10-05', 'x', 'dddddddd-dddd-dddd-dddd-dddddddddddd', now())
$$, '23514', 'distribuicao_correcoes: a pessoa tem que ser da empresa da correção');
select teste.deve_falhar($$
  update public.distribuicao_correcoes set motivo = 'outro' where id = 'f8000000-0000-0000-0000-000000000001'
$$, '42501', 'distribuicao_correcoes: não se altera no lugar');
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
