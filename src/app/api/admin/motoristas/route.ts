import { NextResponse } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/server";
import { normalizarCelular, celularValido } from "@/lib/contato";
import { exigirAdminApi } from "@/lib/adminApi";
import { camposMotorista, camposPerfil, categoriaMotorista, enviarDocumentos } from "@/lib/cadastroMotorista";

/** Cadastro completo de motorista feito pelo administrador (dados, moto, CNH e documentos). */
export async function POST(request: Request) {
  const admin = await exigirAdminApi();
  if (!admin) return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });

  const f = await request.formData();
  const perfil = camposPerfil(f);
  const moto = camposMotorista(f);
  const telefone = String(f.get("telefone") ?? "");
  const senha = String(f.get("senha") ?? "");

  if (!perfil.nome_completo || !telefone || !senha || !moto.marca || !moto.modelo || !moto.cor || !moto.placa) {
    return NextResponse.json({ erro: "Preencha nome, telefone, senha e os dados da moto" }, { status: 400 });
  }
  if (!(moto.formas_pagamento as string[]).length) {
    return NextResponse.json({ erro: "Marque pelo menos uma forma de pagamento que o motorista aceita" }, { status: 400 });
  }
  if (!celularValido(telefone)) return NextResponse.json({ erro: "Telefone inválido" }, { status: 400 });
  if (senha.length < 6) return NextResponse.json({ erro: "A senha precisa de 6 caracteres ou mais" }, { status: 400 });

  const service = criarClienteAdmin();
  const { data: empresa } = await service.from("empresas").select("slug").eq("id", admin.empresaId).single();

  // O gatilho cria o perfil como 'cliente'; em seguida promovemos para motorista.
  const { data: criado, error } = await service.auth.admin.createUser({
    phone: normalizarCelular(telefone),
    password: senha,
    phone_confirm: true,
    user_metadata: { empresa: empresa?.slug, nome_completo: perfil.nome_completo },
  });
  if (error || !criado.user) {
    return NextResponse.json({ erro: error?.message ?? "Falha ao criar usuário" }, { status: 422 });
  }

  const id = criado.user.id;
  try {
    const { error: e1 } = await service.from("perfis").update({ ...perfil, papel: "motorista" }).eq("id", id);
    if (e1) throw e1;
    const { error: e2 } = await service.from("motoristas").insert({ ...moto, categoria: categoriaMotorista(f), perfil_id: id, empresa_id: admin.empresaId });
    if (e2) throw e2;
    const docs = await enviarDocumentos(service, f, admin.empresaId, id);
    if (Object.keys(docs).length) {
      const { error: e3 } = await service.from("motoristas").update(docs).eq("perfil_id", id);
      if (e3) throw e3;
    }
  } catch (e) {
    await service.auth.admin.deleteUser(id);
    return NextResponse.json({ erro: (e as Error).message }, { status: 422 });
  }
  return NextResponse.json({ id }, { status: 201 });
}
