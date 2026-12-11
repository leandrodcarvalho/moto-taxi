"use client";

import { useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

/**
 * Botão "Cancelar a corrida" do motorista: a corrida é encerrada, o cliente é avisado
 * (sem custo) e o cancelamento fica registrado em "Recusas".
 */
export function RecusarCorrida({ corridaId, aoRecusar }: { corridaId: string; aoRecusar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (!aberto) {
    return (
      <button className="botao-perigo w-full" onClick={() => setAberto(true)}>
        Cancelar a corrida
      </button>
    );
  }

  async function recusar() {
    setErro(null);
    setEnviando(true);
    const { error } = await criarClienteNavegador().rpc("motorista_cancelar_corrida", {
      p_corrida: corridaId,
      p_motivo: motivo.trim() || null,
    });
    setEnviando(false);
    if (error) return setErro(error.message);
    setAberto(false);
    aoRecusar();
  }

  return (
    <div className="space-y-2 rounded-xl bg-red-50 p-3">
      <p className="text-sm font-bold text-red-800">Cancelar esta corrida?</p>
      <p className="text-xs text-red-800">A corrida é encerrada, o cliente é avisado e o cancelamento fica registrado como recusa, com data e hora.</p>
      <textarea className="campo" rows={2} placeholder="Motivo (opcional)" value={motivo}
        onChange={(e) => setMotivo(e.target.value)} />
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex gap-2">
        <button className="botao-contorno flex-1" onClick={() => setAberto(false)} disabled={enviando}>Voltar</button>
        <button className="botao-perigo flex-1" onClick={recusar} disabled={enviando}>
          {enviando ? "Enviando..." : "Confirmar cancelamento"}
        </button>
      </div>
    </div>
  );
}
