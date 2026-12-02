"use client";

import { useEffect, useRef, useState } from "react";
import { CENTRO_PADRAO, CHAVE_MAPS_NAVEGADOR, carregarGoogleMaps, iconeLetra } from "@/lib/googleMaps";
import type { Ponto } from "@/lib/tipos";

type Alvo = "origem" | "destino";

/** Endereço legível de um ponto (geocodificação reversa do Google). */
async function enderecoDoPonto(g: typeof google.maps, ponto: Ponto): Promise<string | null> {
  try {
    const r = await new g.Geocoder().geocode({ location: ponto });
    return r.results[0]?.formatted_address?.replace(/, Brasil$/, "") ?? null;
  } catch {
    return null;
  }
}

/**
 * Mapa para o cliente marcar origem e destino com um toque.
 * Os marcadores podem ser arrastados para ajustar o ponto.
 * O endereço do ponto marcado é preenchido pelo Geocoding do Google.
 */
export function MapaSelecao({
  origem,
  destino,
  perto,
  aoMarcar,
}: {
  origem: Ponto | null;
  destino: Ponto | null;
  /** Posição aproximada do cliente, para abrir o mapa na cidade dele. */
  perto: Ponto | null;
  aoMarcar: (alvo: Alvo, ponto: Ponto, endereco: string | null) => void;
}) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<google.maps.Map | null>(null);
  const marcadores = useRef<Partial<Record<Alvo, google.maps.Marker>>>({});
  const alvoRef = useRef<Alvo>("origem");
  const aoMarcarRef = useRef(aoMarcar);
  aoMarcarRef.current = aoMarcar;
  const [alvo, setAlvo] = useState<Alvo>("origem");
  const [erro, setErro] = useState<string | null>(null);
  alvoRef.current = alvo;
  const pertoRef = useRef(perto);
  pertoRef.current = perto;

  useEffect(() => {
    let vivo = true;
    carregarGoogleMaps()
      .then((g) => {
        if (!vivo || !div.current) return;
        mapa.current = new g.Map(div.current, {
          center: pertoRef.current ?? CENTRO_PADRAO,
          zoom: 14,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: "greedy",
        });
        mapa.current.addListener("click", async (e: google.maps.MapMouseEvent) => {
          if (!e.latLng) return;
          const ponto = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          const atual = alvoRef.current;
          aoMarcarRef.current(atual, ponto, await enderecoDoPonto(g, ponto));
          if (atual === "origem") setAlvo("destino");
        });
      })
      .catch((e: Error) => setErro(e.message));
    return () => { vivo = false; };
  }, []);

  // Quando a localização do cliente chega, leva o mapa até a cidade dele (se nada foi marcado ainda).
  useEffect(() => {
    if (perto && mapa.current && !origem && !destino) mapa.current.panTo(perto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perto]);

  // Mantém os marcadores em sincronia com os pontos escolhidos.
  useEffect(() => {
    const g = window.google?.maps;
    if (!g || !mapa.current) return;
    const pontos: Record<Alvo, Ponto | null> = { origem, destino };
    (["origem", "destino"] as Alvo[]).forEach((a) => {
      const p = pontos[a];
      const m = marcadores.current[a];
      if (!p) { m?.setMap(null); delete marcadores.current[a]; return; }
      if (m) m.setPosition(p);
      else {
        marcadores.current[a] = new g.Marker({
          map: mapa.current!,
          position: p,
          label: { text: a === "origem" ? "A" : "B", color: a === "origem" ? "#0a0f0a" : "#ffffff", fontWeight: "800" },
          icon: iconeLetra(g, a === "origem" ? "#8ee000" : "#0b5d1e"),
          draggable: true,
          title: a === "origem" ? "Arraste para ajustar a saída" : "Arraste para ajustar o destino",
        });
        const marcador = marcadores.current[a]!;
        marcador.addListener("dragend", async () => {
          const pos = marcador.getPosition();
          if (!pos) return;
          const ponto = { lat: pos.lat(), lng: pos.lng() };
          aoMarcarRef.current(a, ponto, await enderecoDoPonto(g, ponto));
        });
      }
    });
    if (origem && destino) {
      const b = new g.LatLngBounds();
      b.extend(origem); b.extend(destino);
      mapa.current.fitBounds(b, 48);
    } else if (origem || destino) {
      mapa.current.panTo((origem ?? destino)!);
    }
  }, [origem, destino]);

  if (!CHAVE_MAPS_NAVEGADOR) return null;

  function minhaLocalizacao() {
    if (!navigator.geolocation) return setErro("Localização indisponível neste aparelho");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const ponto = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        let endereco: string | null = null;
        try {
          endereco = await enderecoDoPonto(await carregarGoogleMaps(), ponto);
        } catch { /* mantém só a coordenada */ }
        aoMarcarRef.current("origem", ponto, endereco);
        setAlvo("destino");
      },
      () => setErro("Não foi possível obter sua localização"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 text-sm">
        {(["origem", "destino"] as Alvo[]).map((a) => (
          <button key={a} type="button" onClick={() => setAlvo(a)}
            className={`rounded-full px-3 py-1 font-bold ${alvo === a ? "bg-preto text-limao" : "bg-fundo text-verde"}`}>
            {a === "origem" ? "A · Marcar saída" : "B · Marcar destino"}
          </button>
        ))}
        <button type="button" onClick={minhaLocalizacao} className="rounded-full bg-fundo px-3 py-1 font-bold text-verde">
          📍 Estou aqui
        </button>
      </div>
      <div ref={div} className="h-64 w-full overflow-hidden rounded-xl border border-borda bg-fundo" />
      <p className="text-xs text-gray-600">Toque no mapa para marcar {alvo === "origem" ? "de onde você sai" : "para onde vai"}. Arraste os marcadores A e B para ajustar.</p>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}
