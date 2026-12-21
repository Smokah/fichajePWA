"use client";

import React, { useState } from "react";

interface ContingenciaSinKioscoBoxProps {
  tipoSeleccionado: "entrada" | "salida";
  disabled?: boolean;
  onConfirmar: (motivo: string) => void;
}

export function ContingenciaSinKioscoBox({
  tipoSeleccionado,
  disabled = false,
  onConfirmar,
}: ContingenciaSinKioscoBoxProps) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("Corte de luz / sin kiosco disponible");

  if (!abierto) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setAbierto(true)}
        className="w-full rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-2.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
      >
        ¿Sin kiosco o corte de luz? Marcar {tipoSeleccionado === "entrada" ? "Entrada" : "Salida"} por contingencia
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-amber-950">
          Marcación de contingencia ({tipoSeleccionado.toUpperCase()})
        </p>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="text-[11px] font-medium text-amber-800 underline"
        >
          Cerrar
        </button>
      </div>

      <p className="text-[11px] text-amber-900">
        Se guarda la hora, tu usuario y ubicación si está disponible para enviarla al servidor y quedar visible en auditoría.
      </p>

      <select
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
      >
        <option value="Corte de luz / sin kiosco disponible">Corte de luz / sin kiosco disponible</option>
        <option value="Pantalla del kiosco apagada o sin señal">Pantalla del kiosco apagada o sin señal</option>
        <option value="Trabajo en campo / fuera de sede">Trabajo en campo / fuera de sede</option>
      </select>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          onConfirmar(motivo);
          setAbierto(false);
        }}
        className="w-full rounded-xl bg-amber-700 py-2.5 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-50"
      >
        Confirmar {tipoSeleccionado === "entrada" ? "Entrada" : "Salida"} de contingencia
      </button>
    </div>
  );
}
