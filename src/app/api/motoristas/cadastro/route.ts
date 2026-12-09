import { NextResponse } from "next/server";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import { camposMotorista, camposPerfil, DOCUMENTOS, enviarDocumentos } from "@/lib/cadastroMotorista";

/**
 * Autocadastro do motorista: a pessoa já entrou na própria conta (acabou de criar ou já era cliente)
 * e envia a ficha completa. A ficha fica "pendente" até a central aprovar; até lá a conta continua
 * de cliente e o banco mantém o motorista inativo e indisponível.
 */
export async function POST(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Entre na sua conta para enviar o cadastro" }, { status: 401 });

  const service = criarClienteAdmin();
  const { data: eu } = await service.from("perfis").select("empresa_id, papel").eq("id", user.id).single();
  if (!eu) return NextResponse.json({ erro: "Conta não encontrada" }, { status: 404 });
  if (eu.papel !== "cliente") {
    return NextResponse.json({ erro: "Esta conta já é de motorista ou da central" }, { status: 409 });
  }

  const { data: existente } = await service
    .from("motoristas").select("situacao, foto_path, cnh_path, crlv_path, comprovante_path")
    .eq("perfil_id", user.id).maybeSingle<Record<string, string | null>>();
  if (existente && existente.situacao !== "recusado") {
    return NextResponse.json({ erro: "Seu cadastro já foi enviado e está em análise pela central" }, { status: 409 });
  }

  const f = await request.formData();
  const perfil = camposPerfil(f);
  // Quem se cadastra nunca escolhe a própria situação.
  const { ativo: _ignorado, ...moto } = camposMotorista(f);
  void _ignorado;

  const faltando = [
    !perfil.nome_completo && "nome",
    !perfil.data_nascimento && "data de nascimento",
    !perfil.endereco && "endereço",
    !moto.cpf && "CPF",
    !moto.rg && "RG",
    !(moto.formas_pagamento as string[]).length && "formas de pagamento que você aceita",
    (!moto.cnh_numero || !moto.cnh_categoria || !moto.cnh_validade) && "dados da CNH",
    (!moto.marca || !moto.modelo || !moto.cor || !moto.placa || !moto.moto_ano || !moto.moto_renavam) && "dados da moto",
    ...Object.entries(DOCUMENTOS)
      .filter(([tipo, { coluna }]) => {
        const a = f.get(tipo);
        return !(a instanceof File && a.size > 0) && !existente?.[coluna];
      })
      .map(([, { rotulo }]) => rotulo),
  ].filter(Boolean);
  if (faltando.length) return NextResponse.json({ erro: `Falta preencher: ${faltando.join(", ")}` }, { status: 400 });

  try {
    const { error: e1 } = await service.from("perfis").update(perfil).eq("id", user.id);
    if (e1) throw e1;
    const ficha = {
      ...moto,
      situacao: "pendente",
      ativo: false,
      disponivel: false,
      motivo_recusa: null,
      analisado_em: null,
      cadastrado_em: new Date().toISOString(),
    };
    const { error: e2 } = existente
      ? await service.from("motoristas").update(ficha).eq("perfil_id", user.id)
      : await service.from("motoristas").insert({ ...ficha, perfil_id: user.id, empresa_id: eu.empresa_id });
    if (e2) {
      if (e2.code === "23505") throw new Error("Já existe um motorista cadastrado com esta placa");
      throw e2;
    }
    const docs = await enviarDocumentos(service, f, eu.empresa_id, user.id);
    if (Object.keys(docs).length) {
      const { error: e3 } = await service.from("motoristas").update(docs).eq("perfil_id", user.id);
      if (e3) throw e3;
    }
  } catch (e) {
    // Primeira tentativa que falhou no meio: desfaz a ficha para a pessoa poder tentar de novo.
    if (!existente) await service.from("motoristas").delete().eq("perfil_id", user.id).eq("situacao", "pendente");
    return NextResponse.json({ erro: (e as Error).message }, { status: 422 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
