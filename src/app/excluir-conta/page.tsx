import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho } from "@/components/Cabecalho";
import { EMPRESA_NOME } from "@/lib/empresa";
import { PAGINA_INICIAL } from "@/lib/perfil";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Papel } from "@/lib/tipos";
import { ExcluirConta } from "./ExcluirConta";

export const metadata: Metadata = { title: `Excluir minha conta · ${EMPRESA_NOME}` };

/**
 * Página de exclusão de conta. Fica aberta ao público porque o Google Play pede um
 * endereço na internet que explique como excluir a conta.
 */
export default async function PaginaExcluirConta() {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: perfil } = user
    ? await supabase.from("perfis").select("nome_completo, papel").eq("id", user.id).maybeSingle<{ nome_completo: string; papel: Papel }>()
    : { data: null };

  return (
    <>
      <Cabecalho nome={perfil?.nome_completo} titulo="Minha conta" />
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Excluir minha conta</h1>
        <p>
          Você pode excluir sua conta do {EMPRESA_NOME} quando quiser. Apagamos seu nome, celular, e-mail,
          endereço, documentos e localização. O histórico de corridas e pagamentos fica guardado sem identificar
          você, como exige a lei. Veja a{" "}
          <Link href="/privacidade" className="font-bold text-verde underline">política de privacidade</Link>.
        </p>

        {!perfil && (
          <div className="cartao space-y-3">
            <p>Para excluir, entre na sua conta e depois toque em <strong>Excluir conta</strong>, no rodapé
              de qualquer tela.</p>
            <Link href="/entrar" className="botao w-full">Entrar na minha conta</Link>
          </div>
        )}

        {perfil?.papel === "admin" && (
          <p className="cartao">Conta de administrador não pode ser excluída por aqui.</p>
        )}

        {perfil && perfil.papel !== "admin" && (
          <>
            <ExcluirConta motorista={perfil.papel === "motorista"} />
            <p className="text-center text-sm">
              <Link href={PAGINA_INICIAL[perfil.papel]} className="text-verde underline">Voltar</Link>
            </p>
          </>
        )}
      </main>
    </>
  );
}
