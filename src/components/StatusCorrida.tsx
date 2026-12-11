import { ROTULO_STATUS, type StatusCorrida } from "@/lib/tipos";

const COR: Record<StatusCorrida, string> = {
  solicitada: "bg-amarelo text-preto",
  atribuida: "bg-limao text-preto",
  em_andamento: "bg-verde text-white",
  concluida: "bg-gray-200 text-gray-800",
  cancelada: "bg-red-100 text-red-800",
};

/** Na tela do motorista, a corrida aceita mostra "Cliente aguardando" em vez de "Motorista a caminho". */
const ROTULO_MOTORISTA: Partial<Record<StatusCorrida, string>> = { atribuida: "Cliente aguardando" };

export function StatusCorridaSelo({ status, paraMotorista = false }: { status: StatusCorrida; paraMotorista?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold uppercase leading-none ${COR[status]}`}>
      {(paraMotorista && ROTULO_MOTORISTA[status]) || ROTULO_STATUS[status]}
    </span>
  );
}
