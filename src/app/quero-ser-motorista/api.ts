import { chamarApi } from "@/lib/rede";
import type { Etapa } from "./CadastroMotorista";

export type RespostaEtapa = { ok: true; proxima: Etapa | "enviado"; usuario?: string };

/** Salva uma etapa do cadastro do motorista (JSON). */
export function salvarEtapa(corpo: Record<string, unknown>) {
  return chamarApi<RespostaEtapa>("/api/motoristas/cadastro", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

/** Envia um anexo. Dá até 2 minutos por arquivo (internet móvel fraca). */
export function enviarAnexo(tipo: string, arquivo: File) {
  const f = new FormData();
  f.set("tipo", tipo);
  f.set("arquivo", arquivo);
  return chamarApi<{ ok: true }>("/api/motoristas/cadastro", { method: "POST", body: f }, 120_000);
}
