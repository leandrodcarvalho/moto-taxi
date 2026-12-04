"use client";

import { useCallback, useEffect, useState } from "react";
import { AvisoSuporte } from "@/components/AvisoSuporte";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { EMPRESA_SLUG } from "@/lib/empresa";
import { lerErroSms, mensagemAguardeSms, SMS_INTERVALO_SEGUNDOS } from "@/lib/limiteSms";

/**
 * Controle, na tela, do limite de SMS: contagem de 1 minuto até poder pedir outro código
 * e aviso de que o limite de tentativas acabou. Quem garante o limite de verdade é o servidor.
 */
export function useLimiteSms() {
  const [espera, setEspera] = useState(0);
  const [esgotado, setEsgotado] = useState(false);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  /** Chame depois de um SMS enviado com sucesso. */
  const enviado = useCallback(() => setEspera(SMS_INTERVALO_SEGUNDOS), []);

  /**
   * Confere se o erro veio do limite de SMS. Devolve null se o erro é de outro tipo;
   * senão, o texto a mostrar ("" quando o aviso de limite esgotado já aparece sozinho).
   */
  const tratarErro = useCallback((mensagem: string | undefined | null): string | null => {
    const e = lerErroSms(mensagem);
    if (!e) return null;
    if (e.tipo === "limite") {
      setEsgotado(true);
      return "";
    }
    setEspera(e.segundos);
    return mensagemAguardeSms(e.segundos);
  }, []);

  return { espera, esgotado, enviado, tratarErro, limpar: () => setEsgotado(false) };
}

export function textoEspera(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = String(segundos % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** Aviso mostrado quando o celular já usou as 5 tentativas de código por SMS. */
export function AvisoLimiteSms({ aoUsarEmail }: { aoUsarEmail: () => void }) {
  const [telefone, setTelefone] = useState<string | null>(null);

  useEffect(() => {
    criarClienteNavegador()
      .from("empresas")
      .select("telefone_suporte")
      .eq("slug", EMPRESA_SLUG)
      .maybeSingle<{ telefone_suporte: string | null }>()
      .then(({ data }) => setTelefone(data?.telefone_suporte ?? null));
  }, []);

  return (
    <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4" role="alert">
      <p className="font-bold">Limite de códigos por SMS atingido</p>
      <p className="text-sm">
        Este celular já recebeu o número máximo de códigos por SMS. Para concluir seu cadastro, entre em
        contato com o suporte ou faça o cadastro por e-mail.
      </p>
      <AvisoSuporte telefone={telefone} />
      <button type="button" className="botao w-full" onClick={aoUsarEmail}>
        Fazer o cadastro por e-mail
      </button>
    </div>
  );
}
