-- =============================================================================
-- 0007 · Limite de SMS, forma de pagamento, mensagens da corrida e telas da central
--   - no máximo 5 códigos por SMS para cada celular, com 1 minuto entre um e outro
--   - forma de pagamento (PIX, dinheiro ou cartão) escolhida pelo cliente na corrida
--   - mensagens entre cliente e motorista enquanto a corrida está em atendimento
--   - funções para salvar as novas seções "Tarifas" e "Configurações" da central
--   - novo nome: Millênio Mobilidade
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Controle de envios de SMS por celular. Só o servidor do app mexe aqui.
create table if not exists envios_sms (
  celular       text primary key,
  tentativas    integer not null default 0,
  ultimo_envio  timestamptz
);
alter table envios_sms enable row level security;
-- (sem políticas: ninguém lê ou altera pelo app, só o servidor com a chave de serviço)

-- Chamada pelo servidor antes de cada SMS. Devolve:
--   null            → pode enviar (e já conta a tentativa)
--   'aguarde:<seg>' → ainda não passou 1 minuto desde o último envio
--   'limite'        → já foram 5 envios para este celular
create or replace function registrar_envio_sms(p_celular text) returns text
language plpgsql security definer set search_path = public as $$
declare
  r envios_sms%rowtype;
  limite constant integer := 5;
  intervalo constant interval := interval '60 seconds';
begin
  insert into envios_sms (celular) values (p_celular) on conflict (celular) do nothing;
  select * into r from envios_sms where celular = p_celular for update;
  if r.tentativas >= limite then return 'limite'; end if;
  if r.ultimo_envio is not null and r.ultimo_envio + intervalo > now() then
    return 'aguarde:' || greatest(1, ceil(extract(epoch from (r.ultimo_envio + intervalo - now()))))::int;
  end if;
  update envios_sms set tentativas = tentativas + 1, ultimo_envio = now() where celular = p_celular;
  return null;
end;
$$;

-- Se o SMS não chegou a sair (falha no serviço de SMS), devolve a tentativa.
create or replace function estornar_envio_sms(p_celular text) returns void
language sql security definer set search_path = public as $$
  update envios_sms set tentativas = greatest(0, tentativas - 1), ultimo_envio = null
  where celular = p_celular
$$;

revoke execute on function registrar_envio_sms(text), estornar_envio_sms(text) from public, anon, authenticated;
grant execute on function registrar_envio_sms(text), estornar_envio_sms(text) to service_role;

-- A central pode liberar novos SMS para um celular (quando a pessoa liga no suporte).
create or replace function liberar_sms(p_celular text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  achou boolean;
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  delete from envios_sms where celular = p_celular;
  get diagnostics achou = row_count;
  return achou;
end;
$$;

-- 2) Forma de pagamento da corrida.
alter table corridas add column if not exists forma_pagamento text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'corridas_forma_pagamento_valida') then
    alter table corridas add constraint corridas_forma_pagamento_valida
      check (forma_pagamento is null or forma_pagamento in ('pix', 'dinheiro', 'cartao'));
  end if;
end;
$$;

-- 3) Mensagens entre cliente e motorista.
create table if not exists mensagens_corrida (
  id          uuid primary key default gen_random_uuid(),
  corrida_id  uuid not null references corridas(id) on delete cascade,
  empresa_id  uuid not null references empresas(id),
  autor_id    uuid not null references perfis(id) on delete cascade,
  texto       text not null check (char_length(texto) between 1 and 500),
  criada_em   timestamptz not null default now()
);
create index if not exists mensagens_corrida_idx on mensagens_corrida (corrida_id, criada_em);

alter table mensagens_corrida enable row level security;
drop policy if exists mensagens_leitura on mensagens_corrida;
create policy mensagens_leitura on mensagens_corrida for select using (
  exists (
    select 1 from corridas c
    where c.id = corrida_id and c.empresa_id = minha_empresa()
      and (c.cliente_id = auth.uid() or c.motorista_id = auth.uid() or meu_papel() = 'admin')
  )
);

-- Só o cliente e o motorista da corrida escrevem, e só enquanto ela está em atendimento.
create or replace function enviar_mensagem(p_corrida uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
  t text := trim(coalesce(p_texto, ''));
begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  if t = '' then raise exception 'Escreva uma mensagem'; end if;
  if char_length(t) > 500 then raise exception 'Mensagem muito longa (máximo 500 letras)'; end if;
  select * into c from corridas where id = p_corrida;
  if not found or auth.uid() not in (c.cliente_id, coalesce(c.motorista_id, '00000000-0000-0000-0000-000000000000'::uuid)) then
    raise exception 'Corrida não encontrada';
  end if;
  if c.status not in ('atribuida', 'em_andamento') then
    raise exception 'As mensagens só funcionam enquanto a corrida está em atendimento';
  end if;
  insert into mensagens_corrida (corrida_id, empresa_id, autor_id, texto)
  values (c.id, c.empresa_id, auth.uid(), t);
end;
$$;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and tablename = 'mensagens_corrida') then
    alter publication supabase_realtime add table mensagens_corrida;
  end if;
end;
$$;

-- 4) Funções das novas seções da central.
--    Tarifas: valor por km (e bandeirada/mínimo), tarifa dinâmica e saldo pré-pago.
create or replace function atualizar_tarifas(
  p_tarifa_km numeric, p_tarifa_base numeric, p_tarifa_minima numeric
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_tarifa_km is null or p_tarifa_km <= 0 then raise exception 'O valor por km deve ser maior que zero'; end if;
  if p_tarifa_base is null or p_tarifa_base < 0 then raise exception 'A bandeirada não pode ser negativa'; end if;
  if p_tarifa_minima is null or p_tarifa_minima < 0 then raise exception 'A corrida mínima não pode ser negativa'; end if;
  update empresas set
    tarifa_km     = round(p_tarifa_km, 2),
    tarifa_base   = round(p_tarifa_base, 2),
    tarifa_minima = round(p_tarifa_minima, 2)
  where id = minha_empresa();
end;
$$;

create or replace function atualizar_dinamica(p_multiplicador numeric, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_multiplicador is null or p_multiplicador < 1 or p_multiplicador > 5 then
    raise exception 'O multiplicador deve ficar entre 1 e 5';
  end if;
  update empresas set
    dinamica_multiplicador = p_multiplicador,
    dinamica_motivo        = nullif(trim(p_motivo), '')
  where id = minha_empresa();
end;
$$;

create or replace function atualizar_saldo_regras(
  p_controle_saldo boolean, p_desconto_percentual numeric, p_desconto_fixo numeric
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_desconto_percentual < 0 or p_desconto_percentual > 100 then
    raise exception 'O percentual deve ficar entre 0 e 100';
  end if;
  if p_desconto_fixo < 0 then raise exception 'O valor fixo não pode ser negativo'; end if;
  update empresas set
    controle_saldo      = p_controle_saldo,
    desconto_percentual = p_desconto_percentual,
    desconto_fixo       = p_desconto_fixo
  where id = minha_empresa();
end;
$$;

--    Configurações: telefone do suporte e distribuição automática.
create or replace function atualizar_suporte_distribuicao(
  p_telefone_suporte text, p_distribuicao_automatica boolean, p_oferta_segundos integer
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_oferta_segundos < 10 or p_oferta_segundos > 300 then
    raise exception 'O tempo para responder deve ficar entre 10 e 300 segundos';
  end if;
  update empresas set
    telefone_suporte        = nullif(trim(p_telefone_suporte), ''),
    distribuicao_automatica = p_distribuicao_automatica,
    oferta_segundos         = p_oferta_segundos
  where id = minha_empresa();
  if p_distribuicao_automatica then perform processar_ofertas(); end if;
end;
$$;

revoke execute on function liberar_sms(text), enviar_mensagem(uuid, text),
  atualizar_tarifas(numeric, numeric, numeric), atualizar_dinamica(numeric, text),
  atualizar_saldo_regras(boolean, numeric, numeric),
  atualizar_suporte_distribuicao(text, boolean, integer) from public, anon;
grant execute on function liberar_sms(text), enviar_mensagem(uuid, text),
  atualizar_tarifas(numeric, numeric, numeric), atualizar_dinamica(numeric, text),
  atualizar_saldo_regras(boolean, numeric, numeric),
  atualizar_suporte_distribuicao(text, boolean, integer) to authenticated;

-- 5) Novo nome da empresa.
update empresas set nome = 'Millênio Mobilidade' where slug = 'millenio';
