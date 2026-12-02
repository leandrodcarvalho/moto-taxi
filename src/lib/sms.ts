/**
 * Envio do código de verificação por SMS.
 *
 * Hoje usa a Comtele (empresa brasileira de SMS). Para trocar de serviço
 * (por exemplo, para o WhatsApp oficial da Meta), basta mudar esta função:
 * a rota /api/auth/sms continua igual.
 */
export async function enviarCodigo(celular: string, codigo: string): Promise<void> {
  const chave = process.env.COMTELE_API_KEY;
  if (!chave) throw new Error("COMTELE_API_KEY não configurada");

  // A Comtele espera o número só com DDD + celular (sem +55).
  const digitos = celular.replace(/\D/g, "");
  const numero = digitos.startsWith("55") && digitos.length > 11 ? digitos.slice(2) : digitos;

  const resposta = await fetch("https://sms.comtele.com.br/api/v2/send", {
    method: "POST",
    headers: { "auth-key": chave, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: "Millenio",
      receivers: numero,
      content: `Moto Taxi Millenio: seu codigo de verificacao e ${codigo}`,
    }),
  });

  const texto = await resposta.text();
  let ok = resposta.ok;
  try {
    const json = JSON.parse(texto);
    if (json && (json.Success === false || json.success === false)) ok = false;
  } catch {
    // resposta sem JSON: vale o status HTTP
  }
  if (!ok) throw new Error(`Falha ao enviar SMS (${resposta.status}): ${texto.slice(0, 200)}`);
}
