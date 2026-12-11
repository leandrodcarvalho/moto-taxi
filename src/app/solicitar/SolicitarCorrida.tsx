"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Avaliacao } from "@/components/Avaliacao";
import { MediaNota } from "@/components/Estrelas";
import { Trajeto } from "@/components/Trajeto";
import { StatusCorridaSelo } from "@/components/StatusCorrida";
import { Protocolo } from "@/components/Protocolo";
import { MapaSelecao } from "@/components/MapaSelecao";
import { MapaCorrida } from "@/components/MapaCorrida";
import { CampoEndereco, type EnderecoSalvo } from "@/components/CampoEndereco";
import { obterLocalizacaoAproximada } from "@/lib/localizacao";
import { useTempoRealCorridas } from "@/hooks/useTempoReal";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { formatarReais } from "@/lib/preco";
import { FORMAS_PAGAMENTO, type Corrida, type FormaPagamento, type Ponto } from "@/lib/tipos";
import { MensagensCorrida } from "@/components/MensagensCorrida";

type Estimativa = {
  origem: string;
  destino: string;
  distanciaKm: number;
  duracaoMin: number;
  valor: number;
  multiplicador: number;
  motivoDinamica: string | null;
};

type DadosMotorista = {
  nome: string;
  telefone: string | null;
  veiculo: string;
  placa: string;
  media: number | null;
};

const ATIVAS = ["solicitada", "atribuida", "em_andamento"];

export function SolicitarCorrida({ clienteId }: { clienteId: string }) {
  const supabase = criarClienteNavegador();
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [avaliar, setAvaliar] = useState(false);
  const [motorista, setMotorista] = useState<DadosMotorista | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("corridas")
      .select("*")
      .eq("cliente_id", clienteId)
      .order("solicitada_em", { ascending: false })
      .limit(1)
      .maybeSingle<Corrida>();

    let precisaAvaliar = false;
    if (data?.status === "concluida") {
      const { count } = await supabase
        .from("avaliacoes")
        .select("id", { count: "exact", head: true })
        .eq("corrida_id", data.id)
        .eq("avaliador_id", clienteId);
      precisaAvaliar = !count;
    }

    // Corrida cancelada pelo motorista: o cliente vê o aviso até fechar.
    const avisoCancelamento = data?.status === "cancelada" && data.cancelada_por === "motorista" && !data.aviso_cliente_visto;
    const mostrar = data && (ATIVAS.includes(data.status) || precisaAvaliar || avisoCancelamento) ? data : null;
    setCorrida(mostrar);
    setAvaliar(precisaAvaliar);

    if (mostrar?.motorista_id) {
      const [{ data: m }, { data: media }] = await Promise.all([
        supabase
          .from("motoristas")
          .select("marca, modelo, cor, placa, perfis(nome_completo, telefone)")
          .eq("perfil_id", mostrar.motorista_id)
          .single(),
        supabase.rpc("media_avaliacao", { p_perfil: mostrar.motorista_id }),
      ]);
      const p = (m?.perfis ?? null) as unknown as { nome_completo: string; telefone: string | null } | null;
      setMotorista(
        m && p
          ? { nome: p.nome_completo, telefone: p.telefone, veiculo: `${[m.marca, m.modelo].filter(Boolean).join(" ")} · ${m.cor}`, placa: m.placa, media }
          : null,
      );
    } else {
      setMotorista(null);
    }
    setCarregando(false);
  }, [supabase, clienteId]);

  useEffect(() => { carregar(); }, [carregar]);
  useTempoRealCorridas(`cliente-${clienteId}`, `cliente_id=eq.${clienteId}`, carregar);

  // Enquanto aguarda, faz a distribuição automática andar (ofertas vencidas passam adiante).
  const aguardando = corrida?.status === "solicitada";
  useEffect(() => {
    if (!aguardando) return;
    const t = setInterval(() => { supabase.rpc("processar_ofertas"); }, 10000);
    return () => clearInterval(t);
  }, [aguardando, supabase]);

  // Endereço do cadastro do cliente: aparece como sugestão nos campos de origem e destino.
  const [enderecoCasa, setEnderecoCasa] = useState<EnderecoSalvo | null>(null);
  useEffect(() => {
    supabase
      .from("perfis")
      .select("endereco, endereco_lat, endereco_lng")
      .eq("id", clienteId)
      .maybeSingle<{ endereco: string | null; endereco_lat: number | null; endereco_lng: number | null }>()
      .then(({ data }) => {
        const texto = data?.endereco?.trim();
        if (!texto) return;
        const ponto = data!.endereco_lat != null && data!.endereco_lng != null
          ? { lat: data!.endereco_lat, lng: data!.endereco_lng }
          : null;
        setEnderecoCasa({ rotulo: "Meu endereço", texto, ponto });
      });
  }, [supabase, clienteId]);

  if (carregando) return <p className="text-center">Carregando...</p>;
  if (!corrida) return <NovaCorrida aoCriar={carregar} enderecoCasa={enderecoCasa} />;

  if (corrida.status === "cancelada") {
    return (
      <div className="cartao space-y-3 border-red-300">
        <h1 className="titulo-marca text-2xl text-red-700">Corrida cancelada</h1>
        <Protocolo numero={corrida.protocolo} />
        <p>O motorista cancelou a sua corrida. <strong>Não haverá nenhum custo para você.</strong></p>
        <p>Você pode fazer uma nova solicitação agora.</p>
        <button
          className="botao w-full"
          onClick={async () => { await supabase.rpc("fechar_aviso_cancelamento", { p_corrida: corrida.id }); carregar(); }}
        >
          Fazer nova solicitação
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="cartao space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="titulo-marca text-2xl text-verde">Sua corrida</h1>
          <StatusCorridaSelo status={corrida.status} />
        </div>
        <Protocolo numero={corrida.protocolo} />
        {corrida.status === "solicitada" && (
          <p className="animate-pulse text-sm font-semibold text-verde">Procurando um motorista para você...</p>
        )}
        <Trajeto corrida={corrida} />
        <MapaCorrida corrida={corrida} motoristaId={corrida.status === "concluida" ? null : corrida.motorista_id} />
      </div>

      {motorista && (
        <div className="cartao space-y-1">
          <p className="rotulo">Seu motorista</p>
          <p className="text-lg font-bold">{motorista.nome}</p>
          <MediaNota media={motorista.media} />
          <p>{motorista.veiculo}</p>
          <p className="inline-block rounded border-2 border-preto bg-white px-2 font-mono font-bold">{motorista.placa}</p>
        </div>
      )}

      {(corrida.status === "atribuida" || corrida.status === "em_andamento") && (
        <MensagensCorrida corridaId={corrida.id} usuarioId={clienteId} outro="motorista" />
      )}

      {(corrida.status === "solicitada" || corrida.status === "atribuida") && (
        <CancelarCorridaCliente corridaId={corrida.id} aoCancelar={carregar} />
      )}

      {avaliar && <Avaliacao corridaId={corrida.id} titulo="Como foi sua corrida?" aoAvaliar={carregar} />}
    </div>
  );
}

/** Cancelar a corrida (procurando motorista ou esperando ele chegar): o motivo é obrigatório. */
function CancelarCorridaCliente({ corridaId, aoCancelar }: { corridaId: string; aoCancelar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (!aberto) {
    return (
      <button className="botao-perigo w-full" onClick={() => setAberto(true)}>
        Cancelar a corrida
      </button>
    );
  }

  async function cancelar() {
    if (!motivo.trim()) return setErro("Escreva o motivo do cancelamento.");
    setErro(null);
    setEnviando(true);
    const { error } = await criarClienteNavegador().rpc("cancelar_corrida", {
      p_corrida: corridaId,
      p_motivo: motivo.trim(),
    });
    setEnviando(false);
    if (error) return setErro(error.message);
    setAberto(false);
    aoCancelar();
  }

  return (
    <div className="cartao space-y-2 border-red-200 bg-red-50">
      <label className="text-sm font-bold text-red-800" htmlFor="motivo-cancelamento">
        Por que você quer cancelar a corrida? *
      </label>
      <textarea id="motivo-cancelamento" className="campo" rows={3} required value={motivo}
        placeholder="Ex.: demorou muito, mudei de planos..." onChange={(e) => setMotivo(e.target.value)} />
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex gap-2">
        <button className="botao-contorno flex-1" onClick={() => { setAberto(false); setErro(null); }} disabled={enviando}>
          Voltar
        </button>
        <button className="botao-perigo flex-1" onClick={cancelar} disabled={enviando || !motivo.trim()}>
          {enviando ? "Cancelando..." : "Confirmar cancelamento"}
        </button>
      </div>
    </div>
  );
}

function NovaCorrida({ aoCriar, enderecoCasa }: { aoCriar: () => void; enderecoCasa: EnderecoSalvo | null }) {
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [referencia, setReferencia] = useState("");
  const [origemPonto, setOrigemPonto] = useState<Ponto | null>(null);
  const [destinoPonto, setDestinoPonto] = useState<Ponto | null>(null);
  const [estimativa, setEstimativa] = useState<Estimativa | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [perto, setPerto] = useState<Ponto | null>(null);
  const [pagamento, setPagamento] = useState<FormaPagamento | null>(null);
  const botaoConfirmar = useRef<HTMLButtonElement>(null);

  // Quando o valor aparece, rola a tela até deixar o botão "Confirmar corrida" no meio.
  useEffect(() => {
    if (!estimativa) return;
    const t = setTimeout(() => botaoConfirmar.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    return () => clearTimeout(t);
  }, [estimativa]);

  // Posição aproximada do cliente: prioriza endereços da cidade dele nas sugestões e no mapa.
  useEffect(() => { obterLocalizacaoAproximada().then(setPerto); }, []);

  async function chamar(url: string) {
    setErro(null);
    setOcupado(true);
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origem, destino, origemPonto, destinoPonto, formaPagamento: pagamento, referencia }),
    });
    const corpo = await r.json();
    setOcupado(false);
    if (!r.ok) { setErro(corpo.erro ?? "Não foi possível calcular"); return null; }
    return corpo;
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-preto via-verde-escuro to-verde p-5 text-white">
        <h1 className="titulo-marca text-4xl">
          Chame a <span className="text-limao">Millenio</span>
        </h1>
      </div>

      <form
        className="cartao space-y-4"
        onSubmit={async (e) => { e.preventDefault(); setEstimativa(await chamar("/api/estimativa")); }}
      >
        <MapaSelecao
          origem={origemPonto}
          destino={destinoPonto}
          perto={perto}
          aoMarcar={(alvo, ponto, endereco) => {
            setEstimativa(null);
            const texto = endereco ?? `Ponto no mapa (${ponto.lat.toFixed(5)}, ${ponto.lng.toFixed(5)})`;
            if (alvo === "origem") { setOrigemPonto(ponto); setOrigem(texto); }
            else { setDestinoPonto(ponto); setDestino(texto); }
          }}
        />
        {/* Bloco A: saída. A referência fica dentro dele, para ficar claro que é um complemento da origem. */}
        <fieldset className="space-y-3 rounded-xl border-2 border-limao bg-limao/10 p-3">
          <legend className="flex items-center gap-2 px-1 text-sm font-extrabold text-verde-escuro">
            <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-limao text-xs font-extrabold text-preto">A</span>
            Saída
          </legend>
          <CampoEndereco id="origem" rotulo="De onde você sai?" valor={origem} perto={perto} salvo={enderecoCasa}
            aoDigitar={(t) => { setOrigem(t); setOrigemPonto(null); setEstimativa(null); }}
            aoEscolher={(t, p) => { setOrigem(t); setOrigemPonto(p); setEstimativa(null); }} />
          <div>
            <label className="rotulo" htmlFor="referencia">Referência do local de saída (opcional)</label>
            <input id="referencia" className="campo" maxLength={200} value={referencia}
              placeholder="Ex.: portão azul, em frente à padaria"
              onChange={(e) => setReferencia(e.target.value)} />
            <p className="mt-1 text-xs text-gray-600">Ajuda o motorista a te encontrar no ponto de saída.</p>
          </div>
        </fieldset>

        {/* Bloco B: destino, separado da saída. */}
        <fieldset className="space-y-3 rounded-xl border-2 border-verde bg-verde/5 p-3">
          <legend className="flex items-center gap-2 px-1 text-sm font-extrabold text-verde-escuro">
            <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-verde text-xs font-extrabold text-white">B</span>
            Destino
          </legend>
          <CampoEndereco id="destino" rotulo="Para onde vai?" valor={destino} perto={perto} salvo={enderecoCasa}
            aoDigitar={(t) => { setDestino(t); setDestinoPonto(null); setEstimativa(null); }}
            aoEscolher={(t, p) => { setDestino(t); setDestinoPonto(p); setEstimativa(null); }} />
        </fieldset>

        {!estimativa && (
          <button className="botao w-full" disabled={ocupado}>
            {ocupado ? "Calculando..." : "Ver valor"}
          </button>
        )}

        {estimativa && (
          <div className="space-y-3 rounded-xl bg-fundo p-4 text-center">
            <p className="text-sm text-gray-600">
              {estimativa.distanciaKm.toFixed(1)} km · cerca de {estimativa.duracaoMin} min
            </p>
            <p className="titulo-marca text-5xl text-verde">{formatarReais(estimativa.valor)}</p>
            {estimativa.multiplicador > 1 && (
              <p className="inline-block rounded-full bg-amarelo px-3 py-1 text-xs font-bold text-preto">
                Tarifa dinâmica{estimativa.motivoDinamica ? ` · ${estimativa.motivoDinamica}` : ""}
              </p>
            )}
            <p className="text-xs text-gray-600">Valor previsto. Pagamento direto ao motorista.</p>
            <fieldset className="space-y-2 text-left">
              <legend className="rotulo">Como você vai pagar?</legend>
              <div className="grid grid-cols-3 gap-2">
                {FORMAS_PAGAMENTO.map((f) => (
                  <button
                    key={f.valor}
                    type="button"
                    aria-pressed={pagamento === f.valor}
                    onClick={() => setPagamento(f.valor)}
                    className={`flex flex-col items-center gap-0.5 px-2 ${pagamento === f.valor ? "botao" : "botao-contorno"}`}
                  >
                    <span aria-hidden className="text-xl leading-none">{f.icone}</span>
                    {f.rotulo}
                  </button>
                ))}
              </div>
            </fieldset>
            <button
              ref={botaoConfirmar}
              type="button"
              className="botao-destaque w-full text-lg"
              disabled={ocupado || !pagamento}
              onClick={async () => { if (await chamar("/api/corridas")) aoCriar(); }}
            >
              {pagamento ? "Confirmar corrida" : "Escolha a forma de pagamento"}
            </button>
          </div>
        )}

        {erro && <p className="text-sm font-semibold text-red-700">{erro}</p>}
      </form>
    </div>
  );
}
