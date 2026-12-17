/**
 * Link curto do QR code impresso: millenio.app.br/baixar
 *
 * O caminho "/baixar" nunca deve mudar (está impresso). Ele olha qual aparelho abriu o link:
 * - iPhone/iPad → DESTINO_APPLE (App Store)
 * - Android     → DESTINO_ANDROID (Google Play)
 * - qualquer outro (computador etc.) → DESTINO_SITE
 *
 * Enquanto o app não estiver em uma loja, deixe o endereço dela vazio ("") e o aparelho vai
 * para o site. Usa redirecionamento temporário (302) sem cache, para sempre buscar o destino atual.
 */
const DESTINO_SITE = "https://millenio.app.br";

// Quando o app for aprovado na Google Play, trocar por:
// "https://play.google.com/store/apps/details?id=br.app.millenio"
const DESTINO_ANDROID = "https://play.google.com/store/";

// Quando o app estiver na App Store, colocar aqui o link dele (ex.: "https://apps.apple.com/br/app/...").
const DESTINO_APPLE = "";

export const dynamic = "force-dynamic";

function escolherDestino(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return DESTINO_APPLE || DESTINO_SITE;
  if (/android/.test(ua)) return DESTINO_ANDROID || DESTINO_SITE;
  return DESTINO_SITE;
}

export function GET(request: Request) {
  const destino = escolherDestino(request.headers.get("user-agent") ?? "");
  return new Response(null, {
    status: 302,
    headers: { Location: destino, "Cache-Control": "no-store", Vary: "User-Agent" },
  });
}
