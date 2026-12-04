import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Millênio Mobilidade",
    short_name: "Millênio",
    description: "Chame um moto-táxi em Avaré/SP. Tradição e confiança em todos os destinos!",
    start_url: "/auth/redirecionar",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0f0a",
    theme_color: "#0b5d1e",
    lang: "pt-BR",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/icone-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icones/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
