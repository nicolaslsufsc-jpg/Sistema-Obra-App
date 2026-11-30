-- =====================================================================
-- FVS: o motivo da revisão de ficha feita no app (FVS no computador, 29/11/2026; desenho em
-- docs/modulos/1_fvs_pc.md, "A. Editor de fichas"). Respostas do Nicolas de 29/11 ("Segue as sugestões").
--
-- Ficha editada no PC vira revisão nova: linha nova em fichas_modelo (revisao + 1), como já é hoje. A anterior
-- fica inteira e o que já foi conferido continua apontando para ela (fvs_eventos.ficha_id). Quem e quando
-- já vêm na linha (colunas do núcleo); "o quê" é a diferença entre as duas revisões, calculada na tela.
-- Só faltava onde guardar o porquê:
--
--   fichas_modelo.motivo  texto curto, obrigatório na revisão feita pelo app (origem = 'app').
--
-- A ficha do app é cópia de trabalho da obra: a PVS oficial do PBQP-H continua na lista mestra
-- (módulo Documentos). Só gestor inclui ficha (preparar_tabela de 20261104100000_fvs.sql), como antes.
-- Aparelho com versão antiga do app ignora a coluna.
-- =====================================================================

begin;

alter table public.fichas_modelo add column motivo text;

alter table public.fichas_modelo add constraint fichas_modelo_motivo check (
  (motivo is null or (length(motivo) between 3 and 500 and motivo = btrim(motivo)))
  and (origem is distinct from 'app' or motivo is not null)
);

comment on column public.fichas_modelo.motivo is
  'Por que esta revisão foi feita (obrigatório na revisão feita no app, origem = app). Cópia de trabalho da obra; a PVS oficial fica na lista mestra.';

commit;
