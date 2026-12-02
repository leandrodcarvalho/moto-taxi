import { enviarCodigo } from "@/lib/sms";

/**
 * "Send SMS Hook" do Supabase: em vez de usar a Twilio, o Supabase chama esta
 * rota com o celular e o código, e o app envia o SMS pelo serviço em src/lib/sms.ts.
 *
 * Configuração no Supabase: Authentication > Hooks > Send SMS hook (tipo HTTPS),
 * URL https://<seu-app>/api/auth/sms. O segredo gerado lá vai na variável
 * SEND_SMS_HOOK_SECRET da Cloudflare.
 */

const TOLERANCIA_SEGUNDOS = 5 * 60;

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function erro(mensagem: string, status: number) {
  return resposta({ error: { http_code: status, message: mensagem } }, status);
}

function base64ParaBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function bytesParaBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

/** Confere a assinatura no padrão Standard Webhooks, que o Supabase usa. */
async function assinaturaValida(request: Request, corpo: string, segredos: string): Promise<boolean> {
  const id = request.headers.get("webhook-id");
  const quando = request.headers.get("webhook-timestamp");
  const assinaturas = request.headers.get("webhook-signature");
  if (!id || !quando || !assinaturas) return false;

  const agora = Math.floor(Date.now() / 1000);
  if (Math.abs(agora - Number(quando)) > TOLERANCIA_SEGUNDOS) return false;

  const recebidas = assinaturas
    .split(" ")
    .map((s) => s.split(","))
    .filter(([versao]) => versao === "v1")
    .map(([, valor]) => valor);

  // O campo pode trazer mais de um segredo separado por "|".
  for (const segredo of segredos.split("|")) {
    const base64 = segredo.trim().replace(/^v1,/, "").replace(/^whsec_/, "");
    const chave = await crypto.subtle.importKey(
      "raw",
      base64ParaBytes(base64),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const assinado = await crypto.subtle.sign(
      "HMAC",
      chave,
      new TextEncoder().encode(`${id}.${quando}.${corpo}`),
    );
    const esperada = bytesParaBase64(assinado);
    if (recebidas.some((r) => iguais(r, esperada))) return true;
  }
  return false;
}

export async function POST(request: Request) {
  const segredo = process.env.SEND_SMS_HOOK_SECRET;
  if (!segredo) return erro("SEND_SMS_HOOK_SECRET não configurada", 500);

  const corpo = await request.text();
  if (!(await assinaturaValida(request, corpo, segredo))) {
    return erro("Assinatura inválida", 401);
  }

  let dados: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    dados = JSON.parse(corpo);
  } catch {
    return erro("Corpo inválido", 400);
  }

  const celular = dados.user?.phone;
  const codigo = dados.sms?.otp;
  if (!celular || !codigo) return erro("Celular ou código ausente", 400);

  try {
    await enviarCodigo(celular, codigo);
  } catch (e) {
    console.error("Envio de SMS falhou:", (e as Error).message);
    return erro("Não foi possível enviar o SMS. Tente novamente.", 500);
  }

  return resposta({});
}
