-- Moto Táxi: recursos da versão APP
--   * Tarifa dinâmica (ajuste manual e regras por dia/horário)
--   * Mapa: coordenadas de origem/destino e posição do motorista em tempo real
--   * Cadastro completo do motorista e documentos (Storage)
--   * Contrato do motorista com aceite eletrônico
--   * Distribuição automática das chamadas (oferta de motorista em motorista)
--   * Relatórios de corridas

-- ---------------------------------------------------------------------------
-- Configurações da empresa
-- ---------------------------------------------------------------------------
alter table empresas
  -- Tarifa dinâmica manual (ex.: chuva). 1 = desligada.
  add column dinamica_multiplicador  numeric(4,2) not null default 1
    check (dinamica_multiplicador between 1 and 5),
  add column dinamica_motivo         text,
  -- Distribuição automática: a chamada é oferecida a um motorista por vez.
  add column distribuicao_automatica boolean not null default false,
  add column oferta_segundos         integer not null default 30
    check (oferta_segundos between 10 and 300),
  -- Contrato do motorista. Versão 0 = sem contrato cadastrado.
  add column contrato_motorista      text,
  add column contrato_versao         integer not null default 0;

-- ---------------------------------------------------------------------------
-- Tarifa dinâmica por dia da semana e horário (ex.: pico das 17h às 19h)
-- ---------------------------------------------------------------------------
create table regras_tarifa (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id),
  descricao      text not null check (length(trim(descricao)) > 0),
  dias           smallint[] not null default '{0,1,2,3,4,5,6}',  -- 0 = domingo ... 6 = sábado
  hora_inicio    time not null,
  hora_fim       time not null,               -- se menor que o início, atravessa a meia-noite
  multiplicador  numeric(4,2) not null check (multiplicador > 1 and multiplicador <= 5),
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now()
);
create index regras_tarifa_empresa_idx on regras_tarifa (empresa_id);

-- Multiplicador em vigor agora: o maior entre o ajuste manual e as regras que valem neste horário.
create or replace function tarifa_dinamica_atual(p_empresa uuid)
returns table (multiplicador numeric, motivo text)
language sql stable security definer set search_path = public as $$
  with agora as (
    select (now() at time zone 'America/Sao_Paulo') as t
  ), candidatos as (
    select e.dinamica_multiplicador as m, e.dinamica_motivo as motivo
    from empresas e where e.id = p_empresa and e.dinamica_multiplicador > 1
    union all
    select r.multiplicador, r.descricao
    from regras_tarifa r, agora a
    where r.empresa_id = p_empresa and r.ativo
      and extract(dow from a.t)::smallint = any (r.dias)
      and case when r.hora_inicio <= r.hora_fim
               then a.t::time >= r.hora_inicio and a.t::time < r.hora_fim
               else a.t::time >= r.hora_inicio or a.t::time < r.hora_fim end
  )
  select coalesce(max(m), 1),
         coalesce((select motivo from candidatos order by m desc limit 1), null)
  from candidatos
$$;

alter table corridas
  add column tarifa_multiplicador numeric(4,2) not null default 1,
  add column tarifa_motivo        text,
  add column origem_lat           double precision,
  add column origem_lng           double precision,
  add column destino_lat          double precision,
  add column destino_lng          double precision,
  -- Distribuição automática: a quem a chamada está oferecida agora e até quando.
  add column ofertada_para        uuid references perfis(id),
  add column oferta_expira_em     timestamptz;
create index corridas_ofertada_idx on corridas (ofertada_para) where ofertada_para is not null;

-- ---------------------------------------------------------------------------
-- Motorista: cadastro completo, disponibilidade e posição
-- ---------------------------------------------------------------------------
alter table motoristas
  add column cpf                 text,
  add column rg                  text,
  add column cnh_numero          text,
  add column cnh_categoria       text,
  add column cnh_validade        date,
  add column moto_ano            integer,
  add column moto_renavam        text,
  -- Caminhos no bucket privado "documentos"
  add column foto_path           text,
  add column cnh_path            text,
  add column crlv_path           text,
  add column comprovante_path    text,
  -- Disponível para receber chamadas automáticas
  add column disponivel          boolean not null default false,
  add column ultima_corrida_em   timestamptz;

create table posicoes_motorista (
  motorista_id   uuid primary key references motoristas(perfil_id) on delete cascade,
  empresa_id     uuid not null references empresas(id),
  lat            double precision not null,
  lng            double precision not null,
  precisao_m     real,
  atualizado_em  timestamptz not null default now()
);

create or replace function atualizar_posicao(p_lat double precision, p_lng double precision, p_precisao real default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_empresa uuid;
begin
  select empresa_id into v_empresa from motoristas where perfil_id = auth.uid();
  if not found then raise exception 'Apenas motoristas'; end if;
  insert into posicoes_motorista (motorista_id, empresa_id, lat, lng, precisao_m, atualizado_em)
  values (auth.uid(), v_empresa, p_lat, p_lng, p_precisao, now())
  on conflict (motorista_id) do update
    set lat = excluded.lat, lng = excluded.lng, precisao_m = excluded.precisao_m, atualizado_em = now();
end;
$$;

-- Documentos ficam num bucket privado; o acesso é feito pelo servidor com URLs temporárias.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false)
    on conflict (id) do nothing;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Contrato do motorista e aceite eletrônico
-- ---------------------------------------------------------------------------
create table aceites_contrato (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id),
  motorista_id   uuid not null references perfis(id) on delete cascade,
  versao         integer not null,
  texto          text not null,            -- cópia do texto aceito
  aceito_em      timestamptz not null default now(),
  ip             text,
  user_agent     text,
  unique (motorista_id, versao)
);

create or replace function atualizar_contrato(p_texto text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_versao integer;
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  update empresas
     set contrato_motorista = nullif(trim(p_texto), ''),
         contrato_versao = case when nullif(trim(p_texto), '') is null then 0 else contrato_versao + 1 end
   where id = minha_empresa()
  returning contrato_versao into v_versao;
  return v_versao;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quem pode receber corrida: ativo, com saldo (se controlado) e contrato aceito.
-- Devolve o motivo do impedimento, ou null.
-- ---------------------------------------------------------------------------
create or replace function impedimento_motorista(p_motorista uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  m motoristas%rowtype;
  e empresas%rowtype;
begin
  select * into m from motoristas where perfil_id = p_motorista;
  if not found or not m.ativo then return 'Motorista inválido ou inativo'; end if;
  select * into e from empresas where id = m.empresa_id;
  if e.controle_saldo and m.saldo <= 0 then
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

-- ---------------------------------------------------------------------------
-- Recusas: distingue recusa do motorista e chamada sem resposta
-- ---------------------------------------------------------------------------
alter table recusas add column tipo text not null default 'recusa'
  check (tipo in ('recusa', 'sem_resposta'));

-- ---------------------------------------------------------------------------
-- Distribuição automática
-- ---------------------------------------------------------------------------
create table ofertas (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id),
  corrida_id     uuid not null references corridas(id) on delete cascade,
  motorista_id   uuid not null references perfis(id),
  ofertada_em    timestamptz not null default now(),
  expira_em      timestamptz not null,
  resposta       text check (resposta in ('aceita', 'recusada', 'expirada', 'cancelada')),
  respondida_em  timestamptz
);
create index ofertas_corrida_idx on ofertas (corrida_id);

-- Distância aproximada em km (fórmula de haversine).
create or replace function distancia_km(lat1 double precision, lng1 double precision,
                                        lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- Oferece a corrida ao próximo motorista: o mais perto (posição dos últimos 10 min);
-- sem posição, quem está há mais tempo sem corrida. Sem ninguém, fica para a central.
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

create or replace function distribuir_nova_corrida() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform oferecer_proxima(new.id);
  return null;
end;
$$;

create trigger corridas_distribuir
  after insert on corridas
  for each row execute function distribuir_nova_corrida();

-- Copia a recusa (ou a falta de resposta) para o registro de recusas.
create or replace function registrar_recusa(c corridas, p_motorista uuid, p_motivo text, p_tipo text)
returns void
language sql security definer set search_path = public as $$
  insert into recusas (empresa_id, corrida_id, motorista_id, motivo, protocolo, cliente_id,
                       origem_endereco, destino_endereco, distancia_km, valor_estimado,
                       solicitada_em, atribuida_em, tipo)
  values (c.empresa_id, c.id, p_motorista, nullif(trim(p_motivo), ''), c.protocolo, c.cliente_id,
          c.origem_endereco, c.destino_endereco, c.distancia_km, c.valor_estimado,
          c.solicitada_em, c.atribuida_em, p_tipo)
$$;

create or replace function aceitar_oferta(p_corrida uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_imp text;
begin
  v_imp := impedimento_motorista(auth.uid());
  if v_imp is not null then raise exception '%', v_imp; end if;

  update corridas
     set status = 'atribuida', motorista_id = auth.uid(), atribuida_em = now(),
         ofertada_para = null, oferta_expira_em = null
   where id = p_corrida and status = 'solicitada'
     and ofertada_para = auth.uid() and oferta_expira_em > now();
  if not found then raise exception 'A chamada não está mais disponível'; end if;

  update ofertas set resposta = 'aceita', respondida_em = now()
   where corrida_id = p_corrida and motorista_id = auth.uid() and resposta is null;
end;
$$;

create or replace function recusar_oferta(p_corrida uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
begin
  select * into c from corridas
   where id = p_corrida and status = 'solicitada' and ofertada_para = auth.uid()
  for update;
  if not found then raise exception 'A chamada não está mais disponível'; end if;

  update ofertas set resposta = 'recusada', respondida_em = now()
   where corrida_id = p_corrida and motorista_id = auth.uid() and resposta is null;
  perform registrar_recusa(c, auth.uid(), p_motivo, 'recusa');
  perform oferecer_proxima(p_corrida);
end;
$$;

-- Passa adiante as ofertas vencidas e tenta de novo as chamadas que ficaram sem motorista.
-- Pode ser chamada por qualquer tela aberta (é idempotente) ou por um agendamento (pg_cron).
create or replace function processar_ofertas() returns integer
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
  n integer := 0;
begin
  for c in
    select * from corridas
     where status = 'solicitada' and ofertada_para is not null and oferta_expira_em <= now()
     for update skip locked
  loop
    update ofertas set resposta = 'expirada', respondida_em = now()
     where corrida_id = c.id and motorista_id = c.ofertada_para and resposta is null;
    perform registrar_recusa(c, c.ofertada_para, 'Não respondeu a tempo', 'sem_resposta');
    -- Quem não responde sai da fila até ficar disponível de novo.
    update motoristas set disponivel = false where perfil_id = c.ofertada_para;
    perform oferecer_proxima(c.id);
    n := n + 1;
  end loop;

  for c in
    select x.* from corridas x join empresas e on e.id = x.empresa_id
     where x.status = 'solicitada' and x.ofertada_para is null and e.distribuicao_automatica
       and x.solicitada_em > now() - interval '2 hours'
     for update of x skip locked
  loop
    if oferecer_proxima(c.id) is not null then n := n + 1; end if;
  end loop;
  return n;
end;
$$;

create or replace function definir_disponibilidade(p_disponivel boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update motoristas set disponivel = p_disponivel where perfil_id = auth.uid();
  if not found then raise exception 'Apenas motoristas'; end if;
  if p_disponivel then perform processar_ofertas(); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Funções existentes ajustadas
-- ---------------------------------------------------------------------------
create or replace function atribuir_corrida(p_corrida uuid, p_motorista uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_imp text;
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if not exists (select 1 from motoristas where perfil_id = p_motorista and empresa_id = minha_empresa()) then
    raise exception 'Motorista inválido';
  end if;
  v_imp := impedimento_motorista(p_motorista);
  if v_imp is not null then raise exception '%', v_imp; end if;

  update ofertas set resposta = 'cancelada', respondida_em = now()
   where corrida_id = p_corrida and resposta is null;
  update corridas set motorista_id = p_motorista, status = 'atribuida', atribuida_em = now(),
                      ofertada_para = null, oferta_expira_em = null
  where id = p_corrida and empresa_id = minha_empresa()
    and status in ('solicitada', 'atribuida');
  if not found then raise exception 'Corrida não pode ser atribuída'; end if;
end;
$$;

create or replace function cancelar_corrida(p_corrida uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update corridas set status = 'cancelada', ofertada_para = null, oferta_expira_em = null
  where id = p_corrida and empresa_id = minha_empresa()
    and status in ('solicitada', 'atribuida')
    and (cliente_id = auth.uid() or meu_papel() = 'admin');
  if not found then raise exception 'Corrida não pode ser cancelada'; end if;
  update ofertas set resposta = 'cancelada', respondida_em = now()
   where corrida_id = p_corrida and resposta is null;
end;
$$;

create or replace function recusar_corrida(p_corrida uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
begin
  select * into c from corridas
  where id = p_corrida and motorista_id = auth.uid() and status = 'atribuida'
  for update;
  if not found then raise exception 'Corrida não pode ser recusada'; end if;

  perform registrar_recusa(c, auth.uid(), p_motivo, 'recusa');
  update corridas set status = 'solicitada', motorista_id = null, atribuida_em = null
  where id = c.id;
  perform oferecer_proxima(c.id);
end;
$$;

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
  if e.controle_saldo then
    v_desconto := round(c.valor_estimado * e.desconto_percentual / 100 + e.desconto_fixo, 2);
    if v_desconto > 0 then
      perform lancar_movimentacao(c.motorista_id, 'corrida', -v_desconto,
                                  'Corrida ' || c.protocolo, c.id);
    end if;
  end if;
end;
$$;

-- Tarifa dinâmica e distribuição, editáveis pela central.
create or replace function atualizar_operacao(
  p_dinamica_multiplicador numeric, p_dinamica_motivo text,
  p_distribuicao_automatica boolean, p_oferta_segundos integer
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  update empresas set
    dinamica_multiplicador  = p_dinamica_multiplicador,
    dinamica_motivo         = nullif(trim(p_dinamica_motivo), ''),
    distribuicao_automatica = p_distribuicao_automatica,
    oferta_segundos         = p_oferta_segundos
  where id = minha_empresa();
  if p_distribuicao_automatica then perform processar_ofertas(); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Relatórios (somente administrador)
-- ---------------------------------------------------------------------------
create or replace function relatorio_periodos(p_inicio date, p_fim date, p_agrupar text)
returns table (periodo date, corridas bigint, concluidas bigint, canceladas bigint,
               valor_concluidas numeric, km_concluidas numeric)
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
         coalesce(sum(c.distancia_km) filter (where c.status = 'concluida'), 0)
  from corridas c
  where c.empresa_id = minha_empresa()
    and (c.solicitada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
  group by 1 order by 1;
end;
$$;

create or replace function relatorio_motoristas(p_inicio date, p_fim date)
returns table (motorista_id uuid, nome text, concluidas bigint, valor_concluidas numeric,
               km_concluidas numeric, recusas bigint, sem_resposta bigint, nota_media numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  return query
  select m.perfil_id, p.nome_completo,
         (select count(*) from corridas c where c.motorista_id = m.perfil_id and c.status = 'concluida'
            and (c.concluida_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select coalesce(sum(c.valor_estimado), 0) from corridas c where c.motorista_id = m.perfil_id
            and c.status = 'concluida'
            and (c.concluida_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select coalesce(sum(c.distancia_km), 0) from corridas c where c.motorista_id = m.perfil_id
            and c.status = 'concluida'
            and (c.concluida_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select count(*) from recusas r where r.motorista_id = m.perfil_id and r.tipo = 'recusa'
            and (r.recusada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select count(*) from recusas r where r.motorista_id = m.perfil_id and r.tipo = 'sem_resposta'
            and (r.recusada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim),
         (select round(avg(a.nota)::numeric, 1) from avaliacoes a where a.avaliado_id = m.perfil_id)
  from motoristas m join perfis p on p.id = m.perfil_id
  where m.empresa_id = minha_empresa()
  order by 4 desc, 2;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table regras_tarifa      enable row level security;
alter table posicoes_motorista enable row level security;
alter table aceites_contrato   enable row level security;
alter table ofertas            enable row level security;

create policy regras_leitura on regras_tarifa for select using (empresa_id = minha_empresa());
create policy regras_admin_cria on regras_tarifa for insert
  with check (empresa_id = minha_empresa() and meu_papel() = 'admin');
create policy regras_admin_altera on regras_tarifa for update
  using (empresa_id = minha_empresa() and meu_papel() = 'admin')
  with check (empresa_id = minha_empresa());
create policy regras_admin_apaga on regras_tarifa for delete
  using (empresa_id = minha_empresa() and meu_papel() = 'admin');

-- Posição: o próprio motorista, a central e o cliente que está com ele numa corrida ativa.
create policy posicoes_leitura on posicoes_motorista for select using (
  empresa_id = minha_empresa() and (
    meu_papel() = 'admin' or motorista_id = auth.uid()
    or exists (select 1 from corridas c
               where c.motorista_id = posicoes_motorista.motorista_id and c.cliente_id = auth.uid()
                 and c.status in ('atribuida', 'em_andamento'))
  )
);

create policy aceites_leitura on aceites_contrato for select using (
  empresa_id = minha_empresa() and (meu_papel() = 'admin' or motorista_id = auth.uid())
);

create policy ofertas_leitura on ofertas for select using (
  empresa_id = minha_empresa() and (meu_papel() = 'admin' or motorista_id = auth.uid())
);

-- O motorista vê a chamada que está sendo oferecida a ele e os dados do cliente dela.
drop policy corridas_leitura on corridas;
create policy corridas_leitura on corridas for select using (
  empresa_id = minha_empresa() and (
    meu_papel() = 'admin' or cliente_id = auth.uid() or motorista_id = auth.uid()
    or ofertada_para = auth.uid()
  )
);

drop policy perfis_da_corrida on perfis;
create policy perfis_da_corrida on perfis for select using (
  exists (select 1 from corridas c
          where (c.cliente_id = auth.uid() and c.motorista_id = perfis.id)
             or ((c.motorista_id = auth.uid() or c.ofertada_para = auth.uid()) and c.cliente_id = perfis.id))
);

-- O cliente não escolhe multiplicador nem oferta ao criar a corrida.
drop policy corridas_cliente_cria on corridas;
create policy corridas_cliente_cria on corridas for insert with check (
  cliente_id = auth.uid() and empresa_id = minha_empresa()
  and meu_papel() = 'cliente' and status = 'solicitada' and motorista_id is null
  and ofertada_para is null
);

-- Funções internas não ficam expostas
revoke execute on function oferecer_proxima, registrar_recusa, distribuir_nova_corrida,
  impedimento_motorista from public, anon, authenticated;

revoke execute on function tarifa_dinamica_atual, atualizar_posicao, atualizar_contrato,
  aceitar_oferta, recusar_oferta, processar_ofertas, definir_disponibilidade,
  atualizar_operacao, relatorio_periodos, relatorio_motoristas from public, anon;
grant execute on function tarifa_dinamica_atual, atualizar_posicao, atualizar_contrato,
  aceitar_oferta, recusar_oferta, processar_ofertas, definir_disponibilidade,
  atualizar_operacao, relatorio_periodos, relatorio_motoristas to authenticated;

-- ---------------------------------------------------------------------------
-- Tempo real
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table posicoes_motorista;
-- A tela do motorista acompanha a própria disponibilidade (o RLS limita cada um ao seu registro).
alter publication supabase_realtime add table motoristas;
