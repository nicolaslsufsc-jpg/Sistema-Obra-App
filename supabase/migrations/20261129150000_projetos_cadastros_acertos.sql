-- =====================================================================
-- Projetos: acertos de integridade dos cadastros (revisor de segurança, 29/11/2026, sobre a migração
-- 20261129120000_projetos_cadastros.sql, que já está no servidor de testes e por isso não se edita).
-- Pedido do Professor para o SERVIDOR DE TESTES. No oficial, só com o Nicolas.
--
-- 1) As conferências de substitui_id passam a valer no FIM da transação (gatilho de restrição adiado).
--    Antes eram "before insert" e só recusavam se a linha substituída JÁ existia: como a FK de substitui_id
--    é adiada, um POST com a correção A (apontando para B, de outra empresa/entrega) antes da B passava.
--    Agora a substituída tem de existir, ser da mesma obra e da mesma empresa (empresas_correcoes) ou da
--    mesma entrega (distribuicao_correcoes). As outras conferências da correção de entrega (só entrega se
--    corrige; a pessoa é da empresa da correção) vão para o mesmo gatilho, pelo mesmo motivo.
-- 2) pessoas_obra: a cadeia é UMA pessoa. Regra: a linha substituída existe na obra, ninguém mais a
--    substitui (sem bifurcar: uma pessoa não vira duas) e a cadeia não fecha em círculo. Mudar de empresa
--    continua permitido (empresa_id pode mudar ao longo da cadeia). Não há como "corrigir outra pessoa"
--    sem ser por essa cadeia: quem a linha substitui É a pessoa que ela corrige; o que se impede é a cadeia
--    torta (duas pontas para a mesma pessoa, ou um laço).
--    As três tabelas também recusam cadeia em círculo (A → B → A), que a FK adiada deixava entrar.
-- 3) check (substitui_id <> id) em empresas_correcoes e distribuicao_correcoes (pessoas_obra já tinha).
-- 4) distribuicao_eventos.pessoa_id: a pessoa tem de ser da empresa da entrega (o papel campo inclui
--    entrega). Também no fim da transação (a FK de pessoa_id é adiada).
--
-- Os gatilhos rodam com o usuário de quem grava (sem security definer): o RLS de leitura (pode_ler) vale,
-- e toda busca também confere obra_id. A restauração da exportação desliga os gatilhos de usuário
-- (exportar_obra.py, "disable trigger user"), como antes.
-- Os checks entram como NOT VALID: valem para toda linha nova; o servidor de testes não é relido.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 3) a correção não substitui a si mesma
-- ---------------------------------------------------------------------
alter table public.empresas_correcoes
  add constraint empresas_correcoes_nao_se_substitui check (substitui_id is null or substitui_id <> id) not valid;
alter table public.distribuicao_correcoes
  add constraint distribuicao_correcoes_nao_se_substitui check (substitui_id is null or substitui_id <> id) not valid;

-- Cadeia em círculo: cada gatilho sobe pelos substitui_id a partir da linha nova (até 10.000 elos; cadeia de
-- correção de verdade tem poucos); voltar à linha nova é laço. Fica dentro de cada gatilho para não criar
-- função no esquema do núcleo nem uma função a mais exposta na API.

-- ---------------------------------------------------------------------
-- 1) empresas_correcoes: substituída da mesma empresa, conferida no fim da transação
-- ---------------------------------------------------------------------
drop trigger empresas_conferir_correcao on public.empresas_correcoes;

create or replace function public.empresas_conferir_correcao()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_atual uuid;
  v_passos int;
begin
  if new.substitui_id is not null then
    if not exists (
      select 1 from public.empresas_correcoes c
      where c.id = new.substitui_id and c.obra_id = new.obra_id and c.empresa_id = new.empresa_id
    ) then
      raise exception 'Sistema Obra: a correção substitui outra correção da mesma empresa'
        using errcode = 'check_violation';
    end if;
    v_atual := new.substitui_id;
    v_passos := 0;
    while v_atual is not null loop
      if v_atual = new.id or v_passos > 10000 then
        raise exception 'Sistema Obra: as correções da empresa não podem fechar em círculo'
          using errcode = 'check_violation';
      end if;
      select x.substitui_id into v_atual from public.empresas_correcoes x where x.id = v_atual and x.obra_id = new.obra_id;
      v_passos := v_passos + 1;
    end loop;
  end if;
  return null;
end;
$$;
create constraint trigger empresas_conferir_correcao
  after insert on public.empresas_correcoes
  deferrable initially deferred
  for each row execute function public.empresas_conferir_correcao();

-- ---------------------------------------------------------------------
-- 1) distribuicao_correcoes: tudo conferido no fim da transação
-- ---------------------------------------------------------------------
drop trigger distribuicao_conferir_correcao on public.distribuicao_correcoes;

create or replace function public.distribuicao_conferir_correcao()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_atual uuid;
  v_passos int;
begin
  if not exists (
    select 1 from public.distribuicao_eventos e
    where e.id = new.entrega_id and e.obra_id = new.obra_id and e.tipo = 'entrega'
  ) then
    raise exception 'Sistema Obra: só a entrega se corrige (a devolução não)'
      using errcode = 'check_violation';
  end if;
  if new.substitui_id is not null then
    if not exists (
      select 1 from public.distribuicao_correcoes c
      where c.id = new.substitui_id and c.obra_id = new.obra_id and c.entrega_id = new.entrega_id
    ) then
      raise exception 'Sistema Obra: a correção substitui outra correção da mesma entrega'
        using errcode = 'check_violation';
    end if;
    v_atual := new.substitui_id;
    v_passos := 0;
    while v_atual is not null loop
      if v_atual = new.id or v_passos > 10000 then
        raise exception 'Sistema Obra: as correções da entrega não podem fechar em círculo'
          using errcode = 'check_violation';
      end if;
      select x.substitui_id into v_atual from public.distribuicao_correcoes x where x.id = v_atual and x.obra_id = new.obra_id;
      v_passos := v_passos + 1;
    end loop;
  end if;
  if new.pessoa_id is not null and not exists (
    select 1 from public.pessoas_obra p
    where p.id = new.pessoa_id and p.obra_id = new.obra_id and p.empresa_id = new.empresa_id
  ) then
    raise exception 'Sistema Obra: a pessoa tem que ser da empresa da correção'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
create constraint trigger distribuicao_conferir_correcao
  after insert on public.distribuicao_correcoes
  deferrable initially deferred
  for each row execute function public.distribuicao_conferir_correcao();

-- ---------------------------------------------------------------------
-- 2) pessoas_obra: a cadeia é uma pessoa (sem bifurcar, sem círculo)
-- ---------------------------------------------------------------------
create function public.pessoas_conferir_cadeia()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_atual uuid;
  v_passos int;
begin
  if new.substitui_id is not null then
    if not exists (
      select 1 from public.pessoas_obra p where p.id = new.substitui_id and p.obra_id = new.obra_id
    ) then
      raise exception 'Sistema Obra: a pessoa corrigida tem que existir na obra'
        using errcode = 'check_violation';
    end if;
    if exists (
      select 1 from public.pessoas_obra p
      where p.substitui_id = new.substitui_id and p.obra_id = new.obra_id and p.id <> new.id
    ) then
      raise exception 'Sistema Obra: esta pessoa já foi corrigida; corrija a linha que vale agora'
        using errcode = 'check_violation';
    end if;
    v_atual := new.substitui_id;
    v_passos := 0;
    while v_atual is not null loop
      if v_atual = new.id or v_passos > 10000 then
        raise exception 'Sistema Obra: a cadeia da pessoa não pode fechar em círculo'
          using errcode = 'check_violation';
      end if;
      select x.substitui_id into v_atual from public.pessoas_obra x where x.id = v_atual and x.obra_id = new.obra_id;
      v_passos := v_passos + 1;
    end loop;
  end if;
  return null;
end;
$$;
create constraint trigger pessoas_conferir_cadeia
  after insert on public.pessoas_obra
  deferrable initially deferred
  for each row execute function public.pessoas_conferir_cadeia();

-- ---------------------------------------------------------------------
-- 4) distribuicao_eventos.pessoa_id: a pessoa é da empresa da entrega
-- ---------------------------------------------------------------------
create function public.distribuicao_conferir_pessoa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.pessoa_id is not null and not exists (
    select 1 from public.pessoas_obra p
    where p.id = new.pessoa_id and p.obra_id = new.obra_id and p.empresa_id = new.empresa_id
  ) then
    raise exception 'Sistema Obra: a pessoa tem que ser da empresa da entrega'
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
create constraint trigger distribuicao_conferir_pessoa
  after insert or update of pessoa_id, empresa_id on public.distribuicao_eventos
  deferrable initially deferred
  for each row execute function public.distribuicao_conferir_pessoa();

commit;
