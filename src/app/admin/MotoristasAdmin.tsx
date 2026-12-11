"use client";

import { useCallback, useEffect, useState } from "react";
import { data as formatarData, dataHora } from "@/lib/datas";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { CamposFichaMotorista, DOCS, type DadosFicha } from "@/components/FichaMotorista";
import { aoDigitarComMascara, mascararTelefone } from "@/lib/mascaras";
import { useTempoRealCorridas } from "@/hooks/useTempoReal";
import { ROTULO_CATEGORIA, ROTULO_PAGAMENTO, type CategoriaMotorista, type FormaPagamento } from "@/lib/tipos";

type Situacao = "rascunho" | "pendente" | "aprovado" | "recusado";

const ROTULO_ETAPA: Record<string, string> = {
  dados: "parou na etapa 2 (endereço, CNH, moto e pagamento)",
  anexos: "parou na etapa 3 (documentos)",
  contrato: "parou na etapa 4 (contrato)",
};

type Ficha = DadosFicha & {
  perfil_id: string;
  ativo: boolean; disponivel: boolean;
  situacao: Situacao; motivo_recusa: string | null; cadastrado_em: string | null;
  etapa_cadastro?: string | null; atualizado_em?: string | null;
  categoria: CategoriaMotorista | null;
  perfis: (NonNullable<DadosFicha["perfis"]> & { telefone: string | null; email: string | null }) | null;
};

/** O que ainda falta no cadastro completo do motorista. */
function pendencias(m: Ficha): string[] {
  const p: string[] = [];
  if (!m.cpf) p.push("CPF");
  if (!m.cnh_validade) p.push("validade da CNH");
  if (m.cnh_validade && m.cnh_validade < new Date().toISOString().slice(0, 10)) p.push("CNH vencida");
  if (!m.perfis?.endereco) p.push("endereço");
  for (const [, coluna, rotulo] of DOCS) if (!m[coluna]) p.push(rotulo.toLowerCase());
  return p;
}

/** Situação do motorista neste momento, para a central saber quem pode pegar chamada. */
type Agora = "disponivel" | "em_corrida" | "indisponivel";

const ROTULO_AGORA: Record<Agora, string> = {
  disponivel: "Disponível agora",
  em_corrida: "Em corrida",
  indisponivel: "Indisponível",
};

function SeloAgora({ agora }: { agora: Agora }) {
  const cor = agora === "disponivel" ? "bg-verde text-white" : agora === "em_corrida" ? "bg-amarelo" : "bg-gray-200 text-gray-700";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${cor}`}>
      {agora === "disponivel" && <span className="h-2 w-2 animate-pulse rounded-full bg-limao" aria-hidden />}
      {ROTULO_AGORA[agora]}
    </span>
  );
}

/** Selo com a categoria do motorista (App ou Ponto). */
function SeloCategoria({ categoria }: { categoria: CategoriaMotorista | null }) {
  const c = categoria ?? "app";
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${c === "ponto" ? "bg-preto text-limao" : "bg-verde-escuro text-white"}`}>
      {ROTULO_CATEGORIA[c]}
    </span>
  );
}

const textoFormas = (f: string[] | null | undefined) =>
  (f ?? []).map((x) => ROTULO_PAGAMENTO[x as FormaPagamento] ?? x).join(", ") || "nenhuma";

/** Tira acentos e deixa minúsculo, para a busca por nome. */
const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cadastro completo dos motoristas: dados pessoais, CNH, moto e documentos. */
export function MotoristasAdmin({ empresaId, novoInicial = false }: { empresaId: string; novoInicial?: boolean }) {
  const [lista, setLista] = useState<Ficha[]>([]);
  const [editando, setEditando] = useState<string | "novo" | null>(novoInicial ? "novo" : null);
  const [buscaNome, setBuscaNome] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<"todos" | CategoriaMotorista>("todos");
  const [filtroAgora, setFiltroAgora] = useState<"todos" | Agora>("todos");
  const [emCorrida, setEmCorrida] = useState<Set<string>>(new Set());

  const carregar = useCallback(async () => {
    const { data } = await criarClienteNavegador()
      .from("motoristas")
      .select("*, perfis(nome_completo, telefone, email, data_nascimento, endereco, endereco_lat, endereco_lng)")
      .eq("empresa_id", empresaId);
    const l = (data ?? []) as unknown as Ficha[];
    l.sort((a, b) => (a.perfis?.nome_completo ?? "").localeCompare(b.perfis?.nome_completo ?? ""));
    setLista(l);
  }, [empresaId]);

  // Quem está levando passageiro agora continua "disponível" no app, mas não pode pegar outra chamada.
  const carregarCorridas = useCallback(async () => {
    const { data } = await criarClienteNavegador()
      .from("corridas")
      .select("motorista_id")
      .eq("empresa_id", empresaId)
      .in("status", ["atribuida", "em_andamento"]);
    setEmCorrida(new Set((data ?? []).map((c) => c.motorista_id as string).filter(Boolean)));
  }, [empresaId]);

  useEffect(() => { carregar(); carregarCorridas(); }, [carregar, carregarCorridas]);

  // A lista se atualiza sozinha quando um motorista liga/desliga a disponibilidade ou uma corrida muda.
  useTempoRealCorridas(`motoristas-corridas-${empresaId}`, `empresa_id=eq.${empresaId}`, carregarCorridas);
  useEffect(() => {
    const supabase = criarClienteNavegador();
    const canal = supabase
      .channel(`motoristas-admin-${empresaId}`)
      .on("postgres_changes",
        { event: "UPDATE", schema: "public", table: "motoristas", filter: `empresa_id=eq.${empresaId}` },
        (p) => {
          const novo = p.new as Partial<Ficha> & { perfil_id: string };
          setLista((l) => l.map((m) => m.perfil_id === novo.perfil_id
            ? { ...m, disponivel: !!novo.disponivel, ativo: novo.ativo ?? m.ativo } : m));
        })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [empresaId]);

  const agoraDe = (m: Ficha): Agora =>
    !m.ativo ? "indisponivel" : emCorrida.has(m.perfil_id) ? "em_corrida" : m.disponivel ? "disponivel" : "indisponivel";

  const termo = normalizar(buscaNome.trim());
  const filtrada = lista.filter((m) =>
    (!termo || normalizar(m.perfis?.nome_completo ?? "").includes(termo)) &&
    (filtroTipo === "todos" || (m.categoria ?? "app") === filtroTipo),
  );
  const filtrando = !!termo || filtroTipo !== "todos" || filtroAgora !== "todos";

  const pendentes = filtrada
    .filter((m) => m.situacao === "pendente")
    .sort((a, b) => (a.cadastrado_em ?? "").localeCompare(b.cadastrado_em ?? ""));
  const aprovadosTodos = lista.filter((m) => (m.situacao ?? "aprovado") === "aprovado");
  const disponiveisAgora = aprovadosTodos.filter((m) => agoraDe(m) === "disponivel");
  const qtdEmCorrida = aprovadosTodos.filter((m) => agoraDe(m) === "em_corrida").length;
  const aprovados = filtrada.filter((m) =>
    (m.situacao ?? "aprovado") === "aprovado" && (filtroAgora === "todos" || agoraDe(m) === filtroAgora));
  const recusados = filtrada.filter((m) => m.situacao === "recusado");
  const incompletos = filtrada
    .filter((m) => m.situacao === "rascunho")
    .sort((a, b) => (b.atualizado_em ?? "").localeCompare(a.atualizado_em ?? ""));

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

      <section className={`cartao space-y-2 ${disponiveisAgora.length > 0 ? "border-verde bg-limao/10" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="titulo-marca text-2xl text-verde-escuro">
            Disponíveis para chamada agora ({disponiveisAgora.length})
          </h3>
          {filtroAgora !== "disponivel" && disponiveisAgora.length > 0 && (
            <button className="botao-contorno px-3 py-1.5 text-sm" onClick={() => setFiltroAgora("disponivel")}>
              Ver só os disponíveis
            </button>
          )}
        </div>
        {disponiveisAgora.length === 0 ? (
          <p className="text-sm text-gray-600">Nenhum motorista disponível neste momento.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {disponiveisAgora.map((m) => (
              <li key={m.perfil_id} className="rounded-full bg-verde px-3 py-1 text-sm font-bold text-white">
                {m.perfis?.nome_completo}
                {m.perfis?.telefone && <span className="font-normal"> · {mascararTelefone(m.perfis.telefone)}</span>}
              </li>
            ))}
          </ul>
        )}
        {qtdEmCorrida > 0 && (
          <p className="text-sm text-gray-600">
            {qtdEmCorrida === 1 ? "1 motorista está" : `${qtdEmCorrida} motoristas estão`} em corrida agora.
          </p>
        )}
        <p className="text-xs text-gray-500">Atualiza sozinho quando o motorista liga ou desliga a disponibilidade no app.</p>
      </section>

      <div className="cartao grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <div>
          <label className="rotulo" htmlFor="busca-motorista">Buscar por nome</label>
          <input id="busca-motorista" className="campo" placeholder="Digite o nome do motorista" value={buscaNome}
            onChange={(e) => setBuscaNome(e.target.value)} />
        </div>
        <div>
          <label className="rotulo" htmlFor="filtro-tipo">Tipo</label>
          <select id="filtro-tipo" className="campo" value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value as "todos" | CategoriaMotorista)}>
            <option value="todos">Todos</option>
            <option value="app">App</option>
            <option value="ponto">Ponto</option>
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="filtro-agora">Situação agora</label>
          <select id="filtro-agora" className="campo" value={filtroAgora}
            onChange={(e) => setFiltroAgora(e.target.value as "todos" | Agora)}>
            <option value="todos">Todos</option>
            <option value="disponivel">Disponíveis agora</option>
            <option value="em_corrida">Em corrida</option>
            <option value="indisponivel">Indisponíveis</option>
          </select>
        </div>
      </div>

      {pendentes.length > 0 && (
        <section className="space-y-3 rounded-2xl border-2 border-amarelo bg-amarelo/10 p-4">
          <h3 className="titulo-marca text-2xl text-verde-escuro">
            Aguardando aprovação ({pendentes.length})
          </h3>
          <p className="text-sm text-gray-700">
            Estes motoristas se cadastraram pelo app. Confira a ficha e os documentos antes de aprovar.
            Enquanto não forem aprovados, não recebem corridas nem entram como motorista.
          </p>
          {pendentes.map((m) => (
            <CartaoPendente key={m.perfil_id} m={m} aoMudar={carregar} />
          ))}
        </section>
      )}

      {aprovados.map((m) => {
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
                  <p className="text-sm text-gray-600">CNH válida até {formatarData(m.cnh_validade)}</p>
                )}
                <p className="text-sm text-gray-600">Aceita: {textoFormas(m.formas_pagamento)}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                <SeloCategoria categoria={m.categoria} />
                {!m.ativo && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-bold">Inativo</span>}
                {m.ativo && <SeloAgora agora={agoraDe(m)} />}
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
      {aprovados.length === 0 && (
        <p className="cartao text-center text-gray-600">
          {filtrando ? "Nenhum motorista encontrado com esse filtro." : "Nenhum motorista cadastrado."}
        </p>
      )}

      {recusados.length > 0 && (
        <details className="cartao">
          <summary className="cursor-pointer font-bold">Cadastros recusados ({recusados.length})</summary>
          <ul className="mt-3 space-y-3">
            {recusados.map((m) => (
              <li key={m.perfil_id} className="space-y-1 border-t border-borda pt-3">
                <p className="font-bold">{m.perfis?.nome_completo}</p>
                <p className="text-sm text-gray-600">
                  {m.perfis?.telefone ? mascararTelefone(m.perfis.telefone) : m.perfis?.email} · {m.marca} {m.modelo} · {m.placa}
                </p>
                {m.motivo_recusa && <p className="text-sm">Motivo: {m.motivo_recusa}</p>}
                <BotoesAnalise id={m.perfil_id} aoMudar={carregar} soAprovar />
              </li>
            ))}
          </ul>
        </details>
      )}

      {incompletos.length > 0 && (
        <details className="cartao">
          <summary className="cursor-pointer font-bold">Cadastros não terminados ({incompletos.length})</summary>
          <p className="mt-2 text-sm text-gray-600">
            Pessoas que começaram o cadastro de motorista pelo app e ainda não enviaram. Se alguém parou há muito
            tempo, vale ligar para ajudar (e conferir na tela &ldquo;Erros do app&rdquo; se deu algum problema).
          </p>
          <ul className="mt-3 space-y-3">
            {incompletos.map((m) => (
              <li key={m.perfil_id} className="space-y-1 border-t border-borda pt-3">
                <p className="font-bold">{m.perfis?.nome_completo || "(sem nome)"}</p>
                <p className="text-sm text-gray-600">
                  {m.perfis?.telefone ? mascararTelefone(m.perfis.telefone) : m.perfis?.email}
                  {" · "}{ROTULO_ETAPA[m.etapa_cadastro ?? "dados"] ?? "cadastro começado"}
                </p>
                {m.atualizado_em && <p className="text-xs text-gray-500">Última alteração: {dataHora(m.atualizado_em)}</p>}
                {m.motivo_recusa && <p className="text-sm">Corrigindo após recusa: {m.motivo_recusa}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Cartão de um motorista que se cadastrou pelo app e espera a central. */
function CartaoPendente({ m, aoMudar }: { m: Ficha; aoMudar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const pend = pendencias(m);
  return (
    <article className="cartao space-y-2">
      <div>
        <p className="text-lg font-bold">{m.perfis?.nome_completo}</p>
        <p className="text-sm text-gray-600">
          {m.perfis?.telefone ? mascararTelefone(m.perfis.telefone) : m.perfis?.email} · {m.marca} {m.modelo} {m.moto_ano ?? ""} · {m.cor} · {m.placa}
        </p>
        <p className="text-sm text-gray-600">Aceita: {textoFormas(m.formas_pagamento)}</p>
        {m.cadastrado_em && <p className="text-xs text-gray-500">Enviado em {formatarData(m.cadastrado_em.slice(0, 10))}</p>}
        {pend.length > 0 && (
          <p className="mt-1 inline-block rounded-full bg-amarelo px-2 py-0.5 text-xs font-bold">Falta: {pend.join(", ")}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="botao-contorno px-3 py-1.5 text-sm" onClick={() => setAberto(!aberto)}>
          {aberto ? "Fechar ficha" : "Ver ficha e documentos"}
        </button>
      </div>
      {aberto && <FormMotorista ficha={m} aoSalvar={() => { setAberto(false); aoMudar(); }} />}
      <BotoesAnalise id={m.perfil_id} aoMudar={aoMudar} />
    </article>
  );
}

/** Aprovar ou recusar o cadastro feito pelo próprio motorista. */
function BotoesAnalise({ id, aoMudar, soAprovar = false }: { id: string; aoMudar: () => void; soAprovar?: boolean }) {
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function decidir(acao: "aprovar" | "recusar") {
    if (acao === "aprovar" && !confirm("Aprovar este motorista? Ele passa a poder entrar no app e receber corridas.")) return;
    setErro(null);
    setEnviando(true);
    const r = await fetch(`/api/admin/motoristas/${id}/situacao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao, motivo: motivo.trim() || null }),
    });
    setEnviando(false);
    if (!r.ok) return setErro((await r.json().catch(() => ({}))).erro ?? "Não foi possível salvar");
    aoMudar();
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button className="botao px-3 py-1.5 text-sm" disabled={enviando} onClick={() => decidir("aprovar")}>
          ✓ Aprovar
        </button>
        {!soAprovar && (
          <button className="botao-contorno px-3 py-1.5 text-sm" disabled={enviando} onClick={() => setRecusando(!recusando)}>
            ✕ Recusar
          </button>
        )}
      </div>
      {recusando && (
        <div className="space-y-2 rounded-lg bg-fundo p-3">
          <label className="rotulo" htmlFor={`motivo-${id}`}>Motivo da recusa (o motorista vai ver)</label>
          <input id={`motivo-${id}`} className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ex.: CNH vencida, foto ilegível..." />
          <button className="botao px-3 py-1.5 text-sm" disabled={enviando} onClick={() => decidir("recusar")}>
            Confirmar recusa
          </button>
        </div>
      )}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}

function FormMotorista({ ficha, aoSalvar }: { ficha?: Ficha; aoSalvar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [links, setLinks] = useState<Record<string, string | null> | null>(null);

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

  return (
    <form onSubmit={enviar} className="grid gap-3 rounded-xl bg-fundo p-4 sm:grid-cols-2 lg:grid-cols-3">
      <CamposFichaMotorista
        ficha={ficha}
        links={links}
        conta={!ficha && (
          <>
            <div>
              <label className="rotulo" htmlFor="f-telefone">Celular (login) *</label>
              <input id="f-telefone" name="telefone" type="tel" className="campo" required inputMode="tel"
                placeholder="(14) 99999-9999" maxLength={15} onChange={aoDigitarComMascara(mascararTelefone)} />
            </div>
            <div>
              <label className="rotulo" htmlFor="f-senha">Senha inicial *</label>
              <input id="f-senha" name="senha" type="password" className="campo" required minLength={6} />
            </div>
          </>
        )}
      />

      <div className="sm:col-span-2 lg:col-span-3">
        <p className="titulo-marca mt-2 text-xl text-verde-escuro">Tipo de motorista (só a central vê)</p>
        <div className="mt-1 max-w-xs">
          <label className="rotulo" htmlFor="f-categoria">Tipo</label>
          <select id="f-categoria" name="categoria" className="campo" defaultValue={ficha?.categoria ?? "app"}>
            <option value="app">App (paga a porcentagem da Millenio e precisa de saldo)</option>
            <option value="ponto">Ponto (sem porcentagem e sem precisar de saldo)</option>
          </select>
        </div>
      </div>

      {ficha && (ficha.situacao ?? "aprovado") === "aprovado" && (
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
