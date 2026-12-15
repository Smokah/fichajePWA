"use client";

import { useState } from 'react';

export function AyudaColaboradorButton() {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
      >
        Ayuda
      </button>

      {abierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Ayuda para Colaboradores</h2>
                <p className="text-[11px] text-slate-500">Cómo registrar tu asistencia</p>
              </div>
              <button
                onClick={() => setAbierto(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cerrar
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-xs text-slate-600 leading-relaxed">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <p className="font-semibold text-slate-900">1. Cómo marcar Entrada o Salida</p>
                <p>
                  El sistema selecciona automáticamente <strong>Entrada</strong> o <strong>Salida</strong> según tu última marca del día. Tocá <strong>Marcar con QR</strong>, apuntá al código en la pantalla de la sucursal y confirmá con tu huella o Face ID.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <p className="font-semibold text-slate-900">2. ¿Cerraste sesión sin querer?</p>
                <p>
                  No necesitás pedir un código nuevo ni darte de alta otra vez. En la pantalla principal ingresá tu <strong>correo registrado</strong> y tocá <strong>Ingresar con mi Huella</strong> para recuperar tu sesión al instante.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
                <p className="font-semibold text-slate-900">3. ¿Cambiaste de teléfono?</p>
                <p>
                  Si estrenás celular, pedile a Administración que resetee tu vinculación anterior y luego ingresá en <strong>Alta de Colaborador</strong> con el código de sucursal.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
