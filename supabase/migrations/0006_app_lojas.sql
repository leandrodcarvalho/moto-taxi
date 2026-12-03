-- =============================================================================
-- 0006 · App nas lojas (Google Play e App Store)
--   - celulares que recebem notificação de chamada nova (motorista)
--   - aviso automático ao app quando uma chamada é oferecida
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Celulares com o app instalado (um registro por aparelho).
--    O token é o "endereço" do aparelho no serviço de notificação do Google ou da Apple.
create table if not exists dispositivos (
  token          text primary key,
  perfil_id      uuid not null references perfis(id) on delete cascade,
  plataforma     text not null check (plataforma in ('android', 'ios')),
  atualizado_em  timestamptz not null default now()
);
create index if not exists dispositivos_perfil_idx on dispositivos (perfil_id);

alter table dispositivos enable row level security;
drop policy if exists dispositivos_proprio on dispositivos;
create policy dispositivos_proprio on dispositivos for select using (perfil_id = auth.uid());

-- O app chama esta função ao abrir; o aparelho passa a ser de quem está logado.
create or replace function registrar_dispositivo(p_token text, p_plataforma text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  if p_plataforma not in ('android', 'ios') then raise exception 'Plataforma inválida'; end if;
  insert into dispositivos (token, perfil_id, plataforma, atualizado_em)
  values (p_token, auth.uid(), p_plataforma, now())
  on conflict (token) do update
    set perfil_id = excluded.perfil_id, plataforma = excluded.plataforma, atualizado_em = now();
end;
$$;

-- Ao sair da conta, o aparelho deixa de receber avisos.
create or replace function remover_dispositivo(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from dispositivos where token = p_token and perfil_id = auth.uid()
$$;

-- 2) Marca de "notificação já enviada" em cada oferta (evita aviso repetido).
alter table ofertas add column if not exists push_enviado_em timestamptz;

-- 3) Quando uma chamada é oferecida a um motorista, o banco avisa o site,
--    que manda a notificação para o celular dele. Usa a extensão pg_net do Supabase.
create extension if not exists pg_net;

create or replace function avisar_oferta_app() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Só avisa se o motorista tem o app instalado.
  if exists (select 1 from dispositivos where perfil_id = new.motorista_id) then
    perform net.http_post(
      url := 'https://millenio.app.br/api/push/oferta',
      body := jsonb_build_object('oferta_id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
  return null;
exception when others then
  -- Um problema no aviso nunca pode impedir a chamada de ser oferecida.
  return null;
end;
$$;

drop trigger if exists ofertas_avisar_app on ofertas;
create trigger ofertas_avisar_app
  after insert on ofertas
  for each row execute function avisar_oferta_app();
