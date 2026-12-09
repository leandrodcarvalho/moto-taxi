"use client";

import { useState } from "react";
import { DOCS } from "@/components/FichaMotorista";
import { useEnvio } from "@/hooks/useEnvio";
import { prepararArquivo } from "@/lib/comprimirImagem";
import { textoDoErro } from "@/lib/rede";
import { registrarErro, registrarFalha } from "@/lib/registrarErro";
import type { Etapa, FichaCadastro } from "./CadastroMotorista";
import { enviarAnexo, salvarEtapa } from "./api";

type Estado = { situacao: "vazio" | "enviando" | "enviado" | "erro"; texto?: string; nome?: string };

const DICAS: Record<string, string> = {
  foto: "Uma foto do seu rosto, de frente e com boa luz.",
  cnh: "Foto da CNH aberta, com os dados legíveis.",
  crlv: "Documento da moto (CRLV) em foto ou PDF.",
  comprovante: "Conta de água, luz ou telefone recente.",
};

const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Etapa 3: anexos. Cada arquivo sobe assim que é escolhido, um por vez, já diminuído
 * (fotos do celular são grandes e demoravam ou falhavam na internet móvel).
 */
export function EtapaAnexos({
  ficha,
  aoConcluir,
}: {
  ficha?: FichaCadastro;
  aoConcluir: (proxima: Etapa | "enviado") => void;
}) {
  const { enviando, erro, setErro, executar } = useEnvio("cadastro-motorista");
  const [estados, setEstados] = useState<Record<string, Estado>>(() =>
    Object.fromEntries(DOCS.map(([nome, coluna]) => [nome, { situacao: ficha?.[coluna] ? "enviado" : "vazio" }])),
  );
  const mudar = (nome: string, e: Estado) => setEstados((s) => ({ ...s, [nome]: e }));

  async function escolher(nome: string, rotulo: string, entrada: HTMLInputElement) {
    const original = entrada.files?.[0];
    entrada.value = "";
    if (!original) return;
    setErro(null);
    mudar(nome, { situacao: "enviando", texto: "Preparando o arquivo..." });
    const inicio = Date.now();
    try {
      const arquivo = await prepararArquivo(original);
      if (arquivo.size > 8 * 1024 * 1024) {
        mudar(nome, { situacao: "erro", texto: "Arquivo maior que 8 MB. Tire outra foto ou envie um PDF menor." });
        return;
      }
      mudar(nome, { situacao: "enviando", texto: `Enviando (${tamanho(arquivo.size)})...` });
      await enviarAnexo(nome, arquivo);
      mudar(nome, { situacao: "enviado", nome: original.name });
      const duracao = Date.now() - inicio;
      if (duracao > 30_000) {
        registrarErro({
          tela: "cadastro-motorista", etapa: `etapa3-anexo-${nome}`,
          mensagem: `lento: anexo enviado, mas levou ${Math.round(duracao / 1000)} s`,
          detalhes: { duracao_ms: duracao, tamanho_original: original.size, tamanho_enviado: arquivo.size, tipo: original.type },
        });
      }
    } catch (e) {
      registrarFalha("cadastro-motorista", `etapa3-anexo-${nome}`, e, inicio, { tamanho_original: original.size, tipo: original.type });
      mudar(nome, { situacao: "erro", texto: `${rotulo}: ${textoDoErro(e)}` });
    }
  }

  const todosEnviados = DOCS.every(([nome]) => estados[nome].situacao === "enviado");
  const algumEnviando = DOCS.some(([nome]) => estados[nome].situacao === "enviando");

  function continuar() {
    executar("etapa3-concluir", async () => {
      const r = await salvarEtapa({ etapa: "concluir-anexos" });
      aoConcluir(r.proxima);
    });
  }

  return (
    <section className="cartao space-y-4">
      <div>
        <h1 className="titulo-marca text-3xl text-verde">Documentos</h1>
        <p className="mt-1 text-sm text-gray-600">
          Envie uma foto ou PDF de cada documento. Cada um é enviado assim que você escolhe o arquivo.
        </p>
      </div>

      <ul className="space-y-3">
        {DOCS.map(([nome, , rotulo]) => {
          const e = estados[nome];
          return (
            <li key={nome} className={`rounded-xl border-2 p-3 ${e.situacao === "enviado" ? "border-verde bg-verde/5" : e.situacao === "erro" ? "border-red-300" : "border-borda"}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{rotulo} *</p>
                  <p className="text-xs text-gray-600">{DICAS[nome]}</p>
                </div>
                {e.situacao === "enviado" && <span className="text-sm font-bold text-verde">✓ Enviado</span>}
              </div>
              {e.situacao === "enviando" && <p className="mt-2 text-sm font-semibold text-verde-escuro" role="status">⏳ {e.texto}</p>}
              {e.situacao === "erro" && <p className="mt-2 text-sm font-semibold text-red-700" role="alert">{e.texto}</p>}
              {e.situacao !== "enviando" && (
                <label className={`mt-2 inline-block cursor-pointer text-sm ${e.situacao === "enviado" ? "font-bold text-verde underline" : "botao-contorno px-3 py-1.5"}`}>
                  {e.situacao === "enviado" ? "Trocar arquivo" : e.situacao === "erro" ? "Tentar de novo" : "Escolher arquivo"}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    capture={nome === "foto" ? "user" : undefined}
                    className="sr-only"
                    onChange={(ev) => escolher(nome, rotulo, ev.currentTarget)}
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>

      {erro && <p className="text-sm font-semibold text-red-700" role="alert">{erro}</p>}
      <button className="botao-destaque w-full" disabled={!todosEnviados || algumEnviando || enviando} onClick={continuar}>
        {enviando ? "Salvando..." : todosEnviados ? "Continuar" : "Envie os 4 documentos para continuar"}
      </button>
    </section>
  );
}
