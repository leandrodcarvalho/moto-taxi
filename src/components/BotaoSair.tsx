"use client";

import { desativarNotificacoes, tokenGuardado } from "@/lib/appNativo";
import { criarClienteNavegador } from "@/lib/supabase/client";

/** "Sair": no app do celular, antes desliga os avisos deste aparelho. */
export function BotaoSair() {
  return (
    <form
      action="/auth/sair"
      method="post"
      onSubmit={async (e) => {
        const token = tokenGuardado();
        if (!token) return;
        e.preventDefault();
        const form = e.currentTarget;
        await criarClienteNavegador().rpc("remover_dispositivo", { p_token: token }).then(() => {}, () => {});
        await desativarNotificacoes();
        form.submit();
      }}
    >
      <button className="text-xs underline opacity-80 hover:opacity-100">Sair</button>
    </form>
  );
}
