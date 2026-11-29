-- =====================================================================
-- Projetos: cadastros feitos no computador (pedido do Nicolas, 29/11/2026: "cadastrar um funcionário a mais,
-- cadastrar uma empresa nova, corrigir a informação. Isso pode ir só para o aplicativo do computador").
-- Proposta aprovada pelo Professor para o SERVIDOR DE TESTES (29/11). No oficial, só com o Nicolas.
-- Regra em docs/modulos/2_projetos.md, "Cadastros".
--
-- Nada se apaga nem se altera no lugar: as três tabelas são só de inclusão; corrigir é linha nova.
-- Quem e quando: usuario_id e criado_em_dispositivo de cada linha. Só o gestor inclui.
--
--   pessoas_obra            a pessoa de uma empresa (antes só um nome escrito na entrega). Corrigir nome,
--                           mudar de empresa ou "saiu da obra" (saiu_em) = linha nova com substitui_id = a
--                           linha que valia. Vale a ponta mais nova da cadeia.
--   empresas_correcoes      nome certo e ativa/inativa de uma empresa. O id da empresa não muda (as entregas
--                           apontam para ele); vale a correção mais nova de cada empresa.
--   distribuicao_correcoes  entrega lançada errada: os dados certos (empresa, pessoa, prancha, revisão, data)
--                           ou anulada (cópia lançada a mais), sempre com motivo. A entrega original não muda;
--                           vale a correção mais nova de cada entrega.
--
-- distribuicao_eventos ganha pessoa_id (opcional): a entrega pode apontar para a pessoa cadastrada. O
-- colaborador (nome escrito) continua, e entrega antiga fica como está.
-- Aparelho com versão antiga do app não baixa estas tabelas e continua como antes.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) pessoas_obra
-- ---------------------------------------------------------------------
create table public.pessoas_obra (
  id                    uuid primary key,
  obra_id               uuid not null references public.obras (id),
  empresa_id            uuid not null,
  nome                  text not null,
  -- dia em que saiu da obra; vazio = está na obra
  saiu_em               date,
  -- a linha que esta corrige (nome, empresa, saída)
  substitui_id          uuid,
  motivo                text,
  usuario_id            uuid not null default auth.uid() references public.perfis (id),
  dispositivo_id        uuid not null,
  criado_em_dispositivo timestamptz not null,
  criado_em_servidor    timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  apagado               boolean not null default false,
  unique (id, obra_id),
  foreign key (empresa_id, obra_id) references public.empresas (id, obra_id),
  -- conferida só no fim da transação: o restaurar.sql da exportação carrega em qualquer ordem
  foreign key (substitui_id, obra_id) references public.pessoas_obra (id, obra_id) deferrable initially deferred,
  constraint pessoas_obra_nome check (length(btrim(nome)) between 1 and 120 and nome = btrim(nome)),
  constraint pessoas_obra_nao_se_substitui check (substitui_id is null or substitui_id <> id)
);
create index pessoas_obra_empresa on public.pessoas_obra (obra_id, empresa_id);
select nucleo.preparar_tabela('public.pessoas_obra', 'gestor', 'nenhuma');

comment on table public.pessoas_obra is
  'Pessoa de uma empresa da obra (só inclusão; substitui_id corrige nome, empresa ou saída).';

-- ---------------------------------------------------------------------
-- 2) empresas_correcoes
-- ---------------------------------------------------------------------
create table public.empresas_correcoes (
  id                    uuid primary key,
  obra_id               uuid not null references public.obras (id),
  empresa_id            uuid not null,
  nome                  text not null,
  ativa                 boolean not null,
  substitui_id          uuid,
  motivo                text,
  usuario_id            uuid not null default auth.uid() references public.perfis (id),
  dispositivo_id        uuid not null,
  criado_em_dispositivo timestamptz not null,
  criado_em_servidor    timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  apagado               boolean not null default false,
  unique (id, obra_id),
  foreign key (empresa_id, obra_id) references public.empresas (id, obra_id),
  foreign key (substitui_id, obra_id) references public.empresas_correcoes (id, obra_id) deferrable initially deferred,
  constraint empresas_correcoes_nome check (length(btrim(nome)) between 1 and 120 and nome = btrim(nome))
);
create index empresas_correcoes_empresa on public.empresas_correcoes (obra_id, empresa_id);

-- A correção aponta para a correção anterior DA MESMA empresa.
create function public.empresas_conferir_correcao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.substitui_id is not null and exists (
    select 1 from public.empresas_correcoes c where c.id = new.substitui_id and c.empresa_id <> new.empresa_id
  ) then
    raise exception 'Sistema Obra: a correção substitui outra correção da mesma empresa'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger empresas_conferir_correcao
  before insert on public.empresas_correcoes
  for each row execute function public.empresas_conferir_correcao();
select nucleo.preparar_tabela('public.empresas_correcoes', 'gestor', 'nenhuma');

comment on table public.empresas_correcoes is
  'Correção de nome e de ativa/inativa de uma empresa (só inclusão; vale a mais nova; o id da empresa não muda).';

-- ---------------------------------------------------------------------
-- 3) distribuicao_correcoes
-- ---------------------------------------------------------------------
create table public.distribuicao_correcoes (
  id                    uuid primary key,
  obra_id               uuid not null references public.obras (id),
  -- a entrega corrigida (registro de distribuicao_eventos do tipo entrega)
  entrega_id            uuid not null,
  -- true = cópia lançada a mais: a entrega deixa de contar
  anulada               boolean not null default false,
  empresa_id            uuid,
  colaborador           text,
  pessoa_id             uuid,
  documento_id          uuid,
  revisao_id            uuid,
  data_evento           date,
  motivo                text not null,
  substitui_id          uuid,
  usuario_id            uuid not null default auth.uid() references public.perfis (id),
  dispositivo_id        uuid not null,
  criado_em_dispositivo timestamptz not null,
  criado_em_servidor    timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  apagado               boolean not null default false,
  unique (id, obra_id),
  foreign key (entrega_id, obra_id) references public.distribuicao_eventos (id, obra_id) deferrable initially deferred,
  foreign key (empresa_id, obra_id) references public.empresas (id, obra_id),
  foreign key (pessoa_id, obra_id) references public.pessoas_obra (id, obra_id) deferrable initially deferred,
  foreign key (documento_id, obra_id) references public.documentos (id, obra_id),
  foreign key (revisao_id, documento_id) references public.revisoes (id, documento_id),
  foreign key (substitui_id, obra_id) references public.distribuicao_correcoes (id, obra_id) deferrable initially deferred,
  constraint distribuicao_correcoes_motivo check (length(btrim(motivo)) between 1 and 300),
  -- anulada: sem dados novos; corrigida: os dados novos completos (a pessoa é opcional, como na entrega)
  constraint distribuicao_correcoes_dados check (
    (anulada and empresa_id is null and colaborador is null and pessoa_id is null and documento_id is null
             and revisao_id is null and data_evento is null)
    or (not anulada and empresa_id is not null and documento_id is not null and revisao_id is not null
                    and data_evento is not null)
  )
);
create index distribuicao_correcoes_entrega on public.distribuicao_correcoes (obra_id, entrega_id);

-- Só entrega se corrige (a devolução aponta para a entrega); a correção anterior tem que ser da mesma entrega;
-- a pessoa cadastrada tem que ser da empresa da correção.
create function public.distribuicao_conferir_correcao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.distribuicao_eventos e where e.id = new.entrega_id and e.obra_id = new.obra_id and e.tipo = 'entrega') then
    raise exception 'Sistema Obra: só a entrega se corrige (a devolução não)'
      using errcode = 'check_violation';
  end if;
  if new.substitui_id is not null and exists (
    select 1 from public.distribuicao_correcoes c where c.id = new.substitui_id and c.entrega_id <> new.entrega_id
  ) then
    raise exception 'Sistema Obra: a correção substitui outra correção da mesma entrega'
      using errcode = 'check_violation';
  end if;
  if new.pessoa_id is not null and not exists (
    select 1 from public.pessoas_obra p where p.id = new.pessoa_id and p.empresa_id = new.empresa_id
  ) then
    raise exception 'Sistema Obra: a pessoa tem que ser da empresa da correção'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger distribuicao_conferir_correcao
  before insert on public.distribuicao_correcoes
  for each row execute function public.distribuicao_conferir_correcao();
select nucleo.preparar_tabela('public.distribuicao_correcoes', 'gestor', 'nenhuma');

comment on table public.distribuicao_correcoes is
  'Correção de entrega lançada errada (só inclusão; motivo obrigatório; vale a mais nova; a entrega original não muda).';

-- ---------------------------------------------------------------------
-- 4) distribuicao_eventos.pessoa_id (opcional; o colaborador continua)
-- ---------------------------------------------------------------------
alter table public.distribuicao_eventos add column pessoa_id uuid;
alter table public.distribuicao_eventos
  add constraint distribuicao_eventos_pessoa foreign key (pessoa_id, obra_id)
  references public.pessoas_obra (id, obra_id) deferrable initially deferred;

commit;
