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

  // API nova da Comtele (Gateway V4): número com 55 + DDD + celular, sem "+".
  const digitos = celular.replace(/\D/g, "");
  const numero = digitos.startsWith("55") && digitos.length > 11 ? digitos : `55${digitos}`;

  const resposta = await fetch("https://api.comtele.com.br/messages/sms/send", {
    method: "POST",
    headers: { "x-api-key": chave, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      receivers: [Number(numero)],
      contactGroups: [],
      message: `Millenio Mobilidade: seu codigo de verificacao e ${codigo}`,
      route: 17,
      tag: "codigo-cadastro",
    }),
  });

  const texto = await resposta.text();
  let ok = resposta.ok;
  try {
    const json = JSON.parse(texto);
    if (json && json.hasError === true) ok = false;
  } catch {
    // resposta sem JSON: vale o status HTTP
  }
  if (!ok) throw new Error(`Falha ao enviar SMS (${resposta.status}): ${texto.slice(0, 300)}`);
}
