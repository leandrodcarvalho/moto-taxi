-- =============================================================================
-- 0014 · Avisos de cancelamento
--   - quando o MOTORISTA cancela uma corrida aceita, a corrida termina (cancelada) e fica
--     registrada como recusa dele. O cliente vê o aviso: corrida cancelada, sem custo,
--     pode fazer uma nova solicitação.
--   - quando o CLIENTE cancela, o motorista vê o aviso com o motivo e só volta para a
--     tela de espera depois de fechar o aviso.
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR
-- (depois do 0012 e do 0013). Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Quem cancelou agora pode ser também o motorista; e cada lado marca que já viu o aviso.
alter table corridas drop constraint if exists corridas_cancelada_por_check;
alter table corridas add constraint corridas_cancelada_por_check
  check (cancelada_por in ('cliente', 'central', 'motorista'));
alter table corridas add column if not exists aviso_motorista_visto boolean not null default false;
alter table corridas add column if not exists aviso_cliente_visto boolean not null default false;

-- 2) Motorista cancela a corrida que aceitou: registra a recusa e encerra a corrida.
create or replace function motorista_cancelar_corrida(p_corrida uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
begin
  select * into c from corridas
  where id = p_corrida and motorista_id = auth.uid() and status = 'atribuida'
  for update;
  if not found then raise exception 'Esta corrida não pode mais ser cancelada'; end if;

  perform registrar_recusa(c, auth.uid(), p_motivo, 'recusa');
  update corridas set status = 'cancelada', cancelada_por = 'motorista', cancelada_em = now(),
                      motivo_cancelamento = nullif(trim(coalesce(p_motivo, '')), ''),
                      ofertada_para = null, oferta_expira_em = null,
                      aviso_motorista_visto = true
  where id = c.id;
end;
$$;

revoke execute on function motorista_cancelar_corrida(uuid, text) from public, anon;
grant execute on function motorista_cancelar_corrida(uuid, text) to authenticated;

-- 3) Fechar o aviso de cancelamento (cliente ou motorista da corrida).
create or replace function fechar_aviso_cancelamento(p_corrida uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update corridas set
    aviso_motorista_visto = aviso_motorista_visto or motorista_id = auth.uid(),
    aviso_cliente_visto   = aviso_cliente_visto   or cliente_id   = auth.uid()
  where id = p_corrida and status = 'cancelada'
    and (motorista_id = auth.uid() or cliente_id = auth.uid());
end;
$$;

revoke execute on function fechar_aviso_cancelamento(uuid) from public, anon;
grant execute on function fechar_aviso_cancelamento(uuid) to authenticated;

-- 4) Corridas que já foram canceladas antes deste arquivo não geram aviso.
update corridas set aviso_motorista_visto = true, aviso_cliente_visto = true
 where status = 'cancelada' and cancelada_em is distinct from null
   and cancelada_em < now() - interval '1 hour';
update corridas set aviso_motorista_visto = true, aviso_cliente_visto = true
 where status = 'cancelada' and cancelada_em is null;

-- 5) Conferência: devem aparecer as duas funções.
select proname from pg_proc where proname in ('motorista_cancelar_corrida', 'fechar_aviso_cancelamento');
