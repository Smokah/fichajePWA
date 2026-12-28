"use client";

interface Props {
  empleadoNombre: string;
  empresaNombre: string;
  sugerenciaTipo: "entrada" | "salida";
  pendientesOffline: number;
  estadoMensaje: string;
  tipoEstado: "ok" | "err" | "info";
  ocupado: boolean;
  colorPrimario: string;
  onFichar: () => void;
  onSincronizar: () => void;
  onSalir: () => void;
}

export function TarjetaFichajeQr({
  empleadoNombre,
  empresaNombre,
  sugerenciaTipo,
  pendientesOffline,
  estadoMensaje,
  tipoEstado,
  ocupado,
  colorPrimario,
  onFichar,
  onSincronizar,
  onSalir,
}: Props) {
  const bannerClass =
    tipoEstado === "ok"
      ? "border-emerald-200 bg-emerald-50 text-emerald-950"
      : tipoEstado === "err"
      ? "border-rose-200 bg-rose-50 text-rose-950"
      : "border-slate-200 bg-slate-50 text-slate-800";

  return (
    <section className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="h-1.5 w-full" style={{ backgroundColor: colorPrimario }} />
      <div className="space-y-5 p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {empresaNombre}
            </p>
            <h1 className="text-lg font-bold text-slate-900">{empleadoNombre}</h1>
          </div>
          <button
            type="button"
            onClick={onSalir}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Salir
          </button>
        </div>

        <button
          type="button"
          onClick={onFichar}
          disabled={ocupado}
          style={{ backgroundColor: colorPrimario }}
          className="w-full rounded-2xl py-4 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
        >
          {ocupado
            ? "Validando biometría..."
            : `Registrar ${sugerenciaTipo === "entrada" ? "Entrada" : "Salida"}`}
        </button>

        {pendientesOffline > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <span>
              <strong>{pendientesOffline}</strong> marca(s) pendiente(s) de sincronizar
            </span>
            <button
              type="button"
              onClick={onSincronizar}
              disabled={ocupado}
              className="rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Sincronizar
            </button>
          </div>
        )}

        {estadoMensaje && (
          <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${bannerClass}`}>
            {estadoMensaje}
          </div>
        )}
      </div>
    </section>
  );
}
