import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calcularRota, type Local } from "@/lib/mapas";
import { aplicarDinamica, calcularValor, type Tarifa } from "@/lib/preco";
import type { Ponto } from "@/lib/tipos";

export type Estimativa = {
  origem: string;
  destino: string;
  origemPonto: Ponto | null;
  destinoPonto: Ponto | null;
  distanciaKm: number;
  duracaoMin: number;
  valor: number;
  multiplicador: number;
  motivoDinamica: string | null;
};

export type PedidoEstimativa = {
  origem: string;
  destino: string;
  origemPonto?: Ponto | null;
  destinoPonto?: Ponto | null;
};

function pontoValido(p: unknown): Ponto | null {
  if (!p || typeof p !== "object") return null;
  const { lat, lng } = p as Ponto;
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

/** Calcula rota e valor (com tarifa dinâmica) usando coordenadas do mapa ou o endereço digitado. */
export async function estimarCorrida(
  supabase: SupabaseClient,
  empresaId: string,
  pedido: PedidoEstimativa,
): Promise<Estimativa> {
  const { data: empresa, error } = await supabase
    .from("empresas")
    .select("cidade_padrao, uf_padrao, tarifa_base, tarifa_km, tarifa_minima")
    .eq("id", empresaId)
    .single<Tarifa & { cidade_padrao: string; uf_padrao: string }>();
  if (error || !empresa) throw new Error("Empresa não encontrada");

  const sufixo = `, ${empresa.cidade_padrao} - ${empresa.uf_padrao}, Brasil`;
  const completar = (e: string) => (/avar[eé]/i.test(e) ? e : e + sufixo);

  const origemPonto = pontoValido(pedido.origemPonto);
  const destinoPonto = pontoValido(pedido.destinoPonto);
  const origem: Local = origemPonto ?? completar(pedido.origem);
  const destino: Local = destinoPonto ?? completar(pedido.destino);

  const [rota, { data: dinamica }] = await Promise.all([
    calcularRota(origem, destino),
    supabase.rpc("tarifa_dinamica_atual", { p_empresa: empresaId }).maybeSingle<{ multiplicador: number; motivo: string | null }>(),
  ]);
  const multiplicador = Number(dinamica?.multiplicador ?? 1);

  return {
    origem: pedido.origem.trim(),
    destino: pedido.destino.trim(),
    origemPonto,
    destinoPonto,
    distanciaKm: rota.distanciaKm,
    duracaoMin: rota.duracaoMin,
    valor: aplicarDinamica(calcularValor(rota.distanciaKm, empresa), multiplicador),
    multiplicador,
    motivoDinamica: multiplicador > 1 ? (dinamica?.motivo ?? null) : null,
  };
}
