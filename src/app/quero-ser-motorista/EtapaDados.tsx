"use client";

import { CamposFichaMotorista } from "@/components/FichaMotorista";
import { useEnvio } from "@/hooks/useEnvio";
import type { Etapa, FichaCadastro } from "./CadastroMotorista";
import { salvarEtapa } from "./api";

/** Etapa 2: endereço, CNH, dados da moto e formas de pagamento aceitas. */
export function EtapaDados({
  ficha,
  aoConcluir,
}: {
  ficha?: FichaCadastro;
  aoConcluir: (proxima: Etapa | "enviado") => void;
}) {
  const { enviando, erro, setErro, executar } = useEnvio("cadastro-motorista");

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const formas = f.getAll("formas_pagamento").map(String);
    if (!formas.length) return setErro("Marque pelo menos uma forma de pagamento que você aceita.");
    const campos = ["endereco", "endereco_lat", "endereco_lng", "cnh_numero", "cnh_categoria", "cnh_validade",
      "marca", "modelo", "moto_ano", "cor", "placa", "moto_renavam"];
    const corpo: Record<string, unknown> = { etapa: "dados", formas_pagamento: formas };
    for (const c of campos) corpo[c] = String(f.get(c) ?? "");

    executar("etapa2-salvar", async () => {
      const r = await salvarEtapa(corpo);
      aoConcluir(r.proxima);
    });
  }

  return (
    <form onSubmit={enviar} className="cartao space-y-4">
      <div>
        <h1 className="titulo-marca text-3xl text-verde">Seus dados de motorista</h1>
        <p className="mt-1 text-sm text-gray-600">
          Agora informe seu endereço, a CNH, os dados da moto e as formas de pagamento que você aceita.
        </p>
      </div>
      {ficha?.situacao === "recusado" && ficha.motivo_recusa && (
        <p className="rounded-xl border-2 border-amarelo bg-amarelo/10 p-3 text-sm">
          <strong>O que a central pediu para corrigir:</strong> {ficha.motivo_recusa}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <CamposFichaMotorista ficha={ficha} completa secoes={["endereco", "cnh", "moto", "pagamento"]} />
      </div>
      {erro && <p className="text-sm font-semibold text-red-700" role="alert">{erro}</p>}
      <button className="botao-destaque w-full" disabled={enviando}>
        {enviando ? "Salvando..." : "Salvar e continuar"}
      </button>
    </form>
  );
}
