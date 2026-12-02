"use client";

import { useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

const INTERVALO_MS = 10000;

/** Envia a posição do motorista (no máximo a cada 10 s) enquanto `ativo` for verdadeiro. */
export function useCompartilharPosicao(ativo: boolean) {
  const [erro, setErro] = useState<string | null>(null);
  const ultimoEnvio = useRef(0);

  useEffect(() => {
    if (!ativo) return;
    if (!("geolocation" in navigator)) { setErro("Este aparelho não informa a localização."); return; }
    const supabase = criarClienteNavegador();
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setErro(null);
        const agora = Date.now();
        if (agora - ultimoEnvio.current < INTERVALO_MS) return;
        ultimoEnvio.current = agora;
        supabase.rpc("atualizar_posicao", {
          p_lat: pos.coords.latitude,
          p_lng: pos.coords.longitude,
          p_precisao: Math.round(pos.coords.accuracy),
        });
      },
      (e) => setErro(e.code === e.PERMISSION_DENIED
        ? "Permita o acesso à localização para o cliente acompanhar você no mapa."
        : "Não foi possível obter sua localização."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [ativo]);

  return { erro };
}
