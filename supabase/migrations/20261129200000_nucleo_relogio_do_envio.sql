-- Núcleo: relógio do aparelho atrasado ou adiantado, corrigido pela hora do envio (S4, 29/11/2026).
-- MEXE NO NÚCLEO: o Professor aplica no servidor de testes; no oficial, só com a aprovação do Nicolas.
-- Levantamento: docs/modulos/0_nucleo_sincronizacao.md, seção 5. Regra: docs/02_CONTRATO_NUCLEO.md, "Horas".
--
-- Quem vale quando dois aparelhos marcam o mesmo item é o registro com a hora do aparelho mais nova
-- (criado_em_dispositivo). O C3 (20261118120000) trata só o relógio ADIANTADO: hora no futuro vira a hora de
-- chegada. Com o relógio ATRASADO a hora fica como veio (parece marcação feita sem internet), e uma correção
-- feita depois, num aparelho 1 h atrasado, perdia para a marcação de antes.
--
-- Regra nova: em cada envio o app manda o cabeçalho x-relogio-aparelho com a hora do aparelho naquele instante.
-- A diferença (hora do servidor menos hora do aparelho) é o erro do relógio. Passando de 2 min, o servidor soma
-- essa diferença a criado_em_dispositivo. Assim:
-- - relógio atrasado ou adiantado: a hora volta para a hora real da marcação, mesmo marcação feita sem internet
--   (desde que o relógio não tenha sido acertado entre marcar e enviar; aí fica como antes);
-- - relógio certo, ou erro de até 2 min (o tempo do pedido na rede): nada muda;
-- - sem o cabeçalho (app antigo, editor SQL, estação no PC): nada muda;
-- - erro do relógio acima de 5 anos: não corrige (vale a regra de antes). Relógio desacertado no uso (fuso,
--   hora de verão, bateria que voltou alguns dias ou meses, ano digitado errado) fica bem abaixo disso; um erro
--   de décadas é relógio zerado (1970) ou cabeçalho estranho, e somar décadas a uma hora que já é suspeita não
--   dá uma hora confiável;
-- - cabeçalho torto (data que não existe, texto, vazio, cabeçalhos ausentes): ignorado, o registro entra sem
--   correção. A leitura fica num bloco à parte, para um cabeçalho ruim nunca recusar o registro (a fila pararia);
-- - o C3 continua valendo por último: hora no futuro vira a hora de chegada. Um cabeçalho falso, então, não faz
--   ninguém "ganhar" de quem marcou depois;
-- - a restauração do backup (restaurar.sql desliga os gatilhos de usuário) carrega as horas como estão.
-- A hora que o aparelho mandou não fica guardada quando há correção (proposta de auditoria em
-- docs/modulos/0_nucleo_sincronizacao.md, seção 5); o aparelho mostra a hora dele até a próxima baixa.
-- Vale para todas as tabelas sincronizadas (o gatilho sinc_inserir de nucleo.preparar_tabela). A tabela obras
-- usa o mesmo gatilho e não tem criado_em_dispositivo.

create or replace function nucleo.sinc_antes_inserir()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  cabecalhos text;
  relogio text;
  erro_do_relogio double precision;
begin
  new.criado_em_servidor := now();
  new.atualizado_em := now();
  if to_jsonb(new) ? 'criado_em_dispositivo' then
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
    end if;
    -- C3: nunca depois da chegada
    if new.criado_em_dispositivo > now() then
      new.criado_em_dispositivo := now();
    end if;
  end if;
  return new;
end;
$$;
