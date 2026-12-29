"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  listarOrganizacionesMaestro,
  crearOrganizacionMaestro,
  cambiarEstadoLicenciaMaestro,
  renovarCicloPlanMaestro,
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
<<<<<<< HEAD
        const info = normalizarErrorApp(err, ctx);
        setError(`${info.titulo}: ${info.mensaje}`);
=======
        setError(err instanceof Error ? err.message : "Error creando organización.");
      }
    });
  };

  // Activa la licencia manteniendo la fecha de vencimiento vigente (o aplicando días del plan si ya venció)
  const handleCambiarEstado = (org: OrganizacionMaestro, estado: EstadoLicencia) => {
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await cambiarEstadoLicenciaMaestro({ identificador, pin }, org.id, estado);
        setMensaje(
          estado === "active"
            ? `Licencia de "${org.nombre}" activada manteniendo su vencimiento según el plan adquirido.`
            : `Estado de "${org.nombre}" cambiado a ${estado}.`
        );
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error actualizando estado.");
      }
    });
  };

  // Renueva un nuevo ciclo según el plan adquirido (billing_cycle_days)
  const handleRenovarCiclo = (org: OrganizacionMaestro) => {
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        const res = await renovarCicloPlanMaestro({ identificador, pin }, org.id);
        setMensaje(
          `Nuevo ciclo aplicado a "${org.nombre}" (+${res.dias_aplicados} días según su plan).`
        );
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error renovando ciclo.");
      }
    });
  };

  const handleGuardarPlanYCupos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoPlan) return;
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await actualizarPlanYCuposMaestro(
          { identificador, pin },
          editandoPlan.id,
          {
            plan_id: editandoPlan.plan_id,
            max_sucursales: editandoPlan.max_sucursales,
            max_empleados: editandoPlan.max_empleados,
            billing_cycle_days: editandoPlan.billing_cycle_days,
          }
        );
        setMensaje(`Plan y cupos de "${editandoPlan.nombre}" actualizados.`);
        setEditandoPlan(null);
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error actualizando plan.");
      }
    });
  };

  const handleGuardarConfigEmpresa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoConfig) return;
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await actualizarConfiguracionEmpresaMaestro(
          { identificador, pin },
          editandoConfig.id,
          {
            branding: editandoConfig.branding,
            license_messages: editandoConfig.license_messages,
          }
        );
        setMensaje(`Identidad y mensajes de "${editandoConfig.nombre}" actualizados.`);
        setEditandoConfig(null);
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error guardando configuración.");
>>>>>>> parent of d62d251 (Add files via upload)
      }
    });
  };

  if (!autenticado) {
    return (
<<<<<<< HEAD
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
=======
      <main className="flex min-h-screen flex-col justify-between bg-slate-50 px-5 py-6">
        <header className="mx-auto flex w-full max-w-sm items-center justify-between border-b border-slate-200 pb-4">
          <Link href="/panel" className="text-xs font-medium text-slate-600 hover:text-slate-900">
            ← Volver al Panel
          </Link>
          <span className="text-xs font-semibold text-slate-400">Superadmin SaaS</span>
        </header>

        <section className="mx-auto my-auto w-full max-w-sm">
          <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="border-b border-slate-100 pb-4">
              <h1 className="text-lg font-semibold text-slate-900">Panel Maestro de Licencias</h1>
              <p className="mt-1 text-xs text-slate-500">
                Ingresá tu usuario Superadmin global o PIN maestro para gestionar clientes, planes y branding.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Correo Superadmin</label>
                <input
                  type="email"
                  placeholder="Opcional si usás PIN maestro"
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">PIN de seguridad</label>
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && cargarOrganizaciones()}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <button
              onClick={cargarOrganizaciones}
              disabled={isPending}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              {isPending ? "Verificando..." : "Acceder al Panel Maestro"}
            </button>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-900">
                {error}
              </div>
            )}
          </div>
        </section>

        <footer className="mx-auto w-full max-w-sm text-center text-[11px] text-slate-400">
          AccesoMóvil SaaS · Consola Central de Operador
        </footer>
      </main>
>>>>>>> parent of d62d251 (Add files via upload)
    );
  }

  const orgsFiltradas = organizaciones.filter((org) => {
    if (filtro === "POR_VENCER") return org.license_status === "active" && calcularDiasRestantes(org.expires_at) <= 5;
    if (filtro === "TODAS") return true;
    return org.license_status === filtro;
  });

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex items-center gap-3">
<<<<<<< HEAD
<<<<<<< HEAD
<<<<<<< HEAD
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-xs font-bold text-white">SaaS</div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Panel Maestro de Organizaciones</h1>
              <p className="text-xs text-slate-500">Habilitación de licencias, edición de días por plan y branding por empresa</p>
=======
=======
>>>>>>> parent of d62d251 (Add files via upload)
=======
>>>>>>> parent of d62d251 (Add files via upload)
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              SaaS
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Panel Maestro de Organizaciones</h1>
              <p className="text-xs text-slate-500">
                Planes comerciales, activación de licencias, branding por empresa y mensajes personalizables
              </p>
>>>>>>> parent of d62d251 (Add files via upload)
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
<<<<<<< HEAD
            <button onClick={() => setMostrarAlta((v) => !v)} className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">
=======
            <button
              onClick={() => setMostrarAlta((v) => !v)}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
>>>>>>> parent of d62d251 (Add files via upload)
              {mostrarAlta ? "Cerrar Formulario" : "+ Nueva Empresa"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900">{error}</div>}
        {mensaje && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">{mensaje}</div>}

<<<<<<< HEAD
<<<<<<< HEAD
<<<<<<< HEAD
        {mostrarCatalogoPlanes && <CatalogoPlanesMaestro />}

=======
=======
>>>>>>> parent of d62d251 (Add files via upload)
=======
>>>>>>> parent of d62d251 (Add files via upload)
        {/* Catálogo visible de los 3 planes comerciales */}
        {mostrarCatalogoPlanes && (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Object.values(CATALOGO_PLANES).map((plan) => (
              <div
                key={plan.id}
                className={`rounded-2xl border p-5 bg-white shadow-sm ${
                  plan.destacado ? "border-slate-900 ring-1 ring-slate-900/10" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">{plan.nombre}</h2>
                  {plan.destacado && (
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                      Más elegido
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">{plan.descripcion}</p>
                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700">
                  <p>
                    <strong>Sucursales activas:</strong> hasta {plan.max_sucursales}
                  </p>
                  <p>
                    <strong>Colaboradores activos:</strong> hasta {plan.max_empleados}
                  </p>
                  <p>
                    <strong>Ciclo base:</strong> {plan.dias_ciclo} días
                  </p>
                  <p>
                    <strong>Setup inicial:</strong> {plan.setup_multiplicador}
                  </p>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Formulario de Alta de Organización */}
<<<<<<< HEAD
<<<<<<< HEAD
>>>>>>> parent of d62d251 (Add files via upload)
=======
>>>>>>> parent of d62d251 (Add files via upload)
=======
>>>>>>> parent of d62d251 (Add files via upload)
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
<<<<<<< HEAD
<<<<<<< HEAD
<<<<<<< HEAD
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
=======
=======
>>>>>>> parent of d62d251 (Add files via upload)
=======
>>>>>>> parent of d62d251 (Add files via upload)

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nombre comercial *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Distribuidora Norte SRL"
                  value={nombreOrg}
                  onChange={(e) => {
                    setNombreOrg(e.target.value);
                    setSlugOrg(
                      e.target.value
                        .toLowerCase()
                        .normalize("NFD")
                        .replace(/[̀-ͯ]/g, "")
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-+|-+$/g, "")
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Identificador (slug) *</label>
                <input
                  type="text"
                  required
                  placeholder="distribuidora-norte"
                  value={slugOrg}
                  onChange={(e) => setSlugOrg(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Plan adquirido</label>
                <select
                  value={planOrg}
                  onChange={(e) => handlePlanChange(e.target.value as PlanKey)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="inicial">Plan Inicial (1 suc / 15 emp)</option>
                  <option value="crecimiento">Plan Crecimiento (3 suc / 45 emp)</option>
                  <option value="empresa">Plan Empresa (8 suc / 120 emp)</option>
                  <option value="custom">A medida (Custom)</option>
                </select>
              </div>
>>>>>>> parent of d62d251 (Add files via upload)
            </div>
            <div className="flex justify-end gap-2">
<<<<<<< HEAD
              <button type="submit" disabled={isPending} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">Crear Empresa</button>
=======
              <button
                type="button"
                onClick={() => setMostrarAlta(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isPending ? "Guardando..." : "Crear Empresa y Activar"}
              </button>
>>>>>>> parent of d62d251 (Add files via upload)
            </div>
          </form>
        )}

<<<<<<< HEAD
<<<<<<< HEAD
<<<<<<< HEAD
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
=======
=======
>>>>>>> parent of d62d251 (Add files via upload)
=======
>>>>>>> parent of d62d251 (Add files via upload)
        {/* Edición de Plan, Cupos y Días de Ciclo */}
        {editandoPlan && (
          <form
            onSubmit={handleGuardarPlanYCupos}
            className="space-y-4 rounded-2xl border border-slate-300 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900">
                Plan y Cupos: {editandoPlan.nombre}
              </p>
              <button
                type="button"
                onClick={() => setEditandoPlan(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Cerrar ✕
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Plan</label>
                <select
                  value={editandoPlan.plan_id}
                  onChange={(e) => {
                    const p = e.target.value as PlanKey;
                    if (p !== "custom") {
                      const def = CATALOGO_PLANES[p];
                      setEditandoPlan({
                        ...editandoPlan,
                        plan_id: p,
                        max_sucursales: def.max_sucursales,
                        max_empleados: def.max_empleados,
                        billing_cycle_days: def.dias_ciclo,
                      });
                    } else {
                      setEditandoPlan({ ...editandoPlan, plan_id: p });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="inicial">Plan Inicial</option>
                  <option value="crecimiento">Plan Crecimiento</option>
                  <option value="empresa">Plan Empresa</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Max Sucursales</label>
                <input
                  type="number"
                  min={1}
                  value={editandoPlan.max_sucursales}
                  onChange={(e) =>
                    setEditandoPlan({ ...editandoPlan, max_sucursales: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Max Empleados</label>
                <input
                  type="number"
                  min={1}
                  value={editandoPlan.max_empleados}
                  onChange={(e) =>
                    setEditandoPlan({ ...editandoPlan, max_empleados: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Días del ciclo del plan</label>
                <input
                  type="number"
                  min={1}
                  value={editandoPlan.billing_cycle_days}
                  onChange={(e) =>
                    setEditandoPlan({ ...editandoPlan, billing_cycle_days: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Guardar Cambios de Plan
              </button>
>>>>>>> parent of d62d251 (Add files via upload)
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
<<<<<<< HEAD
              <button type="submit" disabled={isPending} className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">Guardar Configuración</button>
=======
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Guardar Configuración de Empresa
              </button>
>>>>>>> parent of d62d251 (Add files via upload)
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-2">
<<<<<<< HEAD
          {([
            ["TODAS", `Todas (${organizaciones.length})`],
            ["POR_VENCER", "Por vencer (≤ 5 días)"],
            ["active", "Activas"],
            ["grace_period", "En gracia"],
            ["suspended", "Suspendidas"],
          ] as [FiltroEstado, string][]).map(([key, label]) => (
            <button key={key} onClick={() => setFiltro(key)} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${filtro === key ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"}`}>
=======
          {(
            [
              ["TODAS", `Todas (${organizaciones.length})`],
              ["POR_VENCER", "Por vencer (≤ 5 días)"],
              ["active", "Activas"],
              ["grace_period", "En período de gracia"],
              ["suspended", "Suspendidas"],
            ] as [FiltroEstado, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFiltro(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                filtro === key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
>>>>>>> parent of d62d251 (Add files via upload)
              {label}
            </button>
          ))}
        </div>

<<<<<<< HEAD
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
=======
        {/* Tabla de Organizaciones */}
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
              {orgsFiltradas.map((org) => {
                const expDate = new Date(org.expires_at);
                const diasRestantes = Math.ceil((expDate.getTime() - ahoraMs) / 86400000);
                const fechaFmt = expDate.toLocaleDateString("es-AR", {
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
                            className="h-7 w-7 rounded object-contain border border-slate-200 bg-white"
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
                      <p>
                        Suc: <strong>{org.sucursales_activas}</strong>/{org.max_sucursales}
                      </p>
                      <p>
                        Emp: <strong>{org.empleados_activos}</strong>/{org.max_empleados}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {org.license_status !== "active" && (
                          <button
                            onClick={() => handleCambiarEstado(org, "active")}
                            disabled={isPending}
                            className="rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                            title="Activar manteniendo días restantes del plan"
                          >
                            Activar
                          </button>
                        )}
                        <button
                          onClick={() => handleRenovarCiclo(org)}
                          disabled={isPending}
                          className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                          title={`Sumar nuevo ciclo de ${org.billing_cycle_days} días`}
                        >
                          Renovar (+{org.billing_cycle_days}d)
                        </button>
                        {org.license_status !== "grace_period" && (
                          <button
                            onClick={() => handleCambiarEstado(org, "grace_period")}
                            disabled={isPending}
                            className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                          >
                            Gracia
                          </button>
                        )}
                        {org.license_status !== "suspended" && (
                          <button
                            onClick={() => handleCambiarEstado(org, "suspended")}
                            disabled={isPending}
                            className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-900 hover:bg-rose-100"
                          >
                            Suspender
                          </button>
                        )}
                        <button
                          onClick={() =>
                            setEditandoPlan({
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
                          Plan
                        </button>
                        <button
                          onClick={() =>
                            setEditandoConfig({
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

              {orgsFiltradas.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                    No hay organizaciones en este filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
>>>>>>> parent of d62d251 (Add files via upload)
      </div>
    </main>
  );
}
