"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CamposFichaMotorista, type DadosFicha } from "@/components/FichaMotorista";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { celularValido, normalizarCelular, type Canal } from "@/lib/contato";
import { EMPRESA_SLUG } from "@/lib/empresa";
import { mascararTelefone } from "@/lib/mascaras";
import { AvisoLimiteSms, textoEspera, useLimiteSms } from "@/components/LimiteSms";
import { AvisoRecargaInicial } from "./AvisoRecargaInicial";

type Etapa = "dados" | "codigo" | "enviado";

/**
 * Ficha do motorista preenchida pelo próprio motorista (os mesmos campos da ficha da central).
 * Sem conta: cria a conta (código por SMS ou e-mail) e depois envia a ficha.
 * A ficha fica pendente até a central aprovar.
 */
export function AutocadastroMotorista({
  logado,
  ficha,
  contrato,
  telefoneSuporte,
}: {
  logado: boolean;
  ficha?: DadosFicha;
  contrato: string | null;
  telefoneSuporte: string | null;
}) {
  const supabase = criarClienteNavegador();
  const [etapa, setEtapa] = useState<Etapa>("dados");
  const [canal, setCanal] = useState<Canal>("celular");
  const [contato, setContato] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  /** A ficha (com os arquivos) fica guardada enquanto a pessoa confirma o código. */
  const fichaPronta = useRef<FormData | null>(null);
  const sms = useLimiteSms();
  const esperandoSms = !logado && canal === "celular" && sms.espera > 0;

  function usarEmail() {
    setCanal("email");
    setContato("");
    setErro(null);
    setCodigo("");
    sms.limpar();
    setEtapa("dados");
  }

  async function reenviarSms() {
    setErro(null);
    setEnviando(true);
    const { error } = await supabase.auth.resend({ type: "sms", phone: normalizarCelular(contato) });
    setEnviando(false);
    if (error) return setErro(sms.tratarErro(error.message) ?? error.message);
    sms.enviado();
  }

  async function enviarFicha(f: FormData) {
    const r = await fetch("/api/motoristas/cadastro", { method: "POST", body: f });
    if (!r.ok) {
      setErro((await r.json().catch(() => ({}))).erro ?? "Não foi possível enviar a ficha. Tente de novo.");
      return false;
    }
    setEtapa("enviado");
    return true;
  }

  async function enviarDados(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    const f = new FormData(e.currentTarget);
    fichaPronta.current = f;

    if (logado) {
      setEnviando(true);
      if (!(await enviarFicha(f))) setEnviando(false);
      return;
    }

    const senha = String(f.get("senha"));
    if (senha !== String(f.get("confirmar"))) return setErro("As senhas não conferem.");
    if (canal === "celular" && !celularValido(contato)) return setErro("Informe um celular com DDD.");
    f.delete("senha");
    f.delete("confirmar");

    const dados = {
      empresa: EMPRESA_SLUG,
      nome_completo: String(f.get("nome") ?? "").trim(),
      data_nascimento: String(f.get("data_nascimento") ?? ""),
      endereco: String(f.get("endereco") ?? "").trim(),
      endereco_lat: Number(f.get("endereco_lat")) || null,
      endereco_lng: Number(f.get("endereco_lng")) || null,
    };

    setEnviando(true);
    const { error } =
      canal === "celular"
        ? await supabase.auth.signUp({ phone: normalizarCelular(contato), password: senha, options: { data: dados } })
        : await supabase.auth.signUp({ email: contato.trim(), password: senha, options: { data: dados } });
    setEnviando(false);
    if (error) {
      const aviso = canal === "celular" ? sms.tratarErro(error.message) : null;
      return setErro(aviso ?? error.message);
    }
    if (canal === "celular") sms.enviado();
    setEtapa("codigo");
  }

  async function confirmarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    if (!fichaPronta.current) { setEnviando(false); return setEtapa("dados"); }
    // Se a conta já foi confirmada e só o envio da ficha falhou, tenta só o envio de novo.
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      const { error } =
        canal === "celular"
          ? await supabase.auth.verifyOtp({ phone: normalizarCelular(contato), token: codigo, type: "sms" })
          : await supabase.auth.verifyOtp({ email: contato.trim(), token: codigo, type: "email" });
      if (error) { setEnviando(false); return setErro("Código inválido ou expirado."); }
    }
    // O botão só volta a funcionar se der erro; no sucesso a tela muda para "Ficha enviada!".
    if (!(await enviarFicha(fichaPronta.current))) setEnviando(false);
  }

  if (etapa === "enviado") {
    return (
      <section className="cartao space-y-3">
        <h1 className="titulo-marca text-3xl text-verde">Ficha enviada!</h1>
        <p>
          Recebemos seu cadastro de motorista. A central vai conferir seus dados e documentos e
          aprovar o cadastro. Depois da aprovação, é só entrar no app com o mesmo
          {canal === "celular" ? " celular" : " e-mail"} e senha.
        </p>
        <AvisoRecargaInicial telefone={telefoneSuporte} />
        <p className="text-sm text-gray-600">Enquanto isso, você pode usar o app para pedir corridas.</p>
        <Link href="/solicitar" className="botao-contorno w-full">Ir para o app</Link>
      </section>
    );
  }

  if (etapa === "codigo") {
    return (
      <form onSubmit={confirmarCodigo} className="cartao space-y-4">
        <h1 className="titulo-marca text-3xl text-verde">Confirme o código</h1>
        <p>
          Enviamos um código {canal === "celular" ? "por SMS" : "por e-mail"} para <strong>{contato}</strong>.
          Depois de confirmar, sua ficha vai para a central.
        </p>
        <input
          className="campo text-center text-2xl tracking-[0.5em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
        />
        {erro && <p className="text-sm font-semibold text-red-700">{erro}</p>}
        {canal === "celular" && sms.esgotado && <AvisoLimiteSms aoUsarEmail={usarEmail} />}
        <button className="botao-destaque w-full" disabled={enviando || codigo.length < 6}>
          {enviando ? "Enviando..." : "Confirmar e enviar ficha"}
        </button>
        {canal === "celular" && !sms.esgotado && (
          <button type="button" className="botao-contorno w-full" disabled={enviando || sms.espera > 0} onClick={reenviarSms}>
            {sms.espera > 0 ? `Reenviar código em ${textoEspera(sms.espera)}` : "Reenviar código por SMS"}
          </button>
        )}
        <button type="button" className="w-full text-sm underline" onClick={() => setEtapa("dados")}>
          Voltar e corrigir dados
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={enviarDados} className="cartao space-y-4">
      <div>
        <h1 className="titulo-marca text-3xl text-verde">Seja um motorista</h1>
        <p className="mt-1 text-sm text-gray-600">
          Preencha sua ficha e envie seus documentos. A central confere tudo e aprova o cadastro.
          Até a aprovação você não recebe corridas. Campos com * são obrigatórios.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <CamposFichaMotorista
          ficha={ficha}
          completa
          conta={!logado && (
            <>
              <fieldset className="sm:col-span-2 lg:col-span-3">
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

      {contrato && (
        <details className="rounded-xl border border-borda bg-fundo p-3 text-sm">
          <summary className="cursor-pointer font-bold">Ler o contrato do motorista</summary>
          <div className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap">{contrato}</div>
          <p className="mt-2 text-xs text-gray-600">
            Depois da aprovação, o app pede o seu aceite do contrato no primeiro acesso.
          </p>
        </details>
      )}

      {logado && (
        <p className="text-sm text-gray-600">
          Você já tem conta: a ficha será enviada com a sua conta atual (mesmo login e senha).
        </p>
      )}

      {erro && <p className="text-sm font-semibold text-red-700">{erro}</p>}
      {!logado && canal === "celular" && sms.esgotado && <AvisoLimiteSms aoUsarEmail={usarEmail} />}
      <button className="botao-destaque w-full" disabled={enviando || esperandoSms || (!logado && canal === "celular" && sms.esgotado)}>
        {enviando ? "Enviando..." : esperandoSms ? `Novo código em ${textoEspera(sms.espera)}` : logado ? "Enviar ficha para a central" : "Continuar"}
      </button>
      {!logado && (
        <p className="text-center text-sm">
          Já tem conta de cliente? <Link href="/entrar" className="font-bold text-verde underline">Entre</Link> e
          toque em &ldquo;Quero ser motorista&rdquo; na tela de pedir corrida.
        </p>
      )}
    </form>
  );
}
