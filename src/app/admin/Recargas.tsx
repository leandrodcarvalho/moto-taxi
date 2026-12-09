"use client";

import { useCallback, useEffect, useState } from "react";
import { formatarReais } from "@/lib/preco";
import { dataHora } from "@/lib/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";

type Recarga = {
  id: string;
  valor: number;
  descricao: string;
  forma_pagamento: string | null;
  criado_em: string;
  motoristas: { perfis: { nome_completo: string } | null } | null;
};

function mesAtual() {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD
  return hoje.slice(0, 7);
}

/** Primeiro instante do mês (AAAA-MM) e do mês seguinte, no horário de Brasília. */
function limitesDoMes(mes: string) {
  const [ano, m] = mes.split("-").map(Number);
  const proximo = m === 12 ? `${ano + 1}-01` : `${ano}-${String(m + 1).padStart(2, "0")}`;
  return { inicio: `${mes}-01T00:00:00-03:00`, fim: `${proximo}-01T00:00:00-03:00` };
}

/** Recargas de saldo recebidas dos motoristas, mês a mês (abre no mês atual). */
export function Recargas({ empresaId }: { empresaId: string }) {
  const supabase = criarClienteNavegador();
  const [mes, setMes] = useState(mesAtual());
  const [recargas, setRecargas] = useState<Recarga[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const { inicio, fim } = limitesDoMes(mes);
    const { data, error } = await supabase
      .from("movimentacoes_saldo")
      .select("id, valor, descricao, forma_pagamento, criado_em, motoristas(perfis(nome_completo))")
      .eq("empresa_id", empresaId)
      .eq("tipo", "recarga")
      .gte("criado_em", inicio)
      .lt("criado_em", fim)
      .order("criado_em", { ascending: false })
      .limit(2000);
    setErro(error?.message ?? null);
    setRecargas((data ?? []) as unknown as Recarga[]);
    setCarregando(false);
  }, [supabase, empresaId, mes]);

  useEffect(() => { carregar(); }, [carregar]);

  const total = recargas.reduce((s, r) => s + Number(r.valor), 0);
  const motoristas = new Set(recargas.map((r) => r.motoristas?.perfis?.nome_completo ?? r.id)).size;

  return (
    <div className="space-y-4">
      <div className="cartao flex flex-wrap items-end justify-between gap-3">
        <h2 className="titulo-marca text-3xl text-verde">Recargas</h2>
        <div>
          <label className="rotulo" htmlFor="mes-recargas">Mês</label>
          <input id="mes-recargas" type="month" className="campo w-auto py-1.5" value={mes}
            onChange={(e) => setMes(e.target.value || mesAtual())} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Cartao rotulo="Recebido em recargas no mês" valor={formatarReais(total)} />
        <Cartao rotulo="Quantidade de recargas" valor={String(recargas.length)} />
        <Cartao rotulo="Motoristas que recarregaram" valor={String(motoristas)} />
      </div>

      {erro && <p className="text-sm text-red-700">{erro}</p>}

      <div className="cartao overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-preto text-xs uppercase text-white">
            <tr>
              <th className="px-4 py-2">Data</th>
              <th className="px-4 py-2">Motorista</th>
              <th className="px-4 py-2">Forma</th>
              <th className="px-4 py-2">Descrição</th>
              <th className="px-4 py-2 text-right">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {recargas.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2 whitespace-nowrap">{dataHora(r.criado_em)}</td>
                <td className="px-4 py-2 font-semibold">{r.motoristas?.perfis?.nome_completo ?? "—"}</td>
                <td className="px-4 py-2">{r.forma_pagamento ?? "—"}</td>
                <td className="px-4 py-2">{r.descricao}</td>
                <td className="px-4 py-2 text-right font-semibold whitespace-nowrap text-verde">{formatarReais(Number(r.valor))}</td>
              </tr>
            ))}
            {!carregando && recargas.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-4 text-center text-gray-600">Nenhuma recarga neste mês.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-600">Para lançar uma recarga, use a seção “Saldo dos motoristas”.</p>
    </div>
  );
}

function Cartao({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="cartao">
      <p className="rotulo">{rotulo}</p>
      <p className="titulo-marca text-3xl text-verde">{valor}</p>
    </div>
  );
}
