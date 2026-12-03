import { AvisoSuporte } from "@/components/AvisoSuporte";
import { Cabecalho } from "@/components/Cabecalho";
import { NotificacoesApp } from "@/components/NotificacoesApp";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { exigirPapel } from "@/lib/perfil";
import { criarClienteServidor } from "@/lib/supabase/server";
import { AceiteContrato } from "./AceiteContrato";
import { PainelMotorista } from "./PainelMotorista";

export default async function PaginaMotorista() {
  const perfil = await exigirPapel("motorista");
  const config = await buscarConfigEmpresa({ id: perfil.empresa_id });

  // Com contrato cadastrado, o motorista só usa o app depois de aceitar a versão atual.
  let precisaAceitar = false;
  if (config.contrato_versao > 0 && config.contrato_motorista) {
    const supabase = await criarClienteServidor();
    const { count } = await supabase
      .from("aceites_contrato")
      .select("id", { count: "exact", head: true })
      .eq("motorista_id", perfil.id)
      .eq("versao", config.contrato_versao);
    precisaAceitar = !count;
  }

  return (
    <>
      <Cabecalho nome={perfil.nome_completo} titulo="Motorista" />
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        {precisaAceitar ? (
          <AceiteContrato texto={config.contrato_motorista!} versao={config.contrato_versao} />
        ) : (
          <PainelMotorista
            motoristaId={perfil.id}
            controleSaldo={config.controle_saldo}
            distribuicaoAutomatica={config.distribuicao_automatica}
          />
        )}
        <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} />
        <NotificacoesApp />
      </main>
    </>
  );
}
