-- =====================================================================
-- FVS: nome de recinto dado pela pessoa no app (decisão do Nicolas, 28/11/2026: "Sim, pode criar").
-- Regra em docs/modulos/1_fvs.md, "Nome do recinto".
--
-- As instalações acham recintos sem nome na prancha e o programa os chama de "Recinto sem nome N"
-- (pendência de nome) ou adivinha o nome pelo texto da prancha. Na planta e na lista, a pessoa troca o
-- nome. O nome dado pela pessoa vence o que veio no pacote; vale para todos na obra.
--
--   fvs_nomes_recinto  campo, só inclusão. Trocar de novo ou voltar ao nome do programa: linha nova com
--                      substitui_id = a linha que estava valendo. Vale a ponta mais nova da cadeia
--                      (criado_em_dispositivo, depois id), por recinto.
--
-- Quem editou e quando: usuario_id e criado_em_dispositivo de cada linha. A tabela elementos não muda
-- (o nome do pacote continua lá; voltar ao nome do programa é uma linha cancelando).
--
-- Só o recinto (elemento tipo A) ganha nome por aqui: a peça de estrutura tem o nome da prancha.
-- Aparelho com versão antiga do app não baixa esta tabela e continua vendo o nome do programa.
-- =====================================================================

begin;

create table public.fvs_nomes_recinto (
  id                    uuid primary key,
  obra_id               uuid not null references public.obras (id),
  -- o recinto (elemento tipo A)
  elemento_id           uuid not null,
  -- o nome dado pela pessoa; null só ao voltar ao nome do programa
  nome                  text,
  -- a linha que esta corrige (trocar de novo ou voltar ao nome do programa)
  substitui_id          uuid,
  -- true = voltar ao nome que veio no pacote
  cancelado             boolean not null default false,
  -- colunas obrigatórias do núcleo
  usuario_id            uuid not null default auth.uid() references public.perfis (id),
  dispositivo_id        uuid not null,
  criado_em_dispositivo timestamptz not null,
  criado_em_servidor    timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  apagado               boolean not null default false,
  unique (id, obra_id),
  foreign key (elemento_id, obra_id) references public.elementos (id, obra_id),
  -- conferida só no fim da transação: o restaurar.sql da exportação carrega em qualquer ordem
  foreign key (substitui_id, obra_id) references public.fvs_nomes_recinto (id, obra_id) deferrable initially deferred,
  constraint fvs_nomes_recinto_nome check (
    (cancelado and nome is null and substitui_id is not null)
    or (not cancelado and nome is not null and length(btrim(nome)) between 1 and 120 and nome = btrim(nome))
  )
);
create index fvs_nomes_recinto_elemento on public.fvs_nomes_recinto (obra_id, elemento_id);

-- Só recinto (tipo A) ganha nome por aqui (gatilho, e não função no check, para não virar função da API).
create function public.fvs_conferir_nome_recinto()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.elementos e where e.id = new.elemento_id and e.obra_id = new.obra_id and e.tipo = 'A') then
    raise exception 'Sistema Obra: só recinto (ambiente) ganha nome no app; a peça fica com o nome da prancha'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger fvs_conferir_nome_recinto
  before insert on public.fvs_nomes_recinto
  for each row execute function public.fvs_conferir_nome_recinto();

select nucleo.preparar_tabela('public.fvs_nomes_recinto', 'campo', 'nenhuma');

comment on table public.fvs_nomes_recinto is
  'Nome de recinto dado pela pessoa no app (só inclusão; substitui_id corrige, cancelado volta ao nome do programa).';

commit;
