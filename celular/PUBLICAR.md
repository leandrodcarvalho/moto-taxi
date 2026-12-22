# Publicar o app Millenio no Google Play e na App Store

O app de celular fica nesta pasta (`celular/`). Ele é uma "casca" nativa feita com
[Capacitor](https://capacitorjs.com) que abre o site **https://millenio.app.br** por dentro e
acrescenta o que só um app de verdade faz: **notificação de chamada nova para o motorista mesmo
com o celular bloqueado**, ícone, tela de abertura e tela própria quando está sem internet.

Toda mudança publicada no site aparece no app na hora, **sem mandar nova versão para as lojas**.
Só é preciso gerar uma nova versão do app quando mudar algo nativo (nome, ícone, permissões).

| | |
|---|---|
| Nome na tela do celular | Millenio |
| Identificador do app | `br.app.millenio` (não dá para trocar depois de publicado) |
| Versão inicial | 1.0 |

---

## Parte 1 · Contas (faça primeiro, é o que mais demora)

1. **D-U-N-S da empresa** (grátis). As duas lojas pedem esse número para conta de empresa.
   Peça em https://developer.apple.com/enroll/duns-lookup/ com o CNPJ e o endereço
   exatamente como estão na Receita. Leva de alguns dias a 2 semanas.
2. **Google Play Console** (US$ 25, uma vez): https://play.google.com/console/signup
   Escolha **Organização**, informe o D-U-N-S. Com conta de organização não existe a exigência
   de "12 testadores por 14 dias" que vale para contas pessoais.
3. **Apple Developer Program** (US$ 99 por ano): https://developer.apple.com/programs/enroll/
   Também como **Organização**, com o D-U-N-S. A Apple pode ligar para confirmar.
4. **Firebase** (grátis), para as notificações: https://console.firebase.google.com
   Crie o projeto "Millenio" com a mesma conta Google da Play Console.

## Parte 2 · Notificações (Firebase)

No projeto do Firebase:

1. **Adicionar app Android** com o pacote `br.app.millenio`. Baixe o `google-services.json`.
2. **Adicionar app Apple** com o ID `br.app.millenio`. Baixe o `GoogleService-Info.plist`.
3. **Chave da Apple para notificações**: no site da Apple Developer, em *Certificates, IDs &
   Profiles > Keys*, crie uma chave com **Apple Push Notifications service (APNs)** e baixe o
   arquivo `.p8`. No Firebase, em *Configurações do projeto > Cloud Messaging > App Apple*,
   envie esse arquivo junto com o *Key ID* e o *Team ID*.
4. **Conta de serviço** (para o site mandar as notificações): no Firebase, em
   *Configurações do projeto > Contas de serviço > Gerar nova chave privada*. Baixa um `.json`.
   Na Cloudflare (Workers > moto-taxi > Settings > Variables and Secrets), crie o segredo
   **`FIREBASE_CONTA_SERVICO`** e cole o conteúdo inteiro desse arquivo.
5. No **Supabase**, rode `supabase/migrations/0006_app_lojas.sql` no SQL Editor.
6. Mande os arquivos `google-services.json` e `GoogleService-Info.plist` para o Claude
   colocar no projeto (eles não são senhas; podem ficar no repositório).

Sem esses passos o app funciona normalmente, só não chega o aviso com a tela bloqueada.

### Como o aviso de chamada aparece no Android

- Chega como notificação **no topo da tela, por cima de qualquer app** (WhatsApp, YouTube...)
  e na tela bloqueada, com o **som próprio da Millenio** (`android/app/src/main/res/raw/chamada.ogg`),
  no volume do toque do telefone, e vibração. Tocar no aviso abre a chamada no app.
- O canal se chama **"Chamadas de corrida"** (`chamadas_millenio`) e é criado pelo app ao abrir
  (`MainActivity.java`). O site manda o aviso nesse canal (`src/lib/push.ts`). Os dois nomes
  precisam ser iguais.
- Para trocar o som: substitua `chamada.ogg` e mude o nome do canal nos dois arquivos
  (o Android não deixa trocar o som de um canal que já existe no celular).
- Pode não tocar se o celular estiver no silencioso ou em "Não perturbe".
- Em alguns celulares (Xiaomi, Samsung, Motorola) é bom o motorista tirar a Millenio da
  "economia de bateria" para o aviso não atrasar.

### Testar só no Android (sem esperar a loja)

Para testar basta o app Android: os passos 1, 4 e 5 acima. A parte da Apple (2 e 3) fica para
quando a conta da Apple existir. Depois rode **Actions > App Android**, instale o
`millenio-teste.apk` no celular, entre como motorista, fique disponível, saia para outro app e
peça uma corrida de outro aparelho.

## Parte 3 · Android (Google Play)

### Gerar o app (sem instalar nada)

1. No GitHub, abra a aba **Actions > App Android > Run workflow**.
2. Em uns 10 minutos aparece o arquivo em **Artifacts**. Dentro dele:
   - `millenio-teste.apk`: instale direto num celular Android para testar.
   - `millenio-loja.aab`: o pacote para a Play Store (só aparece depois da assinatura abaixo).

### Assinatura (uma vez só, guarde muito bem)

A Play Store exige que o app seja "assinado" sempre com a mesma chave. O Claude pode gerar a
chave para você; guarde o arquivo `.jks` e as senhas em lugar seguro (sem eles não dá para
atualizar o app). Depois cadastre no GitHub, em *Settings > Secrets and variables > Actions*:

| Segredo | O que é |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | o arquivo `.jks` convertido em texto (base64) |
| `ANDROID_KEYSTORE_SENHA` | senha do arquivo |
| `ANDROID_CHAVE_APELIDO` | nome da chave dentro do arquivo (ex.: `millenio`) |
| `ANDROID_CHAVE_SENHA` | senha da chave |
| `GOOGLE_SERVICES_JSON` | conteúdo do `google-services.json` (se não estiver no repositório) |

### Publicar

1. Play Console > **Criar app**: nome "Millenio Mobilidade", idioma Português (Brasil), App, Gratuito.
2. Preencha **Configurar o app** (o painel lista tudo):
   - Política de privacidade: `https://millenio.app.br/privacidade`
   - Exclusão de conta: `https://millenio.app.br/excluir-conta`
   - Acesso ao app: informe um **login de teste** (cliente e motorista) para o revisor.
   - Segurança dos dados: localização aproximada e precisa, nome, telefone, e-mail, endereço,
     fotos e documentos (motorista); tudo criptografado em trânsito; o usuário pode pedir exclusão.
   - Classificação de conteúdo, público-alvo (18+), anúncios (não tem).
   - Categoria: **Mapas e navegação** (ou Viagens e local).
3. **Página da loja**: descrição (modelo abaixo), ícone 512×512 (`celular/assets/icon-only.png`
   reduzido), imagem de destaque 1024×500 e pelo menos 2 prints do celular.
4. **Teste interno** primeiro (até 100 pessoas, sai na hora), depois **Produção**.
   A primeira análise do Google leva de algumas horas a 7 dias.

## Parte 4 · iPhone (App Store)

### Sem Mac: Codemagic (recomendado)

1. Crie conta grátis em https://codemagic.io com o GitHub e adicione o repositório `moto-taxi`.
2. Na App Store Connect, em *Usuários e acesso > Integrações > App Store Connect API*, crie uma
   chave com acesso **App Manager** e conecte na Codemagic com o nome `millenio_app_store`.
3. Na Codemagic, deixe ela criar o certificado e o perfil de distribuição de `br.app.millenio`
   (*Code signing identities*), com o recurso **Push Notifications** ligado no App ID.
4. Rode o workflow **"App iPhone (TestFlight)"** (arquivo `codemagic.yaml`). O app vai sozinho
   para o **TestFlight**, onde você instala no seu iPhone para testar.
5. O plano grátis da Codemagic dá 500 minutos por mês em Mac M2, mais que suficiente.

### Com Mac

Instale o Xcode 26 ou mais novo, depois na pasta `celular`: `npm ci`, `npm run sincronizar`,
`npm run ios`. No Xcode: *Signing & Capabilities* > escolha o time da Millenio, *Product > Archive*
e *Distribute App*.

### Publicar

1. App Store Connect > **Apps > +**: nome "Millenio Mobilidade", pacote `br.app.millenio`,
   SKU `millenio`, idioma Português (Brasil).
2. Preencha: descrição, palavras-chave, URL de suporte (`https://millenio.app.br`), URL da
   política de privacidade (`https://millenio.app.br/privacidade`), prints de iPhone 6,9"
   (1320×2868) e classificação etária.
3. **Privacidade do app**: os mesmos dados da Play Store (localização, contato, endereço,
   documentos), ligados à identidade do usuário, sem rastreamento.
4. **Informações para a revisão**: login de teste de **cliente** e de **motorista** (com senha, pois
   o revisor não recebe SMS) e uma observação, por exemplo:
   *"App de moto-táxi de Avaré/SP. O cliente pede a corrida e acompanha o motorista no mapa; o
   motorista recebe a chamada por notificação push mesmo com o celular bloqueado. Pagamento é feito
   em dinheiro/Pix direto ao motorista (serviço físico, regra 3.1.3(e))."*
5. Envie para revisão. Costuma levar de 1 a 3 dias. Se a Apple pedir ajuste, o Claude resolve.

## Modelo de descrição para as lojas

**Curta (até 80 letras):** Chame um moto-táxi em Avaré com preço na hora e acompanhe no mapa.

**Completa:**
> Millenio Mobilidade: tradição e confiança em todos os destinos!
>
> Peça sua corrida de moto-táxi em Avaré/SP em poucos toques:
> • Digite o endereço ou marque no mapa e veja o valor antes de pedir.
> • Acompanhe o motorista chegando em tempo real.
> • Receba o número de protocolo de cada corrida.
> • Avalie o motorista ao final.
>
> Para motoristas: receba as chamadas com aviso sonoro mesmo com o celular bloqueado, navegue até o
> cliente, acompanhe seu saldo e extrato.
>
> Atendimento de segunda a domingo. Suporte por telefone no horário comercial.

## Custos

| Item | Valor |
|---|---|
| Google Play | US$ 25, uma vez |
| Apple Developer | US$ 99 por ano |
| D-U-N-S, Firebase, Codemagic (plano grátis), GitHub Actions | grátis |
| Comissão das lojas | nenhuma (corrida é serviço físico, pago fora do app) |
