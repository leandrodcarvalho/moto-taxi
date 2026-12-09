"use client";

import { useEffect, useState } from "react";
import { Extrato } from "@/components/Extrato";
import { formatarReais } from "@/lib/preco";
import { criarClienteNavegador } from "@/lib/supabase/client";

/** Saldo pré-pago do motorista, com aviso de bloqueio e acesso ao extrato. */
export function SaldoMotorista({ motoristaId, versao }: { motoristaId: string; versao: number }) {
  const [saldo, setSaldo] = useState<number | null>(null);
  const [precisaSaldo, setPrecisaSaldo] = useState(true);
  const [verExtrato, setVerExtrato] = useState(false);

  useEffect(() => {
    criarClienteNavegador()
      .from("motoristas").select("saldo, categoria").eq("perfil_id", motoristaId).single()
      .then(({ data }) => {
        setSaldo(data ? Number(data.saldo) : null);
        // Motorista do ponto recebe corridas mesmo sem saldo.
        setPrecisaSaldo(data?.categoria !== "ponto");
      });
  }, [motoristaId, versao]);

  if (saldo === null) return null;
  const bloqueado = precisaSaldo && saldo <= 0;

  return (
    <section className={`cartao space-y-2 ${bloqueado ? "border-red-300 bg-red-50" : ""}`}>
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="rotulo">Meu saldo</p>
          <p className={`titulo-marca text-4xl ${bloqueado ? "text-red-700" : "text-verde"}`}>{formatarReais(saldo)}</p>
        </div>
        <button className="botao-contorno px-3 py-1.5 text-sm" onClick={() => setVerExtrato((v) => !v)}>
          {verExtrato ? "Fechar extrato" : "Ver extrato"}
        </button>
      </div>
      {bloqueado && (
        <p className="text-sm font-semibold text-red-800">
          Sem saldo: você não recebe novas corridas até fazer uma recarga com a central.
        </p>
      )}
      {verExtrato && <Extrato motoristaId={motoristaId} versao={versao} />}
    </section>
  );
}
