"use client";

import { CATALOGO_PLANES, type EstadoLicencia, type PlanKey, type TenantBranding, type TenantLicenseMessages } from "@/lib/tenant-config";
import type { OrganizacionMaestro } from "@/app/actions/maestro";
import { calcularDiasRestantes } from "@/lib/modelos/organizacion";

interface Props {
  organizaciones: OrganizacionMaestro[];
  procesando: boolean;
  onCambiarEstado: (org: OrganizacionMaestro, estado: EstadoLicencia) => void;
  onEditarPlan: (datos: {
    id: string;
    nombre: string;
    plan_id: PlanKey;
    max_sucursales: number;
    max_empleados: number;
    billing_cycle_days: number;
  }) => void;
  onEditarConfig: (datos: {
    id: string;
    nombre: string;
    branding: TenantBranding;
    license_messages: TenantLicenseMessages;
  }) => void;
}

export function TablaOrganizacionesMaestro({
  organizaciones,
  procesando,
  onCambiarEstado,
  onEditarPlan,
  onEditarConfig,
}: Props) {
  const ahoraMs = Date.now();

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
          <tr>
            <th className="px-4 py-3">Organización</th>
            <th className="px-4 py-3">Plan Adquirido</th>
            <th className="px-4 py-3">Estado</th>
            <th className="px-4 py-3">Vencimiento</th>
            <th className="px-4 py-3">Uso / Cupo</th>
            <th className="px-4 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {organizaciones.map((org) => {
            const diasRestantes = calcularDiasRestantes(org.expires_at, ahoraMs);
            const fechaFmt = new Date(org.expires_at).toLocaleDateString("es-AR", {
              timeZone: "America/Argentina/Tucuman",
            });
            const planLabel =
              org.plan_id !== "custom" && CATALOGO_PLANES[org.plan_id]
                ? CATALOGO_PLANES[org.plan_id].nombre
                : "Plan Custom";
            const badgeClass =
              org.license_status === "active"
                ? "bg-emerald-100 text-emerald-900"
                : org.license_status === "grace_period"
                ? "bg-amber-100 text-amber-900"
                : "bg-rose-100 text-rose-900";
            const badgeLabel =
              org.license_status === "active"
                ? "Activa"
                : org.license_status === "grace_period"
                ? "Gracia"
                : "Suspendida";

            return (
              <tr key={org.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {org.branding.logo_url && (
                      <img
                        src={org.branding.logo_url}
                        alt={org.nombre}
                        className="h-7 w-7 rounded border border-slate-200 bg-white object-contain"
                      />
                    )}
                    <div>
                      <p className="font-semibold text-slate-900">
                        {org.branding.nombre_fantasia || org.nombre}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">{org.slug}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{planLabel}</p>
                  <p className="text-[11px] text-slate-500">Ciclo: {org.billing_cycle_days} días</p>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                    {badgeLabel}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{fechaFmt}</p>
                  <p
                    className={`text-[11px] ${
                      diasRestantes < 0
                        ? "font-semibold text-rose-700"
                        : diasRestantes <= 5
                        ? "font-semibold text-amber-700"
                        : "text-slate-500"
                    }`}
                  >
                    {diasRestantes < 0
                      ? `Vencida hace ${Math.abs(diasRestantes)} d`
                      : diasRestantes === 0
                      ? "Vence hoy"
                      : `Faltan ${diasRestantes} d`}
                  </p>
                </td>
                <td className="px-4 py-3 text-slate-700">
                  <p>Suc: <strong>{org.sucursales_activas}</strong>/{org.max_sucursales}</p>
                  <p>Emp: <strong>{org.empleados_activos}</strong>/{org.max_empleados}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {org.license_status !== "active" && (
                      <button
                        onClick={() => onCambiarEstado(org, "active")}
                        disabled={procesando}
                        className="rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800"
                        title="Habilitar empresa sin sumar días"
                      >
                        Habilitar
                      </button>
                    )}
                    {org.license_status !== "grace_period" && (
                      <button
                        onClick={() => onCambiarEstado(org, "grace_period")}
                        disabled={procesando}
                        className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                      >
                        Gracia
                      </button>
                    )}
                    {org.license_status !== "suspended" && (
                      <button
                        onClick={() => onCambiarEstado(org, "suspended")}
                        disabled={procesando}
                        className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-900 hover:bg-rose-100"
                      >
                        Suspender
                      </button>
                    )}
                    <button
                      onClick={() =>
                        onEditarPlan({
                          id: org.id,
                          nombre: org.nombre,
                          plan_id: org.plan_id,
                          max_sucursales: org.max_sucursales,
                          max_empleados: org.max_empleados,
                          billing_cycle_days: org.billing_cycle_days,
                        })
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Editar Plan / Días
                    </button>
                    <button
                      onClick={() =>
                        onEditarConfig({
                          id: org.id,
                          nombre: org.nombre,
                          branding: org.branding,
                          license_messages: org.license_messages,
                        })
                      }
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Marca/Mensajes
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
          {organizaciones.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                No hay organizaciones en este filtro.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
