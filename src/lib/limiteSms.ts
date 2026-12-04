/**
 * Limite de códigos por SMS (cada SMS é pago).
 * Quem manda é o servidor (tabela envios_sms no Supabase); as telas só mostram o aviso.
 */
export const SMS_MAXIMO_TENTATIVAS = 5;
export const SMS_INTERVALO_SEGUNDOS = 60;

/** Texto que o servidor devolve quando o celular já usou todas as tentativas. */
export const MENSAGEM_LIMITE_SMS =
  "Você atingiu o limite de 5 códigos por SMS para este celular. " +
  "Entre em contato com o suporte para concluir seu cadastro ou faça o cadastro por e-mail.";

export function mensagemAguardeSms(segundos: number): string {
  return `Aguarde ${segundos} segundos para pedir um novo código por SMS.`;
}

export type ErroSms = { tipo: "limite" } | { tipo: "aguarde"; segundos: number } | null;

/** Reconhece, na mensagem de erro do cadastro, os avisos de limite de SMS. */
export function lerErroSms(mensagem: string | undefined | null): ErroSms {
  if (!mensagem) return null;
  if (/limite de 5 c[oó]digos/i.test(mensagem)) return { tipo: "limite" };
  const aguarde = mensagem.match(/Aguarde (\d+) segundos/i) ?? mensagem.match(/after (\d+) seconds?/i);
  if (aguarde) return { tipo: "aguarde", segundos: Number(aguarde[1]) };
  if (/rate limit/i.test(mensagem)) return { tipo: "aguarde", segundos: SMS_INTERVALO_SEGUNDOS };
  return null;
}

/** Mesmo celular sempre com a mesma chave: só dígitos, com o 55 do Brasil na frente. */
export function chaveCelular(celular: string): string {
  const digitos = celular.replace(/\D/g, "");
  return digitos.startsWith("55") && digitos.length > 11 ? digitos : `55${digitos}`;
}
