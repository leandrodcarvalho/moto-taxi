import Link from "next/link";
import { VERSAO_APP } from "@/lib/versao";

/**
 * Rodapé com a versão do app, para conferir se a última alteração já está no ar,
 * e os links de privacidade e exclusão de conta (exigidos pelas lojas de apps).
 * Fica fixo no fim da tela; o body reserva o espaço dele (veja --altura-rodape em globals.css).
 */
export function Rodape() {
  return (
    <footer
      className="fixed inset-x-0 bottom-0 z-40 flex items-start justify-center border-t border-borda bg-white/95 pt-2 text-xs text-gray-500 backdrop-blur"
      style={{ height: "var(--altura-rodape)" }}
    >
      <span>
        Versão {VERSAO_APP}
        {" · "}
        <Link href="/privacidade" className="underline hover:text-gray-700">Privacidade</Link>
        {" · "}
        <Link href="/excluir-conta" className="underline hover:text-gray-700">Excluir conta</Link>
      </span>
    </footer>
  );
}
