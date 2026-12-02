"use client";

import { useEffect, useMemo, useState } from "react";
import { formatarReais } from "@/lib/preco";
import { dataHora } from "@/lib/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { Recusa } from "@/lib/tipos";

type RecusaAdmin = Recusa & {
  motorista: { nome_completo: string } | null;
  cliente: { nome_completo: string; telefone: string | null } | null;
};

/** Registro de recusas: data e hora, motorista e os dados da corrida recusada. */
export function RecusasAdmin({ empresaId }: { empresaId: string }) {
  const [recusas, setRecusas] = useState<RecusaAdmin[]>([]);
  const [motorista, setMotorista] = useState("");

  useEffect(() => {
    criarClienteNavegador()
      .from("recusas")
      .select("*, motorista:perfis!recusas_motorista_id_fkey(nome_completo), cliente:perfis!recusas_cliente_id_fkey(nome_completo, telefone)")
      .eq("empresa_id", empresaId)
      .order("recusada_em", { ascending: false })
      .limit(500)
      .then(({ data }) => setRecusas((data ?? []) as RecusaAdmin[]));
  }, [empresaId]);

  const porMotorista = useMemo(() => {
    const m = new Map<string, { nome: string; qtd: number }>();
    for (const r of recusas) {
      const atual = m.get(r.motorista_id) ?? { nome: r.motorista?.nome_completo ?? "?", qtd: 0 };
      atual.qtd += 1;
      m.set(r.motorista_id, atual);
    }
    return [...m.entries()].sort((a, b) => b[1].qtd - a[1].qtd);
  }, [recusas]);

  const lista = motorista ? recusas.filter((r) => r.motorista_id === motorista) : recusas;

  return (
    <div className="space-y-4">
      <div className="cartao flex flex-wrap items-center gap-3">
        <p className="font-bold">{lista.length} recusa(s)</p>
        <select className="campo w-auto py-1.5" value={motorista} onChange={(e) => setMotorista(e.target.value)}>
          <option value="">Todos os motoristas</option>
          {porMotorista.map(([id, { nome, qtd }]) => (
            <option key={id} value={id}>{nome} ({qtd})</option>
          ))}
        </select>
      </div>

      <div className="cartao overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-preto text-xs uppercase text-white">
            <tr>
              <th className="px-4 py-2">Recusada em</th>
              <th className="px-4 py-2">Motorista</th>
              <th className="px-4 py-2">Protocolo</th>
              <th className="px-4 py-2">Corrida</th>
              <th className="px-4 py-2">Motivo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {lista.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-2 whitespace-nowrap font-semibold">{dataHora(r.recusada_em)}</td>
                <td className="px-4 py-2">{r.motorista?.nome_completo}</td>
                <td className="px-4 py-2 font-mono">{r.protocolo}</td>
                <td className="px-4 py-2">
                  <p>{r.origem_endereco} → {r.destino_endereco}</p>
                  <p className="text-gray-600">
                    {formatarReais(Number(r.valor_estimado))} · {Number(r.distancia_km).toFixed(1)} km · Cliente {r.cliente?.nome_completo}
                  </p>
                  <p className="text-xs text-gray-600">
                    Pedida em {dataHora(r.solicitada_em)}
                    {r.atribuida_em && ` · direcionada em ${dataHora(r.atribuida_em)}`}
                  </p>
                </td>
                <td className="px-4 py-2">{r.motivo ?? <span className="text-gray-600">Não informado</span>}</td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-4 text-center text-gray-600">Nenhuma recusa registrada.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
