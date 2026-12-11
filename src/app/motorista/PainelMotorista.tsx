"use client";

import { useCallback, useEffect, useState } from "react";
import { Avaliacao } from "@/components/Avaliacao";
import { MediaNota } from "@/components/Estrelas";
import { StatusCorridaSelo } from "@/components/StatusCorrida";
import { Protocolo } from "@/components/Protocolo";
import { Trajeto } from "@/components/Trajeto";
import { useTempoRealCorridas } from "@/hooks/useTempoReal";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { MapaCorrida } from "@/components/MapaCorrida";
import { linkNavegacao } from "@/lib/googleMaps";
import type { Corrida } from "@/lib/tipos";
import { Disponibilidade } from "./Disponibilidade";
import { OfertaChamada } from "./OfertaChamada";
import { useCompartilharPosicao } from "./useCompartilharPosicao";
import { RecusarCorrida } from "./RecusarCorrida";
import { SaldoMotorista } from "./SaldoMotorista";
import { MinhasRecusas } from "./MinhasRecusas";
import { MensagensCorrida } from "@/components/MensagensCorrida";

// O telefone do cliente não é mostrado ao motorista: o contato é pelas mensagens da corrida.
type Cliente = { nome_completo: string };
type CorridaMotorista = Corrida & { cliente: Cliente | null; mediaCliente: number | null; avaliada: boolean };

export function PainelMotorista({
  motoristaId,
  controleSaldo,
  distribuicaoAutomatica,
}: {
  motoristaId: string;
  controleSaldo: boolean;
  distribuicaoAutomatica: boolean;
}) {
  const supabase = criarClienteNavegador();
  const [corridas, setCorridas] = useState<CorridaMotorista[]>([]);
  const [versao, setVersao] = useState(0);
  const [disponivel, setDisponivel] = useState(false);
  const [avisos, setAvisos] = useState<(Corrida & { cliente: Cliente | null })[]>([]);
  const emAtendimento = corridas.some((c) => c.status === "atribuida" || c.status === "em_andamento");

  // Compartilha a localização enquanto está disponível ou atendendo, para o mapa do cliente e a distribuição.
  const posicao = useCompartilharPosicao(disponivel || emAtendimento);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("corridas")
      .select("*, cliente:perfis!corridas_cliente_id_fkey(nome_completo)")
      .eq("motorista_id", motoristaId)
      .in("status", ["atribuida", "em_andamento", "concluida", "cancelada"])
      .order("solicitada_em", { ascending: false })
      .limit(20);

    const { data: feitas } = await supabase
      .from("avaliacoes").select("corrida_id").eq("avaliador_id", motoristaId);
    const avaliadas = new Set((feitas ?? []).map((a) => a.corrida_id));

    const todas = (data ?? []) as (Corrida & { cliente: Cliente | null })[];
    // Corrida cancelada pelo cliente (ou pela central) que o motorista ainda não viu vira aviso.
    setAvisos(todas.filter((c) => c.status === "cancelada" && c.cancelada_por !== "motorista" && !c.aviso_motorista_visto));
    const lista = todas.filter((c) => c.status !== "cancelada");
    const comMedia = await Promise.all(
      lista
        .filter((c) => c.status !== "concluida" || !avaliadas.has(c.id))
        .map(async (c) => {
          const { data: media } = await supabase.rpc("media_avaliacao", { p_perfil: c.cliente_id });
          return { ...c, mediaCliente: media, avaliada: avaliadas.has(c.id) };
        }),
    );
    setCorridas(comMedia);
    setVersao((v) => v + 1);
  }, [supabase, motoristaId]);

  useEffect(() => { carregar(); }, [carregar]);
  useTempoRealCorridas(`motorista-${motoristaId}`, `motorista_id=eq.${motoristaId}`, carregar);

  async function acao(fn: "iniciar_corrida" | "finalizar_corrida", id: string) {
    const { error } = await supabase.rpc(fn, { p_corrida: id });
    if (error) alert(error.message);
    carregar();
  }

  async function fecharAviso(id: string) {
    await supabase.rpc("fechar_aviso_cancelamento", { p_corrida: id });
    carregar();
  }

  const aviso = avisos[0];

  return (
    <div className="space-y-4">
      {aviso && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="alertdialog" aria-modal="true">
          <div className="cartao w-full max-w-md space-y-3 border-red-300">
            <p className="titulo-marca text-2xl text-red-700">Corrida cancelada</p>
            <p>
              {aviso.cancelada_por === "central" ? "A central" : `O cliente${aviso.cliente?.nome_completo ? ` ${aviso.cliente.nome_completo}` : ""}`}{" "}
              cancelou a corrida <strong>{aviso.protocolo}</strong>.
            </p>
            {aviso.motivo_cancelamento && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                <strong>Motivo:</strong> {aviso.motivo_cancelamento}
              </p>
            )}
            <button className="botao w-full" onClick={() => fecharAviso(aviso.id)}>Fechar</button>
          </div>
        </div>
      )}
      {controleSaldo && <SaldoMotorista motoristaId={motoristaId} versao={versao} />}
      {distribuicaoAutomatica && (
        <Disponibilidade motoristaId={motoristaId} aoMudar={setDisponivel} erroPosicao={posicao.erro}
          posicaoNegada={posicao.negada} />
      )}
      <OfertaChamada motoristaId={motoristaId} aoAceitar={carregar} />
      <h1 className="titulo-marca text-3xl text-verde">Minhas corridas</h1>
      {corridas.length === 0 && (
        <p className="cartao text-center text-gray-600">
          {distribuicaoAutomatica
            ? "Nenhuma corrida no momento. Fique disponível para receber chamadas."
            : "Nenhuma corrida no momento. Aguarde o administrador."}
        </p>
      )}

      {corridas.map((c) => (
        <article key={c.id} className="cartao space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-lg font-bold">{c.cliente?.nome_completo}</p>
            <StatusCorridaSelo status={c.status} paraMotorista />
          </div>
          <Protocolo numero={c.protocolo} />
          <MediaNota media={c.mediaCliente} />
          <Trajeto corrida={c} paraMotorista />
          {(c.status === "atribuida" || c.status === "em_andamento") && (
            <>
              <MapaCorrida corrida={c} motoristaId={motoristaId} />
              <a
                className="botao w-full"
                target="_blank"
                rel="noreferrer"
                href={c.status === "atribuida"
                  ? linkNavegacao({ lat: c.origem_lat, lng: c.origem_lng }, c.origem_endereco)
                  : linkNavegacao({ lat: c.destino_lat, lng: c.destino_lng }, c.destino_endereco)}
              >
                {c.status === "atribuida" ? "Rota para o cliente" : "Rota para o destino"}
              </a>
              <MensagensCorrida corridaId={c.id} usuarioId={motoristaId} outro="cliente" />
            </>
          )}

          {c.status === "atribuida" && (
            <>
              <button className="botao-destaque w-full" onClick={() => acao("iniciar_corrida", c.id)}>
                Iniciar atendimento
              </button>
              <RecusarCorrida corridaId={c.id} aoRecusar={carregar} />
            </>
          )}
          {c.status === "em_andamento" && (
            <button className="botao w-full" onClick={() => acao("finalizar_corrida", c.id)}>
              Finalizar atendimento
            </button>
          )}
          {c.status === "concluida" && !c.avaliada && (
            <Avaliacao corridaId={c.id} titulo="Avalie o cliente" aoAvaliar={carregar} />
          )}
        </article>
      ))}

      <MinhasRecusas motoristaId={motoristaId} versao={versao} />
    </div>
  );
}
