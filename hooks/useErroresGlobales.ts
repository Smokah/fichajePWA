"use client";

import { useEffect } from "react";
import { normalizarErrorApp } from "@/lib/errores";

export function useErroresGlobales(
  contexto: string,
  onErrorVisible?: (mensaje: string) => void
) {
  useEffect(() => {
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const info = normalizarErrorApp(event.reason, `promesa_${contexto}`);
      console.error(`[${contexto}:unhandledrejection]`, info.codigo, info.mensaje, event.reason);
      onErrorVisible?.(`${info.titulo}: ${info.mensaje}`);
    };
    const onWindowError = (event: ErrorEvent) => {
      const info = normalizarErrorApp(event.error ?? event.message, `render_${contexto}`);
      console.error(`[${contexto}:windowerror]`, info.codigo, info.mensaje, event.error);
    };
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("error", onWindowError);
    return () => {
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
      window.removeEventListener("error", onWindowError);
    };
  }, [contexto, onErrorVisible]);
}
