import { comTempoLimite } from "@/lib/rede";

const LADO_MAXIMO = 1800;
const NAO_PRECISA_ABAIXO_DE = 700 * 1024;

/**
 * Diminui a foto antes de enviar (fotos do celular costumam ter 3 a 8 MB, o que demora
 * muito para subir na internet móvel). PDF e imagens pequenas vão como estão.
 * Se o aparelho não conseguir converter, manda o arquivo original.
 */
export async function prepararArquivo(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith("image/") || arquivo.size <= NAO_PRECISA_ABAIXO_DE) return arquivo;
  try {
    return await comTempoLimite(reduzir(arquivo), 20_000);
  } catch {
    return arquivo;
  }
}

async function reduzir(arquivo: File): Promise<File> {
  const imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
  const largura = Math.round(imagem.width * escala);
  const altura = Math.round(imagem.height * escala);
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext("2d");
  if (!ctx) return arquivo;
  ctx.drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/jpeg", 0.82));
  if (!blob || blob.size >= arquivo.size) return arquivo;
  const nome = arquivo.name.replace(/\.[^.]*$/, "") || "foto";
  return new File([blob], `${nome}.jpg`, { type: "image/jpeg" });
}
