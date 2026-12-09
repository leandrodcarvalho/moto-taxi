"use client";

/** Pede permissão para mostrar avisos do sistema (chamadas novas). */
export function pedirPermissaoAvisos() {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
}

let contexto: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!contexto) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      contexto = new Ctx();
    }
    if (contexto.state === "suspended") contexto.resume().catch(() => {});
    return contexto;
  } catch {
    return null;
  }
}

/** Toca um bipe curto (sem arquivo de áudio). */
function bipe() {
  const ctx = audio();
  if (!ctx) return;
  try {
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.3, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.25);
    });
  } catch { /* sem áudio */ }
}

/**
 * Toque contínuo da chamada: repete o bipe e a vibração até a função devolvida ser chamada
 * (quando o motorista aceita, recusa ou a chamada deixa de estar disponível).
 */
export function tocarChamada(): () => void {
  const tocar = () => {
    bipe();
    navigator.vibrate?.([400, 200, 400]);
  };
  tocar();
  const t = setInterval(tocar, 2000);
  return () => {
    clearInterval(t);
    navigator.vibrate?.(0);
  };
}

/** Aviso de chamada nova: notificação do sistema quando a tela não está à vista (o som fica com tocarChamada). */
export async function avisarChamada(titulo: string, corpo: string) {
  if (!("Notification" in window) || Notification.permission !== "granted" || document.visibilityState === "visible") return;
  const opcoes: NotificationOptions = { body: corpo, icon: "/icones/icone-192.png", tag: "chamada", data: { url: "/motorista" } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(titulo, { ...opcoes, requireInteraction: true } as NotificationOptions);
    else new Notification(titulo, opcoes);
  } catch { /* ignora */ }
}
