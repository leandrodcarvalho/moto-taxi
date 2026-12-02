"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { pedirPermissaoAvisos } from "./avisos";

/** Liga/desliga o recebimento de chamadas automáticas. */
export function Disponibilidade({
  motoristaId,
  aoMudar,
  erroPosicao,
}: {
  motoristaId: string;
  aoMudar: (v: boolean) => void;
  erroPosicao: string | null;
}) {
  const supabase = criarClienteNavegador();
  const [disponivel, setDisponivel] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("motoristas").select("disponivel").eq("perfil_id", motoristaId).single()
      .then(({ data }) => { setDisponivel(!!data?.disponivel); aoMudar(!!data?.disponivel); });
    // Se a central (ou a falta de resposta) mudar a disponibilidade, a tela acompanha.
    const canal = supabase
      .channel(`disp-${motoristaId}`)
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "motoristas", filter: `perfil_id=eq.${motoristaId}` },
        (p) => {
          const v = !!(p.new as { disponivel?: boolean }).disponivel;
          setDisponivel(v); aoMudar(v);
        })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motoristaId]);

  if (disponivel === null) return null;

  async function alternar() {
    const novo = !disponivel;
    setErro(null);
    if (novo) pedirPermissaoAvisos();
    const { error } = await supabase.rpc("definir_disponibilidade", { p_disponivel: novo });
    if (error) return setErro(error.message);
    setDisponivel(novo);
    aoMudar(novo);
  }

  return (
    <section className={`cartao space-y-2 ${disponivel ? "border-limao bg-limao/10" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-bold">{disponivel ? "Você está disponível" : "Você está indisponível"}</p>
          <p className="text-sm text-gray-600">
            {disponivel ? "As chamadas chegam aqui com aviso sonoro." : "Fique disponível para receber chamadas."}
          </p>
        </div>
        <button
          role="switch"
          aria-checked={disponivel}
          onClick={alternar}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${disponivel ? "bg-verde" : "bg-gray-300"}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${disponivel ? "left-7" : "left-1"}`} />
        </button>
      </div>
      {disponivel && <p className="text-xs text-gray-600">Mantenha esta tela aberta. Se não responder a uma chamada a tempo, você fica indisponível.</p>}
      {erroPosicao && <p className="text-sm text-red-700">{erroPosicao}</p>}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </section>
  );
}
