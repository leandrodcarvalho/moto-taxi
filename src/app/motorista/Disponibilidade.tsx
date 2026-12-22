"use client";

import { useEffect, useState } from "react";
import { pedirParaAparecerPorCima, podeAparecerPorCima } from "@/lib/appNativo";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { pedirPermissaoAvisos } from "./avisos";
import { enviarPosicao, obterPosicaoAtual } from "./useCompartilharPosicao";

/** Liga/desliga o recebimento de chamadas automáticas. */
export function Disponibilidade({
  motoristaId,
  aoMudar,
  erroPosicao,
  posicaoNegada = false,
}: {
  motoristaId: string;
  aoMudar: (v: boolean) => void;
  erroPosicao: string | null;
  posicaoNegada?: boolean;
}) {
  const supabase = criarClienteNavegador();
  const [disponivel, setDisponivel] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ligando, setLigando] = useState(false);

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

  // Se o motorista bloquear a localização, ele deixa de ficar disponível.
  useEffect(() => {
    if (!posicaoNegada || !disponivel) return;
    supabase.rpc("definir_disponibilidade", { p_disponivel: false }).then(({ error }) => {
      if (!error) { setDisponivel(false); aoMudar(false); }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posicaoNegada, disponivel]);

  if (disponivel === null) return null;

  async function alternar() {
    const novo = !disponivel;
    setErro(null);
    if (novo) {
      pedirPermissaoAvisos();
      // A localização é obrigatória: primeiro envia onde o motorista está, depois liga.
      setLigando(true);
      try {
        const erroEnvio = await enviarPosicao(await obterPosicaoAtual());
        if (erroEnvio) throw new Error(erroEnvio.message);
      } catch (e) {
        setLigando(false);
        return setErro((e as Error).message);
      }
    }
    const { error } = await supabase.rpc("definir_disponibilidade", { p_disponivel: novo });
    setLigando(false);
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
            {ligando
              ? "Obtendo sua localização..."
              : disponivel
                ? "As chamadas chegam aqui com aviso sonoro."
                : "Fique disponível para receber chamadas. A localização do celular precisa estar ligada."}
          </p>
        </div>
        <button
          role="switch"
          aria-checked={disponivel}
          onClick={alternar}
          disabled={ligando}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${disponivel ? "bg-verde" : "bg-gray-300"}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${disponivel ? "left-7" : "left-1"}`} />
        </button>
      </div>
      {disponivel && <p className="text-xs text-gray-600">Se não responder a uma chamada a tempo, você fica indisponível.</p>}
      <LiberarPorCima />
      {erroPosicao && <p className="text-sm text-red-700">{erroPosicao}</p>}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </section>
  );
}

/**
 * No app Android: pede para liberar "Sobrepor a outros apps", para a janela da chamada
 * aparecer por cima do WhatsApp, YouTube etc. Some quando já está liberado.
 */
function LiberarPorCima() {
  const [permitido, setPermitido] = useState<boolean | null>(null);

  useEffect(() => {
    const conferir = () => { podeAparecerPorCima().then(setPermitido); };
    conferir();
    // Ao voltar das configurações do Android, confere de novo.
    const aoVoltar = () => { if (document.visibilityState === "visible") conferir(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, []);

  if (permitido !== false) return null;
  return (
    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <p className="text-sm text-gray-800">
        Para a chamada aparecer numa janela por cima do WhatsApp, YouTube e outros apps, libere a
        Millenio em <b>Sobrepor a outros apps</b>.
      </p>
      <button className="botao-destaque w-full" onClick={() => pedirParaAparecerPorCima()}>
        Liberar janela da chamada
      </button>
    </div>
  );
}
