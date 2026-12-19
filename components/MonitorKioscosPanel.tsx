"use client";

import React from "react";
import type { EstadoKioscoMonitor } from "@/app/actions/kiosco-heartbeat";

interface MonitorKioscosPanelProps {
  kioscos: EstadoKioscoMonitor[];
  cargando?: boolean;
  onActualizar?: () => void;
}

export function MonitorKioscosPanel({
  kioscos,
  cargando = false,
  onActualizar,
}: MonitorKioscosPanelProps) {
  const offlineCount = kioscos.filter((k) => !k.is_online).length;

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Estado de Tótems / Kioscos</h2>
          <p className="text-xs text-slate-500">
            Monitoreo de conexión en tiempo real (los tótems siguen emitiendo QR offline si pierden internet).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {offlineCount > 0 && (
            <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">
              {offlineCount} kiosco(s) fuera de línea
            </span>
          )}
          {onActualizar && (
            <button
              type="button"
              onClick={onActualizar}
              disabled={cargando}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {cargando ? "Verificando..." : "Actualizar"}
            </button>
          )}
        </div>
      </div>

      {kioscos.length === 0 ? (
        <p className="py-4 text-xs text-slate-400">No hay kioscos reportados todavía.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {kioscos.map((k) => {
            const ultimaHora = k.last_seen_at
              ? new Date(k.last_seen_at).toLocaleTimeString("es-AR", {
                  timeZone: "America/Argentina/Buenos_Aires",
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : "Sin registro";

            return (
              <div
                key={k.kiosk_key}
                className={`rounded-xl border p-4 space-y-2 ${
                  k.is_online
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-rose-300 bg-rose-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{k.sucursal_nombre}</p>
                    <p className="truncate text-[11px] text-slate-500">{k.empresa_nombre}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      k.is_online
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {k.is_online ? "En línea" : "Fuera de línea"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>Último reporte: <strong className="font-mono">{ultimaHora}</strong></span>
                  {k.pending_offline_qrs > 0 && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">
                      {k.pending_offline_qrs} QR offline
                    </span>
                  )}
                </div>

                {!k.is_online && (
                  <p className="text-[11px] font-medium text-rose-800">
                    Sin conexión con el servidor. El tótem opera en contingencia offline hasta recuperar red.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
