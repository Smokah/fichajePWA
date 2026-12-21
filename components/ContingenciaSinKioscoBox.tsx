"use client";

import React, { useState } from "react";

interface ContingenciaSinKioscoBoxProps {
  habilitadaPorSistema: boolean;
  motivoSistema?: "ok" | "kiosco_offline_umbral" | "sin_luz_probable";
  minutosSinReporte?: number;
  tipoSeleccionado: "entrada" | "salida";
  disabled?: boolean;
  onConfirmar: (motivo: string) => void;
}

/**
 * Solo se muestra cuando el servidor confirma que el/los kioscos de la sucursal
 * llevan offline el umbral configurado (por defecto 5 minutos).
 * Nunca aparece si el kiosco está operativo con luz y conexión.
 */
export function ContingenciaSinKioscoBox({
  habilitadaPorSistema,
  motivoSistema = "kiosco_offline_umbral",
  minutosSinReporte = 5,
  tipoSeleccionado,
  disabled = false,
  onConfirmar,
}: ContingenciaSinKioscoBoxProps) {
  const [abierto, setAbierto] = useState(false);

  if (!habilitadaPorSistema) {
    return null;
  }

  const motivoTexto =
    motivoSistema === "sin_luz_probable"
      ? `Corte de luz detectado en kiosco (${minutosSinReporte} min sin reporte)`
      : `Kiosco fuera de línea hace ${minutosSinReporte} min`;

  if (!abierto) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setAbierto(true)}
        className="w-full rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
      >
        Kiosco sin señal ({minutosSinReporte} min) · Marcar {tipoSeleccionado === "entrada" ? "Entrada" : "Salida"} de contingencia
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-amber-400 bg-amber-50 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-amber-950">
          Contingencia habilitada ({tipoSeleccionado.toUpperCase()})
        </p>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="text-[11px] font-medium text-amber-800 underline"
        >
          Cancelar
        </button>
      </div>

      <p className="text-[11px] text-amber-900">
        {motivoTexto}. Se registrará tu marca con hora y ubicación (si está disponible) para auditoría.
      </p>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          onConfirmar(motivoTexto);
          setAbierto(false);
        }}
        className="w-full rounded-xl bg-amber-700 py-2.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
      >
        Confirmar {tipoSeleccionado === "entrada" ? "Entrada" : "Salida"} por contingencia
      </button>
    </div>
  );
}
