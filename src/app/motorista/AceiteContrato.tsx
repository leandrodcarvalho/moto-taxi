"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Leitura e aceite eletrônico do contrato do motorista (data, hora, IP e aparelho ficam registrados). */
export function AceiteContrato({ texto, versao }: { texto: string; versao: number }) {
  const router = useRouter();
  const [li, setLi] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function aceitar() {
    setErro(null);
    setEnviando(true);
    const r = await fetch("/api/contrato/aceitar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versao }),
    });
    setEnviando(false);
    if (!r.ok) return setErro((await r.json()).erro ?? "Não foi possível registrar o aceite");
    router.refresh();
  }

  return (
    <section className="cartao space-y-4">
      <h1 className="titulo-marca text-3xl text-verde">Contrato do motorista</h1>
      <p className="text-sm text-gray-600">
        Leia o contrato abaixo (versão {versao}). Para receber corridas, é preciso aceitá-lo.
      </p>
      <div className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-borda bg-fundo p-4 text-sm">
        {texto}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={li} onChange={(e) => setLi(e.target.checked)} />
        Li e aceito o contrato. Entendo que o aceite fica registrado com data, hora e identificação do aparelho.
      </label>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <button className="botao-destaque w-full" disabled={!li || enviando} onClick={aceitar}>
        {enviando ? "Registrando..." : "Aceitar contrato"}
      </button>
    </section>
  );
}
