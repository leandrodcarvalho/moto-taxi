import { formatarReais } from "@/lib/preco";
import { ROTULO_PAGAMENTO, valorDoMotorista, type Corrida } from "@/lib/tipos";

/**
 * Origem, destino, valor e pagamento da corrida.
 * `paraMotorista`: mostra o valor que o motorista recebe (total menos a parte da Millenio).
 */
export function Trajeto({ corrida, paraMotorista = false }: { corrida: Corrida; paraMotorista?: boolean }) {
  const km = `${Number(corrida.distancia_km).toFixed(1)} km`;
  return (
    <dl className="space-y-1 text-sm">
      <div><dt className="inline font-bold">Origem: </dt><dd className="inline">{corrida.origem_endereco}</dd></div>
      {corrida.referencia && (
        <div><dt className="inline font-bold">Referência: </dt><dd className="inline">{corrida.referencia}</dd></div>
      )}
      <div><dt className="inline font-bold">Destino: </dt><dd className="inline">{corrida.destino_endereco}</dd></div>
      {paraMotorista ? (
        <div>
          <dt className="inline font-bold">Você recebe: </dt>
          <dd className="inline">{formatarReais(valorDoMotorista(corrida))} ({km})</dd>
        </div>
      ) : (
        <div>
          <dt className="inline font-bold">Valor previsto: </dt>
          <dd className="inline">{formatarReais(Number(corrida.valor_estimado))} ({km})</dd>
        </div>
      )}
      {corrida.forma_pagamento && (
        <div>
          <dt className="inline font-bold">Pagamento: </dt>
          <dd className="inline">{ROTULO_PAGAMENTO[corrida.forma_pagamento]}</dd>
        </div>
      )}
    </dl>
  );
}
