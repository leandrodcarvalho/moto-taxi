"use client";

import { useEffect } from "react";
import { ativarNotificacoes } from "@/lib/appNativo";
import { criarClienteNavegador } from "@/lib/supabase/client";

/**
 * Só faz algo dentro do app da loja: pede permissão de notificação e registra este
 * celular, para o motorista receber a chamada nova mesmo com a tela bloqueada.
 */
export function NotificacoesApp() {
  useEffect(() => {
    const supabase = criarClienteNavegador();
    const registrar = (token: string, plataforma: string) =>
      supabase.rpc("registrar_dispositivo", { p_token: token, p_plataforma: plataforma });

    ativarNotificacoes({
      aoTrocarToken: (token) => {
        const plataforma = /iphone|ipad/i.test(navigator.userAgent) ? "ios" : "android";
        registrar(token, plataforma);
      },
      aoTocar: (url) => { window.location.href = url; },
    })
      .then((r) => { if (r) registrar(r.token, r.plataforma); })
      .catch(() => { /* sem notificação: o aviso com a tela aberta continua funcionando */ });
  }, []);
  return null;
}
