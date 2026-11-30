# Moto Táxi Millênio

Sistema web para pedir e gerenciar corridas de moto-táxi em Avaré/SP.
Primeiro cliente: **Moto Táxi Millênio**. A base já é multi-empresa para atender outros moto-táxis no futuro.

## Stack

- **Next.js 15 + TypeScript + Tailwind CSS** (front e back no mesmo projeto)
- **Supabase**: PostgreSQL, autenticação (senha + código por WhatsApp ou e-mail) e tempo real
- **Google Maps Routes API**: distância real para calcular o valor previsto
- Hospedagem: **Cloudflare Workers** (app, via [OpenNext](https://opennext.js.org/cloudflare)) + **Supabase** (banco)

## Perfis

| Perfil | Tela | O que faz |
|---|---|---|
| Cliente | `/solicitar` | Cadastra-se, pede corrida, acompanha em tempo real, avalia o motorista |
| Administrador | `/admin` | Corridas (busca por protocolo), saldo dos motoristas, contas a receber e a pagar, recusas e configurações |
| Motorista | `/motorista` | Recebe corridas, recusa ou atende, vê saldo e extrato, avalia o cliente |

Status da corrida: `solicitada` → `atribuida` → `em_andamento` → `concluida` (ou `cancelada`).
Se o motorista recusa uma corrida `atribuida`, ela volta para `solicitada` e a recusa fica registrada.

## Recursos da versão Enterprise

- **Protocolo por corrida** (ex.: `261130-00042`), gerado pelo banco e mostrado ao cliente, ao motorista e à central.
- **Aviso de suporte por telefone das 9h às 17h** na tela inicial e nas telas do cliente e do motorista.
  O número é cadastrado em **Administração > Configurações**.
- **Recusas**: o motorista recusa a corrida (motivo opcional); a tabela `recusas` guarda data e hora e os dados da corrida.
- **Saldo pré-pago**: a central registra recargas; a cada corrida concluída o desconto (percentual do valor + valor fixo,
  configurável) sai do saldo. Sem saldo, o motorista não pode receber corridas.
  O controle começa **desligado** e é ligado em Configurações.
- **Extrato auditável** (`movimentacoes_saldo`): recargas, descontos e ajustes com data, hora e saldo antes/depois.
  Não há edição nem exclusão; correções são novos ajustes.
- **Contas a receber e a pagar** (`contas`): lançamentos manuais e recargas recebidas, com totais em aberto e resultado do mês.

## Estrutura

```
supabase/
  migrations/0001_inicial.sql   tabelas, regras de acesso (RLS), funções e tempo real
  migrations/0002_enterprise.sql  protocolo, recusas, saldo, extrato, contas e suporte
  seed.sql                      empresa Moto Táxi Millênio e tarifas iniciais
src/
  app/                          páginas e rotas de API
  components/                   marca, estrelas, status, trajeto
  hooks/useTempoReal.ts         assinatura de mudanças nas corridas
  lib/                          Supabase, preço, mapas, perfis
```

## Como rodar

1. Crie um projeto no [Supabase](https://supabase.com) e rode no SQL Editor, nesta ordem: `supabase/migrations/0001_inicial.sql`, `supabase/seed.sql` e `supabase/migrations/0002_enterprise.sql`.
   Em um banco que já existe, rode só as migrações novas, **antes** de publicar o código que depende delas.
2. Em **Authentication > Providers**:
   - **Email**: ative "Confirm email" e, em **Email Templates > Confirm signup**, use `{{ .Token }}` para enviar o código de 6 dígitos.
   - **Phone**: ative com o provedor **Twilio** (ou Twilio Verify) e habilite o canal WhatsApp.
3. Crie uma chave no Google Cloud com a **Routes API** ativada.
4. Copie `.env.example` para `.env.local` e preencha.
5. `npm install` e `npm run dev`.
6. Cadastre-se pelo site e torne-se administrador no SQL Editor:
   `update perfis set papel = 'admin' where email = 'seu@email.com';`
   Os motoristas são cadastrados pelo administrador na tela `/admin`.

## Publicar na Cloudflare

O app roda na Cloudflare Workers com o adaptador `@opennextjs/cloudflare` (configuração em `wrangler.jsonc` e `open-next.config.ts`).

- `npm run preview`: gera o build da Cloudflare e roda localmente (variáveis em `.dev.vars`, no mesmo formato do `.env.local`).
- `npm run deploy`: gera o build e publica pela linha de comando (precisa de `npx wrangler login`).

Publicação automática pelo GitHub (Workers Builds), no painel da Cloudflare:

1. **Workers & Pages > Create > Import a repository** e escolha `moto-taxi`.
2. Comando de build: `npx opennextjs-cloudflare build`. Comando de deploy: `npx opennextjs-cloudflare deploy`.
3. Em **Build variables**, cadastre `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `NEXT_PUBLIC_EMPRESA_SLUG` (entram no código do navegador durante o build).
4. Depois do primeiro deploy, em **Settings > Variables and Secrets** do Worker, cadastre as mesmas três e também `SUPABASE_SERVICE_ROLE_KEY` e `GOOGLE_MAPS_API_KEY` como **Secret**.
5. No Supabase, em **Authentication > URL Configuration**, use o endereço do Worker (ou o domínio próprio) em **Site URL** e **Redirect URLs**.

## Tarifa

`valor = max(tarifa_minima, tarifa_base + km × tarifa_km)`, configurável por empresa na tabela `empresas`.
O valor é sempre recalculado no servidor ao criar a corrida.

## Segurança

- Todas as tabelas usam RLS e são isoladas por `empresa_id`.
- O cadastro público sempre cria perfil de **cliente**; só o servidor promove para motorista ou administrador.
- Mudanças de status passam por funções no banco que validam quem pode fazer cada transição.
