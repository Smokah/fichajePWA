"use client";

import React from "react";

export type EstadoLicencia = "active" | "grace_period" | "suspended";

export interface OrganizacionLicencia {
  id: string;
  nombre: string;
  slug?: string;
  license_status: EstadoLicencia;
  expires_at: string;
  max_sucursales: number;
  max_empleados: number;
}

interface GuardiaLicenciaProps {
  org: OrganizacionLicencia | null;
  modo: "admin" | "fichaje";
  onCerrarSesion?: () => void;
  children: React.ReactNode;
}

export const GuardiaLicencia: React.FC<GuardiaLicenciaProps> = ({
  org,
  modo,
  onCerrarSesion,
  children,
}) => {
  // Si es superadmin global (org === null), pasa sin restricciones de tenant
  if (!org) {
    return <>{children}</>;
  }

  const fechaVencimiento = new Date(org.expires_at);
  const ahora = new Date();
  const diasRestantes = Math.ceil(
    (fechaVencimiento.getTime() - ahora.getTime()) / (1000 * 60 * 60 * 24)
  );
  const fechaFormateada = fechaVencimiento.toLocaleDateString("es-AR", {
    timeZone: "America/Argentina/Tucuman",
  });

  // 1. Suspendida: bloquea panel administrativo y fichaje
  if (org.license_status === "suspended") {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-2xl border border-rose-300 bg-rose-50 p-7 text-rose-950 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="rounded-md bg-rose-200/80 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-rose-900">
            Licencia Suspendida
          </span>
          <span className="text-xs font-medium text-rose-800">{org.nombre}</span>
        </div>
        <h2 className="mt-4 text-lg font-bold">Servicio pausado por falta de pago</h2>
        <p className="mt-2 text-sm leading-relaxed">
          El acceso al panel administrativo y el registro de nuevos fichajes se encuentran
          suspendidos hasta regularizar el abono vigente (vencimiento: {fechaFormateada}).
        </p>
        <p className="mt-3 text-xs text-rose-800">
          Contactá a soporte comercial para rehabilitar la licencia de inmediato.
        </p>
        {onCerrarSesion && (
          <button
            onClick={onCerrarSesion}
            className="mt-5 rounded-xl bg-rose-900 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Cerrar Sesión
          </button>
        )}
      </div>
    );
  }

  // 2. Período de gracia: bloquea panel admin, permite fichaje en kiosco/terminal
  if (org.license_status === "grace_period" && modo === "admin") {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-2xl border border-amber-300 bg-amber-50 p-7 text-amber-950 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="rounded-md bg-amber-200/80 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-900">
            Período de Gracia
          </span>
          <span className="text-xs font-medium text-amber-800">{org.nombre}</span>
        </div>
        <h2 className="mt-4 text-lg font-bold">Panel administrativo pausado</h2>
        <p className="mt-2 text-sm leading-relaxed">
          Tu licencia venció el <strong>{fechaFormateada}</strong>. Mientras regularizás el pago,
          el acceso a informes, altas y configuración permanece bloqueado.
        </p>
        <div className="mt-3 rounded-xl border border-amber-300/80 bg-white/70 p-3 text-xs font-medium text-amber-950">
          Operación garantizada: tus colaboradores siguen pudiendo registrar sus fichajes con
          normalidad.
        </div>
        {onCerrarSesion && (
          <button
            onClick={onCerrarSesion}
            className="mt-5 rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
          >
            Cerrar Sesión
          </button>
        )}
      </div>
    );
  }

  // 3. Activa y próxima a vencer (<= 5 días): banner preventivo en panel admin
  const mostrarAvisoVencimiento =
    modo === "admin" &&
    org.license_status === "active" &&
    diasRestantes <= 5 &&
    diasRestantes >= 0;

  return (
    <div className="space-y-4">
      {mostrarAvisoVencimiento && (
        <div className="mx-auto max-w-6xl px-4 pt-4 md:px-8 print:hidden">
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <strong>Aviso de vencimiento ({org.nombre}):</strong> Tu licencia vence el{" "}
            <strong>{fechaFormateada}</strong> (
            {diasRestantes === 0 ? "hoy" : `en ${diasRestantes} día(s)`}). Coordiná la renovación
            para evitar la pausa del panel de gestión.
          </div>
        </div>
      )}
      {children}
    </div>
  );
};
