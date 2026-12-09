"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { formatarReais } from "@/lib/preco";
import type { ConfigEmpresa, RegraTarifa } from "@/lib/tipos";
import { TituloComAjuda } from "@/components/TituloComAjuda";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));
const fmt = (n: number) => String(Number(n)).replace(".", ",");
const reais = (n: number) => Number(n).toFixed(2).replace(".", ",");

type Props = { empresaId: string; config: ConfigEmpresa; aoSalvar: () => void };

/**
 * Seção "Tarifas": valor padrão por km, tarifa do ponto (porcentagem da Millênio), tarifa dinâmica agora,
 * horários com tarifa dinâmica e saldo pré-pago dos motoristas.
 */
export function TarifasAdmin({ empresaId, config, aoSalvar }: Props) {
  return (
    <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
      <ValorPorKm config={config} aoSalvar={aoSalvar} />
      <TarifaDoPonto config={config} aoSalvar={aoSalvar} />
      <DinamicaAgora config={config} aoSalvar={aoSalvar} />
      <RegrasTarifa empresaId={empresaId} />
      <SaldoPrePago config={config} aoSalvar={aoSalvar} />
    </div>
  );
}

/** Formulário com aviso de erro/sucesso e botão salvar. */
function useSalvar(aoSalvar: () => void) {
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function salvar(acao: () => PromiseLike<{ error: { message: string } | null }>) {
    setOk(false);
    setEnviando(true);
    const { error } = await acao();
    setEnviando(false);
    if (error) return setErro(error.message);
    setErro(null);
    setOk(true);
    aoSalvar();
  }

  const rodape = (
    <>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      {ok && <p className="text-sm font-semibold text-verde">Salvo.</p>}
      <button className="botao" disabled={enviando}>{enviando ? "Salvando..." : "Salvar"}</button>
    </>
  );
  return { salvar, setErro, rodape };
}

function ValorPorKm({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const { salvar, setErro, rodape } = useSalvar(aoSalvar);

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const km = num(f.get("tarifa_km"));
    const base = num(f.get("tarifa_base"));
    const minima = num(f.get("tarifa_minima"));
    if (!(km > 0)) return setErro("Informe o valor por km (maior que zero)");
    if (!(base >= 0) || !(minima >= 0)) return setErro("Os valores não podem ser negativos");
    salvar(() =>
      criarClienteNavegador().rpc("atualizar_tarifas", { p_tarifa_km: km, p_tarifa_base: base, p_tarifa_minima: minima }),
    );
  }

  const exemplo = Math.max(Number(config.tarifa_base) + 5 * Number(config.tarifa_km), Number(config.tarifa_minima));
  return (
    <form onSubmit={enviar} className="cartao space-y-4">
      <TituloComAjuda titulo="Valor padrão por km">
        Valor da corrida = bandeirada + km rodados × valor por km. Se der menos que a corrida mínima,
        cobra a mínima. A tarifa dinâmica multiplica esse valor.
      </TituloComAjuda>
      <div className="campos-alinhados sm:grid-cols-3">
        <div>
          <label className="rotulo" htmlFor="tkm">Valor por km (R$)</label>
          <input id="tkm" name="tarifa_km" className="campo" inputMode="decimal" required defaultValue={reais(config.tarifa_km)} />
        </div>
        <div>
          <label className="rotulo" htmlFor="tbase">Bandeirada (R$)</label>
          <input id="tbase" name="tarifa_base" className="campo" inputMode="decimal" required defaultValue={reais(config.tarifa_base)} />
        </div>
        <div>
          <label className="rotulo" htmlFor="tmin">Corrida mínima (R$)</label>
          <input id="tmin" name="tarifa_minima" className="campo" inputMode="decimal" required defaultValue={reais(config.tarifa_minima)} />
        </div>
      </div>
      <p className="text-xs text-gray-600">
        Exemplo com os valores salvos: uma corrida de 5 km sai por {formatarReais(exemplo)} (sem tarifa dinâmica).
      </p>
      {rodape}
    </form>
  );
}

/** Porcentagem que a Millênio fica de cada corrida dos motoristas do tipo App. */
function TarifaDoPonto({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const { salvar, setErro, rodape } = useSalvar(aoSalvar);

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pct = num(new FormData(e.currentTarget).get("percentual_millenio") || "0");
    if (!(pct >= 0 && pct <= 100)) return setErro("A porcentagem deve ficar entre 0 e 100");
    salvar(() => criarClienteNavegador().rpc("atualizar_percentual_millenio", { p_percentual: pct }));
  }

  const pct = Number(config.percentual_millenio ?? 0);
  const exemplo = 20;
  return (
    <form onSubmit={enviar} className="cartao space-y-4">
      <TituloComAjuda titulo="Tarifa do ponto">
        <span className="block">
          Porcentagem que a Millênio fica de cada corrida feita por motorista do tipo App.
          O cliente continua vendo o valor total; o motorista vê o valor que vai receber (o total menos esta porcentagem).
        </span>
        <span className="mt-2 block">Não vale para motoristas do tipo Ponto: eles recebem o valor total.</span>
      </TituloComAjuda>
      <div className="campos-alinhados sm:grid-cols-2">
        <div>
          <label className="rotulo" htmlFor="pmil">Porcentagem da Millênio (%)</label>
          <input id="pmil" name="percentual_millenio" className="campo" inputMode="decimal" required defaultValue={fmt(pct)} />
        </div>
      </div>
      <p className="text-xs text-gray-600">
        Exemplo com o valor salvo: numa corrida de {formatarReais(exemplo)}, a Millênio fica com{" "}
        {formatarReais(Math.round(exemplo * pct) / 100)} e o motorista App recebe{" "}
        {formatarReais(exemplo - Math.round(exemplo * pct) / 100)}.
      </p>
      {rodape}
    </form>
  );
}

function DinamicaAgora({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const { salvar, setErro, rodape } = useSalvar(aoSalvar);

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mult = f.get("dinamica_ligada") ? num(f.get("dinamica_multiplicador")) : 1;
    if (!(mult >= 1 && mult <= 5)) return setErro("O multiplicador deve ficar entre 1 e 5");
    salvar(() =>
      criarClienteNavegador().rpc("atualizar_dinamica", { p_multiplicador: mult, p_motivo: f.get("dinamica_motivo") }),
    );
  }

  const ligada = Number(config.dinamica_multiplicador) > 1;
  return (
    <form onSubmit={enviar} className="cartao space-y-4">
      <TituloComAjuda titulo="Tarifa dinâmica agora">
        Use em dias de chuva ou situações especiais. Vale até você desligar.
      </TituloComAjuda>
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" name="dinamica_ligada" defaultChecked={ligada} /> Ligar tarifa dinâmica
      </label>
      <div className="campos-alinhados sm:grid-cols-2">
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
      {rodape}
    </form>
  );
}

function SaldoPrePago({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const { salvar, setErro, rodape } = useSalvar(aoSalvar);

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pct = num(f.get("desconto_percentual") || "0");
    const fixo = num(f.get("desconto_fixo") || "0");
    if (!(pct >= 0 && pct <= 100)) return setErro("O percentual deve ficar entre 0 e 100");
    if (!(fixo >= 0)) return setErro("O valor fixo não pode ser negativo");
    salvar(() =>
      criarClienteNavegador().rpc("atualizar_saldo_regras", {
        p_controle_saldo: f.get("controle_saldo") === "on",
        p_desconto_percentual: pct,
        p_desconto_fixo: fixo,
      }),
    );
  }

  return (
    <form onSubmit={enviar} className="cartao space-y-4">
      <TituloComAjuda titulo="Saldo pré-pago dos motoristas">
        <span className="block">
          Cada corrida concluída é descontada do saldo do motorista, e quem fica sem saldo deixa de receber corridas.
        </span>
        <span className="mt-2 block">
          Exemplos: 100% e R$ 0,00 desconta o valor inteiro da corrida; 10% e R$ 0,00 desconta uma comissão;
          0% e R$ 1,50 desconta uma taxa fixa.
        </span>
      </TituloComAjuda>
      <label className="flex items-center gap-2 font-semibold">
        <input type="checkbox" name="controle_saldo" defaultChecked={config.controle_saldo} />
        Ligar controle de saldo
      </label>
      <div className="campos-alinhados sm:grid-cols-2">
        <div>
          <label className="rotulo" htmlFor="desconto_percentual">Desconto: % do valor da corrida</label>
          <input id="desconto_percentual" name="desconto_percentual" className="campo" inputMode="decimal"
            defaultValue={fmt(config.desconto_percentual)} />
        </div>
        <div>
          <label className="rotulo" htmlFor="desconto_fixo">+ Valor fixo por corrida (R$)</label>
          <input id="desconto_fixo" name="desconto_fixo" className="campo" inputMode="decimal"
            defaultValue={reais(config.desconto_fixo)} />
        </div>
      </div>
      <p className="text-xs text-gray-600">As recargas e o extrato de cada motorista ficam na seção “Saldo dos motoristas”.</p>
      {rodape}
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
