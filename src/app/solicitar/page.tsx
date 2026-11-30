import { AvisoSuporte } from "@/components/AvisoSuporte";
import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { exigirPapel } from "@/lib/perfil";
import { SolicitarCorrida } from "./SolicitarCorrida";

export default async function PaginaSolicitar() {
  const perfil = await exigirPapel("cliente");
  const config = await buscarConfigEmpresa({ id: perfil.empresa_id });
  return (
    <>
      <Cabecalho nome={perfil.nome_completo} />
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        <SolicitarCorrida clienteId={perfil.id} />
        <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} />
      </main>
    </>
  );
}
