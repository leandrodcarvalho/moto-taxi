"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cabecalho } from "@/components/Cabecalho";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { celularValido, normalizarCelular, type Canal } from "@/lib/contato";
import { EMPRESA_SLUG } from "@/lib/empresa";
import { mascararTelefone } from "@/lib/mascaras";
import { CampoEndereco } from "@/components/CampoEndereco";
import type { Ponto } from "@/lib/tipos";
import { AvisoLimiteSms, textoEspera, useLimiteSms } from "@/components/LimiteSms";

type Etapa = "dados" | "codigo";

export default function Cadastro() {
  const router = useRouter();
  const supabase = criarClienteNavegador();

  const [canal, setCanal] = useState<Canal>("celular");
  const [contato, setContato] = useState("");
  const [endereco, setEndereco] = useState("");
  const [enderecoPonto, setEnderecoPonto] = useState<Ponto | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("dados");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const sms = useLimiteSms();
  const esperandoSms = canal === "celular" && sms.espera > 0;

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

  async function enviarCadastro(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    const f = new FormData(e.currentTarget);

    const senha = String(f.get("senha"));
    if (senha !== String(f.get("confirmar"))) return setErro("As senhas não conferem.");
    if (canal === "celular" && !celularValido(contato)) return setErro("Informe um celular com DDD.");
    if (!endereco.trim()) return setErro("Informe seu endereço.");

    const dados = {
      empresa: EMPRESA_SLUG,
      nome_completo: String(f.get("nome")).trim(),
      data_nascimento: String(f.get("nascimento")),
      endereco: endereco.trim(),
      endereco_lat: enderecoPonto?.lat ?? null,
      endereco_lng: enderecoPonto?.lng ?? null,
    };

    setEnviando(true);
    const { error } =
      canal === "celular"
        ? await supabase.auth.signUp({
            phone: normalizarCelular(contato),
            password: senha,
            options: { data: dados },
          })
        : await supabase.auth.signUp({
            email: contato.trim(),
            password: senha,
            options: { data: dados },
          });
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
    const { error } =
      canal === "celular"
        ? await supabase.auth.verifyOtp({ phone: normalizarCelular(contato), token: codigo, type: "sms" })
        : await supabase.auth.verifyOtp({ email: contato.trim(), token: codigo, type: "email" });

    // O botão só volta a funcionar se der erro; no sucesso ele fica travado até a próxima tela abrir.
    if (error) {
      setEnviando(false);
      return setErro("Código inválido ou expirado.");
    }
    router.replace("/solicitar");
  }

  return (
    <>
      <Cabecalho titulo="Cadastro" />
      <main className="mx-auto max-w-lg px-4 py-6">
        {etapa === "dados" ? (
          <form onSubmit={enviarCadastro} className="cartao space-y-4">
            <h1 className="titulo-marca text-3xl text-verde">Crie sua conta</h1>

            <fieldset>
              <legend className="rotulo">Como quer receber o código?</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["celular", "email"] as Canal[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => { setCanal(c); setContato(""); }}
                    className={canal === c ? "botao" : "botao-contorno"}
                  >
                    {c === "celular" ? "SMS" : "E-mail"}
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="rotulo" htmlFor="contato">
                {canal === "celular" ? "Celular com DDD" : "E-mail"}
              </label>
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
              <label className="rotulo" htmlFor="nome">Nome completo</label>
              <input id="nome" name="nome" className="campo" required autoComplete="name" />
            </div>

            <div>
              <label className="rotulo" htmlFor="nascimento">Data de nascimento</label>
              <input id="nascimento" name="nascimento" type="date" className="campo" required />
            </div>

            <CampoEndereco
              id="endereco"
              rotulo="Seu endereço"
              valor={endereco}
              perto={null}
              aoDigitar={(t) => { setEndereco(t); setEnderecoPonto(null); }}
              aoEscolher={(t, p) => { setEndereco(t); setEnderecoPonto(p); }}
              exigirEscolha
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="rotulo" htmlFor="senha">Senha</label>
                <input id="senha" name="senha" type="password" className="campo" required minLength={6} autoComplete="new-password" />
              </div>
              <div>
                <label className="rotulo" htmlFor="confirmar">Confirmar senha</label>
                <input id="confirmar" name="confirmar" type="password" className="campo" required minLength={6} autoComplete="new-password" />
              </div>
            </div>

            {erro && <p className="text-sm font-semibold text-red-700">{erro}</p>}
            {canal === "celular" && sms.esgotado && <AvisoLimiteSms aoUsarEmail={usarEmail} />}

            <button className="botao-destaque w-full" disabled={enviando || esperandoSms || (canal === "celular" && sms.esgotado)}>
              {enviando ? "Enviando..." : esperandoSms ? `Novo código em ${textoEspera(sms.espera)}` : "Receber código"}
            </button>
            <p className="text-center text-sm">
              Já tem conta? <Link href="/entrar" className="font-bold text-verde underline">Entrar</Link>
            </p>
          </form>
        ) : (
          <form onSubmit={confirmarCodigo} className="cartao space-y-4">
            <h1 className="titulo-marca text-3xl text-verde">Confirme o código</h1>
            <p>
              Enviamos um código {canal === "celular" ? "por SMS" : "por e-mail"} para{" "}
              <strong>{contato}</strong>.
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
              {enviando ? "Confirmando..." : "Confirmar"}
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
        )}
      </main>
    </>
  );
}
