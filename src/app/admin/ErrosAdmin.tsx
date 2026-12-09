"use client";

import { useCallback, useEffect, useState } from "react";
import { dataHora } from "@/lib/datas";
import { mascararTelefone } from "@/lib/mascaras";
import { criarClienteNavegador } from "@/lib/supabase/client";

type Registro = {
  id: number;
  tela: string;
  etapa: string | null;
  mensagem: string;
  detalhes: Record<string, unknown> | null;
  aparelho: string | null;
  versao_app: string | null;
  criado_em: string;
  perfis: { nome_completo: string | null; telefone: string | null; email: string | null } | null;
};

const TELAS: Record<string, string> = {
  "cadastro-motorista": "Cadastro de motorista",
  "cadastro-cliente": "Cadastro de cliente",
  "esqueci-senha": "Esqueci minha senha",
  geral: "Outras telas",
};

const ETAPAS: Record<string, string> = {
  "etapa1-criar-conta": "Etapa 1 · pedir código",
  "etapa1-confirmar-codigo": "Etapa 1 · confirmar código",
  "etapa1-reenviar-sms": "Etapa 1 · reenviar SMS",
  "etapa1-salvar": "Etapa 1 · salvar dados básicos",
  "etapa2-salvar": "Etapa 2 · endereço, CNH, moto",
  "etapa3-concluir": "Etapa 3 · concluir documentos",
  "etapa4-aceitar-contrato": "Etapa 4 · aceitar contrato",
  "criar-conta": "Pedir código",
  "confirmar-codigo": "Confirmar código",
  "reenviar-sms": "Reenviar SMS",
  "pedir-codigo": "Pedir código",
  "reenviar-codigo": "Reenviar código",
  "erro-inesperado": "Erro inesperado",
};

function nomeEtapa(etapa: string | null) {
  if (!etapa) return "";
  if (etapa.startsWith("etapa3-anexo-")) return `Etapa 3 · enviar ${etapa.slice(13)}`;
  return ETAPAS[etapa] ?? etapa;
}

/** Resumo do aparelho a partir do "user agent" (ex.: "Android 13 · Chrome"). */
function aparelho(ua: string | null) {
  if (!ua) return "";
  const sistema = ua.match(/Android [\d.]+/)?.[0] ?? (/iPhone|iPad/.test(ua) ? `iPhone (iOS ${ua.match(/OS (\d+)/)?.[1] ?? "?"})` : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "");
  const navegador = /MillenioApp/.test(ua) ? "app da loja" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "";
  return [sistema, navegador].filter(Boolean).join(" · ");
}

/**
 * Erros e lentidões que aconteceram no celular das pessoas (ex.: código que não confirmou,
 * envio de documento que caiu). Ajuda a entender reclamações que não dá para repetir aqui.
 */
export function ErrosAdmin() {
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [tela, setTela] = useState("todas");
  const [aberto, setAberto] = useState<number | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setFalha(null);
    let q = criarClienteNavegador()
      .from("registros_erro")
      .select("id, tela, etapa, mensagem, detalhes, aparelho, versao_app, criado_em, perfis(nome_completo, telefone, email)")
      .order("criado_em", { ascending: false })
      .limit(200);
    if (tela !== "todas") q = q.eq("tela", tela);
    const { data, error } = await q;
    if (error) {
      setFalha(/registros_erro/.test(error.message)
        ? "A tabela de erros ainda não existe. Rode o arquivo 0010 no SQL Editor do Supabase."
        : error.message);
      setLista([]);
      return;
    }
    setLista((data ?? []) as unknown as Registro[]);
  }, [tela]);

  useEffect(() => { carregar(); }, [carregar]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="titulo-marca text-3xl text-verde">Erros do app</h2>
        <button className="botao-contorno px-3 py-1.5 text-sm" onClick={carregar}>Atualizar</button>
      </div>
      <p className="text-sm text-gray-600">
        Quando algo dá errado ou demora demais no celular de alguém (por exemplo, o código de confirmação
        ou o envio dos documentos), aparece aqui com o horário, a pessoa, o aparelho e a internet dela.
        Os registros ficam guardados por 60 dias.
      </p>
      <div className="cartao">
        <label className="rotulo" htmlFor="filtro-tela">Tela</label>
        <select id="filtro-tela" className="campo" value={tela} onChange={(e) => setTela(e.target.value)}>
          <option value="todas">Todas</option>
          {Object.entries(TELAS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      </div>

      {falha && <p className="cartao font-semibold text-red-700">{falha}</p>}
      {lista === null && <p className="cartao text-center text-gray-600">Carregando...</p>}
      {lista?.length === 0 && !falha && <p className="cartao text-center text-gray-600">Nenhum erro registrado. 🎉</p>}

      <ul className="space-y-2">
        {lista?.map((r) => {
          const d = r.detalhes ?? {};
          const lento = r.mensagem.startsWith("lento:");
          const pessoa = r.perfis
            ? [r.perfis.nome_completo, r.perfis.telefone ? mascararTelefone(r.perfis.telefone) : r.perfis.email].filter(Boolean).join(" · ")
            : "Sem login (ainda não tinha conta)";
          return (
            <li key={r.id} className={`cartao space-y-1 border-l-4 ${lento ? "border-l-amarelo" : "border-l-red-500"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold">{TELAS[r.tela] ?? r.tela}{r.etapa && ` · ${nomeEtapa(r.etapa)}`}</p>
                <p className="text-xs text-gray-500">{dataHora(r.criado_em)}</p>
              </div>
              <p className="text-sm">{r.mensagem}</p>
              <p className="text-xs text-gray-600">
                {pessoa}
                {aparelho(r.aparelho) && ` · ${aparelho(r.aparelho)}`}
                {typeof d.conexao === "string" && ` · internet ${d.conexao}`}
                {d.online === false && " · sem internet"}
                {typeof d.duracao_ms === "number" && ` · levou ${Math.round(d.duracao_ms / 1000)} s`}
                {r.versao_app && ` · versão ${r.versao_app}`}
              </p>
              <button className="text-xs underline" onClick={() => setAberto(aberto === r.id ? null : r.id)}>
                {aberto === r.id ? "Esconder detalhes" : "Ver detalhes técnicos"}
              </button>
              {aberto === r.id && (
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-fundo p-2 text-xs">
                  {JSON.stringify({ ...d, aparelho: r.aparelho }, null, 2)}
                </pre>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
