"use client";

import Link from "next/link";
import { useState } from "react";
import { desativarNotificacoes } from "@/lib/appNativo";

/** Botão de exclusão com confirmação (digitar EXCLUIR). */
export function ExcluirConta({ motorista }: { motorista: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [excluida, setExcluida] = useState(false);

  async function excluir() {
    setErro(null);
    setEnviando(true);
    try {
      const resp = await fetch("/api/conta/excluir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmacao }),
      });
      const dados = (await resp.json().catch(() => ({}))) as { erro?: string };
      if (!resp.ok) { setErro(dados.erro ?? "Não foi possível excluir a conta. Tente de novo."); return; }
      await desativarNotificacoes();
      setExcluida(true);
    } finally {
      setEnviando(false);
    }
  }

  if (excluida) {
    return (
      <div className="cartao space-y-3 text-center">
        <p className="text-lg font-bold">Sua conta foi excluída.</p>
        <p>Seus dados pessoais foram apagados. Obrigado por usar a Millênio Mobilidade.</p>
        <Link href="/" className="botao w-full">Voltar ao início</Link>
      </div>
    );
  }

  if (!aberto) {
    return (
      <button className="w-full rounded-lg border-2 border-red-600 px-5 py-3 font-bold text-red-700" onClick={() => setAberto(true)}>
        Excluir minha conta
      </button>
    );
  }

  return (
    <div className="cartao space-y-3 border-2 border-red-600">
      <p className="font-bold text-red-700">Tem certeza? Isso não pode ser desfeito.</p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>Seu nome, celular, e-mail e endereço serão apagados.</li>
        {motorista && <li>Seus documentos e dados da moto serão apagados e você deixa de receber corridas.</li>}
        {motorista && <li>Se tiver saldo a acertar, fale com a central antes.</li>}
        <li>O histórico de corridas fica guardado sem o seu nome, como manda a lei.</li>
        <li>Para usar o app de novo, será preciso criar outra conta.</li>
      </ul>
      <label className="rotulo" htmlFor="confirmacao">Para confirmar, digite EXCLUIR</label>
      <input
        id="confirmacao"
        className="campo"
        value={confirmacao}
        onChange={(e) => setConfirmacao(e.target.value)}
        autoCapitalize="characters"
        autoComplete="off"
      />
      {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      <div className="flex gap-2">
        <button className="botao-contorno flex-1" onClick={() => { setAberto(false); setConfirmacao(""); }} disabled={enviando}>
          Cancelar
        </button>
        <button
          className="flex-1 rounded-lg bg-red-600 px-5 py-3 font-bold text-white disabled:opacity-50"
          onClick={excluir}
          disabled={enviando || confirmacao.trim().toUpperCase() !== "EXCLUIR"}
        >
          {enviando ? "Excluindo..." : "Excluir conta"}
        </button>
      </div>
    </div>
  );
}
