"use client";

interface Props {
  nombreEmpresa: string;
  sucursalNombre: string;
  qrDataUrl: string;
  segundosRestantes: number;
  qrEsOffline: boolean;
  redOnline: boolean;
  generando: boolean;
  colorPrimario: string;
  error?: string;
}

export function PantallaQrKiosco({
  nombreEmpresa,
  sucursalNombre,
  qrDataUrl,
  segundosRestantes,
  qrEsOffline,
  redOnline,
  generando,
  colorPrimario,
  error,
}: Props) {
  return (
    <section className="flex w-full max-w-md flex-col items-center rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
      <div className="mb-4 flex w-full items-center justify-between border-b border-slate-100 pb-3">
        <div className="text-left">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{nombreEmpresa}</p>
          <p className="text-base font-bold text-slate-900">{sucursalNombre}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            redOnline && !qrEsOffline
              ? "bg-emerald-50 text-emerald-800"
              : "bg-amber-50 text-amber-800"
          }`}
        >
          {redOnline && !qrEsOffline ? "En línea" : "Modo offline"}
        </span>
      </div>

      {qrDataUrl ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-3">
          <img src={qrDataUrl} alt="QR de fichaje dinámico" className="h-64 w-64" />
        </div>
      ) : (
        <div className="flex h-64 w-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
          {generando ? "Generando código QR..." : "Esperando código QR..."}
        </div>
      )}

      <div className="mt-4 w-full space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>Actualización automática</span>
          <span className="font-mono font-bold text-slate-900">{segundosRestantes}s</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full transition-all duration-1000"
            style={{
              width: `${Math.max(0, Math.min(100, (segundosRestantes / 30) * 100))}%`,
              backgroundColor: colorPrimario,
            }}
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
          {error}
        </div>
      )}
    </section>
  );
}
