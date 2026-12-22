"use client";

/**
 * Ponte com o app de celular (Capacitor, pasta celular/).
 *
 * Dentro do app da Play Store / App Store o site roda numa "janela" nativa, e o
 * Capacitor coloca o objeto window.Capacitor na página. No navegador comum ele não existe,
 * e todas as funções abaixo simplesmente não fazem nada.
 */

type Ouvinte = { remove: () => Promise<void> };

type CapacitorNativo = {
  isNativePlatform: () => boolean;
  getPlatform: () => string;
  isPluginAvailable: (nome: string) => boolean;
  nativePromise: <T>(plugin: string, metodo: string, opcoes?: object) => Promise<T>;
  addListener: (plugin: string, evento: string, callback: (dados: unknown) => void) => Ouvinte;
};

export type Plataforma = "android" | "ios";

function capacitor(): CapacitorNativo | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: CapacitorNativo }).Capacitor;
  return cap?.isNativePlatform?.() ? cap : null;
}

/** Está rodando dentro do app instalado pela loja? */
export function estaNoApp(): boolean {
  return capacitor() !== null;
}

export function plataformaApp(): Plataforma | null {
  const p = capacitor()?.getPlatform();
  return p === "android" || p === "ios" ? p : null;
}

const PLUGIN_PUSH = "FirebaseMessaging";
const CHAVE_TOKEN = "millenio:token-push";

/** Lembra o token deste aparelho para poder desligá-lo ao sair da conta. */
export function tokenGuardado(): string | null {
  try { return localStorage.getItem(CHAVE_TOKEN); } catch { return null; }
}

function guardarToken(token: string | null) {
  try {
    if (token) localStorage.setItem(CHAVE_TOKEN, token);
    else localStorage.removeItem(CHAVE_TOKEN);
  } catch { /* sem armazenamento */ }
}

/**
 * Pede permissão de notificação e devolve o token do aparelho (ou null se não der).
 * `aoTrocarToken` é chamado se o Google/Apple trocar o token depois.
 * `aoTocar` é chamado quando a pessoa toca numa notificação, com o endereço a abrir.
 */
export async function ativarNotificacoes(opcoes: {
  aoTrocarToken: (token: string) => void;
  aoTocar: (url: string) => void;
}): Promise<{ token: string; plataforma: Plataforma } | null> {
  const cap = capacitor();
  const plataforma = plataformaApp();
  if (!cap || !plataforma || !cap.isPluginAvailable(PLUGIN_PUSH)) return null;

  const { receive } = await cap.nativePromise<{ receive: string }>(PLUGIN_PUSH, "requestPermissions");
  if (receive !== "granted") return null;

  // No Android, o canal "chamadas_millenio" (som próprio, prioridade máxima, aparece por cima
  // de outros apps e na tela bloqueada) é criado pelo próprio app ao abrir: MainActivity.java.

  cap.addListener(PLUGIN_PUSH, "tokenReceived", (dados) => {
    const token = (dados as { token?: string }).token;
    if (token) { guardarToken(token); opcoes.aoTrocarToken(token); }
  });
  cap.addListener(PLUGIN_PUSH, "notificationActionPerformed", (dados) => {
    const url = (dados as { notification?: { data?: { url?: string } } }).notification?.data?.url;
    if (url && url.startsWith("/")) opcoes.aoTocar(url);
  });

  const { token } = await cap.nativePromise<{ token: string }>(PLUGIN_PUSH, "getToken");
  if (!token) return null;
  guardarToken(token);
  return { token, plataforma };
}

/** Ao sair da conta: este aparelho deixa de receber avisos. */
export async function desativarNotificacoes() {
  guardarToken(null);
  const cap = capacitor();
  if (!cap || !cap.isPluginAvailable(PLUGIN_PUSH)) return;
  await cap.nativePromise(PLUGIN_PUSH, "deleteToken").catch(() => {});
}

const PLUGIN_CHAMADA = "Chamada";

/**
 * Janela da chamada por cima de outros apps (só no app Android, versão com o plugin "Chamada").
 * Devolve true/false, ou null quando não se aplica (navegador, iPhone ou app antigo).
 */
export async function podeAparecerPorCima(): Promise<boolean | null> {
  const cap = capacitor();
  if (!cap || plataformaApp() !== "android" || !cap.isPluginAvailable(PLUGIN_CHAMADA)) return null;
  try {
    const { permitido } = await cap.nativePromise<{ permitido: boolean }>(PLUGIN_CHAMADA, "permissaoPorCima");
    return permitido;
  } catch {
    return null;
  }
}

/** Abre a tela do Android "Sobrepor a outros apps" já na Millenio. */
export async function pedirParaAparecerPorCima() {
  const cap = capacitor();
  if (!cap || !cap.isPluginAvailable(PLUGIN_CHAMADA)) return;
  await cap.nativePromise(PLUGIN_CHAMADA, "pedirPermissaoPorCima").catch(() => {});
}
