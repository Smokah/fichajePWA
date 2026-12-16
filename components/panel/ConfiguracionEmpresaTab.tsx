"use client";

import { useState, useTransition } from "react";
import { actualizarBrandingEmpresaCliente } from "@/app/actions/admin";
import {
  mergeBranding,
  mergeLicenseMessages,
  type TenantBranding,
  type TenantLicenseMessages,
} from "@/lib/tenant-config";
import type { OrganizacionLicencia } from "@/components/GuardiaLicencia";

interface ConfiguracionEmpresaTabProps {
  credenciales: { identificador: string; pin: string };
  organizacion: OrganizacionLicencia;
  onRefresh: () => void;
}

export function ConfiguracionEmpresaTab({
  credenciales,
  organizacion,
  onRefresh,
}: ConfiguracionEmpresaTabProps) {
  const [branding, setBranding] = useState<TenantBranding>(() =>
    mergeBranding(organizacion.branding)
  );
  const [mensajes, setMensajes] = useState<TenantLicenseMessages>(() =>
    mergeLicenseMessages(organizacion.license_messages)
  );
  const [okMsg, setOkMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleGuardar = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        setOkMsg("");
        setErrMsg("");
        await actualizarBrandingEmpresaCliente(credenciales, {
          branding,
          license_messages: mensajes,
        });
        setOkMsg("Configuración de empresa guardada correctamente.");
        onRefresh();
      } catch (err) {
        setErrMsg(err instanceof Error ? err.message : "No se pudo guardar la configuración.");
      }
    });
  };

  return (
    <form onSubmit={handleGuardar} className="space-y-6">
      {okMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {okMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900">
          {errMsg}
        </div>
      )}

      {/* Identidad visual e información corporativa */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Identidad y Datos de la Empresa</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalizá el logotipo, nombre comercial y datos que se muestran en tu consola y comprobantes.
            </p>
          </div>
          {branding.logo_url && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <img
                src={branding.logo_url}
                alt="Vista previa logo"
                className="h-9 w-auto max-w-[140px] object-contain"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Nombre comercial / Fantasía</label>
            <input
              type="text"
              value={branding.nombre_fantasia}
              onChange={(e) => setBranding({ ...branding, nombre_fantasia: e.target.value })}
              placeholder={organizacion.nombre}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">URL del Logotipo (PNG / SVG / WebP)</label>
            <input
              type="url"
              value={branding.logo_url}
              onChange={(e) => setBranding({ ...branding, logo_url: e.target.value })}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">CUIT / Identificación fiscal</label>
            <input
              type="text"
              value={branding.cuit}
              onChange={(e) => setBranding({ ...branding, cuit: e.target.value })}
              placeholder="30-00000000-0"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Dirección comercial</label>
            <input
              type="text"
              value={branding.direccion}
              onChange={(e) => setBranding({ ...branding, direccion: e.target.value })}
              placeholder="San Miguel de Tucumán, Tucumán"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Teléfono / WhatsApp de soporte interno</label>
            <input
              type="text"
              value={branding.telefono_soporte}
              onChange={(e) => setBranding({ ...branding, telefono_soporte: e.target.value })}
              placeholder="+54 9 381 ..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Correo de contacto / RRHH</label>
            <input
              type="email"
              value={branding.email_soporte}
              onChange={(e) => setBranding({ ...branding, email_soporte: e.target.value })}
              placeholder="rrhh@empresa.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1">
          <label className="text-xs font-medium text-slate-700">Color principal de cabecera:</label>
          <input
            type="color"
            value={branding.color_primario || "#0f172a"}
            onChange={(e) => setBranding({ ...branding, color_primario: e.target.value })}
            className="h-8 w-12 cursor-pointer rounded border border-slate-300"
          />
          <span className="font-mono text-xs text-slate-500">{branding.color_primario}</span>
        </div>
      </div>

      {/* Mensajes de licencia personalizables */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">Mensajes de Licencia y Bloqueo</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Variables disponibles: <code className="rounded bg-slate-100 px-1">{"{fecha}"}</code>,{" "}
            <code className="rounded bg-slate-100 px-1">{"{dias}"}</code>,{" "}
            <code className="rounded bg-slate-100 px-1">{"{empresa}"}</code>.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Banner preventivo (≤ 5 días del vencimiento)
          </label>
          <input
            type="text"
            value={mensajes.aviso_vencimiento}
            onChange={(e) => setMensajes({ ...mensajes, aviso_vencimiento: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
            <p className="text-xs font-semibold text-amber-950">Estado: Período de Gracia</p>
            <input
              type="text"
              value={mensajes.gracia_titulo}
              onChange={(e) => setMensajes({ ...mensajes, gracia_titulo: e.target.value })}
              placeholder="Título"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <textarea
              rows={2}
              value={mensajes.gracia_cuerpo}
              onChange={(e) => setMensajes({ ...mensajes, gracia_cuerpo: e.target.value })}
              placeholder="Cuerpo del mensaje"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={mensajes.gracia_pie}
              onChange={(e) => setMensajes({ ...mensajes, gracia_pie: e.target.value })}
              placeholder="Nota al pie"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/40 p-4">
            <p className="text-xs font-semibold text-rose-950">Estado: Licencia Suspendida</p>
            <input
              type="text"
              value={mensajes.suspendida_titulo}
              onChange={(e) => setMensajes({ ...mensajes, suspendida_titulo: e.target.value })}
              placeholder="Título"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <textarea
              rows={2}
              value={mensajes.suspendida_cuerpo}
              onChange={(e) => setMensajes({ ...mensajes, suspendida_cuerpo: e.target.value })}
              placeholder="Cuerpo del mensaje"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={mensajes.suspendida_pie}
              onChange={(e) => setMensajes({ ...mensajes, suspendida_pie: e.target.value })}
              placeholder="Nota al pie"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
        >
          {isPending ? "Guardando..." : "Guardar Configuración de Empresa"}
        </button>
      </div>
    </form>
  );
}
