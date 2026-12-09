"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { comTempoLimite } from "@/lib/rede";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { AvisoRecargaInicial } from "./AvisoRecargaInicial";

const INTERVALO_MS = 20_000;

/**
 * Acompanhamento do cadastro depois do envio. Confere sozinho, a cada 20 segundos,
 * se a central já aprovou; quando aprovar, abre a tela de atender chamadas.
 */
export function Acompanhamento({
  usuarioId,
  situacaoInicial,
  motivoInicial,
  telefoneSuporte,
  aoCorrigir,
}: {
  usuarioId: string | null;
  situacaoInicial: string;
  motivoInicial: string | null;
  telefoneSuporte: string | null;
  aoCorrigir: () => void;
}) {
  const [situacao, setSituacao] = useState(situacaoInicial);
  const [motivo, setMotivo] = useState(motivoInicial);
  const [conferindo, setConferindo] = useState(false);
  const [conferidoEm, setConferidoEm] = useState<Date | null>(null);

  const conferir = useCallback(async () => {
    if (!usuarioId) return;
    setConferindo(true);
    try {
      const { data } = await comTempoLimite(
        criarClienteNavegador().from("motoristas").select("situacao, motivo_recusa").eq("perfil_id", usuarioId).maybeSingle(),
        15_000,
      );
      if (data) {
        setSituacao(data.situacao);
        setMotivo(data.motivo_recusa);
        if (data.situacao === "aprovado") window.location.href = "/motorista";
      }
      setConferidoEm(new Date());
    } catch {
      // Sem internet agora: tenta de novo na próxima rodada.
    } finally {
      setConferindo(false);
    }
  }, [usuarioId]);

  useEffect(() => {
    if (situacao !== "pendente") return;
    const t = setInterval(() => { if (document.visibilityState === "visible") conferir(); }, INTERVALO_MS);
    const aoVoltar = () => { if (document.visibilityState === "visible") conferir(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", aoVoltar); };
  }, [situacao, conferir]);

  if (situacao === "aprovado") {
    return (
      <section className="cartao space-y-3">
        <h1 className="titulo-marca text-3xl text-verde">Cadastro aprovado!</h1>
        <p>Abrindo a tela de atender chamadas...</p>
        <a href="/motorista" className="botao-destaque w-full">Atender chamadas</a>
      </section>
    );
  }

  if (situacao === "recusado") {
    return (
      <section className="cartao space-y-3 border-2 border-amarelo">
        <h1 className="titulo-marca text-3xl text-verde">Cadastro não aprovado</h1>
        <p>A central não aprovou seu cadastro de motorista.</p>
        {motivo && <p><strong>Motivo:</strong> {motivo}</p>}
        <p className="text-sm text-gray-600">Corrija o que foi pedido e envie de novo. Seus dados continuam preenchidos.</p>
        <button className="botao-destaque w-full" onClick={aoCorrigir}>Corrigir e reenviar</button>
        <Link href="/solicitar" className="botao-contorno w-full">Pedir uma corrida</Link>
      </section>
    );
  }

  const passos = [
    { texto: "Dados básicos e código confirmados", feito: true },
    { texto: "Endereço, CNH, moto e pagamento", feito: true },
    { texto: "Documentos enviados", feito: true },
    { texto: "Contrato aceito", feito: true },
    { texto: "Análise da central", feito: false },
  ];

  return (
    <section className="cartao space-y-4">
      <h1 className="titulo-marca text-3xl text-verde">Acompanhe seu cadastro</h1>
      <ol className="space-y-2">
        {passos.map((p) => (
          <li key={p.texto} className="flex items-center gap-2">
            <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold ${p.feito ? "bg-verde text-white" : "bg-amarelo text-preto"}`}>
              {p.feito ? "✓" : "…"}
            </span>
            <span className={p.feito ? "" : "font-bold"}>{p.texto}{!p.feito && ": aguardando"}</span>
          </li>
        ))}
      </ol>
      <AvisoRecargaInicial telefone={telefoneSuporte} />
      <p className="text-sm text-gray-600">
        Esta tela confere sozinha se o cadastro já foi aprovado. Quando for, abre a tela de atender chamadas.
        Você também pode fechar o app: ao voltar, é só entrar com o mesmo celular ou e-mail e senha.
      </p>
      <button className="botao-contorno w-full" disabled={conferindo || !usuarioId} onClick={conferir}>
        {conferindo ? "Conferindo..." : "Conferir agora"}
      </button>
      {conferidoEm && (
        <p className="text-center text-xs text-gray-500">
          Última conferência: {conferidoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
        </p>
      )}
      <Link href="/solicitar" className="botao-contorno w-full">Enquanto isso, pedir uma corrida</Link>
    </section>
  );
}
