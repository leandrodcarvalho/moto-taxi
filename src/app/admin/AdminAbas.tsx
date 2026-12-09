"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { CAMPOS_CONFIG, type ConfigEmpresa } from "@/lib/tipos";
import { PainelAdmin } from "./PainelAdmin";
import { SaldoMotoristas } from "./SaldoMotoristas";
import { Recargas } from "./Recargas";
import { RecusasAdmin } from "./RecusasAdmin";
import { Configuracoes } from "./Configuracoes";
import { MotoristasAdmin } from "./MotoristasAdmin";
import { TarifasAdmin } from "./TarifasAdmin";
import { ContratoAdmin } from "./ContratoAdmin";
import { RelatoriosAdmin } from "./RelatoriosAdmin";
import { ErrosAdmin } from "./ErrosAdmin";

const SECOES = [
  "Corridas",
  "Motoristas",
  "Tarifas",
  "Saldo dos motoristas",
  "Recargas",
  "Relatórios",
  "Recusas",
  "Contrato",
  "Configurações",
  "Erros do app",
] as const;
type Secao = (typeof SECOES)[number];

export function AdminAbas({ empresaId, configInicial }: { empresaId: string; configInicial: ConfigEmpresa }) {
  const [secao, setSecao] = useState<Secao>("Corridas");
  const [config, setConfig] = useState(configInicial);
  const [novoMotorista, setNovoMotorista] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);

  const recarregarConfig = useCallback(async () => {
    const { data } = await criarClienteNavegador()
      .from("empresas")
      .select(CAMPOS_CONFIG)
      .eq("id", empresaId)
      .single<ConfigEmpresa>();
    if (data) setConfig(data);
  }, [empresaId]);

  useEffect(() => { recarregarConfig(); }, [recarregarConfig]);

  // Com o menu aberto no celular, a tecla Esc fecha e a página de trás não rola.
  useEffect(() => {
    if (!menuAberto) return;
    const fechar = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuAberto(false); };
    document.addEventListener("keydown", fechar);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", fechar); document.body.style.overflow = overflow; };
  }, [menuAberto]);

  function escolher(s: Secao) {
    setSecao(s);
    setNovoMotorista(false);
    setMenuAberto(false);
    window.scrollTo({ top: 0 });
  }

  const itensMenu = (
    <ul className="space-y-1">
      {SECOES.map((s) => (
        <li key={s}>
          <button
            type="button"
            onClick={() => escolher(s)}
            aria-current={secao === s ? "page" : undefined}
            className={`w-full rounded-lg px-3 py-2.5 text-left text-sm font-bold ${secao === s ? "bg-preto text-limao" : "text-verde hover:bg-fundo"}`}
          >
            {s}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      {/* Celular: botão que abre o menu lateral */}
      <button
        type="button"
        onClick={() => setMenuAberto(true)}
        aria-expanded={menuAberto}
        aria-controls="menu-admin"
        className="mb-4 flex w-full items-center gap-3 rounded-xl border border-borda bg-white px-4 py-3 text-left shadow-sm lg:hidden"
      >
        <span aria-hidden className="text-2xl leading-none text-verde">☰</span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-gray-600">Menu</span>
          <span className="block truncate font-bold text-verde">{secao}</span>
        </span>
      </button>

      {/* Celular: menu lateral que desliza da esquerda */}
      {menuAberto && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Seções da administração">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuAberto(false)}
          />
          <nav id="menu-admin" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="titulo-marca text-2xl text-verde">Administração</span>
              <button
                type="button"
                onClick={() => setMenuAberto(false)}
                aria-label="Fechar menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-gray-600 hover:bg-fundo"
              >
                ×
              </button>
            </div>
            {itensMenu}
          </nav>
        </div>
      )}

      {/* Computador: menu lateral fixo */}
      <nav className="cartao sticky top-4 hidden p-2 lg:block" aria-label="Seções da administração">
        {itensMenu}
      </nav>

      <div className="min-w-0 space-y-6">
      {secao === "Corridas" && (
        <PainelAdmin
          empresaId={empresaId}
          controleSaldo={config.controle_saldo}
          aoNovoMotorista={() => { setNovoMotorista(true); setSecao("Motoristas"); }}
        />
      )}
      {secao === "Motoristas" && <MotoristasAdmin empresaId={empresaId} novoInicial={novoMotorista} />}
      {secao === "Relatórios" && <RelatoriosAdmin />}
      {secao === "Tarifas" && <TarifasAdmin empresaId={empresaId} config={config} aoSalvar={recarregarConfig} />}
      {secao === "Contrato" && <ContratoAdmin empresaId={empresaId} config={config} aoSalvar={recarregarConfig} />}
      {secao === "Saldo dos motoristas" && <SaldoMotoristas empresaId={empresaId} config={config} />}
      {secao === "Recargas" && <Recargas empresaId={empresaId} />}
      {secao === "Recusas" && <RecusasAdmin empresaId={empresaId} />}
      {secao === "Configurações" && <Configuracoes config={config} aoSalvar={recarregarConfig} />}
      {secao === "Erros do app" && <ErrosAdmin />}
      </div>
    </div>
  );
}
