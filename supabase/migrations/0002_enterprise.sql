-- Moto Táxi: recursos da versão Enterprise e melhorias de suporte
--   * Saldo pré-pago do motorista, bloqueio sem saldo e extrato auditável
--   * Contas a receber e a pagar da central
--   * Registro de recusas de corrida pelo motorista
--   * Número de protocolo por corrida
--   * Telefone e horário do suporte

-- ---------------------------------------------------------------------------
-- Configurações da empresa
-- ---------------------------------------------------------------------------
alter table empresas
  add column telefone_suporte    text,
  add column horario_suporte     text not null default 'das 9h às 17h',
  -- Controle de saldo pré-pago (Enterprise). Desligado, nada é descontado nem bloqueado.
  -- Começa desligado para não bloquear os motoristas atuais (saldo zero) na publicação;
  -- a central liga em Configurações depois de lançar as primeiras recargas.
  add column controle_saldo      boolean not null default false,
  -- Desconto no saldo a cada corrida concluída: % do valor da corrida + valor fixo.
  add column desconto_percentual numeric(5,2) not null default 100
    check (desconto_percentual between 0 and 100),
  add column desconto_fixo       numeric(10,2) not null default 0
    check (desconto_fixo >= 0);

-- ---------------------------------------------------------------------------
-- Protocolo da corrida (ex.: 261130-00042), para o atendimento do suporte
-- ---------------------------------------------------------------------------
create sequence corridas_protocolo_seq;

create or replace function formatar_protocolo(p_data timestamptz) returns text
language plpgsql volatile set search_path = public as $$
declare
  v_seq text := nextval('corridas_protocolo_seq')::text;
begin
  return to_char(p_data at time zone 'America/Sao_Paulo', 'YYMMDD')
         || '-' || lpad(v_seq, greatest(5, length(v_seq)), '0');
end;
$$;

alter table corridas add column protocolo text;

do $$
declare r record;
begin
  for r in select id, solicitada_em from corridas order by solicitada_em loop
    update corridas set protocolo = formatar_protocolo(r.solicitada_em) where id = r.id;
  end loop;
end;
$$;

alter table corridas alter column protocolo set not null;
alter table corridas add constraint corridas_protocolo_unico unique (protocolo);

-- O protocolo é sempre gerado pelo banco (ignora qualquer valor enviado).
create or replace function definir_protocolo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.protocolo := formatar_protocolo(coalesce(new.solicitada_em, now()));
  return new;
end;
$$;

create trigger corridas_protocolo
  before insert on corridas
  for each row execute function definir_protocolo();

-- O protocolo não muda depois de criado.
create or replace function manter_protocolo() returns trigger
language plpgsql set search_path = public as $$
begin
  new.protocolo := old.protocolo;
  return new;
end;
$$;

create trigger corridas_protocolo_fixo
  before update of protocolo on corridas
  for each row execute function manter_protocolo();

-- ---------------------------------------------------------------------------
-- Saldo pré-pago e extrato
-- ---------------------------------------------------------------------------
alter table motoristas add column saldo numeric(10,2) not null default 0;

create type tipo_movimentacao as enum ('recarga', 'corrida', 'ajuste');

-- Extrato auditável: só recebe inserções pelas funções abaixo; nunca é alterado
-- nem apagado. Correções são feitas com um novo lançamento de ajuste.
create table movimentacoes_saldo (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references empresas(id),
  motorista_id     uuid not null references motoristas(perfil_id) on delete cascade,
  tipo             tipo_movimentacao not null,
  valor            numeric(10,2) not null check (valor <> 0),  -- positivo entra, negativo sai
  saldo_anterior   numeric(10,2) not null,
  saldo_apos       numeric(10,2) not null,
  corrida_id       uuid references corridas(id),
  descricao        text not null,
  forma_pagamento  text,
  registrado_por   uuid references perfis(id),
  criado_em        timestamptz not null default now()
);
create index movimentacoes_motorista_idx on movimentacoes_saldo (motorista_id, criado_em desc);
create index movimentacoes_empresa_idx on movimentacoes_saldo (empresa_id, criado_em desc);
create unique index movimentacoes_corrida_unica on movimentacoes_saldo (corrida_id) where tipo = 'corrida';

-- Lança um movimento e atualiza o saldo na mesma transação.
create or replace function lancar_movimentacao(
  p_motorista uuid, p_tipo tipo_movimentacao, p_valor numeric, p_descricao text,
  p_corrida uuid default null, p_forma text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  m motoristas%rowtype;
  v_id uuid;
begin
  select * into m from motoristas where perfil_id = p_motorista for update;
  if not found then raise exception 'Motorista inválido'; end if;

  update motoristas set saldo = saldo + p_valor where perfil_id = p_motorista;

  insert into movimentacoes_saldo (empresa_id, motorista_id, tipo, valor, saldo_anterior, saldo_apos,
                                   corrida_id, descricao, forma_pagamento, registrado_por)
  values (m.empresa_id, p_motorista, p_tipo, p_valor, m.saldo, m.saldo + p_valor,
          p_corrida, p_descricao, p_forma, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function lancar_movimentacao, formatar_protocolo from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Contas a receber e a pagar
-- ---------------------------------------------------------------------------
create type tipo_conta as enum ('receber', 'pagar');

create table contas (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references empresas(id),
  tipo             tipo_conta not null,
  descricao        text not null check (length(trim(descricao)) > 0),
  valor            numeric(10,2) not null check (valor > 0),
  vencimento       date not null default current_date,
  pago_em          timestamptz,
  -- 'recarga' = lançada automaticamente ao registrar a recarga de um motorista
  origem           text not null default 'manual' check (origem in ('manual', 'recarga')),
  movimentacao_id  uuid references movimentacoes_saldo(id),
  criado_por       uuid references perfis(id) default auth.uid(),
  criado_em        timestamptz not null default now()
);
create index contas_empresa_idx on contas (empresa_id, vencimento);

-- ---------------------------------------------------------------------------
-- Recusas de corrida pelo motorista (com os dados da corrida no momento da recusa)
-- ---------------------------------------------------------------------------
create table recusas (
  id                uuid primary key default gen_random_uuid(),
  empresa_id        uuid not null references empresas(id),
  corrida_id        uuid not null references corridas(id) on delete cascade,
  motorista_id      uuid not null references perfis(id),
  recusada_em       timestamptz not null default now(),
  motivo            text,
  protocolo         text not null,
  cliente_id        uuid not null references perfis(id),
  origem_endereco   text not null,
  destino_endereco  text not null,
  distancia_km      numeric(8,2) not null,
  valor_estimado    numeric(10,2) not null,
  solicitada_em     timestamptz not null,
  atribuida_em      timestamptz
);
create index recusas_empresa_idx on recusas (empresa_id, recusada_em desc);
create index recusas_motorista_idx on recusas (motorista_id, recusada_em desc);

-- ---------------------------------------------------------------------------
-- Funções de negócio
-- ---------------------------------------------------------------------------

-- Atribuir: agora bloqueia motorista sem saldo quando o controle de saldo está ligado.
create or replace function atribuir_corrida(p_corrida uuid, p_motorista uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m motoristas%rowtype;
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  select * into m from motoristas
  where perfil_id = p_motorista and empresa_id = minha_empresa() and ativo;
  if not found then raise exception 'Motorista inválido'; end if;
  if m.saldo <= 0 and (select controle_saldo from empresas where id = m.empresa_id) then
    raise exception 'Motorista sem saldo. Registre uma recarga antes de direcionar corridas.';
  end if;

  update corridas set motorista_id = p_motorista, status = 'atribuida', atribuida_em = now()
  where id = p_corrida and empresa_id = minha_empresa()
    and status in ('solicitada', 'atribuida');
  if not found then raise exception 'Corrida não pode ser atribuída'; end if;
end;
$$;

-- Finalizar: desconta a corrida do saldo do motorista.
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

-- Recusar: o motorista devolve a corrida atribuída; ela volta para "Aguardando"
-- e a recusa fica registrada com data, hora e os dados da corrida.
create or replace function recusar_corrida(p_corrida uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  c corridas%rowtype;
begin
  select * into c from corridas
  where id = p_corrida and motorista_id = auth.uid() and status = 'atribuida'
  for update;
  if not found then raise exception 'Corrida não pode ser recusada'; end if;

  insert into recusas (empresa_id, corrida_id, motorista_id, motivo, protocolo, cliente_id,
                       origem_endereco, destino_endereco, distancia_km, valor_estimado,
                       solicitada_em, atribuida_em)
  values (c.empresa_id, c.id, c.motorista_id, nullif(trim(p_motivo), ''), c.protocolo, c.cliente_id,
          c.origem_endereco, c.destino_endereco, c.distancia_km, c.valor_estimado,
          c.solicitada_em, c.atribuida_em);

  update corridas set status = 'solicitada', motorista_id = null, atribuida_em = null
  where id = c.id;
end;
$$;

-- Recarga de saldo registrada pela central; entra também em "contas a receber" como recebida.
create or replace function registrar_recarga(
  p_motorista uuid, p_valor numeric, p_forma text default null, p_descricao text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_mov uuid;
  v_nome text;
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Informe um valor maior que zero'; end if;
  select p.nome_completo into v_nome from motoristas m join perfis p on p.id = m.perfil_id
  where m.perfil_id = p_motorista and m.empresa_id = minha_empresa();
  if not found then raise exception 'Motorista inválido'; end if;

  v_mov := lancar_movimentacao(p_motorista, 'recarga', round(p_valor, 2),
                               coalesce(nullif(trim(p_descricao), ''), 'Recarga de saldo'),
                               null, nullif(trim(p_forma), ''));

  insert into contas (empresa_id, tipo, descricao, valor, vencimento, pago_em, origem, movimentacao_id)
  values (minha_empresa(), 'receber', 'Recarga de saldo · ' || v_nome, round(p_valor, 2),
          current_date, now(), 'recarga', v_mov);
end;
$$;

-- Ajuste manual (correção, estorno, bonificação). Exige motivo, para auditoria.
create or replace function ajustar_saldo(p_motorista uuid, p_valor numeric, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  if p_valor is null or p_valor = 0 then raise exception 'Informe um valor diferente de zero'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Informe o motivo do ajuste'; end if;
  if not exists (select 1 from motoristas where perfil_id = p_motorista and empresa_id = minha_empresa()) then
    raise exception 'Motorista inválido';
  end if;
  perform lancar_movimentacao(p_motorista, 'ajuste', round(p_valor, 2), trim(p_motivo));
end;
$$;

-- Configurações editáveis pela central.
create or replace function atualizar_configuracoes(
  p_telefone_suporte text, p_controle_saldo boolean,
  p_desconto_percentual numeric, p_desconto_fixo numeric
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'admin' then raise exception 'Apenas o administrador'; end if;
  update empresas set
    telefone_suporte    = nullif(trim(p_telefone_suporte), ''),
    controle_saldo      = p_controle_saldo,
    desconto_percentual = p_desconto_percentual,
    desconto_fixo       = p_desconto_fixo
  where id = minha_empresa();
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table movimentacoes_saldo enable row level security;
alter table contas              enable row level security;
alter table recusas             enable row level security;

create policy movimentacoes_leitura on movimentacoes_saldo for select using (
  empresa_id = minha_empresa() and (meu_papel() = 'admin' or motorista_id = auth.uid())
);

create policy contas_admin_leitura on contas for select
  using (empresa_id = minha_empresa() and meu_papel() = 'admin');
create policy contas_admin_cria on contas for insert
  with check (empresa_id = minha_empresa() and meu_papel() = 'admin'
              and origem = 'manual' and movimentacao_id is null);
create policy contas_admin_altera on contas for update
  using (empresa_id = minha_empresa() and meu_papel() = 'admin' and origem = 'manual')
  with check (empresa_id = minha_empresa() and origem = 'manual' and movimentacao_id is null);
create policy contas_admin_apaga on contas for delete
  using (empresa_id = minha_empresa() and meu_papel() = 'admin' and origem = 'manual' and pago_em is null);

create policy recusas_leitura on recusas for select using (
  empresa_id = minha_empresa() and (meu_papel() = 'admin' or motorista_id = auth.uid())
);

-- Funções só para usuários logados
revoke execute on function recusar_corrida, registrar_recarga, ajustar_saldo,
  atualizar_configuracoes from public, anon;
grant execute on function recusar_corrida, registrar_recarga, ajustar_saldo,
  atualizar_configuracoes to authenticated;
