/**
 * Link curto do QR code impresso: millenio.app.br/baixar
 *
 * O caminho "/baixar" nunca deve mudar (está impresso). Para mudar para onde o QR code leva,
 * troque só o endereço em DESTINO abaixo e publique.
 * Usa redirecionamento temporário (302) sem cache, para o celular sempre buscar o destino atual.
 */
const DESTINO = "https://play.google.com/store/";

export const dynamic = "force-dynamic";

export function GET() {
  return new Response(null, {
    status: 302,
    headers: { Location: DESTINO, "Cache-Control": "no-store" },
  });
}
