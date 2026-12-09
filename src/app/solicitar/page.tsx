import { AvisoSuporte } from "@/components/AvisoSuporte";
import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import Link from "next/link";
import { exigirPapel } from "@/lib/perfil";
import { criarClienteServidor } from "@/lib/supabase/server";
import { SolicitarCorrida } from "./SolicitarCorrida";

export default async function PaginaSolicitar() {
  const perfil = await exigirPapel("cliente");
  const config = await buscarConfigEmpresa({ id: perfil.empresa_id });
  const supabase = await criarClienteServidor();
  const { data: ficha } = await supabase
    .from("motoristas").select("situacao").eq("perfil_id", perfil.id).maybeSingle();
  const situacao = ficha?.situacao as string | undefined;
  return (
    <>
      <Cabecalho nome={perfil.nome_completo} />
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        <SolicitarCorrida clienteId={perfil.id} />
        {situacao === "pendente" && (
          <p className="rounded-xl border-2 border-amarelo bg-amarelo/10 px-4 py-3 text-sm">
            ⏳ Seu cadastro de motorista está <strong>em análise</strong> pela central. Você será liberado
            como motorista assim que for aprovado.{" "}
            <Link href="/quero-ser-motorista" className="font-bold text-verde underline">Acompanhar</Link>
          </p>
        )}
        {situacao === "recusado" && (
          <p className="rounded-xl border-2 border-amarelo bg-amarelo/10 px-4 py-3 text-sm">
            Seu cadastro de motorista não foi aprovado.{" "}
            <Link href="/quero-ser-motorista" className="font-bold text-verde underline">Ver motivo e corrigir</Link>
          </p>
        )}
        {situacao === "rascunho" && (
          <p className="rounded-xl border-2 border-amarelo bg-amarelo/10 px-4 py-3 text-sm">
            Seu cadastro de motorista ainda não foi terminado.{" "}
            <Link href="/quero-ser-motorista" className="font-bold text-verde underline">Continuar de onde parei</Link>
          </p>
        )}
        {!situacao && (
          <p className="text-center text-sm">
            <Link href="/quero-ser-motorista" className="font-bold text-verde underline">🏍️ Quero ser motorista</Link>
          </p>
        )}
        <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} />
      </main>
    </>
  );
}
