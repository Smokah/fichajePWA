"use client";

import React, { useEffect, useState } from "react";
import {
  obtenerIdentidadEmpresaPublica,
  type IdentidadPublicaEmpresa,
} from "@/app/actions/branding";

interface TerminalColaboradorMarcaProps {
  /** Correo que el colaborador escribe o tiene guardado en su teléfono */
  emailColaborador?: string;
  /** Si el componente padre ya conoce la identidad o querés forzar un slug inicial */
  initialOrgSlug?: string | null;
}

/**
 * Piloto de cabecera "Marca Blanca / Propietario" para la Terminal del Colaborador (app/page.tsx).
 * Detecta automáticamente la empresa compradora del servicio a partir de:
 *  - ?org=slug-empresa
 *  - ?sucursalId=... o ?kiosk=... (cuando escanean el QR del tótem/kiosco)
 *  - el correo del empleado al escribirlo o tenerlo recordado en localStorage
 *
 * Muestra el logo arriba a la izquierda reemplazando el genérico "AM", el nombre de la empresa
 * como dueña del portal de asistencia y la sucursal activa.
 */
export function TerminalColaboradorMarca({
  emailColaborador,
  initialOrgSlug,
}: TerminalColaboradorMarcaProps) {
  const [identidad, setIdentidad] = useState<IdentidadPublicaEmpresa | null>(null);

  // 1. Detección por URL (?org=, ?sucursalId=, ?kiosk=) o por localStorage al cargar
  useEffect(() => {
    let cancelado = false;

    async function resolverDesdeContexto() {
      const search = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const orgSlug = initialOrgSlug || search?.get("org") || null;
      const sucursalId = search?.get("sucursalId") || search?.get("sucursal") || null;
      const kioskKey = search?.get("kiosk") || search?.get("kioskKey") || null;

      // Buscar correo guardado en localStorage si existe
      let savedEmail: string | null = null;
      if (typeof window !== "undefined") {
        savedEmail =
          window.localStorage.getItem("fichaje_email") ||
          window.localStorage.getItem("empleado_email") ||
          null;
      }

      if (!orgSlug && !sucursalId && !kioskKey && !savedEmail) return;

      const data = await obtenerIdentidadEmpresaPublica({
        orgSlug,
        sucursalId,
        kioskKey,
        empleadoEmail: savedEmail,
      });

      if (!cancelado && data) {
        setIdentidad(data);
      }
    }

    resolverDesdeContexto();
    return () => {
      cancelado = true;
    };
  }, [initialOrgSlug]);

  // 2. Detección dinámica cuando el colaborador escribe su correo en el input
  useEffect(() => {
    const clean = String(emailColaborador ?? "").trim();
    if (!clean.includes("@") || clean.length < 6) return;

    const timer = setTimeout(async () => {
      const data = await obtenerIdentidadEmpresaPublica({ empleadoEmail: clean });
      if (data) {
        setIdentidad(data);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [emailColaborador]);

  const b = identidad?.branding;
  const nombreEmpresa = b?.nombre_fantasia || identidad?.nombre || "AccesoMóvil";
  const colorPrimario = b?.color_primario || "#0f172a";
  const iniciales = nombreEmpresa
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "AM";

  return (
    <div className="w-full">
      {/* Barra superior con identidad propietaria de la empresa */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {b?.logo_url ? (
            <div className="flex h-10 max-w-[150px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white px-2 py-1 shadow-2xs">
              <img
                src={b.logo_url}
                alt={nombreEmpresa}
                className="max-h-8 w-auto object-contain"
              />
            </div>
          ) : (
            <div
              style={{ backgroundColor: colorPrimario }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold tracking-wider text-white shadow-2xs"
            >
              {iniciales}
            </div>
          )}

          <div>
            <p className="text-sm font-bold leading-tight text-slate-900">
              {nombreEmpresa}
            </p>
            <p className="text-[11px] font-medium text-slate-500">
              {identidad
                ? `Portal Oficial de Asistencia${identidad.sucursal_nombre ? ` · ${identidad.sucursal_nombre}` : ""}`
                : "Control de Asistencia Biométrico"}
            </p>
          </div>
        </div>

        {identidad && (
          <span
            style={{ borderColor: colorPrimario, color: colorPrimario }}
            className="hidden rounded-full border bg-white px-2.5 py-0.5 text-[10px] font-semibold sm:inline-block"
          >
            Sistema Propietario
          </span>
        )}
      </div>

      {/* Cintillo de pertenencia / soporte interno de la empresa */}
      {identidad && (b?.direccion || b?.telefono_soporte || b?.cuit) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-100/70 px-3 py-1.5 text-[11px] text-slate-600">
          <span>
            {[b.cuit ? `CUIT ${b.cuit}` : "", b.direccion].filter(Boolean).join(" · ")}
          </span>
          {b.telefono_soporte && (
            <span className="font-medium text-slate-700">
              Soporte RRHH: {b.telefono_soporte}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
