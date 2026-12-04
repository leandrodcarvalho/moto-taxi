"use client";

import { useEffect, useState } from "react";
import { dataHora } from "@/lib/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { ConfigEmpresa } from "@/lib/tipos";

type Aceite = {
  id: string; motorista_id: string; versao: number; aceito_em: string; ip: string | null; user_agent: string | null;
  perfis: { nome_completo: string } | null;
};

/** Texto do contrato do motorista (cada alteração vira uma nova versão) e registro dos aceites. */
export function ContratoAdmin({ empresaId, config, aoSalvar }: { empresaId: string; config: ConfigEmpresa; aoSalvar: () => void }) {
  const supabase = criarClienteNavegador();
  const [texto, setTexto] = useState(config.contrato_motorista ?? "");
  const [aceites, setAceites] = useState<Aceite[]>([]);
  const [motoristas, setMotoristas] = useState<{ perfil_id: string; nome: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("aceites_contrato")
      .select("id, motorista_id, versao, aceito_em, ip, user_agent, perfis(nome_completo)")
      .eq("empresa_id", empresaId).order("aceito_em", { ascending: false }).limit(300)
      .then(({ data }) => setAceites((data ?? []) as unknown as Aceite[]));
    supabase.from("motoristas").select("perfil_id, ativo, perfis(nome_completo)").eq("empresa_id", empresaId).eq("situacao", "aprovado")
      .then(({ data }) => setMotoristas(((data ?? []) as unknown as { perfil_id: string; ativo: boolean; perfis: { nome_completo: string } | null }[])
        .filter((m) => m.ativo).map((m) => ({ perfil_id: m.perfil_id, nome: m.perfis?.nome_completo ?? "" }))));
  }, [supabase, empresaId, config.contrato_versao]);

  async function salvar() {
    if (texto.trim() === (config.contrato_motorista ?? "").trim()) return setMsg("Nada mudou no texto.");
    if (!confirm("Salvar como nova versão? Todos os motoristas precisarão aceitar de novo antes de receber corridas.")) return;
    const { data, error } = await supabase.rpc("atualizar_contrato", { p_texto: texto });
    if (error) return setMsg(error.message);
    setMsg(data ? `Versão ${data} publicada.` : "Contrato removido.");
    aoSalvar();
  }

  const versao = config.contrato_versao;
  const aceitaramAtual = new Set(aceites.filter((a) => a.versao === versao).map((a) => a.motorista_id));
  const pendentes = motoristas.filter((m) => !aceitaramAtual.has(m.perfil_id));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] [&>*]:min-w-0">
      <section className="cartao space-y-3">
        <h2 className="titulo-marca text-2xl text-verde">Contrato do motorista {versao > 0 && `· versão ${versao}`}</h2>
        <p className="text-sm text-gray-600">
          O texto é de responsabilidade da Millênio Mobilidade. O app mostra ao motorista e registra o aceite com data, hora,
          IP e aparelho. Deixe em branco para não exigir contrato.
        </p>
        <textarea className="campo min-h-80 font-mono text-sm" value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder="Cole aqui o contrato de prestação de serviço do motorista." />
        {msg && <p className="text-sm font-semibold text-verde">{msg}</p>}
        <button className="botao" onClick={salvar}>Publicar nova versão</button>
      </section>

      <aside className="space-y-4">
        {versao > 0 && (
          <div className="cartao space-y-2">
            <p className="font-bold">Ainda não aceitaram a versão {versao}</p>
            {pendentes.length === 0
              ? <p className="text-sm text-verde">Todos os motoristas ativos aceitaram.</p>
              : <ul className="text-sm text-red-700">{pendentes.map((m) => <li key={m.perfil_id}>{m.nome}</li>)}</ul>}
            <p className="text-xs text-gray-600">Quem não aceitou não recebe corridas.</p>
          </div>
        )}
        <div className="cartao space-y-2">
          <p className="font-bold">Aceites registrados</p>
          <ul className="divide-y divide-borda text-sm">
            {aceites.map((a) => (
              <li key={a.id} className="py-1.5">
                <strong>{a.perfis?.nome_completo}</strong> · v{a.versao}
                <span className="block text-xs text-gray-600">
                  {dataHora(a.aceito_em)}{a.ip && ` · IP ${a.ip}`}
                </span>
              </li>
            ))}
            {aceites.length === 0 && <li className="py-1.5 text-gray-600">Nenhum aceite ainda.</li>}
          </ul>
        </div>
      </aside>
    </div>
  );
}
