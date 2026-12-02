import { NextResponse } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/server";
import { exigirAdminApi } from "@/lib/adminApi";
import { BUCKET_DOCUMENTOS, DOCUMENTOS } from "@/lib/cadastroMotorista";

/** Links temporários (10 min) para a central ver os documentos de um motorista. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await exigirAdminApi();
  if (!admin) return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });
  const { id } = await params;

  const service = criarClienteAdmin();
  const { data: m } = await service
    .from("motoristas")
    .select("foto_path, cnh_path, crlv_path, comprovante_path")
    .eq("perfil_id", id).eq("empresa_id", admin.empresaId).maybeSingle<Record<string, string | null>>();
  if (!m) return NextResponse.json({ erro: "Motorista não encontrado" }, { status: 404 });

  const links: Record<string, string | null> = {};
  for (const [tipo, { coluna }] of Object.entries(DOCUMENTOS)) {
    const caminho = m[coluna];
    if (!caminho) { links[tipo] = null; continue; }
    const { data } = await service.storage.from(BUCKET_DOCUMENTOS).createSignedUrl(caminho, 600);
    links[tipo] = data?.signedUrl ?? null;
  }
  return NextResponse.json(links);
}
