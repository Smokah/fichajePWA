"use client";

import { useEffect } from "react";

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[GlobalErrorBoundary]:", error);
  }, [error]);

  const detalle =
    error?.message && !error.message.includes("Minified React error")
      ? error.message
      : "Ocurrió un fallo de renderizado en la aplicación. Revisá la consola o reintentá.";

  return (
    <html lang="es">
      <body className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 text-slate-900">
        <section className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-1.5 w-full bg-teal-700" />
          <div className="space-y-4 p-6">
            <h1 className="text-lg font-bold">Error de aplicación</h1>
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-950">
              {detalle}
            </p>
            {error?.digest && (
              <p className="font-mono text-[11px] text-slate-400">
                Código de seguimiento: {error.digest}
              </p>
            )}
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Recargar vista
            </button>
          </div>
        </section>
      </body>
    </html>
  );
}
