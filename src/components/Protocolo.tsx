/** Número de protocolo da corrida, para informar ao suporte. */
export function Protocolo({ numero }: { numero: string }) {
  return (
    <p className="text-sm">
      <span className="text-gray-600">Protocolo </span>
      <span className="rounded bg-fundo px-1.5 py-0.5 font-mono font-bold tracking-wide">{numero}</span>
    </p>
  );
}
