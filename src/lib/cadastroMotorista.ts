import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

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

/** Campos da tabela motoristas vindos do formulário (nunca o saldo). */
export function camposMotorista(f: FormData) {
  const ano = texto(f, "moto_ano");
  const c: Record<string, string | number | boolean | null> = {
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
  };
  if (f.has("ativo")) c.ativo = f.getAll("ativo").includes("true");
  return c;
}

/** Campos pessoais que ficam em perfis. */
export function camposPerfil(f: FormData) {
  const uf = texto(f, "uf");
  return {
    nome_completo: texto(f, "nome"),
    data_nascimento: texto(f, "data_nascimento"),
    rua: texto(f, "rua"),
    numero: texto(f, "numero"),
    bairro: texto(f, "bairro"),
    cidade: texto(f, "cidade"),
    uf: uf ? uf.toUpperCase().slice(0, 2) : null,
  };
}

/** Envia os documentos anexados ao bucket privado e devolve as colunas com os caminhos. */
export async function enviarDocumentos(
  service: SupabaseClient,
  f: FormData,
  empresaId: string,
  motoristaId: string,
): Promise<Record<string, string>> {
  const caminhos: Record<string, string> = {};
  for (const [tipo, { coluna, rotulo }] of Object.entries(DOCUMENTOS)) {
    const arquivo = f.get(tipo);
    if (!(arquivo instanceof File) || arquivo.size === 0) continue;
    if (!TIPOS_ACEITOS.includes(arquivo.type)) throw new Error(`${rotulo}: envie imagem (JPG, PNG, WEBP) ou PDF`);
    if (arquivo.size > TAMANHO_MAXIMO) throw new Error(`${rotulo}: o arquivo passa de 8 MB`);
    const ext = arquivo.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const caminho = `${empresaId}/${motoristaId}/${tipo}-${Date.now()}.${ext}`;
    const { error } = await service.storage
      .from(BUCKET_DOCUMENTOS)
      .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
    if (error) throw new Error(`${rotulo}: ${error.message}`);
    caminhos[coluna] = caminho;
  }
  return caminhos;
}
