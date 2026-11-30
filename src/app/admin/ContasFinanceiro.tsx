"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatarReais } from "@/lib/preco";
import { data as formatarData, dataHora } from "@/lib/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { Conta } from "@/lib/tipos";

type Filtro = "abertas" | "todas";

function mesAtual() {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD
  return hoje.slice(0, 7);
}

/** Contas a receber e a pagar da central, para fechar o caixa sem planilha. */
export function ContasFinanceiro({ empresaId }: { empresaId: string }) {
  const supabase = criarClienteNavegador();
  const [contas, setContas] = useState<Conta[]>([]);
  const [mes, setMes] = useState(mesAtual());
  const [filtro, setFiltro] = useState<Filtro>("abertas");
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("contas").select("*").eq("empresa_id", empresaId)
      .order("vencimento", { ascending: true }).limit(1000);
    setContas((data ?? []) as Conta[]);
  }, [supabase, empresaId]);

  useEffect(() => { carregar(); }, [carregar]);

  const r = useMemo(() => {
    const soma = (lista: Conta[]) => lista.reduce((s, c) => s + Number(c.valor), 0);
    const doMes = (c: Conta) => c.pago_em && c.pago_em.slice(0, 7) === mes;
    const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const abertas = contas.filter((c) => !c.pago_em);
    return {
      aReceber: soma(abertas.filter((c) => c.tipo === "receber")),
      aPagar: soma(abertas.filter((c) => c.tipo === "pagar")),
      vencidas: abertas.filter((c) => c.vencimento < hoje).length,
      recebido: soma(contas.filter((c) => c.tipo === "receber" && doMes(c))),
      pago: soma(contas.filter((c) => c.tipo === "pagar" && doMes(c))),
      hoje,
    };
  }, [contas, mes]);

  const lista = contas.filter((c) =>
    filtro === "abertas" ? !c.pago_em : c.vencimento.slice(0, 7) === mes || (c.pago_em ?? "").slice(0, 7) === mes,
  );

  async function marcarPaga(c: Conta) {
    const { error } = await supabase.from("contas").update({ pago_em: new Date().toISOString() }).eq("id", c.id);
    if (error) alert(error.message);
    carregar();
  }

  async function excluir(c: Conta) {
    if (!confirm(`Excluir "${c.descricao}"?`)) return;
    const { error } = await supabase.from("contas").delete().eq("id", c.id);
    if (error) alert(error.message);
    carregar();
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao rotulo="A receber (em aberto)" valor={r.aReceber} cor="text-verde" />
        <Cartao rotulo="A pagar (em aberto)" valor={r.aPagar} cor="text-red-700" />
        <Cartao rotulo="Recebido no mês" valor={r.recebido} cor="text-verde" />
        <Cartao rotulo="Pago no mês" valor={r.pago} cor="text-red-700" />
      </div>

      <div className="cartao flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="rotulo inline">Resultado do mês: </span>
          <span className={`text-xl font-extrabold ${r.recebido - r.pago < 0 ? "text-red-700" : "text-verde"}`}>
            {formatarReais(r.recebido - r.pago)}
          </span>
          {r.vencidas > 0 && <span className="ml-3 text-sm font-bold text-red-700">{r.vencidas} conta(s) vencida(s)</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <input type="month" className="campo w-auto py-1.5" value={mes} onChange={(e) => setMes(e.target.value || mesAtual())} />
          <select className="campo w-auto py-1.5" value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            <option value="abertas">Em aberto (todas as datas)</option>
            <option value="todas">Todas do mês</option>
          </select>
          <button className="botao-destaque px-3 py-1.5 text-sm" onClick={() => setNovo((v) => !v)}>
            {novo ? "Fechar" : "+ Nova conta"}
          </button>
        </div>
      </div>

      {novo && <NovaConta empresaId={empresaId} aoSalvar={() => { setNovo(false); carregar(); }} />}

      <div className="cartao overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-preto text-xs uppercase text-white">
            <tr>
              <th className="px-4 py-2">Tipo</th>
              <th className="px-4 py-2">Descrição</th>
              <th className="px-4 py-2">Vencimento</th>
              <th className="px-4 py-2 text-right">Valor</th>
              <th className="px-4 py-2">Situação</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {lista.map((c) => {
              const vencida = !c.pago_em && c.vencimento < r.hoje;
              return (
                <tr key={c.id}>
                  <td className="px-4 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${c.tipo === "receber" ? "bg-limao/40" : "bg-red-100 text-red-800"}`}>
                      {c.tipo === "receber" ? "Receber" : "Pagar"}
                    </span>
                  </td>
                  <td className="px-4 py-2">{c.descricao}</td>
                  <td className={`px-4 py-2 whitespace-nowrap ${vencida ? "font-bold text-red-700" : ""}`}>{formatarData(c.vencimento)}</td>
                  <td className="px-4 py-2 text-right font-semibold whitespace-nowrap">{formatarReais(Number(c.valor))}</td>
                  <td className="px-4 py-2 text-xs">
                    {c.pago_em
                      ? `${c.tipo === "receber" ? "Recebida" : "Paga"} em ${dataHora(c.pago_em)}`
                      : vencida ? "Vencida" : "Em aberto"}
                  </td>
                  <td className="px-4 py-2">
                    {c.origem === "manual" && !c.pago_em && (
                      <div className="flex justify-end gap-1">
                        <button className="rounded-lg border border-verde px-2 py-1 text-xs font-bold text-verde" onClick={() => marcarPaga(c)}>
                          {c.tipo === "receber" ? "Recebida" : "Paga"}
                        </button>
                        <button className="rounded-lg border border-red-700 px-2 py-1 text-xs font-bold text-red-700" onClick={() => excluir(c)}>
                          Excluir
                        </button>
                      </div>
                    )}
                    {c.origem === "recarga" && <span className="text-xs text-gray-600">Recarga</span>}
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-4 text-center text-gray-600">Nenhuma conta aqui.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Cartao({ rotulo, valor, cor }: { rotulo: string; valor: number; cor: string }) {
  return (
    <div className="cartao">
      <p className="rotulo">{rotulo}</p>
      <p className={`titulo-marca text-3xl ${cor}`}>{formatarReais(valor)}</p>
    </div>
  );
}

function NovaConta({ empresaId, aoSalvar }: { empresaId: string; aoSalvar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const valor = Number(String(f.get("valor")).replace(",", "."));
    if (!Number.isFinite(valor) || valor <= 0) return setErro("Informe um valor maior que zero");
    setErro(null);
    setEnviando(true);
    const { error } = await criarClienteNavegador().from("contas").insert({
      empresa_id: empresaId,
      tipo: f.get("tipo"),
      descricao: String(f.get("descricao")).trim(),
      valor,
      vencimento: f.get("vencimento"),
      pago_em: f.get("quitada") ? new Date().toISOString() : null,
    });
    setEnviando(false);
    if (error) return setErro(error.message);
    aoSalvar();
  }

  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return (
    <form onSubmit={enviar} className="cartao grid gap-3 sm:grid-cols-2 lg:grid-cols-[9rem_1fr_9rem_10rem]">
      <div>
        <label className="rotulo">Tipo</label>
        <select name="tipo" className="campo" defaultValue="pagar">
          <option value="pagar">A pagar</option>
          <option value="receber">A receber</option>
        </select>
      </div>
      <div>
        <label className="rotulo">Descrição</label>
        <input name="descricao" className="campo" required placeholder="Ex.: aluguel do ponto, internet" />
      </div>
      <div>
        <label className="rotulo">Valor (R$)</label>
        <input name="valor" className="campo" inputMode="decimal" required placeholder="0,00" />
      </div>
      <div>
        <label className="rotulo">Vencimento</label>
        <input name="vencimento" type="date" className="campo" required defaultValue={hoje} />
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="quitada" /> Já foi paga / recebida
      </label>
      <div className="sm:col-span-2 lg:col-span-2 lg:text-right">
        <button className="botao w-full lg:w-auto" disabled={enviando}>{enviando ? "Salvando..." : "Salvar conta"}</button>
      </div>
      {erro && <p className="text-sm text-red-700 sm:col-span-2 lg:col-span-4">{erro}</p>}
    </form>
  );
}
