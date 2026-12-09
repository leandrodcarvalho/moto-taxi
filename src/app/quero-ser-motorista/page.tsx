import Link from "next/link";
import { redirect } from "next/navigation";
import type { DadosFicha } from "@/components/FichaMotorista";
import { AvisoSuporte } from "@/components/AvisoSuporte";
import { Cabecalho } from "@/components/Cabecalho";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { EMPRESA_SLUG } from "@/lib/empresa";
import { PAGINA_INICIAL } from "@/lib/perfil";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Papel } from "@/lib/tipos";
import { AutocadastroMotorista } from "./AutocadastroMotorista";
import { AvisoRecargaInicial } from "./AvisoRecargaInicial";

export const metadata = { title: "Quero ser motorista" };

/**
 * Autocadastro do motorista. Sem login: cria a conta e envia a ficha.
 * Já logado como cliente: envia a ficha com a conta atual.
 * Com ficha enviada: mostra se está em análise ou se foi recusada (e permite reenviar).
 */
export default async function PaginaQueroSerMotorista() {
  const supabase = await criarClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();

  let nome: string | undefined;
  let empresaId: string | null = null;
  let situacao: string | null = null;
  let motivo: string | null = null;
  let fichaAnterior: DadosFicha | undefined;

  if (user) {
    const { data: perfil } = await supabase
      .from("perfis").select("papel, nome_completo, empresa_id").eq("id", user.id).single();
    const papel = (perfil?.papel ?? "cliente") as Papel;
    if (papel !== "cliente") redirect(PAGINA_INICIAL[papel]);
    nome = perfil?.nome_completo;
    empresaId = perfil?.empresa_id ?? null;
    const { data: m } = await supabase
      .from("motoristas")
      .select("*, perfis(nome_completo, data_nascimento, endereco, endereco_lat, endereco_lng)")
      .eq("perfil_id", user.id).maybeSingle();
    situacao = m?.situacao ?? null;
    motivo = m?.motivo_recusa ?? null;
    if (situacao === "recusado") fichaAnterior = m as unknown as DadosFicha;
  }

  const config = await buscarConfigEmpresa(empresaId ? { id: empresaId } : { slug: EMPRESA_SLUG });

  return (
    <>
      <Cabecalho titulo="Quero ser motorista" nome={nome} />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        {situacao === "pendente" ? (
          <section className="cartao space-y-3">
            <h1 className="titulo-marca text-3xl text-verde">Cadastro em análise</h1>
            <p>
              Recebemos sua ficha de motorista. A central vai conferir seus dados e documentos.
              Assim que for aprovado, é só entrar no app com o mesmo celular ou e-mail e senha.
            </p>
            <AvisoRecargaInicial telefone={config.telefone_suporte} />
            <p className="text-sm text-gray-600">
              Enquanto isso, você ainda pode usar o app para pedir corridas.
            </p>
            <Link href="/solicitar" className="botao-contorno w-full">Pedir uma corrida</Link>
          </section>
        ) : (
          <>
            {situacao === "recusado" && (
              <section className="cartao space-y-2 border-2 border-amarelo">
                <h1 className="titulo-marca text-2xl text-verde">Cadastro não aprovado</h1>
                <p>A central não aprovou seu cadastro de motorista.</p>
                {motivo && <p><strong>Motivo:</strong> {motivo}</p>}
                <p className="text-sm text-gray-600">Corrija o que foi pedido e envie a ficha de novo abaixo.</p>
              </section>
            )}
            <AutocadastroMotorista
              logado={!!user}
              ficha={fichaAnterior}
              contrato={config.contrato_versao > 0 ? config.contrato_motorista : null}
              telefoneSuporte={config.telefone_suporte}
            />
          </>
        )}
        <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} />
      </main>
    </>
  );
}
