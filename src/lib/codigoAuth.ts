import type { AuthError, SupabaseClient } from "@supabase/supabase-js";
import { normalizarCelular, type Canal } from "@/lib/contato";
import { comTempoLimite, ErroDeTempo, ErroDoServidor } from "@/lib/rede";

const LIMITE_MS = 30_000;

/** Erro do Supabase causado pela internet (e não por código errado). */
function falhaDeRede(e: AuthError) {
  return e.status === 0 || e.name === "AuthRetryableFetchError" || /fetch|network|load failed/i.test(e.message);
}

/** Já existe sessão neste aparelho, da mesma pessoa que digitou o código? (desiste em 5 s) */
async function temSessao(supabase: SupabaseClient, canal: Canal, contato: string) {
  try {
    const { data } = await comTempoLimite(supabase.auth.getSession(), 5_000);
    const u = data.session?.user;
    if (!u) return false;
    return canal === "celular"
      ? (u.phone ?? "").replace(/\D/g, "") === normalizarCelular(contato).replace(/\D/g, "")
      : (u.email ?? "").toLowerCase() === contato.trim().toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Confere o código recebido por SMS ou e-mail, sem deixar a tela travada:
 * - desiste depois de 30 s e avisa;
 * - se a confirmação chegou a funcionar (mas a resposta se perdeu), segue em frente;
 * - diferencia "código errado" de "internet caiu".
 */
export async function confirmarCodigo(
  supabase: SupabaseClient,
  canal: Canal,
  contato: string,
  codigo: string,
  tipo: "cadastro" | "recuperacao" = "cadastro",
) {
  const pedido = canal === "celular"
    ? supabase.auth.verifyOtp({ phone: normalizarCelular(contato), token: codigo, type: "sms" })
    : supabase.auth.verifyOtp({ email: contato.trim(), token: codigo, type: tipo === "cadastro" ? "email" : "recovery" });
  try {
    const { error } = await comTempoLimite(pedido, LIMITE_MS);
    if (!error) return;
    if (falhaDeRede(error)) throw new TypeError(error.message);
    if (await temSessao(supabase, canal, contato)) return;
    throw new ErroDoServidor("Código inválido ou expirado. Confira os números ou peça um novo código.", error.status ?? 400, error.message);
  } catch (e) {
    if (e instanceof ErroDeTempo && (await temSessao(supabase, canal, contato))) return;
    throw e;
  }
}

/** Cria a conta (envia o código por SMS ou e-mail), com tempo limite. Devolve o texto do erro do Supabase, se houver. */
export async function criarConta(
  supabase: SupabaseClient,
  canal: Canal,
  contato: string,
  senha: string,
  dados: Record<string, unknown>,
): Promise<string | null> {
  const pedido = canal === "celular"
    ? supabase.auth.signUp({ phone: normalizarCelular(contato), password: senha, options: { data: dados } })
    : supabase.auth.signUp({ email: contato.trim(), password: senha, options: { data: dados } });
  const { error } = await comTempoLimite(pedido, LIMITE_MS);
  if (!error) return null;
  if (falhaDeRede(error)) throw new TypeError(error.message);
  return error.message;
}

/** Pede outro código por SMS, com tempo limite. Devolve o texto do erro, se houver. */
export async function reenviarSms(supabase: SupabaseClient, contato: string): Promise<string | null> {
  const { error } = await comTempoLimite(supabase.auth.resend({ type: "sms", phone: normalizarCelular(contato) }), LIMITE_MS);
  if (!error) return null;
  if (falhaDeRede(error)) throw new TypeError(error.message);
  return error.message;
}
