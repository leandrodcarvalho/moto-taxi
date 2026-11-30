"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { ConfigEmpresa } from "@/lib/tipos";
import { PainelAdmin } from "./PainelAdmin";
import { SaldoMotoristas } from "./SaldoMotoristas";
import { ContasFinanceiro } from "./ContasFinanceiro";
import { RecusasAdmin } from "./RecusasAdmin";
import { Configuracoes } from "./Configuracoes";

const SECOES = ["Corridas", "Saldo dos motoristas", "Contas a receber e a pagar", "Recusas", "Configurações"] as const;
type Secao = (typeof SECOES)[number];

export function AdminAbas({ empresaId, configInicial }: { empresaId: string; configInicial: ConfigEmpresa }) {
  const [secao, setSecao] = useState<Secao>("Corridas");
  const [config, setConfig] = useState(configInicial);

  const recarregarConfig = useCallback(async () => {
    const { data } = await criarClienteNavegador()
      .from("empresas")
      .select("telefone_suporte, horario_suporte, controle_saldo, desconto_percentual, desconto_fixo")
      .eq("id", empresaId)
      .single<ConfigEmpresa>();
    if (data) setConfig(data);
  }, [empresaId]);

  useEffect(() => { recarregarConfig(); }, [recarregarConfig]);

  return (
    <div className="space-y-6">
      <nav className="flex gap-2 overflow-x-auto border-b-2 border-borda pb-2" aria-label="Seções da administração">
        {SECOES.map((s) => (
          <button
            key={s}
            onClick={() => setSecao(s)}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold ${secao === s ? "bg-preto text-limao" : "text-verde hover:bg-white"}`}
          >
            {s}
          </button>
        ))}
      </nav>

      {secao === "Corridas" && <PainelAdmin empresaId={empresaId} controleSaldo={config.controle_saldo} />}
      {secao === "Saldo dos motoristas" && <SaldoMotoristas empresaId={empresaId} config={config} />}
      {secao === "Contas a receber e a pagar" && <ContasFinanceiro empresaId={empresaId} />}
      {secao === "Recusas" && <RecusasAdmin empresaId={empresaId} />}
      {secao === "Configurações" && <Configuracoes config={config} aoSalvar={recarregarConfig} />}
    </div>
  );
}
