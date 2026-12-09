"use client";

import { useCallback, useEffect, useState } from "react";
import { textoDoErro } from "@/lib/rede";
import { registrarErro, registrarFalha } from "@/lib/registrarErro";

/** Acima disso, mesmo dando certo, a central fica sabendo que demorou. */
const LENTO_MS = 15_000;

/**
 * Controla o "Enviando..." de um botão com segurança: qualquer erro (internet caiu,
 * demorou demais, servidor recusou) libera o botão, mostra o motivo na tela e avisa a central.
 */
export function useEnvio(tela: string) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Se a pessoa voltar para a tela pelo botão "voltar" do navegador, libera o botão de novo.
  useEffect(() => {
    const aoVoltar = (e: PageTransitionEvent) => { if (e.persisted) setEnviando(false); };
    window.addEventListener("pageshow", aoVoltar);
    return () => window.removeEventListener("pageshow", aoVoltar);
  }, []);

  /**
   * Executa `acao`. Se ela devolver `true`, o botão continua travado
   * (a próxima tela está abrindo); senão é liberado.
   */
  const executar = useCallback(async (etapa: string, acao: () => Promise<boolean | void>) => {
    setErro(null);
    setEnviando(true);
    const inicio = Date.now();
    let manter = false;
    try {
      manter = (await acao()) === true;
      const duracao = Date.now() - inicio;
      if (duracao > LENTO_MS) {
        registrarErro({ tela, etapa, mensagem: `lento: deu certo, mas levou ${Math.round(duracao / 1000)} s`, detalhes: { duracao_ms: duracao } });
      }
    } catch (e) {
      registrarFalha(tela, etapa, e, inicio);
      setErro(textoDoErro(e));
    } finally {
      if (!manter) setEnviando(false);
    }
  }, [tela]);

  return { enviando, erro, setErro, executar };
}
