-- =============================================================================
-- 0005 · Autocadastro de motorista com aprovação da central
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Situação do cadastro do motorista.
--    'aprovado'  → pode trabalhar (todos os motoristas que já existem ficam assim)
--    'pendente'  → se cadastrou pelo app e espera a central
--    'recusado'  → a central recusou
alter table motoristas
  add column if not exists situacao       text not null default 'aprovado',
  add column if not exists motivo_recusa  text,
  add column if not exists cadastrado_em  timestamptz not null default now(),
  add column if not exists analisado_em   timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'motoristas_situacao_valida') then
    alter table motoristas add constraint motoristas_situacao_valida
      check (situacao in ('pendente', 'aprovado', 'recusado'));
  end if;
end;
$$;

create index if not exists motoristas_situacao_idx on motoristas (empresa_id, situacao);

-- 2) Trava no banco: enquanto não for aprovado, o motorista fica inativo e indisponível,
--    não importa quem tente mudar (nem o próprio motorista, nem a tela da central).
create or replace function travar_motorista_nao_aprovado() returns trigger
language plpgsql as $$
begin
  if new.situacao <> 'aprovado' then
    new.ativo := false;
    new.disponivel := false;
  end if;
  return new;
end;
$$;

drop trigger if exists motorista_nao_aprovado on motoristas;
create trigger motorista_nao_aprovado
  before insert or update on motoristas
  for each row execute function travar_motorista_nao_aprovado();

-- 3) Quem pode receber corrida: agora também precisa estar aprovado.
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

revoke execute on function impedimento_motorista from public, anon, authenticated;

-- 4) Disponibilidade: só motorista aprovado consegue ficar "disponível".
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
  update motoristas set disponivel = p_disponivel where perfil_id = auth.uid();
  if p_disponivel then perform processar_ofertas(); end if;
end;
$$;

-- 5) Posição: quem ainda não foi aprovado não compartilha localização.
create or replace function atualizar_posicao(p_lat double precision, p_lng double precision, p_precisao real default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_empresa uuid;
begin
  select empresa_id into v_empresa from motoristas where perfil_id = auth.uid() and situacao = 'aprovado';
  if not found then raise exception 'Apenas motoristas'; end if;
  insert into posicoes_motorista (motorista_id, empresa_id, lat, lng, precisao_m, atualizado_em)
  values (auth.uid(), v_empresa, p_lat, p_lng, p_precisao, now())
  on conflict (motorista_id) do update
    set lat = excluded.lat, lng = excluded.lng, precisao_m = excluded.precisao_m, atualizado_em = now();
end;
$$;

-- (A atribuição manual pela central já usa impedimento_motorista, então também passa
--  a recusar motorista não aprovado sem precisar mudar nada.)

-- 6) Relatório da central: só motoristas aprovados.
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
  where m.empresa_id = minha_empresa() and m.situacao = 'aprovado'
  order by 4 desc, 2;
end;
$$;

-- 7) Regras de acesso (RLS): continuam sem nenhuma permissão de gravação direta na tabela
--    motoristas para usuários do app. O autocadastro, a aprovação e a recusa passam pelo
--    servidor do app, que confere quem está pedindo. Aqui só garantimos que o cliente
--    só enxerga o motorista da própria corrida e que ninguém vê fichas pendentes de outros.
drop policy if exists motoristas_leitura on motoristas;
create policy motoristas_leitura on motoristas for select using (
  empresa_id = minha_empresa() and (
    meu_papel() = 'admin' or perfil_id = auth.uid()
    or (situacao = 'aprovado' and exists (
          select 1 from corridas c
          where c.motorista_id = motoristas.perfil_id and c.cliente_id = auth.uid()))
  )
);
