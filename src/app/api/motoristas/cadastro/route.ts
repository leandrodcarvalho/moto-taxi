import { NextResponse } from "next/server";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import {
  cpfValido, DOCUMENTOS, enviarDocumento, formasPagamento, type TipoDocumento,
} from "@/lib/cadastroMotorista";

/**
 * Autocadastro do motorista em etapas. A pessoa já entrou na própria conta (acabou de criar
 * e confirmar o código, ou já era cliente). Cada etapa salva o que foi preenchido:
 *
 *   1. "basico"   → nome, nascimento, CPF e RG (cria a ficha como rascunho)
 *   2. "dados"    → endereço, CNH, moto e formas de pagamento
 *   3. anexos     → um arquivo por vez (multipart) e depois "concluir-anexos"
 *   4. "contrato" → aceite do contrato; a ficha vai para a central ("pendente")
 *
 * Até a central aprovar, a conta continua de cliente e o banco mantém o motorista
 * inativo e indisponível.
 */

type Ficha = Record<string, unknown> & {
  situacao: string; etapa_cadastro: string | null;
  foto_path: string | null; cnh_path: string | null; crlv_path: string | null; comprovante_path: string | null;
};

const erro = (mensagem: string, status = 400) => NextResponse.json({ erro: mensagem }, { status });
const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Fichas que a própria pessoa ainda pode mexer. */
const EDITAVEL = ["rascunho", "recusado"];

export async function POST(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return erro("Sua sessão expirou. Entre na sua conta de novo para continuar o cadastro.", 401);

  const service = criarClienteAdmin();
  const { data: eu } = await service.from("perfis").select("empresa_id, papel").eq("id", user.id).single();
  if (!eu) return erro("Conta não encontrada", 404);
  if (eu.papel !== "cliente") return erro("Esta conta já é de motorista ou da central", 409);

  const { data: ficha } = await service.from("motoristas")
    .select("situacao, etapa_cadastro, foto_path, cnh_path, crlv_path, comprovante_path")
    .eq("perfil_id", user.id).maybeSingle<Ficha>();
  if (ficha && !EDITAVEL.includes(ficha.situacao)) {
    return erro(ficha.situacao === "pendente"
      ? "Seu cadastro já foi enviado e está em análise pela central"
      : "Seu cadastro de motorista já foi aprovado", 409);
  }

  const contexto = { service, userId: user.id, empresaId: eu.empresa_id as string, ficha };

  try {
    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      return await salvarAnexo(contexto, await request.formData());
    }
    const corpo = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    switch (corpo.etapa) {
      case "basico": return await salvarBasico(contexto, corpo);
      case "dados": return await salvarDados(contexto, corpo);
      case "concluir-anexos": return await concluirAnexos(contexto);
      case "contrato": return await aceitarContrato(contexto, corpo, request);
      default: return erro("O app foi atualizado. Feche e abra o app (ou recarregue a página) e tente de novo.");
    }
  } catch (e) {
    console.error("Cadastro do motorista falhou:", (e as Error).message);
    return erro((e as Error).message || "Não foi possível salvar. Tente de novo.", 422);
  }
}

type Contexto = {
  service: ReturnType<typeof criarClienteAdmin>;
  userId: string;
  empresaId: string;
  ficha: Ficha | null;
};

/** Etapa 1: dados básicos. Cria a ficha como rascunho. */
async function salvarBasico({ service, userId, empresaId, ficha }: Contexto, c: Record<string, unknown>) {
  const nome = texto(c.nome);
  const nascimento = texto(c.data_nascimento);
  const cpf = texto(c.cpf);
  const rg = texto(c.rg);
  const faltando = [!nome && "nome", !nascimento && "data de nascimento", !cpf && "CPF", !rg && "RG"].filter(Boolean);
  if (faltando.length) return erro(`Falta preencher: ${faltando.join(", ")}`);
  if (!cpfValido(cpf)) return erro("CPF inválido. Confira os números.");

  const { error: e1 } = await service.from("perfis")
    .update({ nome_completo: nome, data_nascimento: nascimento }).eq("id", userId);
  if (e1) throw e1;

  if (ficha) {
    const { error } = await service.from("motoristas")
      .update({ cpf, rg, atualizado_em: new Date().toISOString() }).eq("perfil_id", userId);
    if (error) throw error;
    return NextResponse.json({ ok: true, usuario: userId, proxima: ficha.etapa_cadastro ?? "dados" });
  }
  const { error } = await service.from("motoristas").insert({
    perfil_id: userId, empresa_id: empresaId, cpf, rg,
    situacao: "rascunho", etapa_cadastro: "dados", ativo: false, disponivel: false,
  });
  if (error) throw error;
  return NextResponse.json({ ok: true, usuario: userId, proxima: "dados" });
}

/** Etapa 2: endereço, CNH, moto e formas de pagamento. */
async function salvarDados({ service, userId, ficha }: Contexto, c: Record<string, unknown>) {
  if (!ficha) return erro("Preencha primeiro os dados básicos.", 409);

  const f = new FormData();
  for (const fp of Array.isArray(c.formas_pagamento) ? c.formas_pagamento : []) f.append("formas_pagamento", String(fp));
  const formas = formasPagamento(f);
  const ano = Number(texto(c.moto_ano)) || null;
  const lat = Number(c.endereco_lat);
  const lng = Number(c.endereco_lng);

  const moto = {
    marca: texto(c.marca),
    modelo: texto(c.modelo),
    cor: texto(c.cor),
    placa: texto(c.placa)?.toUpperCase() ?? null,
    moto_ano: ano,
    moto_renavam: texto(c.moto_renavam),
    cnh_numero: texto(c.cnh_numero),
    cnh_categoria: texto(c.cnh_categoria)?.toUpperCase() ?? null,
    cnh_validade: texto(c.cnh_validade),
    formas_pagamento: formas,
  };
  const endereco = texto(c.endereco);

  const faltando = [
    !endereco && "endereço",
    (!moto.cnh_numero || !moto.cnh_categoria || !moto.cnh_validade) && "dados da CNH",
    (!moto.marca || !moto.modelo || !moto.cor || !moto.placa || !moto.moto_ano || !moto.moto_renavam) && "dados da moto",
    !formas.length && "formas de pagamento que você aceita",
  ].filter(Boolean);
  if (faltando.length) return erro(`Falta preencher: ${faltando.join(", ")}`);

  const { error: e1 } = await service.from("perfis").update({
    endereco,
    endereco_lat: c.endereco_lat !== "" && Number.isFinite(lat) ? lat : null,
    endereco_lng: c.endereco_lng !== "" && Number.isFinite(lng) ? lng : null,
  }).eq("id", userId);
  if (e1) throw e1;

  // Quem foi recusado e está corrigindo volta a ser rascunho até reenviar.
  const { error: e2 } = await service.from("motoristas").update({
    ...moto,
    situacao: "rascunho",
    etapa_cadastro: "anexos",
    atualizado_em: new Date().toISOString(),
  }).eq("perfil_id", userId);
  if (e2) {
    if (e2.code === "23505") return erro("Já existe um motorista cadastrado com esta placa.", 409);
    throw e2;
  }
  return NextResponse.json({ ok: true, proxima: "anexos" });
}

/** Etapa 3: um anexo por vez (assim a internet do celular não precisa mandar tudo de uma só vez). */
async function salvarAnexo({ service, userId, empresaId, ficha }: Contexto, f: FormData) {
  if (!ficha || !ficha.etapa_cadastro || ficha.etapa_cadastro === "dados") {
    return erro("Preencha primeiro o endereço, a CNH e os dados da moto.", 409);
  }
  const tipo = String(f.get("tipo") ?? "") as TipoDocumento;
  const arquivo = f.get("arquivo");
  if (!(tipo in DOCUMENTOS)) {
    return erro("O app foi atualizado. Feche e abra o app (ou recarregue a página) e tente de novo.");
  }
  if (!(arquivo instanceof File) || arquivo.size === 0) return erro("Escolha o arquivo para enviar.");

  const caminho = await enviarDocumento(service, tipo, arquivo, empresaId, userId);
  const { error } = await service.from("motoristas")
    .update({ [DOCUMENTOS[tipo].coluna]: caminho, atualizado_em: new Date().toISOString() })
    .eq("perfil_id", userId);
  if (error) throw error;
  return NextResponse.json({ ok: true, tipo });
}

/** Fim da etapa 3: confere se todos os anexos chegaram. Sem contrato cadastrado, já envia para a central. */
async function concluirAnexos({ service, userId, empresaId, ficha }: Contexto) {
  if (!ficha || !ficha.etapa_cadastro || ficha.etapa_cadastro === "dados") {
    return erro("Preencha primeiro o endereço, a CNH e os dados da moto.", 409);
  }
  const faltando = Object.values(DOCUMENTOS).filter(({ coluna }) => !ficha[coluna]).map(({ rotulo }) => rotulo);
  if (faltando.length) return erro(`Falta enviar: ${faltando.join(", ")}`);

  const { data: empresa } = await service.from("empresas")
    .select("contrato_motorista, contrato_versao").eq("id", empresaId).single();
  if (empresa?.contrato_motorista && empresa.contrato_versao > 0) {
    const { error } = await service.from("motoristas")
      .update({ etapa_cadastro: "contrato", atualizado_em: new Date().toISOString() }).eq("perfil_id", userId);
    if (error) throw error;
    return NextResponse.json({ ok: true, proxima: "contrato" });
  }
  await enviarParaCentral(service, userId);
  return NextResponse.json({ ok: true, proxima: "enviado" });
}

/** Etapa 4: aceite do contrato (data, hora, IP e aparelho ficam registrados) e envio para a central. */
async function aceitarContrato({ service, userId, empresaId, ficha }: Contexto, c: Record<string, unknown>, request: Request) {
  if (!ficha || ficha.etapa_cadastro !== "contrato") return erro("Envie primeiro os anexos.", 409);
  const { data: empresa } = await service.from("empresas")
    .select("contrato_motorista, contrato_versao").eq("id", empresaId).single();
  if (empresa?.contrato_motorista && empresa.contrato_versao > 0) {
    if (empresa.contrato_versao !== c.versao) {
      return erro("O contrato foi atualizado. Recarregue a página e leia a nova versão.", 409);
    }
    const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const { error } = await service.from("aceites_contrato").upsert(
      {
        empresa_id: empresaId,
        motorista_id: userId,
        versao: empresa.contrato_versao,
        texto: empresa.contrato_motorista,
        ip,
        user_agent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
      },
      { onConflict: "motorista_id,versao", ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  await enviarParaCentral(service, userId);
  return NextResponse.json({ ok: true, proxima: "enviado" });
}

async function enviarParaCentral(service: Contexto["service"], userId: string) {
  const agora = new Date().toISOString();
  const { error } = await service.from("motoristas").update({
    situacao: "pendente",
    etapa_cadastro: null,
    ativo: false,
    disponivel: false,
    motivo_recusa: null,
    analisado_em: null,
    cadastrado_em: agora,
    atualizado_em: agora,
  }).eq("perfil_id", userId);
  if (error) throw error;
}
