import type { CapacitorConfig } from "@capacitor/cli";

/**
 * App Millenio Mobilidade (Android e iPhone).
 *
 * O app abre o site https://millenio.app.br por dentro. Toda alteração publicada
 * no site já aparece no app, sem precisar mandar nova versão para as lojas.
 * Só é preciso gerar nova versão do app quando mudar algo nativo (ícone, nome,
 * permissões, plugins).
 */
const config: CapacitorConfig = {
  appId: "br.app.millenio",
  appName: "Millenio",
  webDir: "www",
  backgroundColor: "#0a0f0a",
  // Permite ao site saber que está dentro do app (ex.: esconder o botão "Instalar o app").
  appendUserAgent: "MillenioApp",
  server: {
    url: "https://millenio.app.br",
    // Sem internet: mostra a tela local www/offline.html.
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: "always",
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: "#0a0f0a",
      showSpinner: false,
    },
    FirebaseMessaging: {
      // Mostra a notificação mesmo com o app aberto na tela.
      presentationOptions: ["alert", "badge", "sound"],
    },
  },
};

export default config;
