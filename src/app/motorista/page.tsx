import { AvisoSuporte } from "@/components/AvisoSuporte";
import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { exigirPapel } from "@/lib/perfil";
import { PainelMotorista } from "./PainelMotorista";

export default async function PaginaMotorista() {
  const perfil = await exigirPapel("motorista");
  const config = await buscarConfigEmpresa({ id: perfil.empresa_id });
  return (
    <>
      <Cabecalho nome={perfil.nome_completo} titulo="Motorista" />
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        <PainelMotorista motoristaId={perfil.id} controleSaldo={config.controle_saldo} />
        <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} />
      </main>
    </>
  );
}
