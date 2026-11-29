-- =====================================================================
-- FVS: a lista dos documentos emitidos (FVS no computador, 29/11/2026; desenho em docs/modulos/1_fvs_pc.md,
-- "D. Documentos emitidos"). Resposta 6 do Nicolas (29/11, "Segue as sugestões"): guardar a lista (o quê,
-- filtro, até quando, quem, quando) e gerar de novo igual; NÃO guardar o arquivo.
--
--   fvs_documentos_emitidos  campo, só inclusão: cada PDF tirado da aba "Documentos".
--     tipo    pavimento, grupo, ficha_local, historico_local (e, depois, reprovacoes e lotes)
--     titulo  o título do documento, como saiu
--     filtro  o que entrou: ficha (revisão), pavimento, grupo, local (jsonb, objeto)
--     ate     o "retrato": só entram as marcações feitas até esta hora. Gerar de novo usa o mesmo filtro e
--             o mesmo ate, e sai o mesmo documento (os registros da FVS nunca se apagam).
--
-- Quem e quando: usuario_id e criado_em_dispositivo (núcleo). Nada se altera nem se apaga.
-- Aparelho com versão antiga do app não baixa esta tabela.
-- =====================================================================

begin;

create table public.fvs_documentos_emitidos (
  id                    uuid primary key,
  obra_id               uuid not null references public.obras (id),
  tipo                  text not null check (tipo in ('pavimento', 'grupo', 'ficha_local', 'historico_local', 'reprovacoes', 'lotes')),
  titulo                text not null check (length(titulo) between 1 and 200 and titulo = btrim(titulo)),
  filtro                jsonb not null default '{}'::jsonb check (jsonb_typeof(filtro) = 'object' and length(filtro::text) <= 4000),
  -- o retrato foi tirado até esta hora
  ate                   timestamptz not null,
  -- colunas obrigatórias do núcleo
  usuario_id            uuid not null default auth.uid() references public.perfis (id),
  dispositivo_id        uuid not null,
  criado_em_dispositivo timestamptz not null,
  criado_em_servidor    timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  apagado               boolean not null default false,
  unique (id, obra_id)
);
create index fvs_documentos_emitidos_quando on public.fvs_documentos_emitidos (obra_id, criado_em_dispositivo);

select nucleo.preparar_tabela('public.fvs_documentos_emitidos', 'campo', 'nenhuma');

comment on table public.fvs_documentos_emitidos is
  'Documentos emitidos da FVS (só inclusão): o quê, filtro, até quando, quem e quando. O PDF não é guardado: gera-se de novo igual.';

commit;
