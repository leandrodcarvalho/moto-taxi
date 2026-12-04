"use client";

import { useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { ConfigEmpresa } from "@/lib/tipos";
import { TituloComAjuda } from "@/components/TituloComAjuda";
import { aoDigitarComMascara, mascararTelefone } from "@/lib/mascaras";
import { celularValido } from "@/lib/contato";
import { chaveCelular, SMS_MAXIMO_TENTATIVAS } from "@/lib/limiteSms";

/** Telefone do suporte, distribuição automática das chamadas e liberação de SMS. */
export function Configuracoes({ config, aoSalvar }: { config: ConfigEmpresa; aoSalvar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const seg = Math.round(Number(String(f.get("oferta_segundos") || "0").replace(",", ".")));
    if (!(seg >= 10 && seg <= 300)) return setErro("O tempo para responder deve ficar entre 10 e 300 segundos");
    setErro(null);
    setOk(false);
    setEnviando(true);
    const { error } = await criarClienteNavegador().rpc("atualizar_suporte_distribuicao", {
      p_telefone_suporte: f.get("telefone_suporte"),
      p_distribuicao_automatica: f.get("distribuicao") === "on",
      p_oferta_segundos: seg,
    });
    setEnviando(false);
    if (error) return setErro(error.message);
    setOk(true);
    aoSalvar();
  }

  return (
    <div className="max-w-xl space-y-6">
      <form onSubmit={enviar} className="cartao space-y-5">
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
            <TituloComAjuda titulo="Distribuição automática">
              A chamada vai para o motorista disponível mais perto (ou o que está há mais tempo sem corrida).
              Se ele recusar ou não responder, passa para o próximo. Sem ninguém disponível, fica em Aguardando.
            </TituloComAjuda>
          </legend>
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" name="distribuicao" defaultChecked={config.distribuicao_automatica} />
            Distribuir as chamadas automaticamente
          </label>
          <div className="max-w-48">
            <label className="rotulo" htmlFor="os">Tempo para responder (segundos)</label>
            <input id="os" name="oferta_segundos" className="campo" inputMode="numeric" defaultValue={config.oferta_segundos} />
          </div>
        </fieldset>

        {erro && <p className="text-sm text-red-700">{erro}</p>}
        {ok && <p className="text-sm font-semibold text-verde">Configurações salvas.</p>}
        <button className="botao" disabled={enviando}>{enviando ? "Salvando..." : "Salvar configurações"}</button>
      </form>

      <LiberarSms />
    </div>
  );
}

/** Quando alguém usa as 5 tentativas de SMS e liga no suporte, a central libera de novo. */
function LiberarSms() {
  const [celular, setCelular] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function liberar(e: React.FormEvent) {
    e.preventDefault();
    if (!celularValido(celular)) return setAviso({ ok: false, texto: "Informe um celular com DDD." });
    setEnviando(true);
    const { data, error } = await criarClienteNavegador().rpc("liberar_sms", { p_celular: chaveCelular(celular) });
    setEnviando(false);
    if (error) return setAviso({ ok: false, texto: error.message });
    setAviso(
      data
        ? { ok: true, texto: `Pronto: ${celular} pode pedir mais ${SMS_MAXIMO_TENTATIVAS} códigos por SMS.` }
        : { ok: true, texto: `${celular} não tinha nenhum bloqueio de SMS.` },
    );
    setCelular("");
  }

  return (
    <form onSubmit={liberar} className="cartao space-y-3">
      <TituloComAjuda titulo="Liberar SMS de um celular">
        Cada celular pode pedir no máximo {SMS_MAXIMO_TENTATIVAS} códigos por SMS no cadastro, com 1 minuto entre um e
        outro (cada SMS é pago). Se a pessoa ligar no suporte, digite o celular dela aqui para liberar novas tentativas.
      </TituloComAjuda>
      <div className="flex flex-wrap gap-2">
        <input className="campo flex-1" type="tel" inputMode="tel" maxLength={15} placeholder="(14) 99999-9999"
          value={celular} onChange={(e) => setCelular(mascararTelefone(e.target.value))} aria-label="Celular" />
        <button className="botao-contorno" disabled={enviando}>{enviando ? "Liberando..." : "Liberar"}</button>
      </div>
      {aviso && <p className={`text-sm ${aviso.ok ? "font-semibold text-verde" : "text-red-700"}`}>{aviso.texto}</p>}
    </form>
  );
}
