"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { formatarReais } from "@/lib/preco";
import { dataHora } from "@/lib/datas";
import { ROTULO_MOVIMENTACAO, type Movimentacao } from "@/lib/tipos";

/** Extrato auditável: cada recarga, desconto e ajuste com data, hora e saldo após o lançamento. */
export function Extrato({ motoristaId, versao = 0 }: { motoristaId: string; versao?: number }) {
  const [itens, setItens] = useState<Movimentacao[] | null>(null);

  useEffect(() => {
    criarClienteNavegador()
      .from("movimentacoes_saldo").select("*").eq("motorista_id", motoristaId)
      .order("criado_em", { ascending: false }).limit(100)
      .then(({ data }) => setItens((data ?? []) as Movimentacao[]));
  }, [motoristaId, versao]);

  if (!itens) return <p className="text-sm text-gray-600">Carregando extrato...</p>;
  if (itens.length === 0) return <p className="text-sm text-gray-600">Nenhuma movimentação ainda.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-gray-600">
          <tr>
            <th className="py-1 pr-2">Data e hora</th>
            <th className="py-1 pr-2">Lançamento</th>
            <th className="py-1 pr-2 text-right">Valor</th>
            <th className="py-1 text-right">Saldo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-borda">
          {itens.map((m) => (
            <tr key={m.id}>
              <td className="py-1.5 pr-2 whitespace-nowrap">{dataHora(m.criado_em)}</td>
              <td className="py-1.5 pr-2">
                <span className="font-semibold">{ROTULO_MOVIMENTACAO[m.tipo]}</span> · {m.descricao}
                {m.forma_pagamento && <span className="text-gray-600"> ({m.forma_pagamento})</span>}
              </td>
              <td className={`py-1.5 pr-2 text-right font-semibold whitespace-nowrap ${Number(m.valor) < 0 ? "text-red-700" : "text-verde"}`}>
                {Number(m.valor) > 0 ? "+" : ""}{formatarReais(Number(m.valor))}
              </td>
              <td className="py-1.5 text-right whitespace-nowrap">{formatarReais(Number(m.saldo_apos))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
