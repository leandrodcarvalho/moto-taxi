import { redirect } from "next/navigation";
import { AvisoSuporte } from "@/components/AvisoSuporte";
import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { EMPRESA_SLUG } from "@/lib/empresa";
import { PAGINA_INICIAL } from "@/lib/perfil";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Papel } from "@/lib/tipos";
import { CadastroMotorista, type Etapa, type FichaCadastro } from "./CadastroMotorista";

export const metadata = { title: "Quero ser motorista" };

/**
 * Cadastro do motorista em etapas. Descobre em que ponto a pessoa parou:
 * sem login ou sem ficha → etapa 1; rascunho → a etapa salva; enviado → acompanhamento.
 * Quando a central aprova, a conta vira de motorista e esta tela leva para /motorista.
 */
export default async function PaginaQueroSerMotorista() {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();

  let nome: string | undefined;
  let empresaId: string | null = null;
  let ficha: FichaCadastro | undefined;
  let etapa: Etapa = "basico";
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const basico = { nome: "", data_nascimento: "", cpf: String(meta.cpf ?? ""), rg: String(meta.rg ?? "") };

  if (user) {
    const { data: perfil } = await supabase
      .from("perfis").select("papel, nome_completo, data_nascimento, empresa_id").eq("id", user.id).single();
    const papel = (perfil?.papel ?? "cliente") as Papel;
    if (papel !== "cliente") redirect(PAGINA_INICIAL[papel]);
    nome = perfil?.nome_completo;
    empresaId = perfil?.empresa_id ?? null;
    basico.nome = perfil?.nome_completo ?? "";
    basico.data_nascimento = perfil?.data_nascimento ?? "";

    const { data: m } = await supabase
      .from("motoristas")
      .select("*, perfis(nome_completo, data_nascimento, endereco, endereco_lat, endereco_lng)")
      .eq("perfil_id", user.id).maybeSingle();
    if (m) {
      ficha = m as unknown as FichaCadastro;
      basico.cpf = m.cpf ?? basico.cpf;
      basico.rg = m.rg ?? basico.rg;
      if (m.situacao === "rascunho") {
        etapa = (["dados", "anexos", "contrato"].includes(m.etapa_cadastro) ? m.etapa_cadastro : "dados") as Etapa;
      } else if (m.situacao === "aprovado") {
        redirect("/motorista");
      } else {
        etapa = "acompanhamento";
      }
    }
  }

  const config = await buscarConfigEmpresa(empresaId ? { id: empresaId } : { slug: EMPRESA_SLUG });
  const contrato = config.contrato_versao > 0 && config.contrato_motorista
    ? { texto: config.contrato_motorista, versao: config.contrato_versao }
    : null;

  return (
    <>
      <Cabecalho titulo="Quero ser motorista" nome={nome} />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <CadastroMotorista
          etapaInicial={etapa}
          logado={!!user}
          usuarioId={user?.id ?? null}
          ficha={ficha}
          basico={basico}
          contrato={contrato}
          telefoneSuporte={config.telefone_suporte}
        />
        <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} />
      </main>
    </>
  );
}
