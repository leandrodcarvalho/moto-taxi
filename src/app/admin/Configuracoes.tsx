"use client";

import { useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { ConfigEmpresa } from "@/lib/tipos";
import { TituloComAjuda } from "@/components/TituloComAjuda";
import { aoDigitarComMascara, mascararTelefone } from "@/lib/mascaras";

/** Telefone do suporte e regras do saldo pré-pago. */
export function Configuracoes({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const num = (k: string) => Number(String(f.get(k) || "0").replace(",", "."));
    const pct = num("desconto_percentual");
    const fixo = num("desconto_fixo");
    if (!(pct >= 0 && pct <= 100)) return setErro("O percentual deve ficar entre 0 e 100");
    if (!(fixo >= 0)) return setErro("O valor fixo não pode ser negativo");
    setErro(null);
    setOk(false);
    setEnviando(true);
    const { error } = await criarClienteNavegador().rpc("atualizar_configuracoes", {
      p_telefone_suporte: f.get("telefone_suporte"),
      p_controle_saldo: f.get("controle_saldo") === "on",
      p_desconto_percentual: pct,
      p_desconto_fixo: fixo,
    });
    setEnviando(false);
    if (error) return setErro(error.message);
    setOk(true);
    aoSalvar();
  }

  return (
    <form onSubmit={enviar} className="cartao max-w-xl space-y-5">
      <fieldset className="space-y-2">
        <legend className="titulo-marca text-2xl text-verde">Suporte</legend>
        <label className="rotulo" htmlFor="telefone_suporte">Telefone do suporte</label>
        <input id="telefone_suporte" name="telefone_suporte" className="campo" type="tel"
          placeholder="(14) 3732-0000" inputMode="tel" maxLength={15}
          defaultValue={config.telefone_suporte ? mascararTelefone(config.telefone_suporte) : ""}
          onChange={aoDigitarComMascara(mascararTelefone)} />
        <p className="text-xs text-gray-600">
          Aparece na tela inicial e nas telas do cliente e do motorista, com o aviso de atendimento {config.horario_suporte}.
        </p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="w-full">
          <TituloComAjuda titulo="Saldo pré-pago dos motoristas">
            <span className="block">
              Cada corrida concluída é descontada do saldo do motorista, e quem fica sem saldo deixa de receber corridas.
            </span>
            <span className="mt-2 block">
              Exemplos: 100% e R$ 0,00 desconta o valor inteiro da corrida; 10% e R$ 0,00 desconta uma comissão;
              0% e R$ 1,50 desconta uma taxa fixa.
            </span>
          </TituloComAjuda>
        </legend>
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" name="controle_saldo" defaultChecked={config.controle_saldo} />
          Ligar controle de saldo
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="rotulo" htmlFor="desconto_percentual">Desconto: % do valor da corrida</label>
            <input id="desconto_percentual" name="desconto_percentual" className="campo" inputMode="decimal"
              defaultValue={String(Number(config.desconto_percentual)).replace(".", ",")} />
          </div>
          <div>
            <label className="rotulo" htmlFor="desconto_fixo">+ Valor fixo por corrida (R$)</label>
            <input id="desconto_fixo" name="desconto_fixo" className="campo" inputMode="decimal"
              defaultValue={Number(config.desconto_fixo).toFixed(2).replace(".", ",")} />
          </div>
        </div>
      </fieldset>

      {erro && <p className="text-sm text-red-700">{erro}</p>}
      {ok && <p className="text-sm font-semibold text-verde">Configurações salvas.</p>}
      <button className="botao" disabled={enviando}>{enviando ? "Salvando..." : "Salvar configurações"}</button>
    </form>
  );
}
