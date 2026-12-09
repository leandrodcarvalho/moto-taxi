"use client";

import { useState } from "react";
import { CampoEndereco } from "@/components/CampoEndereco";
import { aoDigitarComMascara, mascararCPF } from "@/lib/mascaras";
import { FORMAS_PAGAMENTO, type Ponto } from "@/lib/tipos";

/** Dados da ficha já salva (para editar). */
export type DadosFicha = {
  marca: string; modelo: string; cor: string; placa: string;
  moto_ano: number | null; moto_renavam: string | null;
  cpf: string | null; rg: string | null;
  cnh_numero: string | null; cnh_categoria: string | null; cnh_validade: string | null;
  foto_path: string | null; cnh_path: string | null; crlv_path: string | null; comprovante_path: string | null;
  formas_pagamento?: string[] | null;
  perfis: {
    nome_completo: string; data_nascimento: string | null;
    endereco: string | null; endereco_lat: number | null; endereco_lng: number | null;
  } | null;
};

export const DOCS = [
  ["foto", "foto_path", "Foto"],
  ["cnh", "cnh_path", "CNH"],
  ["crlv", "crlv_path", "Documento da moto (CRLV)"],
  ["comprovante", "comprovante_path", "Comprovante de residência"],
] as const;

function Campo({ nome, rotulo, valor, tipo = "text", obrigatorio, ...resto }: {
  nome: string; rotulo: string; valor?: string | number | null; tipo?: string; obrigatorio?: boolean;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="rotulo" htmlFor={`f-${nome}`}>{rotulo}{obrigatorio && " *"}</label>
      <input id={`f-${nome}`} name={nome} type={tipo} className="campo" required={obrigatorio}
        defaultValue={valor ?? ""} {...resto} />
    </div>
  );
}

export type SecaoFicha = "pessoais" | "endereco" | "cnh" | "moto" | "pagamento" | "documentos";
const TODAS: SecaoFicha[] = ["pessoais", "endereco", "cnh", "moto", "pagamento", "documentos"];

/**
 * Campos da ficha do motorista (dados pessoais, endereço, CNH, moto e documentos).
 * É a mesma ficha no cadastro feito pela central e no autocadastro do motorista.
 * `completa` torna todos os campos e documentos obrigatórios (autocadastro).
 * `conta` aparece logo depois do nome (celular, senha etc.).
 * `secoes` escolhe quais partes mostrar (o autocadastro mostra a ficha em etapas).
 */
export function CamposFichaMotorista({
  ficha,
  links,
  completa = false,
  conta,
  secoes = TODAS,
}: {
  ficha?: DadosFicha;
  links?: Record<string, string | null> | null;
  completa?: boolean;
  conta?: React.ReactNode;
  secoes?: SecaoFicha[];
}) {
  const p = ficha?.perfis;
  const [endereco, setEndereco] = useState(p?.endereco ?? "");
  const [enderecoPonto, setEnderecoPonto] = useState<Ponto | null>(
    p?.endereco_lat != null && p?.endereco_lng != null ? { lat: p.endereco_lat, lng: p.endereco_lng } : null,
  );
  const ob = completa;

  const tem = (x: SecaoFicha) => secoes.includes(x);
  const secao = "titulo-marca mt-2 text-xl text-verde-escuro sm:col-span-2 lg:col-span-3";
  return (
    <>
      {tem("pessoais") && <>
      <p className={secao}>Dados pessoais</p>
      <Campo nome="nome" rotulo="Nome completo" valor={p?.nome_completo} obrigatorio autoComplete="name" />
      {conta}
      <Campo nome="data_nascimento" rotulo="Data de nascimento" tipo="date" valor={p?.data_nascimento} obrigatorio={ob} />
      <Campo nome="cpf" rotulo="CPF" valor={ficha?.cpf ? mascararCPF(ficha.cpf) : ""} inputMode="numeric"
        placeholder="000.000.000-00" maxLength={14} minLength={ob ? 14 : undefined} obrigatorio={ob}
        onChange={aoDigitarComMascara(mascararCPF)} />
      <Campo nome="rg" rotulo="RG" valor={ficha?.rg} obrigatorio={ob} />
      </>}

      {tem("endereco") && <>
      <p className={secao}>Endereço</p>
      <div className="sm:col-span-2 lg:col-span-3">
        <CampoEndereco
          id="f-endereco"
          rotulo={ob ? "Endereço *" : "Endereço"}
          valor={endereco}
          perto={null}
          obrigatorio={ob}
          exigirEscolha
          aoDigitar={(t) => { setEndereco(t); setEnderecoPonto(null); }}
          aoEscolher={(t, ponto) => { setEndereco(t); setEnderecoPonto(ponto); }}
        />
        <input type="hidden" name="endereco" value={endereco} />
        <input type="hidden" name="endereco_lat" value={enderecoPonto?.lat ?? ""} />
        <input type="hidden" name="endereco_lng" value={enderecoPonto?.lng ?? ""} />
      </div>
      </>}

      {tem("cnh") && <>
      <p className={secao}>CNH</p>
      <Campo nome="cnh_numero" rotulo="Número da CNH" valor={ficha?.cnh_numero} inputMode="numeric" obrigatorio={ob} />
      <Campo nome="cnh_categoria" rotulo="Categoria" valor={ficha?.cnh_categoria} placeholder="A" obrigatorio={ob} />
      <Campo nome="cnh_validade" rotulo="Validade" tipo="date" valor={ficha?.cnh_validade} obrigatorio={ob} />
      </>}

      {tem("moto") && <>
      <p className={secao}>Moto</p>
      <Campo nome="marca" rotulo="Marca" valor={ficha?.marca} obrigatorio />
      <Campo nome="modelo" rotulo="Modelo" valor={ficha?.modelo} obrigatorio />
      <Campo nome="moto_ano" rotulo="Ano" tipo="number" valor={ficha?.moto_ano} min={1980} max={2100} obrigatorio={ob} />
      <Campo nome="cor" rotulo="Cor" valor={ficha?.cor} obrigatorio />
      <Campo nome="placa" rotulo="Placa" valor={ficha?.placa} obrigatorio />
      <Campo nome="moto_renavam" rotulo="RENAVAM" valor={ficha?.moto_renavam} inputMode="numeric" obrigatorio={ob} />
      </>}

      {tem("pagamento") && <>
      <p className={secao}>Formas de pagamento aceitas</p>
      <fieldset className="sm:col-span-2 lg:col-span-3">
        <legend className="mb-1 text-sm text-gray-600">
          Marque as formas de pagamento que {ob ? "você aceita" : "o motorista aceita"}. Só chegam chamadas com uma dessas formas.
        </legend>
        <div className="flex flex-wrap gap-2">
          {FORMAS_PAGAMENTO.map((fp) => (
            <label key={fp.valor} className="flex items-center gap-2 rounded-lg border border-borda bg-white px-3 py-2 text-sm font-semibold">
              <input type="checkbox" name="formas_pagamento" value={fp.valor}
                defaultChecked={ficha?.formas_pagamento ? ficha.formas_pagamento.includes(fp.valor) : true} />
              {fp.rotulo}
            </label>
          ))}
        </div>
      </fieldset>
      </>}

      {tem("documentos") && <>
      <p className={secao}>Documentos (imagem ou PDF, até 8 MB)</p>
      {DOCS.map(([nome, coluna, rotulo]) => {
        const jaEnviado = !!ficha?.[coluna];
        return (
          <div key={nome}>
            <label className="rotulo" htmlFor={`f-${nome}`}>{rotulo}{ob && !jaEnviado && " *"}</label>
            <input id={`f-${nome}`} name={nome} type="file" accept="image/*,application/pdf"
              required={ob && !jaEnviado}
              capture={nome === "foto" ? "user" : undefined} className="block w-full text-sm" />
            {jaEnviado && (
              <p className="mt-1 text-xs">
                {links?.[nome]
                  ? <a href={links[nome]!} target="_blank" rel="noreferrer" className="font-bold text-verde underline">Ver arquivo enviado</a>
                  : "Arquivo enviado"}
                {" · enviar outro substitui"}
              </p>
            )}
          </div>
        );
      })}
      </>}
    </>
  );
}
