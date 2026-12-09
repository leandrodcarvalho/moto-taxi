import { ErroDoServidor, ErroDeTempo } from "@/lib/rede";
import { VERSAO_APP } from "@/lib/versao";

export type InfoErro = {
  /** Tela onde aconteceu (ex.: "cadastro-motorista"). */
  tela: string;
  /** Passo dentro da tela (ex.: "confirmar-codigo"). */
  etapa?: string;
  mensagem: string;
  detalhes?: Record<string, unknown>;
};

let enviadosNestaPagina = 0;

/**
 * Manda um erro (ou uma lentidão) para a central ver na tela "Erros do app".
 * Nunca atrapalha a pessoa: se não conseguir enviar, simplesmente desiste.
 */
export function registrarErro(info: InfoErro) {
  try {
    if (typeof window === "undefined" || enviadosNestaPagina >= 15) return;
    enviadosNestaPagina++;
    const nav = navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number } };
    const corpo = JSON.stringify({
      ...info,
      versao: VERSAO_APP,
      detalhes: {
        ...info.detalhes,
        pagina: location.pathname,
        online: nav.onLine,
        conexao: nav.connection?.effectiveType,
        velocidade_mbps: nav.connection?.downlink,
        app_instalado: matchMedia("(display-mode: standalone)").matches || /MillenioApp/.test(nav.userAgent),
      },
    });
    const blob = new Blob([corpo], { type: "application/json" });
    if (nav.sendBeacon?.("/api/erros", blob)) return;
    fetch("/api/erros", { method: "POST", body: corpo, headers: { "Content-Type": "application/json" }, keepalive: true })
      .catch(() => {});
  } catch {
    // Registrar o erro nunca pode causar outro erro.
  }
}

/** Registra um erro capturado num try/catch, com o tipo do erro e quanto tempo levou. */
export function registrarFalha(tela: string, etapa: string, e: unknown, inicio?: number, extra?: Record<string, unknown>) {
  const tipo = e instanceof ErroDeTempo ? "tempo esgotado"
    : e instanceof ErroDoServidor ? `servidor ${e.status}`
    : e instanceof TypeError ? "falha de conexão"
    : (e as Error)?.name ?? "erro";
  registrarErro({
    tela,
    etapa,
    mensagem: `${tipo}: ${(e as Error)?.message ?? String(e)}`.slice(0, 1000),
    detalhes: {
      ...extra,
      ...(e instanceof ErroDoServidor && e.causa ? { causa: e.causa } : {}),
      ...(inicio ? { duracao_ms: Date.now() - inicio } : {}) },
  });
}
