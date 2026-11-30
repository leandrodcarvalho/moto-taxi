import { NextResponse } from "next/server";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";

/** Registra o aceite do contrato com data, hora, IP e aparelho (a gravação é feita pelo servidor). */
export async function POST(request: Request) {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { data: perfil } = await supabase.from("perfis").select("empresa_id, papel").eq("id", user.id).single();
  if (perfil?.papel !== "motorista") return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });

  const { versao } = await request.json();
  const { data: empresa } = await supabase
    .from("empresas").select("contrato_motorista, contrato_versao").eq("id", perfil.empresa_id).single();
  if (!empresa?.contrato_motorista || empresa.contrato_versao !== versao) {
    return NextResponse.json({ erro: "O contrato foi atualizado. Recarregue a página e leia a nova versão." }, { status: 409 });
  }

  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const { error } = await criarClienteAdmin().from("aceites_contrato").upsert(
    {
      empresa_id: perfil.empresa_id,
      motorista_id: user.id,
      versao: empresa.contrato_versao,
      texto: empresa.contrato_motorista,
      ip,
      user_agent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
    },
    { onConflict: "motorista_id,versao", ignoreDuplicates: true },
  );
  if (error) return NextResponse.json({ erro: error.message }, { status: 422 });
  return NextResponse.json({ ok: true });
}
