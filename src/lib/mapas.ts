import "server-only";
import type { Ponto } from "@/lib/tipos";

export type Rota = { distanciaKm: number; duracaoMin: number };
export type Local = string | Ponto;

const waypoint = (l: Local) =>
  typeof l === "string" ? { address: l } : { location: { latLng: { latitude: l.lat, longitude: l.lng } } };

/**
 * Distância real pelas ruas usando a Google Routes API.
 * Aceita endereço (completado com cidade/UF) ou coordenadas marcadas no mapa.
 */
export async function calcularRota(origem: Local, destino: Local): Promise<Rota> {
  const chave = process.env.GOOGLE_MAPS_API_KEY;
  if (!chave) throw new Error("GOOGLE_MAPS_API_KEY não configurada");

  const resposta = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": chave,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
    },
    body: JSON.stringify({
      origin: waypoint(origem),
      destination: waypoint(destino),
      travelMode: "TWO_WHEELER",
      languageCode: "pt-BR",
      regionCode: "BR",
    }),
    cache: "no-store",
  });

  if (!resposta.ok) throw new Error(`Routes API: ${resposta.status}`);
  const dados = await resposta.json();
  const rota = dados.routes?.[0];
  if (!rota) throw new Error("Rota não encontrada para esses endereços");

  return {
    distanciaKm: Math.round((rota.distanceMeters / 1000) * 100) / 100,
    duracaoMin: Math.ceil(parseInt(rota.duration, 10) / 60),
  };
}
