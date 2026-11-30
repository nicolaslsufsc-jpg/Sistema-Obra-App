-- Núcleo: auditoria da correção do relógio (30/11/2026). Decisão do Nicolas: "o servidor guarda a hora original
-- quando corrige. Pode ser."
-- MEXE NO NÚCLEO: o Professor aplica no servidor de testes; no oficial, só com a aprovação do Nicolas.
-- Depende de 20261129200000_nucleo_relogio_do_envio.sql (a correção). Regra: docs/02_CONTRATO_NUCLEO.md, "Horas".
--
-- Quando o servidor corrige a hora de um registro (relógio do aparelho errado em mais de 2 min e menos de 5 anos),
-- guarda numa tabela só dele a hora que o aparelho mandou e o desvio aplicado. Assim o registro de qualidade pode ser
-- reconstituído como chegou.
-- - Só no servidor: não desce aos aparelhos (não é tabela sincronizada), fica fora da API (esquema nucleo, que o
--   PostgREST não expõe; sem grant para anon nem authenticated; RLS ligada e sem regra). O admin lê pelo editor SQL
--   ou pela função do backup (abaixo), que confere se quem pede é admin.
-- - A gravação nunca derruba o registro: fica num bloco de exceção à parte; se falhar, o registro entra do mesmo
--   jeito (corrigido), só sem a linha da auditoria.
-- - Grava pela função nucleo.anotar_correcao_relogio (security definer): o gatilho roda como a pessoa do app, que
--   não tem acesso à tabela.
-- - Entra no backup semanal (pasta correcoes_relogio/ do zip, com o restaurar_correcoes_relogio.sql) e na
--   restauração (pipeline/backup_semanal.py e pipeline/restaurar_backup.py).
-- Custo: uma linha (uns 150 bytes) por registro corrigido; relógio certo não grava nada.

create table nucleo.correcoes_relogio (
  id                uuid primary key default gen_random_uuid(),
  tabela            text not null,
  registro_id       uuid,
  obra_id           uuid,
  usuario_id        uuid,
  dispositivo_id    uuid,
  -- o criado_em_dispositivo que o aparelho mandou
  hora_do_aparelho  timestamptz not null,
  -- o erro do relógio medido no envio e somado (hora do servidor menos a do cabeçalho), em segundos
  desvio_segundos   double precision not null,
  -- a hora que ficou no registro (depois do desvio e da regra do futuro, C3)
  hora_corrigida    timestamptz not null,
  recebido_em       timestamptz not null default now()
);
create index correcoes_relogio_registro on nucleo.correcoes_relogio (tabela, registro_id);
create index correcoes_relogio_obra on nucleo.correcoes_relogio (obra_id, recebido_em);

alter table nucleo.correcoes_relogio enable row level security;
-- sem regra = ninguém além do dono (o editor SQL) lê ou grava direto
revoke all on nucleo.correcoes_relogio from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on nucleo.correcoes_relogio from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on nucleo.correcoes_relogio from authenticated';
  end if;
end $$;

-- Grava uma linha. Chamada só pelo gatilho; security definer porque quem envia não tem acesso à tabela.
create function nucleo.anotar_correcao_relogio(
  p_tabela text, p_linha jsonb, p_hora_do_aparelho timestamptz, p_desvio double precision, p_hora_corrigida timestamptz)
returns void
language sql security definer set search_path = ''
as $$
  insert into nucleo.correcoes_relogio
    (tabela, registro_id, obra_id, usuario_id, dispositivo_id, hora_do_aparelho, desvio_segundos, hora_corrigida)
  values (
    p_tabela,
    (p_linha ->> 'id')::uuid,
    (p_linha ->> 'obra_id')::uuid,
    (p_linha ->> 'usuario_id')::uuid,
    (p_linha ->> 'dispositivo_id')::uuid,
    p_hora_do_aparelho, p_desvio, p_hora_corrigida);
$$;
revoke all on function nucleo.anotar_correcao_relogio(text, jsonb, timestamptz, double precision, timestamptz) from public;
do $$
begin
  -- o gatilho roda como a pessoa do app: ela precisa poder chamar (a função não é exposta pela API)
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function nucleo.anotar_correcao_relogio(text, jsonb, timestamptz, double precision, timestamptz) to authenticated';
  end if;
end $$;

-- O gatilho de sempre (20261129200000), agora anotando quando corrige.
create or replace function nucleo.sinc_antes_inserir()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  cabecalhos text;
  relogio text;
  erro_do_relogio double precision;
  hora_do_aparelho timestamptz;
  corrigiu boolean := false;
begin
  new.criado_em_servidor := now();
  new.atualizado_em := now();
  if to_jsonb(new) ? 'criado_em_dispositivo' then
    hora_do_aparelho := new.criado_em_dispositivo;
    -- Cabeçalhos do pedido (o PostgREST põe em request.headers); fora dele a configuração não existe.
    cabecalhos := current_setting('request.headers', true);
    -- Só entra no bloco de exceção quando o cabeçalho veio (app antigo, editor SQL e restauração não pagam por ele).
    -- Qualquer falha ao ler (JSON torto, data que não existe, como 31/02) deixa o erro vazio: entra sem correção.
    if cabecalhos like '%x-relogio-aparelho%' then
      begin
        relogio := cabecalhos::json ->> 'x-relogio-aparelho';
        -- só a hora como o app manda (toISOString); texto como 'yesterday', que o Postgres aceitaria, fica de fora
        if relogio ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' then
          erro_do_relogio := extract(epoch from now() - relogio::timestamptz);
        end if;
      exception when others then
        erro_do_relogio := null;
      end;
    end if;
    -- mais de 2 min (o tempo do pedido na rede) e menos de 5 anos (limite de sanidade)
    if erro_do_relogio is not null and abs(erro_do_relogio) > 120 and abs(erro_do_relogio) < 5 * 365.25 * 86400 then
      new.criado_em_dispositivo := new.criado_em_dispositivo + make_interval(secs => erro_do_relogio);
      corrigiu := true;
    end if;
    -- C3: nunca depois da chegada
    if new.criado_em_dispositivo > now() then
      new.criado_em_dispositivo := now();
    end if;
    -- auditoria (30/11): só quando corrigiu; uma falha aqui nunca recusa o registro
    if corrigiu then
      begin
        perform nucleo.anotar_correcao_relogio(tg_table_name, to_jsonb(new), hora_do_aparelho, erro_do_relogio, new.criado_em_dispositivo);
      exception when others then
        null;
      end;
    end if;
  end if;
  return new;
end;
$$;

-- Leitura para o backup semanal (pipeline/backup_semanal.py), pelo login do admin. Páginas por id; devolve uma lista
-- JSON (a tabela é do esquema nucleo, que o PostgREST não expõe).
create function public.correcoes_relogio_para_backup(p_depois uuid default null, p_limite integer default 1000)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  pagina jsonb;
begin
  if not nucleo.eh_admin() then
    raise exception 'Sistema Obra: só o administrador lê as correções do relógio' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]'::jsonb) into pagina
  from (
    select * from nucleo.correcoes_relogio
    where p_depois is null or id > p_depois
    order by id
    limit least(greatest(coalesce(p_limite, 1000), 1), 5000)
  ) c;
  return pagina;
end;
$$;
revoke all on function public.correcoes_relogio_para_backup(uuid, integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.correcoes_relogio_para_backup(uuid, integer) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.correcoes_relogio_para_backup(uuid, integer) to authenticated';
  end if;
end $$;
