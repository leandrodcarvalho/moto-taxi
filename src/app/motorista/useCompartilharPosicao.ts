"use client";

import { useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

const INTERVALO_MS = 10000;
/** Mesmo parado, reenvia a posição de tempos em tempos para o app saber que a localização está ligada. */
const REENVIO_MS = 60000;

type Coordenadas = { lat: number; lng: number; precisao: number };

/** Envia uma posição para o banco (a chamada só sai com `await`/`.then`). */
export async function enviarPosicao(p: Coordenadas) {
  const { error } = await criarClienteNavegador().rpc("atualizar_posicao", {
    p_lat: p.lat,
    p_lng: p.lng,
    p_precisao: Math.round(p.precisao),
  });
  return error;
}

/** Pega a localização atual uma vez (pede a permissão, se preciso). */
export function obterPosicaoAtual(): Promise<Coordenadas> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Este aparelho não informa a localização."));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, precisao: pos.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? "Permita o acesso à localização nas configurações do celular para ficar disponível."
        : "Não foi possível obter sua localização. Confira se o GPS está ligado e tente de novo.")),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
  });
}

/**
 * Envia a posição do motorista (no máximo a cada 10 s, e pelo menos a cada 1 min) enquanto
 * `ativo` for verdadeiro. `negada` fica verdadeiro se o motorista bloquear a localização.
 */
export function useCompartilharPosicao(ativo: boolean) {
  const [erro, setErro] = useState<string | null>(null);
  const [negada, setNegada] = useState(false);
  const ultimoEnvio = useRef(0);
  const ultima = useRef<Coordenadas | null>(null);

  useEffect(() => {
    if (!ativo) return;
    if (!("geolocation" in navigator)) { setErro("Este aparelho não informa a localização."); return; }
    const enviar = (p: Coordenadas) => {
      ultimoEnvio.current = Date.now();
      enviarPosicao(p);
    };
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setErro(null);
        setNegada(false);
        ultima.current = { lat: pos.coords.latitude, lng: pos.coords.longitude, precisao: pos.coords.accuracy };
        if (Date.now() - ultimoEnvio.current < INTERVALO_MS) return;
        enviar(ultima.current);
      },
      (e) => {
        setNegada(e.code === e.PERMISSION_DENIED);
        setErro(e.code === e.PERMISSION_DENIED
          ? "A localização foi bloqueada. Sem ela você não recebe chamadas."
          : "Não foi possível obter sua localização.");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    const t = setInterval(() => {
      if (ultima.current && Date.now() - ultimoEnvio.current >= REENVIO_MS) enviar(ultima.current);
    }, 15000);
    return () => { navigator.geolocation.clearWatch(id); clearInterval(t); };
  }, [ativo]);

  return { erro, negada };
}
