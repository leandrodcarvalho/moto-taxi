import Link from "next/link";
import { Marca } from "@/components/Marca";
import { IlustracaoMoto } from "@/components/IlustracaoMoto";
import { AvisoSuporte } from "@/components/AvisoSuporte";
import { InstalarApp } from "@/components/InstalarApp";
import { buscarConfigEmpresa } from "@/lib/configEmpresa";
import { EMPRESA_SLUG } from "@/lib/empresa";

export default async function Inicio() {
  const config = await buscarConfigEmpresa({ slug: EMPRESA_SLUG });
  return (
    <main className="min-h-[calc(100dvh-var(--altura-rodape))] bg-preto bg-gradient-to-br from-preto via-verde-escuro to-verde text-white">
      <div className="mx-auto flex min-h-[calc(100dvh-var(--altura-rodape))] max-w-md flex-col justify-between px-6 py-10">
        <div>
          <Marca tamanho="lg" />
          <p className="titulo-marca mt-4 text-xl text-white">
            Tradição e confiança em todos os destinos!
          </p>
        </div>

        <IlustracaoMoto className="mx-auto my-8 w-64" />

        <div className="space-y-3">
          <Link href="/cadastro" className="botao-destaque w-full text-lg">
            Criar minha conta
          </Link>
          <Link href="/entrar" className="botao-contorno-claro w-full">
            Já tenho conta
          </Link>
          <Link href="/quero-ser-motorista" className="block py-1 text-center font-bold text-limao underline underline-offset-4">
            🏍️ Sou motorista / Quero ser motorista
          </Link>
          <InstalarApp />
          <p className="pt-4 text-center text-sm opacity-80">
            Avaré/SP · Segunda a domingo, das 06h às 23h
          </p>
          <AvisoSuporte telefone={config.telefone_suporte} horario={config.horario_suporte} claro />
        </div>
      </div>
    </main>
  );
}
