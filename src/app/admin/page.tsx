import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { exigirPapel } from "@/lib/perfil";
import { AdminAbas } from "./AdminAbas";

export default async function PaginaAdmin() {
  const perfil = await exigirPapel("admin");
  const config = await buscarConfigEmpresa({ id: perfil.empresa_id });
  return (
    <>
      <Cabecalho nome={perfil.nome_completo} titulo="Administração" largo />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <AdminAbas empresaId={perfil.empresa_id} configInicial={config} />
      </main>
    </>
  );
}
