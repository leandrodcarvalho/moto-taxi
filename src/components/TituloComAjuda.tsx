"use client";

import { useId, useState } from "react";

/**
 * Título com um ícone "?" ao lado. Ao tocar no ícone, mostra (ou esconde) o texto de ajuda logo abaixo.
 */
export function TituloComAjuda({
  titulo,
  children,
  className = "titulo-marca text-2xl text-verde",
}: {
  titulo: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  return (
    <>
      <span className={className}>
        {titulo}
        {" "}
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          aria-controls={id}
          aria-label={aberto ? `Esconder ajuda: ${titulo}` : `Mostrar ajuda: ${titulo}`}
          className={`ml-1 inline-flex h-6 w-6 -translate-y-0.5 items-center justify-center rounded-full border-2 align-middle font-sans text-sm font-bold not-italic leading-none transition ${
            aberto ? "border-verde bg-verde text-white" : "border-verde bg-white text-verde hover:bg-verde hover:text-white"
          }`}
        >
          ?
        </button>
      </span>
      {aberto && (
        <span id={id} role="note" className="mt-2 block rounded-lg bg-limao/15 px-3 py-2 text-sm font-normal text-texto">
          {children}
        </span>
      )}
    </>
  );
}
