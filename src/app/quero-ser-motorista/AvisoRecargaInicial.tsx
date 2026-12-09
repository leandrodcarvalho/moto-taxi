import { mascararTelefone } from "@/lib/mascaras";

/** Aviso mostrado depois do autocadastro: aprovação pendente e recarga inicial mínima. */
export function AvisoRecargaInicial({ telefone }: { telefone: string | null }) {
  const digitos = telefone?.replace(/\D/g, "") ?? "";
  return (
    <div className="space-y-2 rounded-xl border-2 border-amarelo bg-amarelo/10 p-4" role="status">
      <p className="font-bold">Seu cadastro está pendente de aprovação.</p>
      <p className="text-sm">
        Para ser aprovado, entre em contato com a Millenio para fazer o pagamento da recarga inicial
        mínima de <strong>R$ 15,00</strong>.
      </p>
      {telefone && (
        <p className="text-sm">
          Telefone do suporte:{" "}
          <a href={`tel:${digitos}`} className="text-base font-bold text-verde underline">{mascararTelefone(telefone)}</a>
        </p>
      )}
    </div>
  );
}
