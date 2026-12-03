"use client";

import { useEffect, useState } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Botão "Instalar app": Android/Chrome usa o convite do navegador; iPhone mostra o passo a passo. */
export function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [ios, setIos] = useState(false);
  const [instalado, setInstalado] = useState(true);
  const [ajuda, setAjuda] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // Dentro do app da loja não faz sentido oferecer a instalação.
    setInstalado(standalone || /MillenioApp/.test(navigator.userAgent));
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const aoConvidar = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar); };
    window.addEventListener("beforeinstallprompt", aoConvidar);
    return () => window.removeEventListener("beforeinstallprompt", aoConvidar);
  }, []);

  if (instalado || (!evento && !ios)) return null;

  return (
    <div className="space-y-2">
      <button
        className="botao-contorno-claro w-full"
        onClick={async () => {
          if (evento) {
            await evento.prompt();
            setEvento(null);
          } else {
            setAjuda((v) => !v);
          }
        }}
      >
        📲 Instalar o app no celular
      </button>
      {ajuda && (
        <p className="rounded-lg bg-white/10 p-3 text-sm">
          No iPhone: toque em <strong>Compartilhar</strong> (quadrado com seta) e depois em
          <strong> Adicionar à Tela de Início</strong>.
        </p>
      )}
    </div>
  );
}
