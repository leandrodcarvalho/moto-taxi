"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { formatarReais } from "@/lib/preco";
import type { Recusa } from "@/lib/tipos";
import { dataHora } from "@/lib/datas";

/** Histórico das corridas que o próprio motorista recusou. */
export function MinhasRecusas({ motoristaId, versao }: { motoristaId: string; versao: number }) {
  const [recusas, setRecusas] = useState<Recusa[]>([]);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    criarClienteNavegador()
      .from("recusas").select("*").eq("motorista_id", motoristaId)
      .order("recusada_em", { ascending: false }).limit(30)
      .then(({ data }) => setRecusas((data ?? []) as Recusa[]));
  }, [motoristaId, versao, aberto]);

  return (
    <section className="cartao space-y-2">
      <button className="flex w-full items-center justify-between font-bold text-verde" onClick={() => setAberto((v) => !v)}>
        Minhas recusas <span>{aberto ? "▲" : "▼"}</span>
      </button>
      {aberto && recusas.length === 0 && <p className="text-sm text-gray-600">Nenhuma recusa registrada.</p>}
      {aberto && (
        <ul className="divide-y divide-borda text-sm">
          {recusas.map((r) => (
            <li key={r.id} className="py-2">
              <p className="font-semibold">{dataHora(r.recusada_em)} · Protocolo {r.protocolo}</p>
              <p className="text-gray-600">{r.origem_endereco} → {r.destino_endereco} · {formatarReais(Number(r.valor_estimado))}</p>
              {r.motivo && <p className="text-gray-600">Motivo: {r.motivo}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
