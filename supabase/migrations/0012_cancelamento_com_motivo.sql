-- =============================================================================
-- 0012 · Cancelamento da corrida com motivo
--   - o cliente agora pode cancelar também enquanto espera o motorista chegar, e precisa
--     escrever o motivo; o motivo fica guardado na corrida e aparece para a central.
--   - a central continua podendo cancelar (o motivo é opcional para ela).
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

alter table corridas add column if not exists motivo_cancelamento text;
alter table corridas add column if not exists cancelada_por text
  check (cancelada_por in ('cliente', 'central'));
alter table corridas add column if not exists cancelada_em timestamptz;

-- A versão antiga (só com o id da corrida) sai para não ficarem duas funções com o mesmo nome.
drop function if exists cancelar_corrida(uuid);

create or replace function cancelar_corrida(p_corrida uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_admin boolean := meu_papel() = 'admin';
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if not v_admin and v_motivo is null then
    raise exception 'Escreva o motivo do cancelamento.';
  end if;

  update corridas set status = 'cancelada', ofertada_para = null, oferta_expira_em = null,
                      motivo_cancelamento = v_motivo,
                      cancelada_por = case when v_admin then 'central' else 'cliente' end,
                      cancelada_em = now()
  where id = p_corrida and empresa_id = minha_empresa()
    and status in ('solicitada', 'atribuida')
    and (cliente_id = auth.uid() or v_admin);
  if not found then raise exception 'Corrida não pode ser cancelada'; end if;
  update ofertas set resposta = 'cancelada', respondida_em = now()
   where corrida_id = p_corrida and resposta is null;
end;
$$;

revoke execute on function cancelar_corrida(uuid, text) from public, anon;
grant execute on function cancelar_corrida(uuid, text) to authenticated;

-- Conferência: deve aparecer uma linha com "p_corrida uuid, p_motivo text DEFAULT NULL::text".
select pg_get_function_arguments(oid) from pg_proc where proname = 'cancelar_corrida';
