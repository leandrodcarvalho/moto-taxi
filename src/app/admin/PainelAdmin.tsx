"use client";

import { useCallback, useEffect, useState } from "react";
import { StatusCorridaSelo } from "@/components/StatusCorrida";
import { Protocolo } from "@/components/Protocolo";
import { Trajeto } from "@/components/Trajeto";
import { useTempoRealCorridas } from "@/hooks/useTempoReal";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { formatarReais } from "@/lib/preco";
import { ROTULO_CATEGORIA, valorDoMotorista, type CategoriaMotorista, type Corrida, type StatusCorrida } from "@/lib/tipos";
import { mascararTelefone } from "@/lib/mascaras";
import { MapaCorrida } from "@/components/MapaCorrida";

type Pessoa = { nome_completo: string; telefone: string | null } | null;
type CorridaAdmin = Corrida & { cliente: Pessoa; motorista: Pessoa };
type MotoristaLista = {
  perfil_id: string;
  marca: string | null;
  modelo: string;
  cor: string;
  placa: string;
  ativo: boolean;
  saldo: number;
  categoria: CategoriaMotorista | null;
  formas_pagamento: string[] | null;
  perfis: { nome_completo: string; telefone: string | null } | null;
};

const SECOES: { rotulo: string; status: StatusCorrida[] }[] = [
  { rotulo: "Aguardando", status: ["solicitada"] },
  { rotulo: "Em atendimento", status: ["atribuida", "em_andamento"] },
  { rotulo: "Finalizadas", status: ["concluida", "cancelada"] },
];

export function PainelAdmin({
  empresaId,
  controleSaldo,
  aoNovoMotorista,
}: {
  empresaId: string;
  controleSaldo: boolean;
  aoNovoMotorista: () => void;
}) {
  const supabase = criarClienteNavegador();
  // Seções abertas (a de Aguardando já começa aberta).
  const [abertas, setAbertas] = useState<boolean[]>([true, false, false]);
  const [busca, setBusca] = useState("");
  const [corridas, setCorridas] = useState<CorridaAdmin[]>([]);
  const [recusasPorCorrida, setRecusasPorCorrida] = useState<Record<string, number>>({});
  const [motoristas, setMotoristas] = useState<MotoristaLista[]>([]);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("corridas")
      .select(
        "*, cliente:perfis!corridas_cliente_id_fkey(nome_completo, telefone), motorista:perfis!corridas_motorista_id_fkey(nome_completo, telefone)",
      )
      .eq("empresa_id", empresaId)
      .order("solicitada_em", { ascending: false })
      .limit(100);
    const lista = (data ?? []) as CorridaAdmin[];
    setCorridas(lista);

    const ids = lista.map((c) => c.id);
    const { data: recusas } = ids.length
      ? await supabase.from("recusas").select("corrida_id").in("corrida_id", ids)
      : { data: [] };
    const contagem: Record<string, number> = {};
    for (const r of recusas ?? []) contagem[r.corrida_id] = (contagem[r.corrida_id] ?? 0) + 1;
    setRecusasPorCorrida(contagem);
  }, [supabase, empresaId]);

  const carregarMotoristas = useCallback(async () => {
    const { data } = await supabase
      .from("motoristas")
      .select("perfil_id, marca, modelo, cor, placa, ativo, saldo, categoria, formas_pagamento, perfis(nome_completo, telefone)")
      .eq("empresa_id", empresaId)
      .eq("situacao", "aprovado");
    setMotoristas((data ?? []) as unknown as MotoristaLista[]);
  }, [supabase, empresaId]);

  useEffect(() => { carregar(); carregarMotoristas(); }, [carregar, carregarMotoristas]);
  useTempoRealCorridas(`admin-${empresaId}`, `empresa_id=eq.${empresaId}`, () => { carregar(); carregarMotoristas(); });

  // O banco passa a corrida adiante sozinho (agendador a cada 5 s). Com o painel aberto,
  // ajudamos também e recarregamos a lista, caso algum aviso de tempo real se perca.
  // Atenção: a chamada ao Supabase só é enviada quando tem `.then`/`await`.
  useEffect(() => {
    const t = setInterval(() => { supabase.rpc("processar_ofertas").then(() => carregar()); }, 5000);
    return () => clearInterval(t);
  }, [supabase, carregar]);

  // Relógio para mostrar quantos segundos faltam na oferta atual.
  const temOferta = corridas.some((c) => c.status === "solicitada" && c.oferta_expira_em);
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!temOferta) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [temOferta]);

  const termo = busca.replace(/\D/g, "");
  const filtradas = termo ? corridas.filter((c) => c.protocolo.replace(/\D/g, "").includes(termo)) : corridas;
  const alternar = (i: number) => setAbertas((a) => a.map((v, j) => (j === i ? !v : v)));
  const ativos = motoristas.filter((m) => m.ativo);
  // Motorista do ponto não precisa de saldo.
  const semSaldo = (m: MotoristaLista) => controleSaldo && (m.categoria ?? "app") === "app" && Number(m.saldo) <= 0;
  const aceitaPagamento = (m: MotoristaLista, c: Corrida) =>
    !c.forma_pagamento || (m.formas_pagamento ?? []).includes(c.forma_pagamento);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] [&>*]:min-w-0">
      <section className="space-y-4">
        <input
          className="campo"
          inputMode="numeric"
          placeholder="Buscar pelo número de protocolo"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />

        {SECOES.map((sec, i) => {
          const lista = filtradas.filter((c) => sec.status.includes(c.status));
          const aberta = abertas[i] || (!!termo && lista.length > 0);
          return (
            <div key={sec.rotulo} className="space-y-3">
              <button
                type="button"
                onClick={() => alternar(i)}
                aria-expanded={aberta}
                className={`flex w-full items-center justify-between ${aberta ? "botao" : "botao-contorno"}`}
              >
                <span>{sec.rotulo} ({lista.length})</span>
                <span aria-hidden className={`transition-transform ${aberta ? "rotate-180" : ""}`}>▾</span>
              </button>
              {aberta && lista.length === 0 && <p className="cartao text-center text-gray-600">Nenhuma corrida aqui.</p>}
              {aberta && lista.map((c) => (
                <article key={c.id} className="cartao space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-gray-600">
                      {new Date(c.solicitada_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                    </span>
                    <StatusCorridaSelo status={c.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Protocolo numero={c.protocolo} />
                    {recusasPorCorrida[c.id] > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">
                        Recusada {recusasPorCorrida[c.id]}x
                      </span>
                    )}
                  </div>
                  <Trajeto corrida={c} />
                  <ValoresCorrida corrida={c} />
                  {c.status === "solicitada" && c.ofertada_para && (
                    <p className="rounded-lg bg-limao/20 px-3 py-1.5 text-sm">
                      Oferecida a <strong>{motoristas.find((m) => m.perfil_id === c.ofertada_para)?.perfis?.nome_completo ?? "motorista"}</strong>
                      {c.oferta_expira_em && ` até ${new Date(c.oferta_expira_em).toLocaleTimeString("pt-BR", { timeStyle: "medium" })}`}
                      {c.oferta_expira_em && ` (${segundosRestantes(c.oferta_expira_em, agora)} s)`}
                    </p>
                  )}
                  {c.status === "solicitada" && c.ofertada_para && (
                    <PosicaoOfertado corrida={c} motoristaId={c.ofertada_para} />
                  )}
                  {c.status === "cancelada" && (c.cancelada_por || c.motivo_cancelamento) && (
                    <p className="rounded-lg bg-red-50 px-3 py-1.5 text-sm text-red-800">
                      Cancelada {c.cancelada_por === "cliente" ? "pelo cliente" : c.cancelada_por === "central" ? "pela central" : c.cancelada_por === "motorista" ? "pelo motorista" : ""}
                      {c.motivo_cancelamento && <>: <strong>{c.motivo_cancelamento}</strong></>}
                    </p>
                  )}
                  {Number(c.tarifa_multiplicador) > 1 && (
                    <p className="text-xs font-bold text-gray-600">
                      Tarifa dinâmica x{Number(c.tarifa_multiplicador).toFixed(2).replace(".", ",")}
                      {c.tarifa_motivo && ` · ${c.tarifa_motivo}`}
                    </p>
                  )}
                  {/* Cada nome fica numa linha só; só quebra se não couber na largura do cartão. */}
                  <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm [&>p]:max-w-full [&>p]:shrink-0">
                    <p><strong>Cliente:</strong> {c.cliente?.nome_completo} {c.cliente?.telefone && `· ${mascararTelefone(c.cliente.telefone)}`}</p>
                    {c.motorista && (
                      <p><strong>Motorista:</strong> {c.motorista.nome_completo} {c.motorista.telefone && `· ${mascararTelefone(c.motorista.telefone)}`}</p>
                    )}
                  </div>

                  {(c.status === "solicitada" || c.status === "atribuida") && (
                    <div className="flex flex-wrap gap-2">
                      <select
                        className="campo flex-1"
                        value={c.motorista_id ?? ""}
                        onChange={async (e) => {
                          if (!e.target.value) return;
                          const { error } = await supabase.rpc("atribuir_corrida", {
                            p_corrida: c.id,
                            p_motorista: e.target.value,
                          });
                          if (error) alert(error.message);
                          carregar();
                        }}
                      >
                        <option value="">Direcionar para motorista...</option>
                        {ativos.map((m) => (
                          <option key={m.perfil_id} value={m.perfil_id} disabled={semSaldo(m) || !aceitaPagamento(m, c)}>
                            {m.perfis?.nome_completo} · {ROTULO_CATEGORIA[m.categoria ?? "app"]} · {m.modelo} {m.placa}
                            {!aceitaPagamento(m, c)
                              ? " · NÃO ACEITA ESTE PAGAMENTO"
                              : controleSaldo && (m.categoria ?? "app") === "app" && ` · ${semSaldo(m) ? "SEM SALDO" : formatarReais(Number(m.saldo))}`}
                          </option>
                        ))}
                      </select>
                      <button
                        className="botao-contorno border-red-700 text-red-700 hover:bg-red-700"
                        onClick={async () => { await supabase.rpc("cancelar_corrida", { p_corrida: c.id }); carregar(); }}
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          );
        })}
      </section>

      <aside className="space-y-4">
        <div className="cartao space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="titulo-marca text-2xl text-verde">Motoristas</h2>
            <button className="botao-destaque px-3 py-1.5 text-sm" onClick={aoNovoMotorista}>+ Novo</button>
          </div>
          <ul className="divide-y divide-borda text-sm">
            {motoristas.map((m) => (
              <li key={m.perfil_id} className="py-2">
                <p className="font-bold">{m.perfis?.nome_completo} <span className="text-xs font-semibold text-gray-600">· {ROTULO_CATEGORIA[m.categoria ?? "app"]}</span></p>
                <p className="text-gray-600">{m.marca} {m.modelo} · {m.cor} · {m.placa}</p>
                {controleSaldo && (m.categoria ?? "app") === "app" && (
                  <p className={`font-semibold ${semSaldo(m) ? "text-red-700" : "text-verde"}`}>
                    Saldo {formatarReais(Number(m.saldo))}{semSaldo(m) && " · bloqueado"}
                  </p>
                )}
              </li>
            ))}
            {motoristas.length === 0 && <li className="py-2 text-gray-600">Nenhum motorista cadastrado.</li>}
          </ul>
        </div>
      </aside>
    </div>
  );
}

/** Distância em linha reta entre dois pontos, em km (a mesma conta que o banco usa para escolher o motorista). */
function distanciaKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/**
 * Onde está o motorista que recebeu a chamada (a posição que a distribuição usou),
 * para a central conferir a distância até a saída da corrida.
 */
function PosicaoOfertado({ corrida: c, motoristaId }: { corrida: Corrida; motoristaId: string }) {
  const [pos, setPos] = useState<{ lat: number; lng: number; em: string } | null | undefined>(undefined);

  useEffect(() => {
    const supabase = criarClienteNavegador();
    let vivo = true;
    const ler = () => supabase.from("posicoes_motorista").select("lat, lng, atualizado_em")
      .eq("motorista_id", motoristaId).maybeSingle()
      .then(({ data }) => { if (vivo) setPos(data ? { lat: data.lat, lng: data.lng, em: data.atualizado_em } : null); });
    ler();
    const t = setInterval(ler, 10000);
    return () => { vivo = false; clearInterval(t); };
  }, [motoristaId]);

  if (pos === undefined) return null;
  if (!pos) {
    return <p className="rounded-lg bg-amarelo/20 px-3 py-1.5 text-sm">O motorista ainda não enviou a localização dele.</p>;
  }

  const minutos = Math.max(0, Math.round((Date.now() - new Date(pos.em).getTime()) / 60000));
  // A distribuição só considera posições dos últimos 10 minutos.
  const antiga = minutos > 10;
  const temOrigem = c.origem_lat != null && c.origem_lng != null;
  const km = temOrigem ? distanciaKm(pos, { lat: c.origem_lat!, lng: c.origem_lng! }) : null;
  const linkMapa = temOrigem
    ? `https://www.google.com/maps/dir/?api=1&travelmode=two-wheeler&origin=${pos.lat},${pos.lng}&destination=${c.origem_lat},${c.origem_lng}`
    : `https://www.google.com/maps/search/?api=1&query=${pos.lat},${pos.lng}`;

  return (
    <div className="space-y-2 rounded-lg border border-borda px-3 py-2 text-sm">
      <p>
        <strong>Localização do motorista:</strong>{" "}
        {km != null && <>a <strong>{km.toFixed(1).replace(".", ",")} km</strong> em linha reta da saída · </>}
        atualizada {minutos === 0 ? "agora há pouco" : `há ${minutos} min`}
        {" · "}
        <a className="font-bold text-verde underline" href={linkMapa} target="_blank" rel="noreferrer">
          ver no Google Maps
        </a>
      </p>
      {antiga && (
        <p className="text-xs font-bold text-red-700">
          Localização antiga: a distribuição automática não usa posições com mais de 10 minutos.
        </p>
      )}
      <MapaCorrida corrida={c} motoristaId={motoristaId} />
    </div>
  );
}

function segundosRestantes(expiraEm: string, agora: number) {
  return Math.max(0, Math.ceil((new Date(expiraEm).getTime() - agora) / 1000));
}

/** Total da corrida e como ele se divide entre a Millenio e o motorista. */
function ValoresCorrida({ corrida: c }: { corrida: Corrida }) {
  const total = Number(c.valor_estimado);
  // A parte da Millenio é calculada quando a corrida é oferecida ou passada a um motorista
  // (motorista do Ponto não paga porcentagem).
  const temDivisao = c.valor_millenio != null;
  const pct = Number(c.percentual_millenio ?? 0).toString().replace(".", ",");
  return (
    <div className="grid grid-cols-3 gap-2 rounded-lg border border-borda px-3 py-2 text-center text-sm">
      <div>
        <p className="text-xs text-gray-600">Millenio{temDivisao && ` (${pct}%)`}</p>
        <p className="font-bold">{temDivisao ? formatarReais(Number(c.valor_millenio)) : "—"}</p>
      </div>
      <div>
        <p className="text-xs text-gray-600">Motorista</p>
        <p className="font-bold">{temDivisao ? formatarReais(valorDoMotorista(c)) : "—"}</p>
      </div>
      <div>
        <p className="text-xs text-gray-600">Total</p>
        <p className="font-bold text-verde">{formatarReais(total)}</p>
      </div>
      {!temDivisao && (
        <p className="col-span-3 text-xs text-gray-600">A divisão aparece quando a corrida for oferecida a um motorista.</p>
      )}
    </div>
  );
}
