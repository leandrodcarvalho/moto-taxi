import { NextResponse } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/server";
import { exigirAdminApi } from "@/lib/adminApi";
import { camposMotorista, camposPerfil, categoriaMotorista, enviarDocumentos } from "@/lib/cadastroMotorista";

/** Atualiza dados, situação (ativo) e documentos de um motorista da empresa. O saldo não muda aqui. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await exigirAdminApi();
  if (!admin) return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });
  const { id } = await params;

  const service = criarClienteAdmin();
  const { data: existe } = await service
    .from("motoristas").select("perfil_id").eq("perfil_id", id).eq("empresa_id", admin.empresaId).maybeSingle();
  if (!existe) return NextResponse.json({ erro: "Motorista não encontrado" }, { status: 404 });

  const f = await request.formData();
  const perfil = camposPerfil(f);
  const moto = camposMotorista(f);
  if (!perfil.nome_completo || !moto.marca || !moto.modelo || !moto.cor || !moto.placa) {
    return NextResponse.json({ erro: "Nome e dados da moto são obrigatórios" }, { status: 400 });
  }
  if (!(moto.formas_pagamento as string[]).length) {
    return NextResponse.json({ erro: "Marque pelo menos uma forma de pagamento que o motorista aceita" }, { status: 400 });
  }
  const categoria = f.has("categoria") ? { categoria: categoriaMotorista(f) } : {};

  try {
    const docs = await enviarDocumentos(service, f, admin.empresaId, id);
    const { error: e1 } = await service.from("perfis").update(perfil).eq("id", id);
    if (e1) throw e1;
    const { error: e2 } = await service.from("motoristas").update({ ...moto, ...categoria, ...docs }).eq("perfil_id", id);
    if (e2) throw e2;
  } catch (e) {
    return NextResponse.json({ erro: (e as Error).message }, { status: 422 });
  }
  return NextResponse.json({ ok: true });
}
