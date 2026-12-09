import { NextResponse } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/server";
import { exigirAdminApi } from "@/lib/adminApi";

/**
 * A central aprova ou recusa o cadastro que o próprio motorista fez pelo app.
 * Aprovar: o motorista fica ativo e a conta passa a ser de motorista.
 * Recusar: a ficha fica guardada como recusada e a conta continua de cliente.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await exigirAdminApi();
  if (!admin) return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });
  const { id } = await params;

  const { acao, motivo } = (await request.json().catch(() => ({}))) as { acao?: string; motivo?: string | null };
  if (acao !== "aprovar" && acao !== "recusar") return NextResponse.json({ erro: "Ação inválida" }, { status: 400 });

  const service = criarClienteAdmin();
  const { data: m } = await service
    .from("motoristas").select("perfil_id, situacao").eq("perfil_id", id).eq("empresa_id", admin.empresaId).maybeSingle();
  if (!m) return NextResponse.json({ erro: "Motorista não encontrado" }, { status: 404 });

  const { data: perfil } = await service.from("perfis").select("papel").eq("id", id).single();
  if (perfil?.papel === "admin") return NextResponse.json({ erro: "Esta conta é de administrador" }, { status: 409 });

  if (m.situacao === "rascunho") {
    return NextResponse.json({ erro: "Este cadastro ainda não foi terminado pelo motorista" }, { status: 409 });
  }

  const agora = new Date().toISOString();
  if (acao === "aprovar") {
    const { error: e1 } = await service.from("motoristas")
      .update({ situacao: "aprovado", ativo: true, motivo_recusa: null, analisado_em: agora })
      .eq("perfil_id", id);
    if (e1) return NextResponse.json({ erro: e1.message }, { status: 422 });
    const { error: e2 } = await service.from("perfis").update({ papel: "motorista" }).eq("id", id);
    if (e2) return NextResponse.json({ erro: e2.message }, { status: 422 });
  } else {
    if (m.situacao === "aprovado") {
      return NextResponse.json({ erro: "Motorista já aprovado: para afastar, desmarque \"Motorista ativo\" na ficha" }, { status: 409 });
    }
    const { error } = await service.from("motoristas")
      .update({ situacao: "recusado", motivo_recusa: motivo?.slice(0, 500) || null, analisado_em: agora })
      .eq("perfil_id", id);
    if (error) return NextResponse.json({ erro: error.message }, { status: 422 });
  }
  return NextResponse.json({ ok: true });
}
