import { mascararTelefone } from "@/lib/mascaras";

/** Aviso do atendimento por telefone: o horário numa linha e o número na outra. */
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
      className={`rounded-xl px-4 py-3 text-center text-sm ${claro ? "bg-white/10 text-white" : "border border-borda bg-white text-texto"}`}
      aria-label="Suporte por telefone"
    >
      <p className="text-[13px] font-bold whitespace-nowrap min-[360px]:text-sm">📞 Suporte por telefone {horario}</p>
      {telefone && (
        <p className="mt-0.5">
          <a href={`tel:${digitos}`} className={`text-base font-bold underline ${claro ? "text-limao" : "text-verde"}`}>
            {mascararTelefone(telefone)}
          </a>
        </p>
      )}
    </aside>
  );
}
