"use client";

import { useEffect } from "react";

/** Registra o service worker para o app poder ser instalado e mostrar avisos. */
export function RegistrarApp() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
