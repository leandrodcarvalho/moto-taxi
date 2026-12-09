"use client";

import { useEffect } from "react";
import { registrarErro } from "@/lib/registrarErro";

/** Ignora avisos do navegador que não indicam problema no app. */
const IGNORAR = /ResizeObserver|Script error\.?$|Non-Error promise rejection|extension:\/\//i;

/**
 * Envia para a central os erros inesperados que acontecem em qualquer tela
 * (ex.: falha ao carregar uma parte do app depois de uma atualização).
 */
export function CapturarErros() {
  useEffect(() => {
    const vistos = new Set<string>();
    const enviar = (mensagem: string, detalhes?: Record<string, unknown>) => {
      if (!mensagem || IGNORAR.test(mensagem) || vistos.has(mensagem)) return;
      vistos.add(mensagem);
      registrarErro({ tela: "geral", etapa: "erro-inesperado", mensagem: mensagem.slice(0, 1000), detalhes });
    };
    const aoErro = (e: ErrorEvent) =>
      enviar(e.message, { arquivo: e.filename, linha: e.lineno, pilha: e.error?.stack?.slice(0, 1500) });
    const aoRejeitar = (e: PromiseRejectionEvent) => {
      const r = e.reason as Error | string | undefined;
      enviar(typeof r === "string" ? r : r?.message ?? "", { pilha: typeof r === "object" ? r?.stack?.slice(0, 1500) : undefined });
    };
    window.addEventListener("error", aoErro);
    window.addEventListener("unhandledrejection", aoRejeitar);
    return () => {
      window.removeEventListener("error", aoErro);
      window.removeEventListener("unhandledrejection", aoRejeitar);
    };
  }, []);
  return null;
}
