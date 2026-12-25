"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalOrRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[AccesoMóvil/Tote's ErrorBoundary]:", error);
  }, [error]);

  const mensajeClaro =
    error?.message && !error.message.includes("Minified React error")
      ? error.message
      : "Se produjo un error inesperado en la interfaz (posible desajuste de estado o acción no permitida en este contexto).";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <section className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-1.5 w-full bg-rose-600" />
        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-md bg-rose-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-rose-800">
              Error controlado
            </span>
            {error?.digest && (
              <span className="font-mono text-[11px] text-slate-400">
                ref: {error.digest}
              </span>
            )}
          </div>

          <h1 className="text-lg font-bold text-slate-900">
            No se pudo completar la operación
          </h1>
          <p className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs leading-relaxed text-rose-950">
            {mensajeClaro}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Reintentar
            </button>
            <Link
              href="/panel"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Volver al Panel
            </Link>
            <Link
              href="/"
              className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Terminal
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
