"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MediaNota } from "@/components/Estrelas";
import { Protocolo } from "@/components/Protocolo";
import { Trajeto } from "@/components/Trajeto";
import { useTempoRealCorridas } from "@/hooks/useTempoReal";
import { formatarReais } from "@/lib/preco";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { valorDoMotorista, type Corrida } from "@/lib/tipos";
import { avisarChamada, tocarChamada } from "./avisos";

type Oferta = Corrida & { cliente: { nome_completo: string } | null; media: number | null };

/** Chamada oferecida a este motorista pela distribuição automática: aceitar ou recusar a tempo. */
export function OfertaChamada({ motoristaId, aoAceitar }: { motoristaId: string; aoAceitar: () => void }) {
  const supabase = criarClienteNavegador();
  const [oferta, setOferta] = useState<Oferta | null>(null);
  const [restante, setRestante] = useState(0);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const avisada = useRef<string | null>(null);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("corridas")
      .select("*, cliente:perfis!corridas_cliente_id_fkey(nome_completo)")
      .eq("ofertada_para", motoristaId)
      .eq("status", "solicitada")
      .gt("oferta_expira_em", new Date().toISOString())
      .order("oferta_expira_em")
      .limit(1)
      .maybeSingle();
    if (!data) { setOferta(null); setRestante(0); return; }
    const { data: media } = await supabase.rpc("media_avaliacao", { p_perfil: data.cliente_id });
    const nova = { ...(data as Corrida & { cliente: { nome_completo: string } | null }), media };
    setOferta(nova);
    setRestante(Math.max(0, Math.round((new Date(nova.oferta_expira_em!).getTime() - Date.now()) / 1000)));
    if (avisada.current !== nova.id) {
      avisada.current = nova.id;
      setRecusando(false); setMotivo(""); setErro(null);
      avisarChamada("Nova chamada de moto-táxi", `${formatarReais(valorDoMotorista(nova))} · ${nova.origem_endereco}`);
    }
  }, [supabase, motoristaId]);

  useEffect(() => { carregar(); }, [carregar]);
  useTempoRealCorridas(`oferta-${motoristaId}`, `ofertada_para=eq.${motoristaId}`, carregar);

  // Contagem regressiva; também verifica de tempos em tempos (caso o tempo real falhe).
  useEffect(() => {
    const t = setInterval(() => {
      if (oferta?.oferta_expira_em) {
        const s = Math.max(0, Math.round((new Date(oferta.oferta_expira_em).getTime() - Date.now()) / 1000));
        setRestante(s);
        if (s === 0) { supabase.rpc("processar_ofertas").then(carregar); }
      }
    }, 1000);
    const v = setInterval(carregar, 15000);
    return () => { clearInterval(t); clearInterval(v); };
  }, [oferta, carregar, supabase]);

  // O som da chamada fica tocando enquanto ela está disponível para aceitar ou recusar.
  const tocando = !!oferta && restante > 0;
  const idOferta = oferta?.id;
  useEffect(() => {
    if (!tocando || !idOferta) return;
    return tocarChamada();
  }, [tocando, idOferta]);

  if (!oferta) return null;

  async function aceitar() {
    setErro(null);
    const { error } = await supabase.rpc("aceitar_oferta", { p_corrida: oferta!.id });
    if (error) { setErro(error.message); carregar(); return; }
    setOferta(null);
    aoAceitar();
  }

  async function recusar() {
    setErro(null);
    const { error } = await supabase.rpc("recusar_oferta", { p_corrida: oferta!.id, p_motivo: motivo.trim() || null });
    if (error) setErro(error.message);
    setOferta(null);
    carregar();
  }

  return (
    <section className="cartao space-y-3 border-2 border-limao shadow-lg ring-4 ring-limao/30" aria-live="assertive">
      <div className="flex items-center justify-between">
        <h2 className="titulo-marca text-3xl text-verde">Nova chamada!</h2>
        <span className="rounded-full bg-preto px-3 py-1 font-mono text-lg font-bold text-limao">{restante}s</span>
      </div>
      <p className="font-bold">{oferta.cliente?.nome_completo}</p>
      <MediaNota media={oferta.media} />
      <Protocolo numero={oferta.protocolo} />
      <Trajeto corrida={oferta} paraMotorista />
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      {!recusando ? (
        <div className="grid grid-cols-2 gap-2">
          <button className="botao-contorno border-red-700 text-red-700 hover:bg-red-700" onClick={() => setRecusando(true)}>
            Recusar
          </button>
          <button className="botao-destaque" onClick={aceitar}>Aceitar</button>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea className="campo" rows={2} placeholder="Motivo (opcional)" value={motivo}
            onChange={(e) => setMotivo(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <button className="botao-contorno" onClick={() => setRecusando(false)}>Voltar</button>
            <button className="botao bg-red-700 hover:bg-red-800" onClick={recusar}>Confirmar recusa</button>
          </div>
        </div>
      )}
    </section>
  );
}
