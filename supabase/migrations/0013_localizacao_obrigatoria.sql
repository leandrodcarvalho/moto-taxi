-- =============================================================================
-- 0013 · Localização obrigatória para o motorista ficar disponível
--   - todos os motoristas passam a ficar INDISPONÍVEIS agora; cada um liga de novo no app,
--     e o app só deixa ligar depois que a localização do celular é enviada.
--   - a distribuição automática só oferece chamada a quem tem localização recente
--     (últimos 10 minutos), do mais perto da saída para o mais longe.
--   - continua valendo: quem está em atendimento (corrida aceita ou em andamento) ou já
--     tem outra chamada na tela NÃO recebe nova chamada.
--   - a cada minuto, quem está disponível mas parou de enviar a localização há mais de
--     10 minutos volta a ficar indisponível.
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema (o passo 1 sempre desliga todos de novo).
-- =============================================================================

-- 1) Todos indisponíveis.
update motoristas set disponivel = false where disponivel;

-- 2) Só fica disponível quem enviou a localização nos últimos 2 minutos.
create or replace function definir_disponibilidade(p_disponivel boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from motoristas where perfil_id = auth.uid()) then
    raise exception 'Apenas motoristas';
  end if;
  if p_disponivel and not exists (
       select 1 from motoristas where perfil_id = auth.uid() and situacao = 'aprovado') then
    raise exception 'Seu cadastro ainda não foi aprovado pela central';
  end if;
  if p_disponivel and not exists (
       select 1 from posicoes_motorista
        where motorista_id = auth.uid() and atualizado_em > now() - interval '2 minutes') then
    raise exception 'Ative a localização do celular para ficar disponível.';
  end if;
  update motoristas set disponivel = p_disponivel where perfil_id = auth.uid();
  if p_disponivel then perform processar_ofertas(); end if;
end;
$$;

-- 3) Distribuição: exige localização recente; mais perto da saída primeiro.
create or replace function oferecer_proxima(p_corrida uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
  e empresas%rowtype;
  v_motorista uuid;
  v_expira timestamptz;
begin
  select * into c from corridas where id = p_corrida for update;
  if not found or c.status <> 'solicitada' then return null; end if;
  select * into e from empresas where id = c.empresa_id;
  if not e.distribuicao_automatica then return null; end if;

  select m.perfil_id into v_motorista
  from motoristas m
  join posicoes_motorista p
    on p.motorista_id = m.perfil_id and p.atualizado_em > now() - interval '10 minutes'
  where m.empresa_id = c.empresa_id and m.ativo and m.disponivel
    and (c.forma_pagamento is null or c.forma_pagamento = any (m.formas_pagamento))
    and impedimento_motorista(m.perfil_id) is null
    and not exists (select 1 from ofertas o where o.corrida_id = c.id and o.motorista_id = m.perfil_id)
    and not exists (select 1 from recusas r where r.corrida_id = c.id and r.motorista_id = m.perfil_id)
    -- quem está em atendimento não recebe outra chamada
    and not exists (select 1 from corridas x where x.motorista_id = m.perfil_id
                    and x.status in ('atribuida', 'em_andamento'))
    -- quem já está com outra chamada na tela também não
    and not exists (select 1 from corridas x where x.ofertada_para = m.perfil_id
                    and x.id <> c.id and x.oferta_expira_em > now())
  order by
    case when c.origem_lat is not null
         then distancia_km(p.lat, p.lng, c.origem_lat, c.origem_lng) end nulls last,
    m.ultima_corrida_em nulls first
  limit 1;

  if v_motorista is null then
    update corridas set ofertada_para = null, oferta_expira_em = null where id = c.id;
    return null;
  end if;

  v_expira := now() + make_interval(secs => e.oferta_segundos);
  insert into ofertas (empresa_id, corrida_id, motorista_id, expira_em)
  values (c.empresa_id, c.id, v_motorista, v_expira);
  update corridas set ofertada_para = v_motorista, oferta_expira_em = v_expira where id = c.id;
  return v_motorista;
end;
$$;

revoke execute on function oferecer_proxima from public, anon, authenticated;

-- 4) A cada minuto: quem parou de enviar a localização há mais de 10 minutos fica indisponível.
select cron.schedule('desligar-sem-localizacao', '* * * * *', $$
  update public.motoristas m set disponivel = false
   where m.disponivel and not exists (
     select 1 from public.posicoes_motorista p
      where p.motorista_id = m.perfil_id and p.atualizado_em > now() - interval '10 minutes')
$$);

-- 5) Conferência: deve mostrar 0 disponíveis e a linha do agendador com active = true.
select count(*) filter (where disponivel) as disponiveis from motoristas;
select jobname, schedule, active from cron.job where jobname = 'desligar-sem-localizacao';
