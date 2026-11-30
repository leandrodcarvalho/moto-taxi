/** Aviso do atendimento por telefone, com o horário do suporte. */
export function AvisoSuporte({
  telefone,
  horario = "das 9h às 17h",
  claro = false,
}: {
  telefone: string | null;
  horario?: string;
  claro?: boolean;
}) {
  const digitos = telefone?.replace(/\D/g, "") ?? "";
  return (
    <aside
      className={`rounded-xl px-4 py-3 text-sm ${claro ? "bg-white/10 text-white" : "border border-borda bg-white text-texto"}`}
      aria-label="Suporte por telefone"
    >
      <p className="font-bold">
        📞 Suporte por telefone {horario}
        {telefone && (
          <>
            {": "}
            <a href={`tel:${digitos}`} className={`underline ${claro ? "text-limao" : "text-verde"}`}>{telefone}</a>
          </>
        )}
      </p>
      <p className={claro ? "opacity-80" : "text-gray-600"}>
        Fora desse horário o atendimento por telefone não está disponível. Ao ligar, informe o número de
        protocolo da corrida.
      </p>
    </aside>
  );
}
