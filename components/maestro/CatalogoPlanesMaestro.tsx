"use client";

import { CATALOGO_PLANES } from "@/lib/tenant-config";

export function CatalogoPlanesMaestro() {
  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {Object.values(CATALOGO_PLANES).map((plan) => (
        <div
          key={plan.id}
          className={`rounded-2xl border bg-white p-5 shadow-sm ${
            plan.destacado ? "border-teal-700 ring-1 ring-teal-700/15" : "border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">{plan.nombre}</h2>
            {plan.destacado && (
              <span className="rounded-full bg-teal-700 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                Más elegido
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">{plan.descripcion}</p>
          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
            <p><strong>Sucursales activas:</strong> hasta {plan.max_sucursales}</p>
            <p><strong>Colaboradores activos:</strong> hasta {plan.max_empleados}</p>
            <p><strong>Ciclo base:</strong> {plan.dias_ciclo} días</p>
            <p><strong>Setup inicial:</strong> {plan.setup_multiplicador}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
