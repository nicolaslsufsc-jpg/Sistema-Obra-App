-- =====================================================================
-- Projetos: duas correções da mesma pessoa entram as duas (revisor de segurança, 30/11/2026, sobre
-- 20261129150000_projetos_cadastros_acertos.sql, que já está no servidor de testes e não se edita).
-- Pedido do Professor para o SERVIDOR DE TESTES. No oficial, só com o Nicolas.
--
-- O gatilho de 29/11 recusava a segunda correção de uma mesma linha de pessoa ("a pessoa não vira duas").
-- Sem internet isso não serve: dois gestores corrigem a mesma pessoa cada um no seu PC e, no envio, a
-- segunda ficava RECUSADA PARA SEMPRE (e dois envios no mesmo instante passavam os dois). Regra do app:
-- nada some e sem internet funciona.
-- Agora as duas entram (a cadeia bifurca) e o app escolhe a que vale: a ponta mais nova
-- (criado_em_dispositivo, depois id), como já é com as correções de empresa e de entrega. A outra fica no
-- histórico da pessoa. Continuam recusadas: linha substituída que não existe na obra e cadeia em círculo.
-- =====================================================================

begin;

create or replace function public.pessoas_conferir_cadeia()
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
    -- duas correções da mesma linha podem entrar (gestores sem internet): o app fica com a mais nova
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

commit;
