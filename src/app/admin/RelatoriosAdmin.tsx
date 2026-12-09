"use client";

import { useCallback, useEffect, useState } from "react";
import { data as formatarData } from "@/lib/datas";
import { formatarReais } from "@/lib/preco";
import { criarClienteNavegador } from "@/lib/supabase/client";

type Agrupar = "day" | "week" | "month";
type LinhaPeriodo = { periodo: string; corridas: number; concluidas: number; canceladas: number; valor_concluidas: number; km_concluidas: number; valor_millenio: number };
type LinhaMotorista = { motorista_id: string; nome: string; categoria: "app" | "ponto"; concluidas: number; valor_concluidas: number; valor_motorista: number; valor_millenio: number; km_concluidas: number; recusas: number; sem_resposta: number; nota_media: number | null };

const rotuloTipo = (c: string | null) => (c === "ponto" ? "Ponto" : "App");

const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
function menosDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

const ATALHOS: { rotulo: string; agrupar: Agrupar; dias: number }[] = [
  { rotulo: "Diário (últimos 30 dias)", agrupar: "day", dias: 29 },
  { rotulo: "Semanal (últimas 12 semanas)", agrupar: "week", dias: 7 * 12 - 1 },
  { rotulo: "Mensal (últimos 12 meses)", agrupar: "month", dias: 365 },
];

/** Relatórios de corridas: por dia, semana ou mês, e por motorista. */
export function RelatoriosAdmin() {
  const supabase = criarClienteNavegador();
  const [agrupar, setAgrupar] = useState<Agrupar>("day");
  const [fim, setFim] = useState(hojeSP());
  const [inicio, setInicio] = useState(menosDias(hojeSP(), 29));
  const [periodos, setPeriodos] = useState<LinhaPeriodo[]>([]);
  const [porMotorista, setPorMotorista] = useState<LinhaMotorista[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    const [a, b] = await Promise.all([
      supabase.rpc("relatorio_periodos", { p_inicio: inicio, p_fim: fim, p_agrupar: agrupar }),
      supabase.rpc("relatorio_motoristas", { p_inicio: inicio, p_fim: fim }),
    ]);
    if (a.error || b.error) setErro((a.error ?? b.error)!.message);
    setPeriodos((a.data ?? []) as LinhaPeriodo[]);
    setPorMotorista((b.data ?? []) as LinhaMotorista[]);
  }, [supabase, inicio, fim, agrupar]);
  useEffect(() => { carregar(); }, [carregar]);

  const tot = periodos.reduce(
    (s, p) => ({ corridas: s.corridas + Number(p.corridas), concluidas: s.concluidas + Number(p.concluidas),
      canceladas: s.canceladas + Number(p.canceladas), valor: s.valor + Number(p.valor_concluidas), km: s.km + Number(p.km_concluidas),
      millenio: s.millenio + Number(p.valor_millenio ?? 0) }),
    { corridas: 0, concluidas: 0, canceladas: 0, valor: 0, km: 0, millenio: 0 },
  );
  const maxValor = Math.max(1, ...periodos.map((p) => Number(p.valor_concluidas)));
  const rotuloPeriodo = (iso: string) =>
    agrupar === "month"
      ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
      : agrupar === "week" ? `Semana de ${formatarData(iso)}` : formatarData(iso);

  function exportarCsv() {
    const linhas = [
      ["Motorista", "Tipo", "Corridas concluídas", "Valor total (R$)", "Motorista recebeu (R$)", "Millênio (R$)", "Km", "Recusas", "Sem resposta", "Nota média"],
      ...porMotorista.map((m) => [m.nome, rotuloTipo(m.categoria), m.concluidas, Number(m.valor_concluidas).toFixed(2).replace(".", ","),
        Number(m.valor_motorista).toFixed(2).replace(".", ","), Number(m.valor_millenio).toFixed(2).replace(".", ","),
        Number(m.km_concluidas).toFixed(1).replace(".", ","), m.recusas, m.sem_resposta, m.nota_media ?? ""]),
    ];
    const csv = "﻿" + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `relatorio-motoristas-${inicio}-a-${fim}.csv`;
    a.click();
  }

  return (
    <div className="space-y-4">
      <div className="cartao flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {ATALHOS.map((at) => (
            <button key={at.agrupar}
              className={agrupar === at.agrupar ? "botao px-3 py-1.5 text-sm" : "botao-contorno px-3 py-1.5 text-sm"}
              onClick={() => { setAgrupar(at.agrupar); setFim(hojeSP()); setInicio(menosDias(hojeSP(), at.dias)); }}>
              {at.rotulo}
            </button>
          ))}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          <div className="min-w-0"><label className="rotulo">De</label><input type="date" className="campo min-w-0 py-1.5" value={inicio} onChange={(e) => setInicio(e.target.value)} /></div>
          <div className="min-w-0"><label className="rotulo">Até</label><input type="date" className="campo min-w-0 py-1.5" value={fim} onChange={(e) => setFim(e.target.value)} /></div>
        </div>
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Numero rotulo="Corridas pedidas" valor={String(tot.corridas)} />
        <Numero rotulo="Concluídas" valor={String(tot.concluidas)} />
        <Numero rotulo="Canceladas" valor={String(tot.canceladas)} />
        <Numero rotulo="Valor das concluídas" valor={formatarReais(tot.valor)} />
        <Numero rotulo="Millênio recebeu" valor={formatarReais(tot.millenio)} />
      </div>

      <section className="cartao overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-preto text-xs uppercase text-white">
            <tr>
              <th className="px-4 py-2">Período</th><th className="px-4 py-2 text-right">Pedidas</th>
              <th className="px-4 py-2 text-right">Concluídas</th><th className="px-4 py-2 text-right">Canceladas</th>
              <th className="px-4 py-2 text-right">Km</th><th className="px-4 py-2">Valor</th>
              <th className="px-4 py-2 text-right">Millênio recebeu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {periodos.map((p) => (
              <tr key={p.periodo}>
                <td className="px-4 py-2 whitespace-nowrap">{rotuloPeriodo(p.periodo)}</td>
                <td className="px-4 py-2 text-right">{p.corridas}</td>
                <td className="px-4 py-2 text-right">{p.concluidas}</td>
                <td className="px-4 py-2 text-right">{p.canceladas}</td>
                <td className="px-4 py-2 text-right">{Number(p.km_concluidas).toFixed(1).replace(".", ",")}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 rounded-full bg-verde" style={{ width: `${(Number(p.valor_concluidas) / maxValor) * 8}rem` }} />
                    <span className="whitespace-nowrap font-semibold">{formatarReais(Number(p.valor_concluidas))}</span>
                  </div>
                </td>
                <td className="px-4 py-2 text-right font-semibold whitespace-nowrap text-verde">{formatarReais(Number(p.valor_millenio ?? 0))}</td>
              </tr>
            ))}
            {periodos.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-center text-gray-600">Sem corridas no período.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="cartao overflow-x-auto p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="titulo-marca text-2xl text-verde">Por motorista</h2>
          <button className="botao-contorno px-3 py-1.5 text-sm" onClick={exportarCsv}>Baixar planilha (CSV)</button>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-preto text-xs uppercase text-white">
            <tr>
              <th className="px-4 py-2">Motorista</th><th className="px-4 py-2">Tipo</th><th className="px-4 py-2 text-right">Corridas</th>
              <th className="px-4 py-2 text-right">Motorista recebeu</th><th className="px-4 py-2 text-right">Km</th>
              <th className="px-4 py-2 text-right">Recusas</th><th className="px-4 py-2 text-right">Sem resposta</th>
              <th className="px-4 py-2 text-right">Nota</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {porMotorista.map((m) => (
              <tr key={m.motorista_id}>
                <td className="px-4 py-2 font-semibold">{m.nome}</td>
                <td className="px-4 py-2">{rotuloTipo(m.categoria)}</td>
                <td className="px-4 py-2 text-right">{m.concluidas}</td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  {formatarReais(Number(m.valor_motorista))}
                  {Number(m.valor_millenio) > 0 && (
                    <span className="block text-xs text-gray-600">de {formatarReais(Number(m.valor_concluidas))}</span>
                  )}
                </td>
                <td className="px-4 py-2 text-right">{Number(m.km_concluidas).toFixed(1).replace(".", ",")}</td>
                <td className="px-4 py-2 text-right">{m.recusas}</td>
                <td className="px-4 py-2 text-right">{m.sem_resposta}</td>
                <td className="px-4 py-2 text-right">{m.nota_media ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="cartao">
      <p className="rotulo">{rotulo}</p>
      <p className="titulo-marca text-3xl text-verde">{valor}</p>
    </div>
  );
}
