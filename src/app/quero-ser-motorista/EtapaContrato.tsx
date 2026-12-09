"use client";

import { useState } from "react";
import { useEnvio } from "@/hooks/useEnvio";
import type { Etapa } from "./CadastroMotorista";
import { salvarEtapa } from "./api";

/**
 * Etapa 4: leitura do contrato. Aceitar envia o cadastro para a central;
 * não aceitar volta para a tela inicial (o cadastro fica salvo para continuar depois).
 */
export function EtapaContrato({
  contrato,
  aoConcluir,
}: {
  contrato: { texto: string; versao: number } | null;
  aoConcluir: (proxima: Etapa | "enviado") => void;
}) {
  const [li, setLi] = useState(false);
  const { enviando, erro, executar } = useEnvio("cadastro-motorista");

  function aceitar() {
    executar("etapa4-aceitar-contrato", async () => {
      const r = await salvarEtapa({ etapa: "contrato", aceito: true, versao: contrato?.versao ?? 0 });
      aoConcluir(r.proxima);
    });
  }

  if (!contrato) {
    return (
      <section className="cartao space-y-4">
        <h1 className="titulo-marca text-3xl text-verde">Tudo pronto</h1>
        <p>Seus dados e documentos foram salvos. Toque abaixo para enviar o cadastro para a central.</p>
        {erro && <p className="text-sm font-semibold text-red-700" role="alert">{erro}</p>}
        <button className="botao-destaque w-full" disabled={enviando} onClick={aceitar}>
          {enviando ? "Enviando..." : "Enviar cadastro para a central"}
        </button>
      </section>
    );
  }

  return (
    <section className="cartao space-y-4">
      <h1 className="titulo-marca text-3xl text-verde">Contrato do motorista</h1>
      <p className="text-sm text-gray-600">
        Leia o contrato abaixo (versão {contrato.versao}). Para ser motorista, é preciso aceitá-lo.
      </p>
      <div className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-borda bg-fundo p-4 text-sm">
        {contrato.texto}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={li} onChange={(e) => setLi(e.target.checked)} />
        Li e aceito o contrato. Entendo que o aceite fica registrado com data, hora e identificação do aparelho.
      </label>
      {erro && <p className="text-sm font-semibold text-red-700" role="alert">{erro}</p>}
      <button className="botao-destaque w-full" disabled={!li || enviando} onClick={aceitar}>
        {enviando ? "Enviando..." : "Aceitar contrato e enviar cadastro"}
      </button>
      <button
        type="button"
        className="botao-contorno w-full"
        disabled={enviando}
        onClick={() => { window.location.href = "/"; }}
      >
        Não aceito
      </button>
      <p className="text-center text-xs text-gray-600">
        Se não aceitar, você volta para a tela inicial. Seus dados ficam salvos e você pode voltar depois.
      </p>
    </section>
  );
}
