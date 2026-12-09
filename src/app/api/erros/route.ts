import { NextResponse } from "next/server";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/server";
import { EMPRESA_SLUG } from "@/lib/empresa";

const corta = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : null);

/**
 * Recebe erros e lentidões que aconteceram no celular das pessoas e guarda em registros_erro,
 * para a central ver na tela "Erros do app". Funciona com ou sem login.
 */
export async function POST(request: Request) {
  try {
    const texto = await request.text();
    if (texto.length > 20_000) return new NextResponse(null, { status: 413 });
    const dados = JSON.parse(texto) as Record<string, unknown>;
    const tela = corta(dados.tela, 80);
    const mensagem = corta(dados.mensagem, 1000);
    if (!tela || !mensagem) return new NextResponse(null, { status: 400 });

    const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const service = criarClienteAdmin();

    // Limite contra abuso: no máximo 40 registros por aparelho a cada 10 minutos.
    if (ip) {
      const desde = new Date(Date.now() - 10 * 60_000).toISOString();
      const { count } = await service.from("registros_erro")
        .select("id", { count: "exact", head: true }).eq("ip", ip).gte("criado_em", desde);
      if ((count ?? 0) >= 40) return new NextResponse(null, { status: 429 });
    }

    const supabase = await criarClienteServidor();
    const { data: { user } } = await supabase.auth.getUser();
    let empresaId: string | null = null;
    if (user) {
      const { data: p } = await service.from("perfis").select("empresa_id").eq("id", user.id).maybeSingle();
      empresaId = p?.empresa_id ?? null;
    }
    if (!empresaId) {
      const { data: e } = await service.from("empresas").select("id").eq("slug", EMPRESA_SLUG).maybeSingle();
      empresaId = e?.id ?? null;
    }

    const detalhes = typeof dados.detalhes === "object" && dados.detalhes ? dados.detalhes : null;
    await service.from("registros_erro").insert({
      empresa_id: empresaId,
      perfil_id: user?.id ?? null,
      tela,
      etapa: corta(dados.etapa, 80),
      mensagem,
      detalhes,
      aparelho: request.headers.get("user-agent")?.slice(0, 400) ?? null,
      versao_app: corta(dados.versao, 20),
      ip,
    });

    // De vez em quando, apaga registros com mais de 60 dias.
    if (Math.random() < 0.02) {
      await service.from("registros_erro").delete().lt("criado_em", new Date(Date.now() - 60 * 86_400_000).toISOString());
    }
  } catch (e) {
    console.error("Falha ao registrar erro do app:", (e as Error).message);
  }
  return new NextResponse(null, { status: 204 });
}
