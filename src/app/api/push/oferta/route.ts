import { enviarPush, pushConfigurado } from "@/lib/push";
import { formatarReais } from "@/lib/preco";
import { criarClienteAdmin } from "@/lib/supabase/server";
import { valorDoMotorista } from "@/lib/tipos";

/**
 * Chamado pelo banco (gatilho ofertas_avisar_app, migração 0006) quando uma chamada
 * é oferecida a um motorista. Manda a notificação para o celular dele.
 *
 * Não precisa de senha: a rota só aceita o id de uma oferta que acabou de ser criada,
 * ainda sem resposta e sem aviso enviado, e só avisa o próprio motorista daquela oferta.
 */
export async function POST(request: Request) {
  const corpo = (await request.json().catch(() => null)) as { oferta_id?: unknown } | null;
  const ofertaId = typeof corpo?.oferta_id === "string" ? corpo.oferta_id : null;
  if (!ofertaId || !/^[0-9a-f-]{36}$/i.test(ofertaId)) return Response.json({ ok: false }, { status: 400 });
  if (!pushConfigurado()) return Response.json({ ok: false, motivo: "push não configurado" });

  const admin = criarClienteAdmin();
  const doisMinutos = new Date(Date.now() - 2 * 60 * 1000).toISOString();

  // Marca como avisada antes de enviar: se o banco chamar duas vezes, só uma passa.
  const { data: oferta } = await admin
    .from("ofertas")
    .update({ push_enviado_em: new Date().toISOString() })
    .eq("id", ofertaId)
    .is("resposta", null)
    .is("push_enviado_em", null)
    .gt("ofertada_em", doisMinutos)
    .select("motorista_id, expira_em, corrida:corridas(origem_endereco, destino_endereco, valor_estimado, valor_millenio)")
    .maybeSingle();
  if (!oferta) return Response.json({ ok: false });

  const corrida = (Array.isArray(oferta.corrida) ? oferta.corrida[0] : oferta.corrida) as
    | { origem_endereco: string; destino_endereco: string; valor_estimado: number; valor_millenio: number | null }
    | null;
  const { data: aparelhos } = await admin
    .from("dispositivos").select("token").eq("perfil_id", oferta.motorista_id);
  if (!aparelhos?.length) return Response.json({ ok: true, enviados: 0 });

  const validade = (new Date(oferta.expira_em).getTime() - Date.now()) / 1000;
  const mensagem = {
    titulo: "🏍️ Nova chamada!",
    corpo: corrida
      ? `${corrida.origem_endereco} → ${corrida.destino_endereco} · ${formatarReais(valorDoMotorista(corrida))}`
      : "Abra o app para aceitar a corrida.",
    url: "/motorista",
    validadeSegundos: validade,
  };

  let enviados = 0;
  for (const { token } of aparelhos) {
    const resultado = await enviarPush(token, mensagem).catch(() => "erro" as const);
    if (resultado === "enviado") enviados++;
    if (resultado === "token_invalido") await admin.from("dispositivos").delete().eq("token", token);
  }
  return Response.json({ ok: true, enviados });
}
