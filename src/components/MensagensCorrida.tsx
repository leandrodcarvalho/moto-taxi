"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { MensagemCorrida } from "@/lib/tipos";

/**
 * Conversa entre cliente e motorista durante o atendimento da corrida.
 * Só aparece (e só aceita mensagens) enquanto a corrida está em atendimento.
 */
export function MensagensCorrida({
  corridaId,
  usuarioId,
  outro,
}: {
  corridaId: string;
  usuarioId: string;
  /** Quem está do outro lado, para os textos da tela. */
  outro: "cliente" | "motorista";
}) {
  const [supabase] = useState(criarClienteNavegador);
  const [mensagens, setMensagens] = useState<MensagemCorrida[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const lista = useRef<HTMLOListElement>(null);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("mensagens_corrida")
      .select("id, corrida_id, autor_id, texto, criada_em")
      .eq("corrida_id", corridaId)
      .order("criada_em")
      .limit(200);
    if (data) setMensagens(data as MensagemCorrida[]);
  }, [supabase, corridaId]);

  useEffect(() => {
    carregar();
    const canal = supabase
      .channel(`mensagens-${corridaId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "mensagens_corrida", filter: `corrida_id=eq.${corridaId}` },
        () => carregar(),
      )
      .subscribe();
    // Se o tempo real falhar, confere de tempos em tempos.
    const t = setInterval(carregar, 15000);
    return () => { clearInterval(t); supabase.removeChannel(canal); };
  }, [supabase, corridaId, carregar]);

  // Sempre mostra a mensagem mais nova.
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
  }, [mensagens.length]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    setErro(null);
    setEnviando(true);
    const { error } = await supabase.rpc("enviar_mensagem", { p_corrida: corridaId, p_texto: t });
    setEnviando(false);
    if (error) return setErro(error.message);
    setTexto("");
    carregar();
  }

  return (
    <section className="cartao space-y-3" aria-label={`Mensagens com o ${outro}`}>
      <h2 className="titulo-marca text-xl text-verde">💬 Mensagens com o {outro}</h2>
      <ol ref={lista} className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-fundo p-3 text-sm" aria-live="polite">
        {mensagens.length === 0 && (
          <li className="text-center text-gray-600">Nenhuma mensagem ainda. Escreva para o {outro} por aqui.</li>
        )}
        {mensagens.map((m) => {
          const minha = m.autor_id === usuarioId;
          return (
            <li key={m.id} className={`flex ${minha ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${minha ? "bg-verde text-white" : "border border-borda bg-white"}`}>
                <p className="whitespace-pre-wrap break-words">{m.texto}</p>
                <p className={`mt-0.5 text-right text-[11px] ${minha ? "text-white/80" : "text-gray-500"}`}>
                  {minha ? "Você" : outro === "cliente" ? "Cliente" : "Motorista"} ·{" "}
                  {new Date(m.criada_em).toLocaleTimeString("pt-BR", { timeStyle: "short" })}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <form onSubmit={enviar} className="flex gap-2">
        <input
          className="campo flex-1"
          placeholder="Escreva uma mensagem"
          maxLength={500}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Mensagem"
        />
        <button className="botao" disabled={enviando || !texto.trim()}>{enviando ? "..." : "Enviar"}</button>
      </form>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </section>
  );
}
