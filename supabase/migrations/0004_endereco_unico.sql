-- =============================================================================
-- 0004 · Endereço do cliente em um campo único (com sugestões do Google)
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Novas colunas: o endereço completo e a posição dele no mapa.
--    As colunas antigas (rua, número, bairro, cidade, UF) continuam lá,
--    nada é apagado.
alter table perfis
  add column if not exists endereco      text,
  add column if not exists endereco_lat  double precision,
  add column if not exists endereco_lng  double precision;

-- 2) Quem já tinha cadastro: junta rua, número, bairro, cidade e UF no campo novo.
--    Ex.: "Rua Pernambuco, 120, Centro, Avaré - SP"
update perfis
set endereco = concat_ws(', ',
      nullif(concat_ws(', ', nullif(trim(rua), ''), nullif(trim(numero), '')), ''),
      nullif(trim(bairro), ''),
      nullif(concat_ws(' - ', nullif(trim(cidade), ''), nullif(trim(uf), '')), '')
    )
where endereco is null
  and coalesce(nullif(trim(rua), ''), nullif(trim(bairro), ''), nullif(trim(cidade), '')) is not null;

-- 3) Cadastro novo: grava o endereço único (e, por compatibilidade, os campos antigos
--    se algum dia vierem preenchidos).
create or replace function criar_perfil_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_empresa uuid;
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  select id into v_empresa from empresas
  where slug = coalesce(v_meta->>'empresa', 'millenio');

  if v_empresa is null then
    raise exception 'Empresa não encontrada';
  end if;

  insert into perfis (id, empresa_id, papel, nome_completo, telefone, email,
                      data_nascimento, rua, numero, bairro, cidade, uf,
                      endereco, endereco_lat, endereco_lng)
  values (
    new.id, v_empresa, 'cliente',
    coalesce(v_meta->>'nome_completo', ''),
    new.phone, new.email,
    nullif(v_meta->>'data_nascimento', '')::date,
    v_meta->>'rua', v_meta->>'numero', v_meta->>'bairro',
    v_meta->>'cidade', left(v_meta->>'uf', 2),
    nullif(trim(v_meta->>'endereco'), ''),
    nullif(v_meta->>'endereco_lat', '')::double precision,
    nullif(v_meta->>'endereco_lng', '')::double precision
  );
  return new;
end;
$$;
