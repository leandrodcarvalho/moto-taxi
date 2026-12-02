import { VERSAO_APP } from "@/lib/versao";

/**
 * Rodapé com a versão do app, para conferir se a última alteração já está no ar.
 * Fica fixo no fim da tela; o body reserva o espaço dele (veja --altura-rodape em globals.css).
 */
export function Rodape() {
  return (
    <footer
      className="fixed inset-x-0 bottom-0 z-40 flex items-start justify-center border-t border-borda bg-white/95 pt-2 text-xs text-gray-500 backdrop-blur"
      style={{ height: "var(--altura-rodape)" }}
    >
      Versão {VERSAO_APP}
    </footer>
  );
}
