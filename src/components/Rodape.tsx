import { VERSAO_APP } from "@/lib/versao";

/** Rodapé com a versão do app, para conferir se a última alteração já está no ar. */
export function Rodape() {
  return (
    <footer className="py-3 text-center text-xs text-gray-500">
      Versão {VERSAO_APP}
    </footer>
  );
}
