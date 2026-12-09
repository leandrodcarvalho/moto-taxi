/**
 * Chamadas de rede com tempo limite e mensagens claras.
 * Sem isso, uma internet ruim no celular deixa o botão em "Enviando..." para sempre.
 */

/** A resposta não chegou dentro do tempo limite. */
export class ErroDeTempo extends Error {
  constructor() {
    super("tempo esgotado");
    this.name = "ErroDeTempo";
  }
}

/** Erro devolvido pelo servidor do app, com o texto para mostrar na tela. */
export class ErroDoServidor extends Error {
  /** `causa`: texto original do erro, só para o registro da central. */
  constructor(mensagem: string, public status: number, public causa?: string) {
    super(mensagem);
    this.name = "ErroDoServidor";
  }
}

/** Espera a promessa, mas desiste depois de `ms` milissegundos. */
export async function comTempoLimite<T>(promessa: PromiseLike<T>, ms: number): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promessa),
      new Promise<never>((_, falhar) => { relogio = setTimeout(() => falhar(new ErroDeTempo()), ms); }),
    ]);
  } finally {
    clearTimeout(relogio);
  }
}

/** Chama uma rota do app e devolve o JSON. Dá erro claro se demorar, cair a conexão ou o servidor recusar. */
export async function chamarApi<T = Record<string, unknown>>(
  url: string,
  init: RequestInit,
  ms = 30_000,
): Promise<T> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: controle.signal });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw new ErroDoServidor(
        corpo?.erro ?? (r.status >= 500 ? "O servidor teve um problema. Tente de novo em instantes." : `Erro ${r.status}`),
        r.status,
      );
    }
    return corpo as T;
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw new ErroDeTempo();
    throw e;
  } finally {
    clearTimeout(relogio);
  }
}

/** Texto para mostrar na tela a partir de qualquer erro. */
export function textoDoErro(e: unknown): string {
  if (e instanceof ErroDeTempo) {
    return "A resposta demorou demais (a internet pode estar lenta). Confira a conexão e toque de novo.";
  }
  if (e instanceof ErroDoServidor) return e.message;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "Você está sem internet. Confira a conexão e tente de novo.";
  }
  if (e instanceof TypeError) {
    return "Não foi possível falar com o servidor. Confira a internet e tente de novo.";
  }
  return (e as Error)?.message || "Algo deu errado. Tente de novo.";
}
