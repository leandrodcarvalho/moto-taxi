"use client";

/// <reference types="google.maps" />

/** Chave do navegador (restrinja por domínio no Google Cloud). Sem ela, os mapas ficam ocultos. */
export const CHAVE_MAPS_NAVEGADOR = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? "";

/** Centro padrão: Avaré/SP. */
export const CENTRO_PADRAO = { lat: -23.0986, lng: -48.9258 };

let carregando: Promise<typeof google.maps> | null = null;

/** Carrega a Maps JavaScript API uma única vez. */
export function carregarGoogleMaps(): Promise<typeof google.maps> {
  if (!CHAVE_MAPS_NAVEGADOR) return Promise.reject(new Error("Mapa não configurado"));
  if (typeof window !== "undefined" && window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (carregando) return carregando;

  carregando = new Promise((resolve, reject) => {
    const cb = "__mapasProntos";
    (window as unknown as Record<string, () => void>)[cb] = () => resolve(window.google.maps);
    const s = document.createElement("script");
    s.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(CHAVE_MAPS_NAVEGADOR)}` +
      `&language=pt-BR&region=BR&loading=async&callback=${cb}`;
    s.async = true;
    s.onerror = () => { carregando = null; reject(new Error("Falha ao carregar o mapa")); };
    document.head.appendChild(s);
  });
  return carregando;
}

/** Ícone de marcador circular com uma letra, nas cores da marca. */
export function iconeLetra(g: typeof google.maps, cor: string): google.maps.Symbol {
  return {
    path: g.SymbolPath.CIRCLE,
    scale: 11,
    fillColor: cor,
    fillOpacity: 1,
    strokeColor: "#0a0f0a",
    strokeWeight: 2,
  };
}

/** Link para abrir a navegação no app de mapas do celular (gratuito, fora da API). */
export function linkNavegacao(destino: { lat: number | null; lng: number | null }, endereco: string): string {
  const alvo = destino.lat != null && destino.lng != null ? `${destino.lat},${destino.lng}` : endereco;
  return `https://www.google.com/maps/dir/?api=1&travelmode=two-wheeler&destination=${encodeURIComponent(alvo)}`;
}
