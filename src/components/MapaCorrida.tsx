"use client";

import { useEffect, useRef, useState } from "react";
import { CHAVE_MAPS_NAVEGADOR, CENTRO_PADRAO, carregarGoogleMaps, iconeLetra } from "@/lib/googleMaps";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { Corrida, Ponto } from "@/lib/tipos";

/**
 * Mapa da corrida: saída (A), destino (B) e o motorista em tempo real.
 * A posição chega pelo Realtime do Supabase (tabela posicoes_motorista).
 */
export function MapaCorrida({ corrida, motoristaId }: { corrida: Corrida; motoristaId: string | null }) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<google.maps.Map | null>(null);
  const moto = useRef<google.maps.Marker | null>(null);
  const [pronto, setPronto] = useState(false);
  const [posicao, setPosicao] = useState<(Ponto & { em: string }) | null>(null);

  const origem = corrida.origem_lat != null ? { lat: corrida.origem_lat, lng: corrida.origem_lng! } : null;
  const destino = corrida.destino_lat != null ? { lat: corrida.destino_lat, lng: corrida.destino_lng! } : null;

  // Monta o mapa com A e B.
  useEffect(() => {
    let vivo = true;
    carregarGoogleMaps().then((g) => {
      if (!vivo || !div.current) return;
      mapa.current = new g.Map(div.current, {
        center: origem ?? CENTRO_PADRAO, zoom: 14, disableDefaultUI: true, zoomControl: true, gestureHandling: "greedy",
      });
      if (origem) new g.Marker({ map: mapa.current, position: origem, label: { text: "A", fontWeight: "800" }, icon: iconeLetra(g, "#8ee000") });
      if (destino) new g.Marker({ map: mapa.current, position: destino, label: { text: "B", color: "#fff", fontWeight: "800" }, icon: iconeLetra(g, "#0b5d1e") });
      setPronto(true);
    }).catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corrida.id]);

  // Posição do motorista: leitura inicial + tempo real.
  useEffect(() => {
    if (!motoristaId) { setPosicao(null); return; }
    const supabase = criarClienteNavegador();
    supabase.from("posicoes_motorista").select("lat, lng, atualizado_em").eq("motorista_id", motoristaId).maybeSingle()
      .then(({ data }) => data && setPosicao({ lat: data.lat, lng: data.lng, em: data.atualizado_em }));
    const canal = supabase
      .channel(`posicao-${motoristaId}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "posicoes_motorista", filter: `motorista_id=eq.${motoristaId}` },
        (p) => {
          const n = p.new as { lat: number; lng: number; atualizado_em: string };
          if (n?.lat != null) setPosicao({ lat: n.lat, lng: n.lng, em: n.atualizado_em });
        })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [motoristaId]);

  // Move o marcador da moto e enquadra.
  useEffect(() => {
    const g = window.google?.maps;
    if (!g || !mapa.current || !pronto) return;
    if (!posicao) { moto.current?.setMap(null); moto.current = null; return; }
    if (!moto.current) {
      moto.current = new g.Marker({
        map: mapa.current, position: posicao, zIndex: 10,
        label: { text: "🏍️", fontSize: "20px" },
        icon: { path: g.SymbolPath.CIRCLE, scale: 16, fillColor: "#ffffff", fillOpacity: 1, strokeColor: "#0b5d1e", strokeWeight: 3 },
      });
      const b = new g.LatLngBounds();
      b.extend(posicao);
      if (origem) b.extend(origem);
      if (corrida.status === "em_andamento" && destino) b.extend(destino);
      mapa.current.fitBounds(b, 48);
    } else {
      moto.current.setPosition(posicao);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posicao, pronto]);

  if (!CHAVE_MAPS_NAVEGADOR || (!origem && !destino && !motoristaId)) return null;

  const minutos = posicao ? Math.round((Date.now() - new Date(posicao.em).getTime()) / 60000) : null;
  return (
    <div className="space-y-1">
      <div ref={div} className="h-64 w-full overflow-hidden rounded-xl border border-borda bg-fundo" />
      {motoristaId && (
        <p className="text-xs text-gray-600">
          {posicao
            ? `Posição do motorista atualizada ${minutos! <= 0 ? "agora" : `há ${minutos} min`}.`
            : "Aguardando a localização do motorista."}
        </p>
      )}
    </div>
  );
}
