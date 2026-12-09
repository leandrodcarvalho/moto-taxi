"use client";

import Link from "next/link";
import { useState } from "react";
import { CamposFichaMotorista, type DadosFicha } from "@/components/FichaMotorista";
import { AvisoLimiteSms, textoEspera, useLimiteSms } from "@/components/LimiteSms";
import { useEnvio } from "@/hooks/useEnvio";
import { confirmarCodigo, criarConta, reenviarSms } from "@/lib/codigoAuth";
import { celularValido, type Canal } from "@/lib/contato";
import { cpfValido } from "@/lib/cpf";
import { EMPRESA_SLUG } from "@/lib/empresa";
import { mascararTelefone } from "@/lib/mascaras";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { Etapa } from "./CadastroMotorista";
import { salvarEtapa } from "./api";

type Basico = { nome: string; data_nascimento: string; cpf: string; rg: string };

/**
 * Etapa 1: nome, contato (SMS ou e-mail), senha, nascimento, CPF e RG.
 * Quem ainda não tem conta confirma o código antes de seguir.
 * Quem já é cliente só confere os dados (a conta já existe).
 */
export function EtapaBasica({
  logado,
  inicial,
  aoConcluir,
}: {
  logado: boolean;
  inicial: Basico;
  aoConcluir: (proxima: Etapa | "enviado", usuarioId?: string) => void;
}) {
  const supabase = criarClienteNavegador();
  const { enviando, erro, setErro, executar } = useEnvio("cadastro-motorista");
  const [fase, setFase] = useState<"dados" | "codigo">("dados");
  const [canal, setCanal] = useState<Canal>("celular");
  const [contato, setContato] = useState("");
  const [codigo, setCodigo] = useState("");
  const [basico, setBasico] = useState<Basico>(inicial);
  /** O código já foi aceito: se só o salvamento falhou, não pede o código de novo. */
  const [contaConfirmada, setContaConfirmada] = useState(false);
  const sms = useLimiteSms();
  const esperandoSms = !logado && canal === "celular" && sms.espera > 0;

  function usarEmail() {
    setCanal("email");
    setContato("");
    setErro(null);
    setCodigo("");
    sms.limpar();
    setFase("dados");
  }

  async function salvarBasico(dados: Basico) {
    const r = await salvarEtapa({ etapa: "basico", ...dados });
    aoConcluir(r.proxima, r.usuario);
  }

  function enviarDados(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const dados: Basico = {
      nome: String(f.get("nome") ?? "").trim(),
      data_nascimento: String(f.get("data_nascimento") ?? ""),
      cpf: String(f.get("cpf") ?? "").trim(),
      rg: String(f.get("rg") ?? "").trim(),
    };
    if (!cpfValido(dados.cpf)) return setErro("CPF inválido. Confira os números.");
    setBasico(dados);

    if (logado) {
      executar("etapa1-salvar", () => salvarBasico(dados));
      return;
    }

    const senha = String(f.get("senha"));
    if (senha !== String(f.get("confirmar"))) return setErro("As senhas não conferem.");
    if (canal === "celular" && !celularValido(contato)) return setErro("Informe um celular com DDD.");

    executar("etapa1-criar-conta", async () => {
      const problema = await criarConta(supabase, canal, contato, senha, {
        empresa: EMPRESA_SLUG,
        nome_completo: dados.nome,
        data_nascimento: dados.data_nascimento,
        // Guardados na conta para não se perderem se o app fechar antes de terminar.
        cpf: dados.cpf,
        rg: dados.rg,
      });
      if (problema) {
        const aviso = canal === "celular" ? sms.tratarErro(problema) : null;
        setErro(aviso ?? problema);
        return;
      }
      if (canal === "celular") sms.enviado();
      setCodigo("");
      setContaConfirmada(false);
      setFase("codigo");
    });
  }

  function enviarCodigo(e: React.FormEvent) {
    e.preventDefault();
    executar("etapa1-confirmar-codigo", async () => {
      if (!contaConfirmada) {
        await confirmarCodigo(supabase, canal, contato, codigo);
        setContaConfirmada(true);
      }
      await salvarBasico(basico);
      return true;
    });
  }

  function pedirOutroSms() {
    executar("etapa1-reenviar-sms", async () => {
      const problema = await reenviarSms(supabase, contato);
      if (problema) return void setErro(sms.tratarErro(problema) ?? problema);
      sms.enviado();
    });
  }

  if (fase === "codigo") {
    return (
      <form onSubmit={enviarCodigo} className="cartao space-y-4">
        <h1 className="titulo-marca text-3xl text-verde">Confirme o código</h1>
        <p>
          Enviamos um código {canal === "celular" ? "por SMS" : "por e-mail"} para <strong>{contato}</strong>.
          {canal === "email" && " Se não encontrar, olhe também a caixa de spam."}
        </p>
        <input
          className="campo text-center text-2xl tracking-[0.5em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Código de confirmação"
          maxLength={6}
          required
          disabled={contaConfirmada}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
        />
        {contaConfirmada && (
          <p className="text-sm font-semibold text-verde">Código confirmado. Falta só salvar seus dados.</p>
        )}
        {erro && <p className="text-sm font-semibold text-red-700" role="alert">{erro}</p>}
        {canal === "celular" && sms.esgotado && <AvisoLimiteSms aoUsarEmail={usarEmail} />}
        <button className="botao-destaque w-full" disabled={enviando || codigo.length < 6}>
          {enviando ? "Confirmando..." : contaConfirmada ? "Tentar de novo" : "Confirmar e continuar"}
        </button>
        {canal === "celular" && !sms.esgotado && !contaConfirmada && (
          <button type="button" className="botao-contorno w-full" disabled={enviando || sms.espera > 0} onClick={pedirOutroSms}>
            {sms.espera > 0 ? `Reenviar código em ${textoEspera(sms.espera)}` : "Reenviar código por SMS"}
          </button>
        )}
        {!contaConfirmada && (
          <button type="button" className="w-full text-sm underline" onClick={() => { setErro(null); setFase("dados"); }}>
            Voltar e corrigir dados
          </button>
        )}
      </form>
    );
  }

  // Valores já digitados voltam preenchidos quando a pessoa volta para corrigir.
  const fichaInicial = {
    cpf: basico.cpf || null,
    rg: basico.rg || null,
    perfis: { nome_completo: basico.nome, data_nascimento: basico.data_nascimento || null, endereco: null, endereco_lat: null, endereco_lng: null },
  } as unknown as DadosFicha;

  return (
    <form onSubmit={enviarDados} className="cartao space-y-4">
      <div>
        <h1 className="titulo-marca text-3xl text-verde">Seja um motorista</h1>
        <p className="mt-1 text-sm text-gray-600">
          O cadastro tem 4 etapas curtas. Tudo fica salvo: se precisar parar, continue depois de onde parou.
          Campos com * são obrigatórios.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <CamposFichaMotorista
          ficha={fichaInicial}
          completa
          secoes={["pessoais"]}
          conta={!logado && (
            <>
              <fieldset className="sm:col-span-2">
                <legend className="rotulo">Como quer receber o código de confirmação?</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(["celular", "email"] as Canal[]).map((c) => (
                    <button key={c} type="button" onClick={() => { setCanal(c); setContato(""); }}
                      className={canal === c ? "botao" : "botao-contorno"}>
                      {c === "celular" ? "SMS" : "E-mail"}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div>
                <label className="rotulo" htmlFor="contato">{canal === "celular" ? "Celular com DDD *" : "E-mail *"}</label>
                <input
                  id="contato"
                  className="campo"
                  required
                  type={canal === "celular" ? "tel" : "email"}
                  inputMode={canal === "celular" ? "tel" : "email"}
                  placeholder={canal === "celular" ? "(14) 99999-9999" : "voce@email.com"}
                  maxLength={canal === "celular" ? 15 : undefined}
                  value={contato}
                  onChange={(e) => setContato(canal === "celular" ? mascararTelefone(e.target.value) : e.target.value)}
                />
              </div>
              <div>
                <label className="rotulo" htmlFor="senha">Senha *</label>
                <input id="senha" name="senha" type="password" className="campo" required minLength={6} autoComplete="new-password" />
              </div>
              <div>
                <label className="rotulo" htmlFor="confirmar">Confirmar senha *</label>
                <input id="confirmar" name="confirmar" type="password" className="campo" required minLength={6} autoComplete="new-password" />
              </div>
            </>
          )}
        />
      </div>

      {logado && (
        <p className="text-sm text-gray-600">
          Você já tem conta: o cadastro de motorista usa a sua conta atual (mesmo login e senha).
        </p>
      )}

      {erro && <p className="text-sm font-semibold text-red-700" role="alert">{erro}</p>}
      {!logado && canal === "celular" && sms.esgotado && <AvisoLimiteSms aoUsarEmail={usarEmail} />}
      <button className="botao-destaque w-full" disabled={enviando || esperandoSms || (!logado && canal === "celular" && sms.esgotado)}>
        {enviando ? "Enviando..." : esperandoSms ? `Novo código em ${textoEspera(sms.espera)}` : logado ? "Continuar" : "Receber código"}
      </button>
      {!logado && (
        <p className="text-center text-sm">
          Já tem conta? <Link href="/entrar" className="font-bold text-verde underline">Entre</Link> e
          toque em &ldquo;Quero ser motorista&rdquo; na tela de pedir corrida.
        </p>
      )}
    </form>
  );
}
