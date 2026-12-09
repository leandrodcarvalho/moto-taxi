import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { CAMPOS_CONFIG as CAMPOS, type ConfigEmpresa } from "@/lib/tipos";

const PADRAO: ConfigEmpresa = {
  telefone_suporte: null,
  horario_suporte: "das 9h às 17h",
  controle_saldo: false,
  desconto_percentual: 100,
  desconto_fixo: 0,
  dinamica_multiplicador: 1,
  dinamica_motivo: null,
  distribuicao_automatica: false,
  oferta_segundos: 30,
  contrato_motorista: null,
  contrato_versao: 0,
  tarifa_km: 0,
  tarifa_base: 0,
  tarifa_minima: 0,
  percentual_millenio: 0,
};

/** Lê as configurações da empresa pelo id ou pelo slug (a tabela empresas é pública). */
export async function buscarConfigEmpresa(filtro: { id: string } | { slug: string }): Promise<ConfigEmpresa> {
  const supabase = await criarClienteServidor();
  const [coluna, valor] = "id" in filtro ? ["id", filtro.id] : ["slug", filtro.slug];
  const { data } = await supabase.from("empresas").select(CAMPOS).eq(coluna, valor).maybeSingle<ConfigEmpresa>();
  return data ?? PADRAO;
}
