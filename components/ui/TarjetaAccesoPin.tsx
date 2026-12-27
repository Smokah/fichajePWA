"use client";

import Link from "next/link";

interface Props {
  titulo: string;
  descripcion: string;
  enlaceVolverHref: string;
  enlaceVolverTexto: string;
  etiquetaCabecera: string;
  identificador: string;
  pin: string;
  onCambiarIdentificador: (v: string) => void;
  onCambiarPin: (v: string) => void;
  onEnviar: () => void;
  cargando: boolean;
  error?: string;
  textoBoton?: string;
  placeholderCorreo?: string;
}

export function TarjetaAccesoPin({
  titulo,
  descripcion,
  enlaceVolverHref,
  enlaceVolverTexto,
  etiquetaCabecera,
  identificador,
  pin,
  onCambiarIdentificador,
  onCambiarPin,
  onEnviar,
  cargando,
  error,
  textoBoton = "Iniciar Sesión",
  placeholderCorreo = "Opcional para Superadmin",
}: Props) {
  return (
    <main className="flex min-h-screen flex-col justify-between bg-slate-50 px-5 py-6">
      <header className="mx-auto flex w-full max-w-md items-center justify-between border-b border-slate-200 pb-4">
        <Link href={enlaceVolverHref} className="text-xs font-semibold text-teal-700 hover:text-teal-900">
          ← {enlaceVolverTexto}
        </Link>
        <span className="text-xs font-semibold text-slate-400">{etiquetaCabecera}</span>
      </header>

      <section className="mx-auto my-auto w-full max-w-md">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-1.5 w-full bg-teal-700" />
          <div className="space-y-6 p-7">
            <div className="border-b border-slate-100 pb-4">
              <h1 className="text-xl font-bold text-slate-900">{titulo}</h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{descripcion}</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Correo electrónico</label>
                <input
                  type="email"
                  placeholder={placeholderCorreo}
                  value={identificador}
                  onChange={(e) => onCambiarIdentificador(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">PIN de seguridad</label>
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => onCambiarPin(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && onEnviar()}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <button
              onClick={onEnviar}
              disabled={cargando}
              className="w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50"
            >
              {cargando ? "Verificando..." : textoBoton}
            </button>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-900">
                {error}
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-md text-center text-[11px] text-slate-400">
        Tote&apos;s · totesh.com · Gestión de Tiempo y Asistencia
      </footer>
    </main>
  );
}
