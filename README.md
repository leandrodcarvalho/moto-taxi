# Millênio Mobilidade

Sistema web para pedir e gerenciar corridas de moto-táxi em Avaré/SP.
Primeiro cliente: **Millênio Mobilidade**. A base já é multi-empresa para atender outros moto-táxis no futuro.

## Stack

- **Next.js 15 + TypeScript + Tailwind CSS** (front e back no mesmo projeto)
- **Supabase**: PostgreSQL, autenticação (senha + código por SMS ou e-mail) e tempo real
- **Google Maps Routes API**: distância real para calcular o valor previsto
- Hospedagem: **Cloudflare Workers** (app, via [OpenNext](https://opennext.js.org/cloudflare)) + **Supabase** (banco)

## Perfis

| Perfil | Tela | O que faz |
|---|---|---|
| Cliente | `/solicitar` | Cadastra-se, pede corrida, acompanha em tempo real, avalia o motorista |
| Administrador | `/admin` | Corridas (busca por protocolo), motoristas (ficha completa), saldo, contas, relatórios, recusas, tarifa dinâmica, distribuição, contrato e configurações |
| Motorista | `/motorista` | Aceita o contrato, fica disponível, recebe chamadas com aviso, navega até o cliente, vê saldo e extrato, avalia o cliente |

Status da corrida: `solicitada` → `atribuida` → `em_andamento` → `concluida` (ou `cancelada`).
Se o motorista recusa uma corrida `atribuida`, ela volta para `solicitada` e a recusa fica registrada.

## Versão do app

A versão aparece no rodapé de todas as telas (ex.: **Versão 0.1**), para conferir se uma alteração já está no ar
e se o cliente está vendo a última versão. Ela fica num lugar só: `src/lib/versao.ts` (constante `VERSAO_APP`).

- **A cada nova solicitação de alteração**, some 1 ao número depois do ponto: 0.1 → 0.2 → 0.3 ...
- **O número antes do ponto** (0 → 1) só muda quando o Leandro pedir.
- O campo `version` do `package.json` não é usado para isso.

Se o rodapé ainda mostra a versão antiga depois do deploy, o app instalado pode estar com a página guardada:
feche e abra de novo (ou recarregue a página).

## Recursos da versão APP

- **App instalável (PWA)** em Android e iPhone: manifesto, ícones, service worker, tela offline e botão "Instalar o app".
- **App nas lojas (Google Play e App Store)**: pasta `celular/` (Capacitor). O app abre o site por dentro e
  recebe a chamada nova por notificação mesmo com o celular bloqueado. Passo a passo em [`celular/PUBLICAR.md`](celular/PUBLICAR.md).
  Páginas exigidas pelas lojas: `/privacidade` e `/excluir-conta` (links no rodapé).
- **Tarifa dinâmica**: ajuste manual (ex.: chuva) e regras por dia/horário (ex.: pico), em **Tarifa e chamadas**.
  Vale o maior multiplicador em vigor; o valor e o motivo ficam gravados na corrida.
- **Distribuição automática**: a chamada é oferecida ao motorista disponível mais perto (ou há mais tempo sem corrida),
  com aviso sonoro, vibração e notificação. Se ele recusar ou não responder no tempo configurado, passa ao próximo;
  quem não responde fica indisponível. Sem ninguém, a chamada fica na aba Aguardando para a central.
  As ofertas vencidas andam enquanto houver uma tela aberta (cliente aguardando, motorista ou central).
  Para não depender disso, ative a extensão `pg_cron` no Supabase e agende `select processar_ofertas();` a cada minuto.
- **Mapas** (Google Maps JavaScript API): o cliente recebe sugestões de endereço enquanto digita (priorizando a cidade dele), marca ou arrasta origem e destino no mapa e acompanha o motorista até o fim;
  o motorista compartilha a localização enquanto está disponível ou atendendo e tem atalho para navegar.
- **Cadastro completo do motorista**: dados pessoais, endereço, CNH, moto (ano, RENAVAM) e documentos (foto, CNH, CRLV,
  comprovante de residência) no bucket privado `documentos` do Supabase Storage, vistos pela central com links temporários.
- **Contrato com aceite eletrônico**: a central publica o texto (cada alteração vira nova versão); o motorista só recebe
  corridas depois de aceitar a versão atual. O aceite guarda data, hora, IP, aparelho e uma cópia do texto.
- **Relatórios**: diário, semanal e mensal, e por motorista (corridas, valores, km, recusas e nota), com exportação em CSV.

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
  migrations/0003_app.sql       tarifa dinâmica, mapas, distribuição, ficha do motorista, contrato e relatórios
  seed.sql                      empresa Millênio Mobilidade e tarifas iniciais
src/
  app/                          páginas e rotas de API
  components/                   marca, estrelas, status, trajeto
  hooks/useTempoReal.ts         assinatura de mudanças nas corridas
  lib/                          Supabase, preço, mapas, perfis
```

## Como rodar

1. Crie um projeto no [Supabase](https://supabase.com) e rode no SQL Editor, nesta ordem: `supabase/migrations/0001_inicial.sql`, `supabase/seed.sql`, `supabase/migrations/0002_enterprise.sql` e `supabase/migrations/0003_app.sql`.
   Em um banco que já existe, rode só as migrações novas, **antes** de publicar o código que depende delas.
2. Em **Authentication > Providers**:
   - **Email**: ative "Confirm email" e, em **Email Templates > Confirm signup**, use `{{ .Token }}` para enviar o código de 6 dígitos
     (modelo pronto em `supabase/templates/confirmacao.html`). Para o "Esqueci minha senha", cole
     `supabase/templates/recuperar-senha.html` em **Email Templates > Reset Password** (também usa `{{ .Token }}`).
   - **Phone**: ative o provedor Phone e "Enable phone confirmations". O SMS não sai pela Twilio: em
     **Authentication > Hooks**, crie um **Send SMS hook** do tipo HTTPS apontando para `https://<seu-app>/api/auth/sms`
     e gere o segredo. O app envia o SMS pela **Comtele** (`src/lib/sms.ts`); para trocar de serviço, mude só esse arquivo.
     Variáveis (somente servidor): `SEND_SMS_HOOK_SECRET` (o segredo do hook, `v1,whsec_...`) e `COMTELE_API_KEY`.
3. No Google Cloud, ative **Routes API**, **Maps JavaScript API**, **Geocoding API** e **Places API (New)**. Crie duas chaves: uma do servidor
   (Routes) e uma do navegador (Maps JavaScript + Geocoding + Places API (New)), restrita ao domínio do app.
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
3. Em **Build variables**, cadastre `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_EMPRESA_SLUG` e `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` (entram no código do navegador durante o build).
4. Depois do primeiro deploy, em **Settings > Variables and Secrets** do Worker, cadastre as mesmas três e também `SUPABASE_SERVICE_ROLE_KEY` e `GOOGLE_MAPS_API_KEY` como **Secret**.
5. No Supabase, em **Authentication > URL Configuration**, use o endereço do Worker (ou o domínio próprio) em **Site URL** e **Redirect URLs**.

## Tarifa

`valor = max(tarifa_minima, tarifa_base + km × tarifa_km)`, configurável por empresa na tabela `empresas`.
O valor é sempre recalculado no servidor ao criar a corrida.

## Segurança

- Todas as tabelas usam RLS e são isoladas por `empresa_id`.
- O cadastro público sempre cria perfil de **cliente**; só o servidor promove para motorista ou administrador.
- Mudanças de status passam por funções no banco que validam quem pode fazer cada transição.
