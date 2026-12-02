import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Confere se quem chama a rota é administrador e devolve a empresa dele. */
export async function exigirAdminApi(): Promise<{ empresaId: string } | null> {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("perfis").select("empresa_id, papel").eq("id", user.id).single();
  return data?.papel === "admin" ? { empresaId: data.empresa_id } : null;
}
