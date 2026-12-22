import "server-only";

/**
 * Envio de notificação para o app do celular (Android e iPhone) pelo
 * Firebase Cloud Messaging (FCM). O iPhone recebe pelo mesmo caminho: o Firebase
 * repassa para a Apple.
 *
 * Configuração: variável FIREBASE_CONTA_SERVICO na Cloudflare, com o conteúdo do
 * arquivo JSON da "conta de serviço" do Firebase (veja celular/PUBLICAR.md).
 * Sem ela, nada é enviado e o app continua funcionando com o aviso de tela aberta.
 */

type ContaServico = { project_id: string; client_email: string; private_key: string };

export type Mensagem = {
  titulo: string;
  corpo: string;
  /** Página aberta ao tocar na notificação, ex.: "/motorista". */
  url: string;
  /** Segundos até a notificação perder a validade (a oferta expira). */
  validadeSegundos: number;
};

export type ResultadoEnvio = "enviado" | "token_invalido" | "erro";

function contaServico(): ContaServico | null {
  const bruto = process.env.FIREBASE_CONTA_SERVICO;
  if (!bruto) return null;
  try {
    const conta = JSON.parse(bruto) as ContaServico;
    return conta.project_id && conta.client_email && conta.private_key ? conta : null;
  } catch {
    return null;
  }
}

export function pushConfigurado(): boolean {
  return contaServico() !== null;
}

function base64Url(dados: ArrayBuffer | Uint8Array | string): string {
  const bytes = typeof dados === "string" ? new TextEncoder().encode(dados) : new Uint8Array(dados);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemParaBytes(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----[^-]+-----/g, "").replace(/\\n/g, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

let tokenAcesso: { valor: string; expiraEm: number } | null = null;

/** Troca a conta de serviço por um token de acesso do Google (vale 1 hora). */
async function obterTokenAcesso(conta: ContaServico): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  if (tokenAcesso && tokenAcesso.expiraEm - 60 > agora) return tokenAcesso.valor;

  const cabecalho = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const conteudo = base64Url(JSON.stringify({
    iss: conta.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: agora,
    exp: agora + 3600,
  }));
  const chave = await crypto.subtle.importKey(
    "pkcs8",
    pemParaBytes(conta.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(`${cabecalho}.${conteudo}`));
  const jwt = `${cabecalho}.${conteudo}.${base64Url(assinatura)}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!resp.ok) throw new Error(`Google recusou a conta de serviço (${resp.status})`);
  const dados = (await resp.json()) as { access_token: string; expires_in: number };
  tokenAcesso = { valor: dados.access_token, expiraEm: agora + dados.expires_in };
  return dados.access_token;
}

/** Envia uma notificação para um aparelho. */
export async function enviarPush(token: string, msg: Mensagem): Promise<ResultadoEnvio> {
  const conta = contaServico();
  if (!conta) return "erro";
  const acesso = await obterTokenAcesso(conta);
  const validade = Math.max(5, Math.round(msg.validadeSegundos));

  const resp = await fetch(`https://fcm.googleapis.com/v1/projects/${conta.project_id}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.titulo, body: msg.corpo },
        data: { url: msg.url },
        android: {
          priority: "HIGH",
          ttl: `${validade}s`,
          notification: {
            // Canal criado pelo app (celular/android/.../MainActivity.java) com o som
            // próprio da Millenio (res/raw/chamada.ogg). Aparece no topo por cima de outros apps.
            channel_id: "chamadas_millenio",
            sound: "chamada",
            default_vibrate_timings: false,
            vibrate_timings: ["0s", "0.6s", "0.3s", "0.6s", "0.3s", "0.6s"],
            notification_priority: "PRIORITY_MAX",
            visibility: "PUBLIC",
            tag: "chamada",
          },
        },
        apns: {
          headers: {
            "apns-priority": "10",
            "apns-expiration": String(Math.floor(Date.now() / 1000) + validade),
            "apns-collapse-id": "chamada",
          },
          payload: { aps: { sound: "default" } },
        },
      },
    }),
  });

  if (resp.ok) return "enviado";
  // Aparelho desinstalou o app ou o token venceu: pode apagar.
  if (resp.status === 404) return "token_invalido";
  const erro = await resp.text().catch(() => "");
  if (/UNREGISTERED/.test(erro)) return "token_invalido";
  console.error("Falha ao enviar notificação", resp.status, erro.slice(0, 300));
  return "erro";
}
