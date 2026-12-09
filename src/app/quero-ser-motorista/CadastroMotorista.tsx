"use client";

import { useState } from "react";
import type { DadosFicha } from "@/components/FichaMotorista";
import { Acompanhamento } from "./Acompanhamento";
import { EtapaAnexos } from "./EtapaAnexos";
import { EtapaBasica } from "./EtapaBasica";
import { EtapaContrato } from "./EtapaContrato";
import { EtapaDados } from "./EtapaDados";

export type Etapa = "basico" | "dados" | "anexos" | "contrato" | "acompanhamento";

const TITULOS: Partial<Record<Etapa, string>> = {
  basico: "Dados básicos",
  dados: "Endereço, CNH, moto e pagamento",
  anexos: "Documentos",
  contrato: "Contrato",
};
const ORDEM: Etapa[] = ["basico", "dados", "anexos", "contrato"];

export type FichaCadastro = DadosFicha & {
  perfil_id: string;
  situacao: string;
  motivo_recusa: string | null;
};

/** Mostra "Etapa 2 de 4" e uma barra com o andamento. */
function IndicadorEtapas({ etapa }: { etapa: Etapa }) {
  const n = ORDEM.indexOf(etapa);
  if (n < 0) return null;
  return (
    <div className="space-y-1" aria-label={`Etapa ${n + 1} de ${ORDEM.length}`}>
      <p className="text-sm font-bold text-verde-escuro">
        Etapa {n + 1} de {ORDEM.length}: {TITULOS[etapa]}
      </p>
      <div className="grid grid-cols-4 gap-1">
        {ORDEM.map((e, i) => (
          <span key={e} className={`h-2 rounded-full ${i <= n ? "bg-verde" : "bg-borda"}`} />
        ))}
      </div>
    </div>
  );
}

/**
 * Cadastro do motorista em etapas:
 *   1. dados básicos (e conta com código por SMS ou e-mail, para quem ainda não tem)
 *   2. endereço, CNH, moto e formas de pagamento
 *   3. anexos (um por vez)
 *   4. contrato (não aceitar → volta para a tela inicial)
 * Depois mostra o acompanhamento até a central aprovar.
 * Cada etapa fica salva: quem sair no meio continua de onde parou.
 */
export function CadastroMotorista({
  etapaInicial,
  logado,
  usuarioId,
  ficha,
  basico,
  contrato,
  telefoneSuporte,
}: {
  etapaInicial: Etapa;
  logado: boolean;
  usuarioId: string | null;
  ficha?: FichaCadastro;
  basico: { nome: string; data_nascimento: string; cpf: string; rg: string };
  contrato: { texto: string; versao: number } | null;
  telefoneSuporte: string | null;
}) {
  const [etapa, setEtapa] = useState<Etapa>(etapaInicial);
  const [idUsuario, setIdUsuario] = useState(usuarioId);
  const [situacao, setSituacao] = useState(ficha?.situacao ?? null);

  function ir(proxima: Etapa | "enviado") {
    if (proxima === "enviado") {
      setSituacao("pendente");
      setEtapa("acompanhamento");
    } else {
      setEtapa(proxima);
    }
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="space-y-4">
      <IndicadorEtapas etapa={etapa} />
      {etapa === "basico" && (
        <EtapaBasica
          logado={logado}
          inicial={basico}
          aoConcluir={(proxima, id) => { if (id) setIdUsuario(id); ir(proxima); }}
        />
      )}
      {etapa === "dados" && <EtapaDados ficha={ficha} aoConcluir={ir} />}
      {etapa === "anexos" && <EtapaAnexos ficha={ficha} aoConcluir={ir} />}
      {etapa === "contrato" && <EtapaContrato contrato={contrato} aoConcluir={ir} />}
      {etapa === "acompanhamento" && (
        <Acompanhamento
          usuarioId={idUsuario}
          situacaoInicial={situacao ?? "pendente"}
          motivoInicial={ficha?.motivo_recusa ?? null}
          telefoneSuporte={telefoneSuporte}
          aoCorrigir={() => ir("dados")}
        />
      )}
    </div>
  );
}
