"use client";

import { useEffect, useRef, useState } from "react";
import { CENTRO_PADRAO, CHAVE_MAPS_NAVEGADOR, carregarGoogleMaps } from "@/lib/googleMaps";
import type { Ponto } from "@/lib/tipos";

type Sugestao = { principal: string; detalhe: string; texto: string; previsao: google.maps.places.PlacePrediction };

/** Raio, em metros, em volta do cliente onde as sugestões têm prioridade. */
const RAIO_PRIORIDADE = 20000;

const limpar = (t: string) => t.replace(/, Brasil$/, "");

/** Endereço salvo (ex.: o do cadastro do cliente), oferecido assim que o campo é tocado. */
export type EnderecoSalvo = { rotulo: string; texto: string; ponto: Ponto | null };

/**
 * Campo de endereço com sugestões do Google enquanto o cliente digita.
 * As sugestões ficam restritas ao Brasil e priorizam a região de `perto`
 * (posição do cliente) ou, sem ela, a cidade da central.
 * Com `salvo`, o endereço cadastrado aparece como primeira opção ao tocar no campo.
 * Com `exigirEscolha`, o formulário só é enviado se o endereço foi escolhido na lista
 * (digitar à mão ou mudar o texto depois de escolher bloqueia o envio).
 */
export function CampoEndereco({
  id,
  rotulo,
  valor,
  perto,
  aoDigitar,
  aoEscolher,
  salvo,
  obrigatorio = true,
  exigirEscolha = false,
}: {
  id: string;
  rotulo: string;
  valor: string;
  perto: Ponto | null;
  aoDigitar: (texto: string) => void;
  aoEscolher: (texto: string, ponto: Ponto | null) => void;
  salvo?: EnderecoSalvo | null;
  obrigatorio?: boolean;
  exigirEscolha?: boolean;
}) {
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [aberto, setAberto] = useState(false);
  const [ativa, setAtiva] = useState(-1);
  /** Último texto digitado pelo cliente (o mapa também preenche o campo, e aí não sugerimos nada). */
  const digitado = useRef<string | null>(null);
  const sessao = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const consulta = useRef(0);
  const campo = useRef<HTMLInputElement>(null);
  /** Texto que veio de uma escolha na lista (o valor inicial, já salvo, também vale). */
  const [confirmado, setConfirmado] = useState(valor);
  /** Se o Google não responder, não dá para exigir a escolha: o campo volta a aceitar texto. */
  const [semSugestoes, setSemSugestoes] = useState(!CHAVE_MAPS_NAVEGADOR);
  const pendente = exigirEscolha && !semSugestoes && valor.trim() !== "" && valor !== confirmado;

  useEffect(() => {
    campo.current?.setCustomValidity(pendente ? "Escolha o endereço na lista de sugestões." : "");
  }, [pendente]);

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
        setSemSugestoes(true);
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
    setConfirmado(s.texto);
    aoEscolher(s.texto, ponto);
  }

  function escolherSalvo() {
    if (!salvo) return;
    digitado.current = null;
    setAberto(false);
    setSugestoes([]);
    setConfirmado(salvo.texto);
    aoEscolher(salvo.texto, salvo.ponto);
  }

  // O endereço salvo aparece enquanto a pessoa ainda não digitou nada (ou quando o campo
  // foi preenchido pelo mapa) e se ele ainda não é o texto do campo.
  const oferecerSalvo =
    !!salvo?.texto && valor.trim() !== salvo.texto && (valor.trim() === "" || valor !== digitado.current);
  const opcoes: Array<{ tipo: "salvo" } | { tipo: "google"; s: Sugestao }> = [
    ...(oferecerSalvo ? [{ tipo: "salvo" as const }] : []),
    ...sugestoes.map((s) => ({ tipo: "google" as const, s })),
  ];
  const escolherOpcao = (o: (typeof opcoes)[number]) => (o.tipo === "salvo" ? escolherSalvo() : escolher(o.s));

  function teclas(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!aberto || opcoes.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setAtiva((i) => (i + 1) % opcoes.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAtiva((i) => (i <= 0 ? opcoes.length - 1 : i - 1)); }
    else if (e.key === "Enter" && ativa >= 0 && opcoes[ativa]) { e.preventDefault(); escolherOpcao(opcoes[ativa]); }
    else if (e.key === "Escape") setAberto(false);
  }

  const mostrar = aberto && opcoes.length > 0;

  return (
    <div className="relative">
      <label className="rotulo" htmlFor={id}>{rotulo}</label>
      <input
        ref={campo}
        id={id}
        className="campo"
        required={obrigatorio}
        autoComplete="off"
        placeholder="Digite rua, número ou um local"
        value={valor}
        role="combobox"
        aria-expanded={mostrar}
        aria-controls={`${id}-sugestoes`}
        aria-autocomplete="list"
        aria-invalid={pendente || undefined}
        aria-describedby={pendente ? `${id}-aviso` : undefined}
        onChange={(e) => { digitado.current = e.target.value; aoDigitar(e.target.value); }}
        onFocus={() => { setAtiva(-1); setAberto(true); }}
        onClick={() => setAberto(true)}
        onBlur={() => setAberto(false)}
        onKeyDown={teclas}
      />
      {pendente && !mostrar && (
        <p id={`${id}-aviso`} className="mt-1 text-sm font-semibold text-amber-700">
          Toque em um endereço da lista de sugestões para confirmar.
        </p>
      )}
      {mostrar && (
        <ul
          id={`${id}-sugestoes`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-borda bg-white shadow-lg"
        >
          {opcoes.map((o, i) => (
            <li
              key={o.tipo === "salvo" ? "salvo" : o.s.previsao.placeId}
              role="option"
              aria-selected={i === ativa}
              // mousedown (antes do blur do campo) para o toque não se perder
              onMouseDown={(e) => { e.preventDefault(); escolherOpcao(o); }}
              className={`cursor-pointer px-3 py-2 ${i === ativa ? "bg-fundo" : "hover:bg-fundo"}`}
            >
              {o.tipo === "salvo" ? (
                <>
                  <p className="font-semibold">🏠 {salvo!.rotulo}</p>
                  <p className="text-xs text-gray-600">{salvo!.texto}</p>
                </>
              ) : (
                <>
                  <p className="font-semibold">📍 {o.s.principal}</p>
                  {o.s.detalhe && <p className="text-xs text-gray-600">{o.s.detalhe}</p>}
                </>
              )}
            </li>
          ))}
          {sugestoes.length > 0 && (
            <li className="px-3 py-1 text-right text-[10px] text-gray-500" aria-hidden>powered by Google</li>
          )}
        </ul>
      )}
    </div>
  );
}
