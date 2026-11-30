"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { ConfigEmpresa, RegraTarifa } from "@/lib/tipos";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));
const fmt = (n: number) => String(Number(n)).replace(".", ",");

/** Tarifa dinâmica (ajuste manual e regras por horário) e distribuição automática das chamadas. */
export function OperacaoAdmin({ empresaId, config, aoSalvar }: { empresaId: string; config: ConfigEmpresa; aoSalvar: () => void }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <AjusteOperacao config={config} aoSalvar={aoSalvar} />
      <RegrasTarifa empresaId={empresaId} />
    </div>
  );
}

function AjusteOperacao({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mult = f.get("dinamica_ligada") ? num(f.get("dinamica_multiplicador")) : 1;
    const seg = Math.round(num(f.get("oferta_segundos")));
    if (!(mult >= 1 && mult <= 5)) return setErro("O multiplicador deve ficar entre 1 e 5");
    if (!(seg >= 10 && seg <= 300)) return setErro("O tempo para responder deve ficar entre 10 e 300 segundos");
    setErro(null); setOk(false);
    const { error } = await criarClienteNavegador().rpc("atualizar_operacao", {
      p_dinamica_multiplicador: mult,
      p_dinamica_motivo: f.get("dinamica_motivo"),
      p_distribuicao_automatica: f.get("distribuicao") === "on",
      p_oferta_segundos: seg,
    });
    if (error) return setErro(error.message);
    setOk(true);
    aoSalvar();
  }

  const ligada = Number(config.dinamica_multiplicador) > 1;
  return (
    <form onSubmit={salvar} className="cartao space-y-5">
      <fieldset className="space-y-3">
        <legend className="titulo-marca text-2xl text-verde">Tarifa dinâmica agora</legend>
        <p className="text-sm text-gray-600">Use em dias de chuva ou situações especiais. Vale até você desligar.</p>
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" name="dinamica_ligada" defaultChecked={ligada} /> Ligar tarifa dinâmica
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="rotulo" htmlFor="dm">Multiplicador</label>
            <input id="dm" name="dinamica_multiplicador" className="campo" inputMode="decimal"
              defaultValue={fmt(ligada ? config.dinamica_multiplicador : 1.3)} />
            <p className="mt-1 text-xs text-gray-600">Ex.: 1,3 = valor 30% maior.</p>
          </div>
          <div>
            <label className="rotulo" htmlFor="dmo">Motivo mostrado ao cliente</label>
            <input id="dmo" name="dinamica_motivo" className="campo" placeholder="Chuva" defaultValue={config.dinamica_motivo ?? ""} />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="titulo-marca text-2xl text-verde">Distribuição automática</legend>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="distribuicao" className="mt-1" defaultChecked={config.distribuicao_automatica} />
          <span>
            <strong>Distribuir as chamadas automaticamente</strong>
            <span className="block text-sm text-gray-600">
              A chamada vai para o motorista disponível mais perto (ou o que está há mais tempo sem corrida).
              Se ele recusar ou não responder, passa para o próximo. Sem ninguém disponível, fica na aba Aguardando.
            </span>
          </span>
        </label>
        <div className="max-w-48">
          <label className="rotulo" htmlFor="os">Tempo para responder (segundos)</label>
          <input id="os" name="oferta_segundos" className="campo" inputMode="numeric" defaultValue={config.oferta_segundos} />
        </div>
      </fieldset>

      {erro && <p className="text-sm text-red-700">{erro}</p>}
      {ok && <p className="text-sm font-semibold text-verde">Salvo.</p>}
      <button className="botao">Salvar</button>
    </form>
  );
}

function RegrasTarifa({ empresaId }: { empresaId: string }) {
  const supabase = criarClienteNavegador();
  const [regras, setRegras] = useState<RegraTarifa[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("regras_tarifa").select("*").eq("empresa_id", empresaId).order("hora_inicio");
    setRegras((data ?? []) as RegraTarifa[]);
  }, [supabase, empresaId]);
  useEffect(() => { carregar(); }, [carregar]);

  async function criar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const dias = f.getAll("dias").map(Number);
    const mult = num(f.get("multiplicador"));
    if (!dias.length) return setErro("Escolha pelo menos um dia");
    if (!(mult > 1 && mult <= 5)) return setErro("O multiplicador deve ser maior que 1 e até 5");
    setErro(null);
    const { error } = await supabase.from("regras_tarifa").insert({
      empresa_id: empresaId,
      descricao: String(f.get("descricao")).trim(),
      dias,
      hora_inicio: f.get("hora_inicio"),
      hora_fim: f.get("hora_fim"),
      multiplicador: mult,
    });
    if (error) return setErro(error.message);
    form.reset();
    carregar();
  }

  async function alternar(r: RegraTarifa) {
    await supabase.from("regras_tarifa").update({ ativo: !r.ativo }).eq("id", r.id);
    carregar();
  }
  async function apagar(r: RegraTarifa) {
    if (!confirm(`Apagar a regra "${r.descricao}"?`)) return;
    await supabase.from("regras_tarifa").delete().eq("id", r.id);
    carregar();
  }

  return (
    <section className="cartao space-y-4">
      <h2 className="titulo-marca text-2xl text-verde">Horários com tarifa dinâmica</h2>
      <p className="text-sm text-gray-600">
        Regras automáticas, por exemplo horário de pico. Se mais de uma valer ao mesmo tempo, usa a maior.
      </p>
      <ul className="divide-y divide-borda text-sm">
        {regras.map((r) => (
          <li key={r.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 ${r.ativo ? "" : "opacity-50"}`}>
            <span>
              <strong>{r.descricao}</strong> · x{fmt(r.multiplicador)}
              <span className="block text-gray-600">
                {r.dias.length === 7 ? "Todos os dias" : r.dias.map((d) => DIAS[d]).join(", ")} ·{" "}
                {r.hora_inicio.slice(0, 5)} às {r.hora_fim.slice(0, 5)}
              </span>
            </span>
            <span className="flex gap-1">
              <button className="rounded-lg border border-verde px-2 py-1 text-xs font-bold text-verde" onClick={() => alternar(r)}>
                {r.ativo ? "Pausar" : "Ativar"}
              </button>
              <button className="rounded-lg border border-red-700 px-2 py-1 text-xs font-bold text-red-700" onClick={() => apagar(r)}>
                Apagar
              </button>
            </span>
          </li>
        ))}
        {regras.length === 0 && <li className="py-2 text-gray-600">Nenhuma regra cadastrada.</li>}
      </ul>

      <form onSubmit={criar} className="grid gap-3 rounded-xl bg-fundo p-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="rotulo" htmlFor="rd">Nome da regra</label>
          <input id="rd" name="descricao" className="campo" required placeholder="Pico da tarde" />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          {DIAS.map((d, i) => (
            <label key={d} className="flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-sm">
              <input type="checkbox" name="dias" value={i} defaultChecked={i >= 1 && i <= 5} /> {d}
            </label>
          ))}
        </div>
        <div>
          <label className="rotulo" htmlFor="hi">Das</label>
          <input id="hi" name="hora_inicio" type="time" className="campo" required defaultValue="17:00" />
        </div>
        <div>
          <label className="rotulo" htmlFor="hf">Até</label>
          <input id="hf" name="hora_fim" type="time" className="campo" required defaultValue="19:00" />
        </div>
        <div>
          <label className="rotulo" htmlFor="rm">Multiplicador</label>
          <input id="rm" name="multiplicador" className="campo" inputMode="decimal" required defaultValue="1,2" />
        </div>
        <div className="flex items-end">
          <button className="botao w-full">Adicionar regra</button>
        </div>
        {erro && <p className="text-sm text-red-700 sm:col-span-2">{erro}</p>}
      </form>
    </section>
  );
}
