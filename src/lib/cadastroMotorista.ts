import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
export { cpfValido } from "@/lib/cpf";

export const BUCKET_DOCUMENTOS = "documentos";
export const DOCUMENTOS = {
  foto: { coluna: "foto_path", rotulo: "Foto" },
  cnh: { coluna: "cnh_path", rotulo: "CNH" },
  crlv: { coluna: "crlv_path", rotulo: "Documento da moto (CRLV)" },
  comprovante: { coluna: "comprovante_path", rotulo: "Comprovante de residência" },
} as const;
export type TipoDocumento = keyof typeof DOCUMENTOS;

const TIPOS_ACEITOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const TAMANHO_MAXIMO = 8 * 1024 * 1024;

const texto = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

const FORMAS_ACEITAS = ["dinheiro", "pix", "cartao"];

/** Formas de pagamento que o motorista aceita (marcadas na ficha). */
export function formasPagamento(f: FormData): string[] {
  const marcadas = f.getAll("formas_pagamento").map(String);
  return FORMAS_ACEITAS.filter((x) => marcadas.includes(x));
}

/** Categoria do motorista (só a central define): "app" (padrão) ou "ponto". */
export function categoriaMotorista(f: FormData): "app" | "ponto" {
  return f.get("categoria") === "ponto" ? "ponto" : "app";
}

/** Campos da tabela motoristas vindos do formulário (nunca o saldo nem a categoria). */
export function camposMotorista(f: FormData) {
  const ano = texto(f, "moto_ano");
  const c: Record<string, string | number | boolean | string[] | null> = {
    marca: texto(f, "marca"),
    modelo: texto(f, "modelo"),
    cor: texto(f, "cor"),
    placa: texto(f, "placa")?.toUpperCase() ?? null,
    moto_ano: ano ? Number(ano) || null : null,
    moto_renavam: texto(f, "moto_renavam"),
    cpf: texto(f, "cpf"),
    rg: texto(f, "rg"),
    cnh_numero: texto(f, "cnh_numero"),
    cnh_categoria: texto(f, "cnh_categoria")?.toUpperCase() ?? null,
    cnh_validade: texto(f, "cnh_validade"),
    formas_pagamento: formasPagamento(f),
  };
  if (f.has("ativo")) c.ativo = f.getAll("ativo").includes("true");
  return c;
}

/** Campos pessoais que ficam em perfis. */
export function camposPerfil(f: FormData) {
  const numero = (k: string) => {
    const v = Number(texto(f, k));
    return texto(f, k) && Number.isFinite(v) ? v : null;
  };
  // Endereço em campo único (as colunas antigas rua/número/bairro ficam como estavam).
  return {
    nome_completo: texto(f, "nome"),
    data_nascimento: texto(f, "data_nascimento"),
    endereco: texto(f, "endereco"),
    endereco_lat: numero("endereco_lat"),
    endereco_lng: numero("endereco_lng"),
  };
}

const TIPO_POR_EXTENSAO: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", heif: "image/heic", pdf: "application/pdf",
};

/** Alguns celulares mandam o arquivo sem o tipo: nesse caso, usa a extensão do nome. */
function tipoDoArquivo(arquivo: File): string {
  if (arquivo.type) return arquivo.type === "image/heif" ? "image/heic" : arquivo.type;
  const ext = arquivo.name.split(".").pop()?.toLowerCase() ?? "";
  return TIPO_POR_EXTENSAO[ext] ?? "";
}

/** Envia um documento ao bucket privado e devolve o caminho salvo. */
export async function enviarDocumento(
  service: SupabaseClient,
  tipo: TipoDocumento,
  arquivo: File,
  empresaId: string,
  motoristaId: string,
): Promise<string> {
  const { rotulo } = DOCUMENTOS[tipo];
  const contentType = tipoDoArquivo(arquivo);
  if (!TIPOS_ACEITOS.includes(contentType)) throw new Error(`${rotulo}: envie imagem (JPG, PNG, WEBP) ou PDF`);
  if (arquivo.size > TAMANHO_MAXIMO) throw new Error(`${rotulo}: o arquivo passa de 8 MB`);
  const ext = arquivo.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const caminho = `${empresaId}/${motoristaId}/${tipo}-${Date.now()}.${ext}`;
  const { error } = await service.storage
    .from(BUCKET_DOCUMENTOS)
    .upload(caminho, arquivo, { contentType, upsert: false });
  if (error) throw new Error(`${rotulo}: ${error.message}`);
  return caminho;
}

/** Envia os documentos anexados ao bucket privado e devolve as colunas com os caminhos. */
export async function enviarDocumentos(
  service: SupabaseClient,
  f: FormData,
  empresaId: string,
  motoristaId: string,
): Promise<Record<string, string>> {
  const caminhos: Record<string, string> = {};
  for (const [tipo, { coluna }] of Object.entries(DOCUMENTOS)) {
    const arquivo = f.get(tipo);
    if (!(arquivo instanceof File) || arquivo.size === 0) continue;
    caminhos[coluna] = await enviarDocumento(service, tipo as TipoDocumento, arquivo, empresaId, motoristaId);
  }
  return caminhos;
}
