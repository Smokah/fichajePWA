"use client";

import React from "react";
import type { EstadoKioscoMonitor } from "@/app/actions/kiosco-heartbeat";

interface MonitorKioscosPanelProps {
  kioscos: EstadoKioscoMonitor[];
  cargando?: boolean;
  onActualizar?: () => void;
}

function badgeDiagnostico(k: EstadoKioscoMonitor) {
  switch (k.diagnostico) {
    case "ONLINE_AC":
      return { label: "En línea · Red eléctrica", cls: "bg-emerald-600 text-white" };
    case "ONLINE_BATERIA":
      return { label: "En línea · Batería (sin luz)", cls: "bg-amber-500 text-slate-950" };
    case "SIN_LUZ_O_APAGADO":
      return { label: "Sin luz / Apagado", cls: "bg-rose-700 text-white" };
    default:
      return { label: "Fuera de línea", cls: "bg-rose-600 text-white" };
  }
}

export function MonitorKioscosPanel({
  kioscos,
  cargando = false,
  onActualizar,
}: MonitorKioscosPanelProps) {
  const offlineCount = kioscos.filter((k) => !k.is_online).length;
  const sinLuzCount = kioscos.filter(
    (k) => k.diagnostico === "SIN_LUZ_O_APAGADO" || k.diagnostico === "ONLINE_BATERIA"
  ).length;

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Estado de Tótems, Energía y Contingencia</h2>
          <p className="text-xs text-slate-500">
            La contingencia en el móvil se habilita automáticamente cuando un kiosco lleva 5+ min fuera de línea.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sinLuzCount > 0 && (
            <span className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
              {sinLuzCount} alerta(s) eléctrica(s)
            </span>
          )}
          {offlineCount > 0 && (
            <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800">
              {offlineCount} kiosco(s) offline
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
            const badge = badgeDiagnostico(k);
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
                  k.diagnostico === "ONLINE_AC"
                    ? "border-emerald-200 bg-emerald-50/40"
                    : k.diagnostico === "ONLINE_BATERIA"
                    ? "border-amber-300 bg-amber-50/70"
                    : "border-rose-300 bg-rose-50/70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{k.sucursal_nombre}</p>
                    <p className="truncate text-[11px] text-slate-500">{k.empresa_nombre}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>Último reporte: <strong className="font-mono">{ultimaHora}</strong></span>
                  {k.contingencia_habilitada && (
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-semibold text-white">
                      Contingencia móvil ACTIVA ({k.minutos_offline}m)
                    </span>
                  )}
                </div>

                {k.diagnostico === "ONLINE_BATERIA" && (
                  <p className="text-[11px] font-medium text-amber-900">
                    El tótem detectó corte de red eléctrica y está funcionando con batería.
                  </p>
                )}
                {k.diagnostico === "SIN_LUZ_O_APAGADO" && (
                  <p className="text-[11px] font-medium text-rose-900">
                    Sin señal hace {k.minutos_offline} min: probable corte de luz o equipo apagado. No puede mostrar QR.
                  </p>
                )}
                {k.diagnostico === "OFFLINE_SIN_CONEXION" && (
                  <p className="text-[11px] font-medium text-rose-800">
                    Sin conexión con el servidor (esperando umbral de 5 min para contingencia móvil).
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
