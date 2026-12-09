"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { Extrato } from "@/components/Extrato";
import { formatarReais } from "@/lib/preco";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { ConfigEmpresa } from "@/lib/tipos";

type Linha = {
  perfil_id: string;
  modelo: string;
  placa: string;
  ativo: boolean;
  saldo: number;
  categoria: "app" | "ponto" | null;
  perfis: { nome_completo: string; telefone: string | null } | null;
};

type Acao = { motorista: string; tipo: "recarga" | "ajuste" | "extrato" } | null;

/** Painel de saldo de todos os motoristas: recargas, ajustes e extrato. */
export function SaldoMotoristas({ empresaId, config }: { empresaId: string; config: ConfigEmpresa }) {
  const supabase = criarClienteNavegador();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [acao, setAcao] = useState<Acao>(null);
  const [versao, setVersao] = useState(0);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("motoristas")
      .select("perfil_id, modelo, placa, ativo, saldo, categoria, perfis(nome_completo, telefone)")
      .eq("empresa_id", empresaId)
      .eq("situacao", "aprovado");
    const lista = (data ?? []) as unknown as Linha[];
    lista.sort((a, b) => (a.perfis?.nome_completo ?? "").localeCompare(b.perfis?.nome_completo ?? ""));
    setLinhas(lista);
    setVersao((v) => v + 1);
  }, [supabase, empresaId]);

  useEffect(() => { carregar(); }, [carregar]);

  const total = linhas.reduce((s, l) => s + Number(l.saldo), 0);
  // Motorista do ponto não precisa de saldo, então nunca fica bloqueado.
  const ehPonto = (l: Linha) => l.categoria === "ponto";
  const bloqueados = linhas.filter((l) => !ehPonto(l) && Number(l.saldo) <= 0).length;
  const regra = [
    Number(config.desconto_percentual) > 0 && `${Number(config.desconto_percentual)}% do valor`,
    Number(config.desconto_fixo) > 0 && formatarReais(Number(config.desconto_fixo)),
  ].filter(Boolean).join(" + ") || "nada";

  return (
    <div className="space-y-4">
      {!config.controle_saldo && (
        <p className="cartao border-amarelo bg-amarelo/20 text-sm">
          O controle de saldo está <strong>desligado</strong>: nada é descontado e ninguém é bloqueado.
          Lance as recargas e ligue em <strong>Configurações</strong>.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Resumo rotulo="Saldo total dos motoristas" valor={formatarReais(total)} />
        <Resumo rotulo="Sem saldo (bloqueados)" valor={String(bloqueados)} alerta={config.controle_saldo && bloqueados > 0} />
        <Resumo rotulo="Desconto por corrida" valor={regra} pequeno />
      </div>

      <div className="cartao overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-preto text-xs uppercase text-white">
            <tr>
              <th className="px-4 py-2">Motorista</th>
              <th className="px-4 py-2 text-right">Saldo</th>
              <th className="px-4 py-2">Situação</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-borda">
            {linhas.map((l) => {
              const sem = !ehPonto(l) && Number(l.saldo) <= 0;
              const aberto = acao?.motorista === l.perfil_id;
              return (
                <Fragment key={l.perfil_id}>
                  <tr>
                    <td className="px-4 py-2">
                      <p className="font-bold">{l.perfis?.nome_completo}</p>
                      <p className="text-gray-600">{l.modelo} · {l.placa} · {ehPonto(l) ? "Ponto" : "App"}</p>
                    </td>
                    <td className={`px-4 py-2 text-right font-bold whitespace-nowrap ${sem ? "text-red-700" : "text-verde"}`}>
                      {formatarReais(Number(l.saldo))}
                    </td>
                    <td className="px-4 py-2">
                      {!l.ativo ? "Inativo" : sem && config.controle_saldo ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">Bloqueado</span>
                      ) : (
                        <span className="rounded-full bg-limao/40 px-2 py-0.5 text-xs font-bold">{ehPonto(l) ? "Ponto (sem saldo)" : "Liberado"}</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap justify-end gap-1">
                        {(["recarga", "ajuste", "extrato"] as const).map((t) => (
                          <button
                            key={t}
                            className={`rounded-lg border px-2 py-1 text-xs font-bold ${aberto && acao?.tipo === t ? "border-verde bg-verde text-white" : "border-borda text-verde"}`}
                            onClick={() => setAcao(aberto && acao?.tipo === t ? null : { motorista: l.perfil_id, tipo: t })}
                          >
                            {t === "recarga" ? "+ Recarga" : t === "ajuste" ? "Ajuste" : "Extrato"}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                  {aberto && (
                    <tr>
                      <td colSpan={4} className="bg-fundo px-4 py-3">
                        {acao.tipo === "extrato" ? (
                          <Extrato motoristaId={l.perfil_id} versao={versao} />
                        ) : (
                          <Lancamento
                            tipo={acao.tipo}
                            motoristaId={l.perfil_id}
                            aoLancar={() => { setAcao({ motorista: l.perfil_id, tipo: "extrato" }); carregar(); }}
                          />
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {linhas.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-4 text-center text-gray-600">Nenhum motorista cadastrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Resumo({ rotulo, valor, alerta, pequeno }: { rotulo: string; valor: string; alerta?: boolean; pequeno?: boolean }) {
  return (
    <div className={`cartao ${alerta ? "border-red-300 bg-red-50" : ""}`}>
      <p className="rotulo">{rotulo}</p>
      <p className={`titulo-marca ${pequeno ? "text-2xl" : "text-3xl"} ${alerta ? "text-red-700" : "text-verde"}`}>{valor}</p>
    </div>
  );
}

function Lancamento({ tipo, motoristaId, aoLancar }: { tipo: "recarga" | "ajuste"; motoristaId: string; aoLancar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const valor = Number(String(f.get("valor")).replace(",", "."));
    if (!Number.isFinite(valor)) return setErro("Valor inválido");
    setErro(null);
    setEnviando(true);
    const supabase = criarClienteNavegador();
    const { error } = tipo === "recarga"
      ? await supabase.rpc("registrar_recarga", {
          p_motorista: motoristaId,
          p_valor: valor,
          p_forma: f.get("forma") || null,
          p_descricao: f.get("descricao") || null,
        })
      : await supabase.rpc("ajustar_saldo", {
          p_motorista: motoristaId,
          p_valor: f.get("sentido") === "debito" ? -Math.abs(valor) : Math.abs(valor),
          p_motivo: f.get("descricao"),
        });
    setEnviando(false);
    if (error) return setErro(error.message);
    aoLancar();
  }

  return (
    <form onSubmit={enviar} className="grid gap-2 sm:grid-cols-[8rem_1fr_1fr_auto] sm:items-end">
      <div>
        <label className="rotulo">Valor (R$)</label>
        <input name="valor" className="campo" inputMode="decimal" required placeholder="0,00" />
      </div>
      {tipo === "recarga" ? (
        <div>
          <label className="rotulo">Forma de pagamento</label>
          <select name="forma" className="campo" defaultValue="PIX">
            <option>PIX</option>
            <option>Dinheiro</option>
            <option>Cartão</option>
            <option>Transferência</option>
          </select>
        </div>
      ) : (
        <div>
          <label className="rotulo">Tipo de ajuste</label>
          <select name="sentido" className="campo" defaultValue="credito">
            <option value="credito">Crédito (soma ao saldo)</option>
            <option value="debito">Débito (tira do saldo)</option>
          </select>
        </div>
      )}
      <div>
        <label className="rotulo">{tipo === "recarga" ? "Observação (opcional)" : "Motivo do ajuste"}</label>
        <input name="descricao" className="campo" required={tipo === "ajuste"} />
      </div>
      <button className="botao" disabled={enviando}>
        {enviando ? "Salvando..." : tipo === "recarga" ? "Registrar recarga" : "Lançar ajuste"}
      </button>
      {erro && <p className="text-sm text-red-700 sm:col-span-4">{erro}</p>}
      <p className="text-xs text-gray-600 sm:col-span-4">
        {tipo === "recarga"
          ? "A recarga entra no extrato do motorista e na seção Recargas."
          : "Os lançamentos não podem ser apagados. Para corrigir, faça um novo ajuste."}
      </p>
    </form>
  );
}
