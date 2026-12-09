-- =============================================================================
-- 0008 · Categorias de motorista (Ponto e App), formas de pagamento aceitas,
--        porcentagem da Millênio, referência do endereço e relatórios
--   - motorista "app" (padrão) ou "ponto": só a central vê e muda
--   - motorista "ponto" não precisa de saldo e não tem desconto no saldo
--   - o desconto no saldo do motorista "app" passa a ser a porcentagem da Millênio
--   - cada motorista informa as formas de pagamento que aceita (dinheiro, PIX, cartão)
--     e só recebe chamadas com uma dessas formas
--   - "tarifa do ponto": porcentagem que a Millênio fica de cada corrida de motorista "app"
--   - campo "Referência" opcional junto do endereço de origem
--   - relatórios com o valor da Millênio e o valor que fica com o motorista
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Categoria e formas de pagamento do motorista.
--    Todos os motoristas atuais ficam "app" e aceitando as três formas de pagamento.
alter table motoristas
  add column if not exists categoria        text   not null default 'app',
  add column if not exists formas_pagamento text[] not null default '{dinheiro,pix,cartao}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'motoristas_categoria_valida') then
    alter table motoristas add constraint motoristas_categoria_valida
      check (categoria in ('app', 'ponto'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'motoristas_formas_pagamento_validas') then
    alter table motoristas add constraint motoristas_formas_pagamento_validas
      check (cardinality(formas_pagamento) > 0
             and formas_pagamento <@ array['dinheiro', 'pix', 'cartao']::text[]);
  end if;
end;
$$;

-- 2) Porcentagem da Millênio ("tarifa do ponto"), cobrada só de motorista "app".
alter table empresas
  add column if not exists percentual_millenio numeric(5,2) not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'empresas_percentual_millenio_valido') then
    alter table empresas add constraint empresas_percentual_millenio_valido
      check (percentual_millenio between 0 and 100);
  end if;
end;
$$;

create or replace function atualizar_percentual_millenio(p_percentual numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_percentual is null or p_percentual < 0 or p_percentual > 100 then
    raise exception 'A porcentagem deve ficar entre 0 e 100';
  end if;
  update empresas set percentual_millenio = round(p_percentual, 2) where id = minha_empresa();
end;
$$;

revoke execute on function atualizar_percentual_millenio(numeric) from public, anon;
grant execute on function atualizar_percentual_millenio(numeric) to authenticated;

-- 3) Corrida: referência do endereço e a parte da Millênio.
--    A parte da Millênio é calculada quando a corrida é oferecida ou passada a um motorista
--    e fica guardada na corrida (mudar a porcentagem depois não muda corridas já aceitas).
alter table corridas
  add column if not exists referencia          text,
  add column if not exists percentual_millenio numeric(5,2),
  add column if not exists valor_millenio      numeric(10,2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'corridas_referencia_tamanho') then
    alter table corridas add constraint corridas_referencia_tamanho
      check (referencia is null or char_length(referencia) <= 200);
  end if;
end;
$$;

create or replace function calcular_parte_millenio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_motorista uuid := coalesce(new.motorista_id, new.ofertada_para);
  v_antes uuid;
  v_pct numeric(5,2);
begin
  if tg_op = 'UPDATE' then
    v_antes := coalesce(old.motorista_id, old.ofertada_para);
    -- Corrida já com motorista e valor guardado: não muda.
    if v_motorista is not distinct from v_antes
       and new.valor_estimado = old.valor_estimado
       and new.valor_millenio is not distinct from old.valor_millenio then
      return new;
    end if;
  end if;

  if v_motorista is null then
    new.percentual_millenio := null;
    new.valor_millenio := null;
    return new;
  end if;

  select case when m.categoria = 'app' then e.percentual_millenio else 0 end
    into v_pct
    from motoristas m join empresas e on e.id = m.empresa_id
   where m.perfil_id = v_motorista;

  new.percentual_millenio := coalesce(v_pct, 0);
  new.valor_millenio := round(new.valor_estimado * coalesce(v_pct, 0) / 100, 2);
  return new;
end;
$$;

drop trigger if exists corridas_parte_millenio on corridas;
create trigger corridas_parte_millenio
  before insert or update on corridas
  for each row execute function calcular_parte_millenio();

-- O cliente não define a parte da Millênio ao criar a corrida.
drop policy if exists corridas_cliente_cria on corridas;
create policy corridas_cliente_cria on corridas for insert with check (
  cliente_id = auth.uid() and empresa_id = minha_empresa()
  and meu_papel() = 'cliente' and status = 'solicitada' and motorista_id is null
  and ofertada_para is null and valor_millenio is null and percentual_millenio is null
);

-- 4) Quem pode receber corrida: motorista "ponto" não precisa de saldo.
create or replace function impedimento_motorista(p_motorista uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  m motoristas%rowtype;
  e empresas%rowtype;
begin
  select * into m from motoristas where perfil_id = p_motorista;
  if not found then return 'Motorista inválido ou inativo'; end if;
  if m.situacao <> 'aprovado' then return 'Cadastro do motorista ainda não foi aprovado pela central.'; end if;
  if not m.ativo then return 'Motorista inválido ou inativo'; end if;
  select * into e from empresas where id = m.empresa_id;
  if e.controle_saldo and m.categoria = 'app' and m.saldo <= 0 then
    return 'Motorista sem saldo. Registre uma recarga antes de direcionar corridas.';
  end if;
  if e.contrato_versao > 0 and not exists (
       select 1 from aceites_contrato
       where motorista_id = p_motorista and versao = e.contrato_versao) then
    return 'Motorista ainda não aceitou o contrato atual.';
  end if;
  return null;
end;
$$;

revoke execute on function impedimento_motorista from public, anon, authenticated;

-- 5) Distribuição automática: só oferece a quem aceita a forma de pagamento da corrida.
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
  left join posicoes_motorista p
    on p.motorista_id = m.perfil_id and p.atualizado_em > now() - interval '10 minutes'
  where m.empresa_id = c.empresa_id and m.ativo and m.disponivel
    and (c.forma_pagamento is null or c.forma_pagamento = any (m.formas_pagamento))
    and impedimento_motorista(m.perfil_id) is null
    and not exists (select 1 from ofertas o where o.corrida_id = c.id and o.motorista_id = m.perfil_id)
    and not exists (select 1 from recusas r where r.corrida_id = c.id and r.motorista_id = m.perfil_id)
    and not exists (select 1 from corridas x where x.motorista_id = m.perfil_id
                    and x.status in ('atribuida', 'em_andamento'))
    and not exists (select 1 from corridas x where x.ofertada_para = m.perfil_id
                    and x.id <> c.id and x.oferta_expira_em > now())
  order by
    case when p.lat is not null and c.origem_lat is not null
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

-- 6) Central direcionando a corrida: o motorista precisa aceitar a forma de pagamento.
create or replace function atribuir_corrida(p_corrida uuid, p_motorista uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_imp text;
  v_forma text;
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if not exists (select 1 from motoristas where perfil_id = p_motorista and empresa_id = minha_empresa()) then
    raise exception 'Motorista inválido';
  end if;
  v_imp := impedimento_motorista(p_motorista);
  if v_imp is not null then raise exception '%', v_imp; end if;

  select forma_pagamento into v_forma from corridas where id = p_corrida and empresa_id = minha_empresa();
  if v_forma is not null and not exists (
       select 1 from motoristas where perfil_id = p_motorista and v_forma = any (formas_pagamento)) then
    raise exception 'Este motorista não aceita a forma de pagamento da corrida.';
  end if;

  update ofertas set resposta = 'cancelada', respondida_em = now()
   where corrida_id = p_corrida and resposta is null;
  update corridas set motorista_id = p_motorista, status = 'atribuida', atribuida_em = now(),
                      ofertada_para = null, oferta_expira_em = null
  where id = p_corrida and empresa_id = minha_empresa()
    and status in ('solicitada', 'atribuida');
  if not found then raise exception 'Corrida não pode ser atribuída'; end if;
end;
$$;

-- 7) Finalizar: o desconto no saldo passa a ser a parte da Millênio (tarifa do ponto),
--    guardada na corrida. Motorista "ponto" tem parte zero, então não tem desconto.
--    (As antigas regras de "% do valor + valor fixo" deixam de ser usadas.)
create or replace function finalizar_corrida(p_corrida uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
  e empresas%rowtype;
  v_desconto numeric(10,2);
begin
  update corridas set status = 'concluida', concluida_em = now()
  where id = p_corrida and motorista_id = auth.uid() and status = 'em_andamento'
  returning * into c;
  if not found then raise exception 'Corrida não pode ser finalizada'; end if;

  update motoristas set ultima_corrida_em = now() where perfil_id = c.motorista_id;

  select * into e from empresas where id = c.empresa_id;
  v_desconto := coalesce(c.valor_millenio, 0);
  if e.controle_saldo and v_desconto > 0 then
    perform lancar_movimentacao(c.motorista_id, 'corrida', -v_desconto,
                                'Corrida ' || c.protocolo || ' · parte da Millênio', c.id);
  end if;
end;
$$;

-- 8) Relatórios com a parte da Millênio e o valor do motorista.
drop function if exists relatorio_periodos(date, date, text);
create function relatorio_periodos(p_inicio date, p_fim date, p_agrupar text)
returns table (periodo date, corridas bigint, concluidas bigint, canceladas bigint,
               valor_concluidas numeric, km_concluidas numeric, valor_millenio numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_agrupar not in ('day', 'week', 'month') then raise exception 'Agrupamento inválido'; end if;
  return query
  select date_trunc(p_agrupar, c.solicitada_em at time zone 'America/Sao_Paulo')::date,
         count(*),
         count(*) filter (where c.status = 'concluida'),
         count(*) filter (where c.status = 'cancelada'),
         coalesce(sum(c.valor_estimado) filter (where c.status = 'concluida'), 0),
         coalesce(sum(c.distancia_km) filter (where c.status = 'concluida'), 0),
         coalesce(sum(c.valor_millenio) filter (where c.status = 'concluida'), 0)
  from corridas c
  where c.empresa_id = minha_empresa()
    and (c.solicitada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
  group by 1 order by 1;
end;
$$;

drop function if exists relatorio_motoristas(date, date);
create function relatorio_motoristas(p_inicio date, p_fim date)
returns table (motorista_id uuid, nome text, categoria text, concluidas bigint, valor_concluidas numeric,
               valor_motorista numeric, valor_millenio numeric,
               km_concluidas numeric, recusas bigint, sem_resposta bigint, nota_media numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  return query
  with feitas as (
    select c.motorista_id as mid,
           count(*) as n,
           coalesce(sum(c.valor_estimado), 0) as valor,
           coalesce(sum(coalesce(c.valor_millenio, 0)), 0) as millenio,
           coalesce(sum(c.distancia_km), 0) as km
    from corridas c
    where c.empresa_id = minha_empresa() and c.status = 'concluida'
      and (c.concluida_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
    group by c.motorista_id
  )
  select m.perfil_id, p.nome_completo, m.categoria,
         coalesce(f.n, 0),
         coalesce(f.valor, 0),
         coalesce(f.valor, 0) - coalesce(f.millenio, 0),
         coalesce(f.millenio, 0),
         coalesce(f.km, 0),
         (select count(*) from recusas r where r.motorista_id = m.perfil_id and r.tipo = 'recusa'
            and (r.recusada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select count(*) from recusas r where r.motorista_id = m.perfil_id and r.tipo = 'sem_resposta'
            and (r.recusada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select round(avg(a.nota)::numeric, 1) from avaliacoes a where a.avaliado_id = m.perfil_id)
  from motoristas m
  join perfis p on p.id = m.perfil_id
  left join feitas f on f.mid = m.perfil_id
  where m.empresa_id = minha_empresa() and m.situacao = 'aprovado'
  order by 6 desc, 2;
end;
$$;

revoke execute on function relatorio_periodos(date, date, text), relatorio_motoristas(date, date) from public, anon;
grant execute on function relatorio_periodos(date, date, text), relatorio_motoristas(date, date) to authenticated;
