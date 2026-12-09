-- =============================================================================
-- 0010 · Cadastro do motorista em etapas e registro de erros do app
--   - a ficha do motorista é salva aos poucos (situação "rascunho") enquanto a pessoa
--     preenche as etapas: dados básicos → endereço, CNH, moto e pagamento → anexos → contrato
--   - só depois de aceitar o contrato a ficha vai para a central ("pendente")
--   - nova tabela registros_erro: erros e lentidões que acontecem no celular das pessoas,
--     para a central ver na tela "Erros do app"
-- Rode este arquivo inteiro no SQL Editor do Supabase ANTES de aprovar o PR.
-- Pode rodar mais de uma vez sem problema.
-- =============================================================================

-- 1) Nova situação "rascunho": cadastro começado e ainda não enviado para a central.
alter table motoristas drop constraint if exists motoristas_situacao_valida;
alter table motoristas add constraint motoristas_situacao_valida
  check (situacao in ('rascunho', 'pendente', 'aprovado', 'recusado'));

-- 2) Na primeira etapa ainda não temos os dados da moto.
alter table motoristas
  alter column marca  drop not null,
  alter column modelo drop not null,
  alter column cor    drop not null,
  alter column placa  drop not null;

-- 3) Em que etapa o cadastro parou: 'dados' (endereço, CNH, moto, pagamento), 'anexos' ou 'contrato'.
alter table motoristas add column if not exists etapa_cadastro text;
alter table motoristas add column if not exists atualizado_em timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'motoristas_etapa_cadastro_valida') then
    alter table motoristas add constraint motoristas_etapa_cadastro_valida
      check (etapa_cadastro is null or etapa_cadastro in ('dados', 'anexos', 'contrato'));
  end if;
end;
$$;

-- 4) Registro de erros do app (só a central lê; quem grava é o servidor do app).
create table if not exists registros_erro (
  id          bigint generated always as identity primary key,
  empresa_id  uuid references empresas(id) on delete cascade,
  perfil_id   uuid references perfis(id) on delete set null,
  tela        text not null,
  etapa       text,
  mensagem    text not null,
  detalhes    jsonb,
  aparelho    text,
  versao_app  text,
  ip          text,
  criado_em   timestamptz not null default now()
);

create index if not exists registros_erro_empresa_idx on registros_erro (empresa_id, criado_em desc);
create index if not exists registros_erro_ip_idx on registros_erro (ip, criado_em desc);

alter table registros_erro enable row level security;

drop policy if exists registros_erro_leitura on registros_erro;
create policy registros_erro_leitura on registros_erro for select using (
  empresa_id = minha_empresa() and meu_papel() = 'admin'
);
