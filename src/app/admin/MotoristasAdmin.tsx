"use client";

import { useCallback, useEffect, useState } from "react";
import { data as formatarData } from "@/lib/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { CampoEndereco } from "@/components/CampoEndereco";
import type { Ponto } from "@/lib/tipos";
import { aoDigitarComMascara, mascararCPF, mascararTelefone } from "@/lib/mascaras";

type Ficha = {
  perfil_id: string;
  marca: string; modelo: string; cor: string; placa: string;
  moto_ano: number | null; moto_renavam: string | null;
  cpf: string | null; rg: string | null;
  cnh_numero: string | null; cnh_categoria: string | null; cnh_validade: string | null;
  foto_path: string | null; cnh_path: string | null; crlv_path: string | null; comprovante_path: string | null;
  ativo: boolean; disponivel: boolean;
  perfis: {
    nome_completo: string; telefone: string | null; data_nascimento: string | null;
    endereco: string | null; endereco_lat: number | null; endereco_lng: number | null;
  } | null;
};

const DOCS = [
  ["foto", "foto_path", "Foto"],
  ["cnh", "cnh_path", "CNH"],
  ["crlv", "crlv_path", "Documento da moto (CRLV)"],
  ["comprovante", "comprovante_path", "Comprovante de residência"],
] as const;

/** O que ainda falta no cadastro completo do motorista. */
function pendencias(m: Ficha): string[] {
  const p: string[] = [];
  if (!m.cpf) p.push("CPF");
  if (!m.cnh_numero || !m.cnh_validade) p.push("dados da CNH");
  if (m.cnh_validade && m.cnh_validade < new Date().toISOString().slice(0, 10)) p.push("CNH vencida");
  if (!m.moto_renavam) p.push("RENAVAM");
  if (!m.perfis?.endereco) p.push("endereço");
  for (const [, coluna, rotulo] of DOCS) if (!m[coluna]) p.push(rotulo.toLowerCase());
  return p;
}

/** Cadastro completo dos motoristas: dados pessoais, CNH, moto e documentos. */
export function MotoristasAdmin({ empresaId, novoInicial = false }: { empresaId: string; novoInicial?: boolean }) {
  const [lista, setLista] = useState<Ficha[]>([]);
  const [editando, setEditando] = useState<string | "novo" | null>(novoInicial ? "novo" : null);

  const carregar = useCallback(async () => {
    const { data } = await criarClienteNavegador()
      .from("motoristas")
      .select("*, perfis(nome_completo, telefone, data_nascimento, endereco, endereco_lat, endereco_lng)")
      .eq("empresa_id", empresaId);
    const l = (data ?? []) as unknown as Ficha[];
    l.sort((a, b) => (a.perfis?.nome_completo ?? "").localeCompare(b.perfis?.nome_completo ?? ""));
    setLista(l);
  }, [empresaId]);

  useEffect(() => { carregar(); }, [carregar]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="titulo-marca text-3xl text-verde">Motoristas</h2>
        <button className="botao-destaque px-3 py-1.5 text-sm" onClick={() => setEditando(editando === "novo" ? null : "novo")}>
          {editando === "novo" ? "Fechar" : "+ Novo motorista"}
        </button>
      </div>

      {editando === "novo" && (
        <FormMotorista aoSalvar={() => { setEditando(null); carregar(); }} />
      )}

      {lista.map((m) => {
        const pend = pendencias(m);
        return (
          <article key={m.perfil_id} className={`cartao space-y-2 ${m.ativo ? "" : "opacity-70"}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-lg font-bold">{m.perfis?.nome_completo}</p>
                <p className="text-sm text-gray-600">
                  {m.perfis?.telefone && mascararTelefone(m.perfis.telefone)} · {m.marca} {m.modelo} {m.moto_ano ?? ""} · {m.cor} · {m.placa}
                </p>
                {m.cnh_validade && (
                  <p className="text-sm text-gray-600">CNH {m.cnh_categoria ?? ""} válida até {formatarData(m.cnh_validade)}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {!m.ativo && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-bold">Inativo</span>}
                {m.disponivel && <span className="rounded-full bg-limao/40 px-2 py-0.5 text-xs font-bold">Disponível</span>}
                {pend.length === 0
                  ? <span className="rounded-full bg-verde px-2 py-0.5 text-xs font-bold text-white">Cadastro completo</span>
                  : <span className="rounded-full bg-amarelo px-2 py-0.5 text-xs font-bold">Falta: {pend.join(", ")}</span>}
              </div>
            </div>
            <button className="botao-contorno px-3 py-1.5 text-sm"
              onClick={() => setEditando(editando === m.perfil_id ? null : m.perfil_id)}>
              {editando === m.perfil_id ? "Fechar" : "Ver e editar ficha"}
            </button>
            {editando === m.perfil_id && (
              <FormMotorista ficha={m} aoSalvar={() => { setEditando(null); carregar(); }} />
            )}
          </article>
        );
      })}
      {lista.length === 0 && <p className="cartao text-center text-gray-600">Nenhum motorista cadastrado.</p>}
    </div>
  );
}

function Campo({ nome, rotulo, valor, tipo = "text", obrigatorio, ...resto }: {
  nome: string; rotulo: string; valor?: string | number | null; tipo?: string; obrigatorio?: boolean;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="rotulo" htmlFor={`f-${nome}`}>{rotulo}{obrigatorio && " *"}</label>
      <input id={`f-${nome}`} name={nome} type={tipo} className="campo" required={obrigatorio}
        defaultValue={valor ?? ""} {...resto} />
    </div>
  );
}

function FormMotorista({ ficha, aoSalvar }: { ficha?: Ficha; aoSalvar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [links, setLinks] = useState<Record<string, string | null> | null>(null);
  const p = ficha?.perfis;
  const [endereco, setEndereco] = useState(p?.endereco ?? "");
  const [enderecoPonto, setEnderecoPonto] = useState<Ponto | null>(
    p?.endereco_lat != null && p?.endereco_lng != null ? { lat: p.endereco_lat, lng: p.endereco_lng } : null,
  );

  useEffect(() => {
    if (!ficha) return;
    fetch(`/api/admin/motoristas/${ficha.perfil_id}/documentos`).then((r) => r.ok ? r.json() : null).then(setLinks);
  }, [ficha]);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const r = await fetch(ficha ? `/api/admin/motoristas/${ficha.perfil_id}` : "/api/admin/motoristas", {
      method: ficha ? "PATCH" : "POST",
      body: new FormData(e.currentTarget),
    });
    setEnviando(false);
    if (!r.ok) return setErro((await r.json().catch(() => ({}))).erro ?? "Não foi possível salvar");
    aoSalvar();
  }

  const secao = "titulo-marca mt-2 text-xl text-verde-escuro sm:col-span-2 lg:col-span-3";
  return (
    <form onSubmit={enviar} className="grid gap-3 rounded-xl bg-fundo p-4 sm:grid-cols-2 lg:grid-cols-3">
      <p className={secao}>Dados pessoais</p>
      <Campo nome="nome" rotulo="Nome completo" valor={p?.nome_completo} obrigatorio />
      {!ficha && <Campo nome="telefone" rotulo="Celular (login)" tipo="tel" obrigatorio
        inputMode="tel" placeholder="(14) 99999-9999" maxLength={15} onChange={aoDigitarComMascara(mascararTelefone)} />}
      {!ficha && <Campo nome="senha" rotulo="Senha inicial" tipo="password" obrigatorio minLength={6} />}
      <Campo nome="data_nascimento" rotulo="Data de nascimento" tipo="date" valor={p?.data_nascimento} />
      <Campo nome="cpf" rotulo="CPF" valor={ficha?.cpf ? mascararCPF(ficha.cpf) : ""} inputMode="numeric"
        placeholder="000.000.000-00" maxLength={14} onChange={aoDigitarComMascara(mascararCPF)} />
      <Campo nome="rg" rotulo="RG" valor={ficha?.rg} />

      <p className={secao}>Endereço</p>
      <div className="sm:col-span-2 lg:col-span-3">
        <CampoEndereco
          id="f-endereco"
          rotulo="Endereço"
          valor={endereco}
          perto={null}
          obrigatorio={false}
          aoDigitar={(t) => { setEndereco(t); setEnderecoPonto(null); }}
          aoEscolher={(t, ponto) => { setEndereco(t); setEnderecoPonto(ponto); }}
        />
        <input type="hidden" name="endereco" value={endereco} />
        <input type="hidden" name="endereco_lat" value={enderecoPonto?.lat ?? ""} />
        <input type="hidden" name="endereco_lng" value={enderecoPonto?.lng ?? ""} />
      </div>

      <p className={secao}>CNH</p>
      <Campo nome="cnh_numero" rotulo="Número da CNH" valor={ficha?.cnh_numero} inputMode="numeric" />
      <Campo nome="cnh_categoria" rotulo="Categoria" valor={ficha?.cnh_categoria} placeholder="A" />
      <Campo nome="cnh_validade" rotulo="Validade" tipo="date" valor={ficha?.cnh_validade} />

      <p className={secao}>Moto</p>
      <Campo nome="marca" rotulo="Marca" valor={ficha?.marca} obrigatorio />
      <Campo nome="modelo" rotulo="Modelo" valor={ficha?.modelo} obrigatorio />
      <Campo nome="moto_ano" rotulo="Ano" tipo="number" valor={ficha?.moto_ano} min={1980} max={2100} />
      <Campo nome="cor" rotulo="Cor" valor={ficha?.cor} obrigatorio />
      <Campo nome="placa" rotulo="Placa" valor={ficha?.placa} obrigatorio />
      <Campo nome="moto_renavam" rotulo="RENAVAM" valor={ficha?.moto_renavam} inputMode="numeric" />

      <p className={secao}>Documentos (imagem ou PDF, até 8 MB)</p>
      {DOCS.map(([nome, coluna, rotulo]) => (
        <div key={nome}>
          <label className="rotulo" htmlFor={`f-${nome}`}>{rotulo}</label>
          <input id={`f-${nome}`} name={nome} type="file" accept="image/*,application/pdf"
            capture={nome === "foto" ? "user" : undefined} className="block w-full text-sm" />
          {ficha?.[coluna] && (
            <p className="mt-1 text-xs">
              {links?.[nome]
                ? <a href={links[nome]!} target="_blank" rel="noreferrer" className="font-bold text-verde underline">Ver arquivo enviado</a>
                : "Arquivo enviado"}
              {" · enviar outro substitui"}
            </p>
          )}
        </div>
      ))}

      {ficha && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-3">
          <input type="hidden" name="ativo" value="false" />
          <input type="checkbox" name="ativo" value="true" defaultChecked={ficha.ativo} />
          Motorista ativo (desmarque para afastar sem apagar o histórico)
        </label>
      )}

      {erro && <p className="text-sm text-red-700 sm:col-span-2 lg:col-span-3">{erro}</p>}
      <div className="sm:col-span-2 lg:col-span-3">
        <button className="botao w-full sm:w-auto" disabled={enviando}>
          {enviando ? "Salvando..." : ficha ? "Salvar ficha" : "Cadastrar motorista"}
        </button>
      </div>
    </form>
  );
}
