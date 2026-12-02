"use client";

import { useEffect, useRef, useState } from "react";
import { CENTRO_PADRAO, CHAVE_MAPS_NAVEGADOR, carregarGoogleMaps } from "@/lib/googleMaps";
import type { Ponto } from "@/lib/tipos";

type Sugestao = { principal: string; detalhe: string; texto: string; previsao: google.maps.places.PlacePrediction };

/** Raio, em metros, em volta do cliente onde as sugestões têm prioridade. */
const RAIO_PRIORIDADE = 20000;

const limpar = (t: string) => t.replace(/, Brasil$/, "");

/**
 * Campo de endereço com sugestões do Google enquanto o cliente digita.
 * As sugestões ficam restritas ao Brasil e priorizam a região de `perto`
 * (posição do cliente) ou, sem ela, a cidade da central.
 */
export function CampoEndereco({
  id,
  rotulo,
  valor,
  perto,
  aoDigitar,
  aoEscolher,
}: {
  id: string;
  rotulo: string;
  valor: string;
  perto: Ponto | null;
  aoDigitar: (texto: string) => void;
  aoEscolher: (texto: string, ponto: Ponto | null) => void;
}) {
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [aberto, setAberto] = useState(false);
  const [ativa, setAtiva] = useState(-1);
  /** Último texto digitado pelo cliente (o mapa também preenche o campo, e aí não sugerimos nada). */
  const digitado = useRef<string | null>(null);
  const sessao = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const consulta = useRef(0);

  useEffect(() => {
    if (!CHAVE_MAPS_NAVEGADOR) return;
    if (valor !== digitado.current) { setSugestoes([]); setAberto(false); return; }
    const texto = valor.trim();
    if (texto.length < 3) { setSugestoes([]); return; }

    const numero = ++consulta.current;
    const t = setTimeout(async () => {
      try {
        const g = await carregarGoogleMaps();
        const { AutocompleteSuggestion, AutocompleteSessionToken } =
          (await g.importLibrary("places")) as google.maps.PlacesLibrary;
        sessao.current ??= new AutocompleteSessionToken();
        const centro = perto ?? CENTRO_PADRAO;
        const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: texto,
          sessionToken: sessao.current,
          locationBias: { center: centro, radius: RAIO_PRIORIDADE },
          origin: centro,
          includedRegionCodes: ["br"],
          language: "pt-BR",
          region: "br",
        });
        if (numero !== consulta.current) return; // chegou uma resposta mais nova
        const lista = suggestions
          .map((s) => s.placePrediction)
          .filter((p): p is google.maps.places.PlacePrediction => !!p)
          .map((p) => ({
            principal: p.mainText?.text ?? p.text.text,
            detalhe: limpar(p.secondaryText?.text ?? ""),
            texto: limpar(p.text.text),
            previsao: p,
          }));
        setSugestoes(lista);
        setAtiva(-1);
        setAberto(true);
      } catch (e) {
        console.warn("Sugestões de endereço indisponíveis:", (e as Error).message);
        setSugestoes([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [valor, perto]);

  async function escolher(s: Sugestao) {
    digitado.current = null;
    setAberto(false);
    setSugestoes([]);
    let ponto: Ponto | null = null;
    try {
      const lugar = s.previsao.toPlace();
      await lugar.fetchFields({ fields: ["location"] });
      if (lugar.location) ponto = { lat: lugar.location.lat(), lng: lugar.location.lng() };
    } catch { /* fica só o texto; o servidor calcula pelo endereço */ }
    sessao.current = null; // a sessão termina ao escolher um endereço
    aoEscolher(s.texto, ponto);
  }

  function teclas(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!aberto || sugestoes.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setAtiva((i) => (i + 1) % sugestoes.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAtiva((i) => (i <= 0 ? sugestoes.length - 1 : i - 1)); }
    else if (e.key === "Enter" && ativa >= 0) { e.preventDefault(); escolher(sugestoes[ativa]); }
    else if (e.key === "Escape") setAberto(false);
  }

  const mostrar = aberto && sugestoes.length > 0;

  return (
    <div className="relative">
      <label className="rotulo" htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        className="campo"
        required
        autoComplete="off"
        placeholder="Digite rua, número ou um local"
        value={valor}
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={`${id}-sugestoes`}
        aria-autocomplete="list"
        onChange={(e) => { digitado.current = e.target.value; aoDigitar(e.target.value); }}
        onFocus={() => sugestoes.length > 0 && setAberto(true)}
        onBlur={() => setAberto(false)}
        onKeyDown={teclas}
      />
      {mostrar && (
        <ul
          id={`${id}-sugestoes`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-borda bg-white shadow-lg"
        >
          {sugestoes.map((s, i) => (
            <li
              key={s.previsao.placeId}
              role="option"
              aria-selected={i === ativa}
              // mousedown (antes do blur do campo) para o toque não se perder
              onMouseDown={(e) => { e.preventDefault(); escolher(s); }}
              className={`cursor-pointer px-3 py-2 ${i === ativa ? "bg-fundo" : "hover:bg-fundo"}`}
            >
              <p className="font-semibold">📍 {s.principal}</p>
              {s.detalhe && <p className="text-xs text-gray-600">{s.detalhe}</p>}
            </li>
          ))}
          <li className="px-3 py-1 text-right text-[10px] text-gray-500" aria-hidden>powered by Google</li>
        </ul>
      )}
    </div>
  );
}
