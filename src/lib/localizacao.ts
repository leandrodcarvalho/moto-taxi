"use client";

import type { Ponto } from "@/lib/tipos";

let pedido: Promise<Ponto | null> | null = null;

/**
 * Posição aproximada do aparelho, pedida uma única vez por visita.
 * Serve para priorizar sugestões de endereço e centralizar o mapa na cidade do cliente.
 * Retorna null se o cliente negar a permissão ou o aparelho não responder.
 */
export function obterLocalizacaoAproximada(): Promise<Ponto | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  if (pedido) return pedido;
  pedido = new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 },
    );
  });
  return pedido;
}
