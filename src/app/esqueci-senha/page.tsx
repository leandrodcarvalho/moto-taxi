"use client";

import Link from "next/link";
import { useState } from "react";
import { Cabecalho } from "@/components/Cabecalho";
import { textoEspera, useLimiteSms } from "@/components/LimiteSms";
import { useEnvio } from "@/hooks/useEnvio";
import { confirmarCodigo } from "@/lib/codigoAuth";
import { comTempoLimite } from "@/lib/rede";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { celularValido, normalizarCelular } from "@/lib/contato";
import { mascararCelularOuEmail } from "@/lib/mascaras";

type Etapa = "contato" | "codigo";

/**
 * Esqueci minha senha: a pessoa recebe um código por SMS (celular) ou por e-mail,
 * digita o código e escolhe uma senha nova.
 */
export default function EsqueciSenha() {
  const supabase = criarClienteNavegador();
  const [etapa, setEtapa] = useState<Etapa>("contato");
  const [login, setLogin] = useState("");
  const [codigo, setCodigo] = useState("");
  const { enviando, erro, setErro, executar } = useEnvio("esqueci-senha");
  const sms = useLimiteSms();

  const porEmail = login.includes("@");
  const esperandoSms = !porEmail && sms.espera > 0;

  async function pedirCodigo() {
    const usuario = login.trim();
    if (!porEmail && !celularValido(usuario)) return "Informe o celular com DDD ou o e-mail da sua conta.";
    const pedido: Promise<{ error: { message: string } | null }> = porEmail
      ? supabase.auth.resetPasswordForEmail(usuario)
      : supabase.auth.signInWithOtp({ phone: normalizarCelular(usuario), options: { shouldCreateUser: false } });
    const { error } = await comTempoLimite(pedido, 30_000);
    if (!error) {
      if (!porEmail) sms.enviado();
      return null;
    }
    const aviso = porEmail ? null : sms.tratarErro(error.message);
    if (aviso !== null) return aviso;
    if (/signups not allowed|user not found/i.test(error.message)) {
      return "Não encontramos uma conta com este celular. Confira o número ou use o e-mail da conta.";
    }
    if (/rate limit|security purposes/i.test(error.message)) {
      return "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.";
    }
    return "Não foi possível enviar o código agora. Tente de novo em instantes.";
  }

  function enviarContato(e: React.FormEvent) {
    e.preventDefault();
    executar("pedir-codigo", async () => {
      const problema = await pedirCodigo();
      if (problema !== null) return void setErro(problema || null);
      setCodigo("");
      setEtapa("codigo");
    });
  }

  function reenviar() {
    executar("reenviar-codigo", async () => {
      const problema = await pedirCodigo();
      if (problema) setErro(problema);
    });
  }

  function trocarSenha(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const senha = String(f.get("senha"));
    if (senha.length < 6) return setErro("A senha precisa de 6 caracteres ou mais.");
    if (senha !== String(f.get("confirmar"))) return setErro("As senhas não conferem.");

    executar("confirmar-codigo", async () => {
      await confirmarCodigo(supabase, porEmail ? "email" : "celular", login.trim(), codigo, "recuperacao");
      const { error } = await comTempoLimite(supabase.auth.updateUser({ password: senha }), 30_000);
      if (error) {
        setErro(
          /different from the old/i.test(error.message)
            ? "A senha nova precisa ser diferente da antiga."
            : "Não foi possível trocar a senha. Tente de novo.",
        );
        return;
      }
      // Deu certo: a pessoa já entra na conta com a senha nova (carrega a página inteira, sem travar).
      window.location.href = "/auth/redirecionar";
      return true;
    });
  }

  return (
    <>
      <Cabecalho titulo="Esqueci minha senha" />
      <main className="mx-auto max-w-md px-4 py-8">
        {etapa === "contato" ? (
          <form onSubmit={enviarContato} className="cartao space-y-4">
            <h1 className="titulo-marca text-3xl text-verde">Esqueci minha senha</h1>
            <p className="text-sm text-gray-600">
              Informe o celular ou o e-mail da sua conta. Vamos enviar um código (por SMS ou por e-mail)
              para você criar uma senha nova.
            </p>
            <div>
              <label className="rotulo" htmlFor="login">Celular ou e-mail</label>
              <input id="login" className="campo" required autoComplete="username"
                value={login} onChange={(e) => setLogin(mascararCelularOuEmail(e.target.value))} />
            </div>
            {erro && <p className="text-sm font-semibold text-red-700">{erro}</p>}
            {!porEmail && sms.esgotado && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm" role="alert">
                Este celular já recebeu o número máximo de códigos por SMS. Use o e-mail da sua conta
                ou fale com o suporte da Millenio.
              </p>
            )}
            <button className="botao-destaque w-full" disabled={enviando || esperandoSms || (!porEmail && sms.esgotado)}>
              {enviando ? "Enviando..." : esperandoSms ? `Novo código em ${textoEspera(sms.espera)}` : "Receber código"}
            </button>
            <p className="text-center text-sm">
              Lembrou a senha? <Link href="/entrar" className="font-bold text-verde underline">Entrar</Link>
            </p>
          </form>
        ) : (
          <form onSubmit={trocarSenha} className="cartao space-y-4">
            <h1 className="titulo-marca text-3xl text-verde">Crie uma senha nova</h1>
            <p>
              Enviamos um código {porEmail ? "por e-mail" : "por SMS"} para <strong>{login}</strong>.
            </p>
            <div>
              <label className="rotulo" htmlFor="codigo">Código</label>
              <input
                id="codigo"
                className="campo text-center text-2xl tracking-[0.5em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="rotulo" htmlFor="senha">Senha nova</label>
                <input id="senha" name="senha" type="password" className="campo" required minLength={6} autoComplete="new-password" />
              </div>
              <div>
                <label className="rotulo" htmlFor="confirmar">Confirmar senha</label>
                <input id="confirmar" name="confirmar" type="password" className="campo" required minLength={6} autoComplete="new-password" />
              </div>
            </div>
            {erro && <p className="text-sm font-semibold text-red-700">{erro}</p>}
            <button className="botao-destaque w-full" disabled={enviando || codigo.length < 6}>
              {enviando ? "Salvando..." : "Salvar senha nova"}
            </button>
            {!porEmail && !sms.esgotado && (
              <button type="button" className="botao-contorno w-full" disabled={enviando || sms.espera > 0} onClick={reenviar}>
                {sms.espera > 0 ? `Reenviar código em ${textoEspera(sms.espera)}` : "Reenviar código por SMS"}
              </button>
            )}
            {porEmail && (
              <button type="button" className="botao-contorno w-full" disabled={enviando} onClick={reenviar}>
                Reenviar código por e-mail
              </button>
            )}
            <button type="button" className="w-full text-sm underline" onClick={() => { setErro(null); setEtapa("contato"); }}>
              Voltar e corrigir o celular ou e-mail
            </button>
          </form>
        )}
      </main>
    </>
  );
}
