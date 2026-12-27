"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  listarOrganizacionesMaestro,
  crearOrganizacionMaestro,
  cambiarEstadoLicenciaMaestro,
  actualizarPlanYCuposMaestro,
  actualizarConfiguracionEmpresaMaestro,
  type OrganizacionMaestro,
} from "../actions/maestro";
import {
  CATALOGO_PLANES,
  type PlanKey,
  type EstadoLicencia,
  type TenantBranding,
  type TenantLicenseMessages,
} from "@/lib/tenant-config";
import { normalizarErrorApp } from "@/lib/errores";
import { calcularDiasRestantes, generarSlug } from "@/lib/modelos/organizacion";
import { TarjetaAccesoPin } from "@/components/ui/TarjetaAccesoPin";
import { CatalogoPlanesMaestro } from "@/components/maestro/CatalogoPlanesMaestro";
import { TablaOrganizacionesMaestro } from "@/components/maestro/TablaOrganizacionesMaestro";

type FiltroEstado = "TODAS" | "POR_VENCER" | "active" | "grace_period" | "suspended";

export default function PanelMaestroPage() {
  const [identificador, setIdentificador] = useState("");
  const [pin, setPin] = useState("");
  const [autenticado, setAutenticado] = useState(false);
  const [organizaciones, setOrganizaciones] = useState<OrganizacionMaestro[]>([]);
  const [filtro, setFiltro] = useState<FiltroEstado>("TODAS");
  const [mostrarCatalogoPlanes, setMostrarCatalogoPlanes] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [mostrarAlta, setMostrarAlta] = useState(false);
  const [nombreOrg, setNombreOrg] = useState("");
  const [slugOrg, setSlugOrg] = useState("");
  const [planOrg, setPlanOrg] = useState<PlanKey>("inicial");
  const [maxSucCustom, setMaxSucCustom] = useState(1);
  const [maxEmpCustom, setMaxEmpCustom] = useState(15);
  const [diasVigencia, setDiasVigencia] = useState(30);
  const [sucursalInicial, setSucursalInicial] = useState("Casa Central");
  const [adminNombre, setAdminNombre] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPin, setAdminPin] = useState("");

  const [editandoPlan, setEditandoPlan] = useState<{
    id: string; nombre: string; plan_id: PlanKey;
    max_sucursales: number; max_empleados: number; billing_cycle_days: number;
  } | null>(null);

  const [editandoConfig, setEditandoConfig] = useState<{
    id: string; nombre: string; branding: TenantBranding; license_messages: TenantLicenseMessages;
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  const refrescar = async () => {
    const lista = await listarOrganizacionesMaestro({ identificador, pin });
    setOrganizaciones(lista);
    setAutenticado(true);
  };

  const ejecutarAccion = (fn: () => Promise<string | void>, ctx: string) => {
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        const msg = await fn();
        if (msg) setMensaje(msg);
        await refrescar();
      } catch (err) {
        const info = normalizarErrorApp(err, ctx);
        setError(`${info.titulo}: ${info.mensaje}`);
      }
    });
  };

  if (!autenticado) {
    return (
      <TarjetaAccesoPin
        titulo="Panel Maestro de Licencias"
        descripcion="Ingresá tu usuario Superadmin global o PIN maestro para gestionar clientes, planes y branding."
        enlaceVolverHref="/panel"
        enlaceVolverTexto="Volver al Panel"
        etiquetaCabecera="totesh.com · Superadmin SaaS"
        identificador={identificador}
        pin={pin}
        onCambiarIdentificador={setIdentificador}
        onCambiarPin={setPin}
        onEnviar={() => ejecutarAccion(refrescar, "login_maestro")}
        cargando={isPending}
        error={error}
        textoBoton="Acceder al Panel Maestro"
      />
    );
  }

  const orgsFiltradas = organizaciones.filter((org) => {
    if (filtro === "POR_VENCER") return org.license_status === "active" && calcularDiasRestantes(org.expires_at) <= 5;
    if (filtro === "TODAS") return true;
    return org.license_status === filtro;
  });

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="h-1.5 w-full bg-teal-700" />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-xs font-bold text-white">SaaS</div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Panel Maestro de Organizaciones</h1>
              <p className="text-xs text-slate-500">Habilitación de licencias, edición de días por plan y branding por empresa</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setMostrarCatalogoPlanes((v) => !v)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              {mostrarCatalogoPlanes ? "Ocultar Planes" : "Ver Planes"}
            </button>
            <Link href="/panel" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">Panel Operativo</Link>
            <button onClick={() => ejecutarAccion(refrescar, "actualizar_maestro")} disabled={isPending} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              {isPending ? "Actualizando..." : "Actualizar"}
            </button>
            <button onClick={() => setMostrarAlta((v) => !v)} className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">
              {mostrarAlta ? "Cerrar Formulario" : "+ Nueva Empresa"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900">{error}</div>}
        {mensaje && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">{mensaje}</div>}

        {mostrarCatalogoPlanes && <CatalogoPlanesMaestro />}

        {mostrarAlta && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ejecutarAccion(async () => {
                await crearOrganizacionMaestro({ identificador, pin }, {
                  nombre: nombreOrg, slug: slugOrg, plan: planOrg,
                  max_sucursales: maxSucCustom, max_empleados: maxEmpCustom,
                  dias_vigencia: diasVigencia, sucursal_inicial: sucursalInicial,
                  admin_nombre: adminNombre, admin_email: adminEmail, admin_pin: adminPin,
                });
                setNombreOrg(""); setSlugOrg(""); setAdminNombre(""); setAdminEmail(""); setAdminPin("");
                setMostrarAlta(false);
                return `Organización "${nombreOrg}" creada por ${diasVigencia} días.`;
              }, "crear_org");
            }}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-slate-900">Alta de Nueva Empresa Cliente</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input required placeholder="Nombre comercial *" value={nombreOrg} onChange={(e) => { setNombreOrg(e.target.value); setSlugOrg(generarSlug(e.target.value)); }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required placeholder="slug-empresa *" value={slugOrg} onChange={(e) => setSlugOrg(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
              <select value={planOrg} onChange={(e) => {
                const p = e.target.value as PlanKey; setPlanOrg(p);
                if (p !== "custom") { const d = CATALOGO_PLANES[p]; setMaxSucCustom(d.max_sucursales); setMaxEmpCustom(d.max_empleados); setDiasVigencia(d.dias_ciclo); }
              }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                <option value="inicial">Plan Inicial (1 suc / 15 emp)</option>
                <option value="crecimiento">Plan Crecimiento (3 suc / 45 emp)</option>
                <option value="empresa">Plan Empresa (8 suc / 120 emp)</option>
                <option value="custom">Custom</option>
              </select>
              <input type="number" min={1} value={maxSucCustom} onChange={(e) => setMaxSucCustom(Number(e.target.value))} placeholder="Max sucursales" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="number" min={1} value={maxEmpCustom} onChange={(e) => setMaxEmpCustom(Number(e.target.value))} placeholder="Max empleados" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="number" min={1} value={diasVigencia} onChange={(e) => setDiasVigencia(Number(e.target.value))} placeholder="Días ciclo" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Sucursal inicial" value={sucursalInicial} onChange={(e) => setSucursalInicial(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Admin nombre (opc)" value={adminNombre} onChange={(e) => setAdminNombre(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="email" placeholder="Admin email (opc)" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Admin PIN 4-8 dig (opc)" value={adminPin} onChange={(e) => setAdminPin(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="submit" disabled={isPending} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">Crear Empresa</button>
            </div>
          </form>
        )}

        {editandoPlan && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ejecutarAccion(async () => {
                await actualizarPlanYCuposMaestro({ identificador, pin }, editandoPlan.id, { ...editandoPlan, recalcular_vencimiento: true });
                const nombre = editandoPlan.nombre; const dias = editandoPlan.billing_cycle_days;
                setEditandoPlan(null);
                return `Plan de "${nombre}" fijado en ${dias} días desde hoy.`;
              }, "editar_plan");
            }}
            className="space-y-3 rounded-2xl border border-teal-300 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900">Editar Plan y Días: {editandoPlan.nombre}</p>
              <button type="button" onClick={() => setEditandoPlan(null)} className="text-xs text-slate-500">Cerrar ✕</button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <select value={editandoPlan.plan_id} onChange={(e) => {
                const p = e.target.value as PlanKey;
                setEditandoPlan(p !== "custom" ? { ...editandoPlan, plan_id: p, max_sucursales: CATALOGO_PLANES[p].max_sucursales, max_empleados: CATALOGO_PLANES[p].max_empleados, billing_cycle_days: CATALOGO_PLANES[p].dias_ciclo } : { ...editandoPlan, plan_id: p });
              }} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                <option value="inicial">Plan Inicial</option>
                <option value="crecimiento">Plan Crecimiento</option>
                <option value="empresa">Plan Empresa</option>
                <option value="custom">Custom</option>
              </select>
              <input type="number" min={1} value={editandoPlan.max_sucursales} onChange={(e) => setEditandoPlan({ ...editandoPlan, max_sucursales: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              <input type="number" min={1} value={editandoPlan.max_empleados} onChange={(e) => setEditandoPlan({ ...editandoPlan, max_empleados: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              <input type="number" min={1} value={editandoPlan.billing_cycle_days} onChange={(e) => setEditandoPlan({ ...editandoPlan, billing_cycle_days: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-slate-500">Fija los días exactos desde hoy sin sumar al vencimiento previo.</p>
              <button type="submit" disabled={isPending} className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">Guardar Plan y Días</button>
            </div>
          </form>
        )}

        {editandoConfig && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ejecutarAccion(async () => {
                await actualizarConfiguracionEmpresaMaestro({ identificador, pin }, editandoConfig.id, {
                  branding: editandoConfig.branding, license_messages: editandoConfig.license_messages,
                });
                const nombre = editandoConfig.nombre;
                setEditandoConfig(null);
                return `Identidad de "${nombre}" actualizada.`;
              }, "editar_config");
            }}
            className="space-y-3 rounded-2xl border border-slate-300 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">Identidad y Mensajes · {editandoConfig.nombre}</h3>
              <button type="button" onClick={() => setEditandoConfig(null)} className="text-xs text-slate-500">Cerrar ✕</button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input placeholder="Nombre fantasía" value={editandoConfig.branding.nombre_fantasia} onChange={(e) => setEditandoConfig({ ...editandoConfig, branding: { ...editandoConfig.branding, nombre_fantasia: e.target.value } })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              <input type="url" placeholder="URL Logo" value={editandoConfig.branding.logo_url} onChange={(e) => setEditandoConfig({ ...editandoConfig, branding: { ...editandoConfig.branding, logo_url: e.target.value } })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              <input placeholder="CUIT" value={editandoConfig.branding.cuit} onChange={(e) => setEditandoConfig({ ...editandoConfig, branding: { ...editandoConfig.branding, cuit: e.target.value } })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              <input placeholder="Teléfono soporte" value={editandoConfig.branding.telefono_soporte} onChange={(e) => setEditandoConfig({ ...editandoConfig, branding: { ...editandoConfig.branding, telefono_soporte: e.target.value } })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
              <input type="email" placeholder="Email soporte" value={editandoConfig.branding.email_soporte} onChange={(e) => setEditandoConfig({ ...editandoConfig, branding: { ...editandoConfig.branding, email_soporte: e.target.value } })} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={isPending} className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">Guardar Configuración</button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-2">
          {([
            ["TODAS", `Todas (${organizaciones.length})`],
            ["POR_VENCER", "Por vencer (≤ 5 días)"],
            ["active", "Activas"],
            ["grace_period", "En gracia"],
            ["suspended", "Suspendidas"],
          ] as [FiltroEstado, string][]).map(([key, label]) => (
            <button key={key} onClick={() => setFiltro(key)} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${filtro === key ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"}`}>
              {label}
            </button>
          ))}
        </div>

        <TablaOrganizacionesMaestro
          organizaciones={orgsFiltradas}
          procesando={isPending}
          onCambiarEstado={(org, estado) =>
            ejecutarAccion(async () => {
              await cambiarEstadoLicenciaMaestro({ identificador, pin }, org.id, estado);
              return estado === "active"
                ? `Licencia de "${org.nombre}" habilitada sin sumar días.`
                : `Estado de "${org.nombre}" cambiado a ${estado}.`;
            }, "cambiar_estado")
          }
          onEditarPlan={setEditandoPlan}
          onEditarConfig={setEditandoConfig}
        />
      </div>
    </main>
  );
}
