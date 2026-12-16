"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  listarOrganizacionesMaestro,
  crearOrganizacionMaestro,
  renovarLicenciaMaestro,
  cambiarEstadoLicenciaMaestro,
  actualizarCuposMaestro,
  type OrganizacionMaestro,
  type PlanKey,
  type LicenseStatus,
} from "../actions/maestro";

type FiltroEstado = "TODAS" | "POR_VENCER" | "active" | "grace_period" | "suspended";

export default function PanelMaestroPage() {
  const [identificador, setIdentificador] = useState("");
  const [pin, setPin] = useState("");
  const [autenticado, setAutenticado] = useState(false);
  const [organizaciones, setOrganizaciones] = useState<OrganizacionMaestro[]>([]);
  const [filtro, setFiltro] = useState<FiltroEstado>("TODAS");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  // Formulario de alta de nueva organización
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

  // Modal / edición rápida de cupos
  const [editandoCupos, setEditandoCupos] = useState<{
    id: string;
    nombre: string;
    max_sucursales: number;
    max_empleados: number;
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  const cargarOrganizaciones = () => {
    startTransition(async () => {
      try {
        setError("");
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
        setAutenticado(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo autenticar como Superadmin.");
      }
    });
  };

  const handlePlanChange = (nuevoPlan: PlanKey) => {
    setPlanOrg(nuevoPlan);
    if (nuevoPlan === "inicial") {
      setMaxSucCustom(1);
      setMaxEmpCustom(15);
    } else if (nuevoPlan === "crecimiento") {
      setMaxSucCustom(3);
      setMaxEmpCustom(45);
    } else if (nuevoPlan === "empresa") {
      setMaxSucCustom(8);
      setMaxEmpCustom(120);
    }
  };

  const handleCrearOrganizacion = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await crearOrganizacionMaestro(
          { identificador, pin },
          {
            nombre: nombreOrg,
            slug: slugOrg,
            plan: planOrg,
            max_sucursales: maxSucCustom,
            max_empleados: maxEmpCustom,
            dias_vigencia: diasVigencia,
            sucursal_inicial: sucursalInicial,
            admin_nombre: adminNombre,
            admin_email: adminEmail,
            admin_pin: adminPin,
          }
        );
        setMensaje(`Organización "${nombreOrg}" creada y activada.`);
        setNombreOrg("");
        setSlugOrg("");
        setAdminNombre("");
        setAdminEmail("");
        setAdminPin("");
        setMostrarAlta(false);
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error creando organización.");
      }
    });
  };

  const handleRenovar = (org: OrganizacionMaestro, dias = 30) => {
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await renovarLicenciaMaestro({ identificador, pin }, org.id, dias);
        setMensaje(`Licencia de "${org.nombre}" renovada +${dias} días.`);
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error renovando licencia.");
      }
    });
  };

  const handleCambiarEstado = (org: OrganizacionMaestro, estado: LicenseStatus) => {
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await cambiarEstadoLicenciaMaestro({ identificador, pin }, org.id, estado);
        setMensaje(`Estado de "${org.nombre}" actualizado a ${estado}.`);
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error actualizando estado.");
      }
    });
  };

  const handleGuardarCupos = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoCupos) return;
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await actualizarCuposMaestro(
          { identificador, pin },
          editandoCupos.id,
          editandoCupos.max_sucursales,
          editandoCupos.max_empleados
        );
        setMensaje(`Cupos de "${editandoCupos.nombre}" actualizados.`);
        setEditandoCupos(null);
        const lista = await listarOrganizacionesMaestro({ identificador, pin });
        setOrganizaciones(lista);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error actualizando cupos.");
      }
    });
  };

  if (!autenticado) {
    return (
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
                Ingresá tu usuario Superadmin global o PIN maestro para gestionar clientes y abonos.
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
    );
  }

  const ahoraMs = Date.now();
  const orgsFiltradas = organizaciones.filter((org) => {
    const dias = Math.ceil((new Date(org.expires_at).getTime() - ahoraMs) / 86400000);
    if (filtro === "POR_VENCER") return org.license_status === "active" && dias <= 5;
    if (filtro === "active") return org.license_status === "active";
    if (filtro === "grace_period") return org.license_status === "grace_period";
    if (filtro === "suspended") return org.license_status === "suspended";
    return true;
  });

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              SaaS
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Panel Maestro de Organizaciones</h1>
              <p className="text-xs text-slate-500">
                Gestión de planes, vencimientos, períodos de gracia y cupos activos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/panel"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Panel Operativo
            </Link>
            <button
              onClick={cargarOrganizaciones}
              disabled={isPending}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {isPending ? "Actualizando..." : "Actualizar"}
            </button>
            <button
              onClick={() => setMostrarAlta((v) => !v)}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {mostrarAlta ? "Cerrar Formulario" : "+ Nueva Empresa"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900">
            {error}
          </div>
        )}
        {mensaje && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
            {mensaje}
          </div>
        )}

        {/* Formulario de Alta de Organización */}
        {mostrarAlta && (
          <form
            onSubmit={handleCrearOrganizacion}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-sm font-semibold text-slate-900">Alta de Nueva Empresa Cliente</h2>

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
                <label className="mb-1 block text-xs font-medium text-slate-700">Plan contratado</label>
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
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tope sucursales activas</label>
                <input
                  type="number"
                  min={1}
                  value={maxSucCustom}
                  onChange={(e) => setMaxSucCustom(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tope empleados activos</label>
                <input
                  type="number"
                  min={1}
                  value={maxEmpCustom}
                  onChange={(e) => setMaxEmpCustom(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Días de vigencia inicial</label>
                <input
                  type="number"
                  min={1}
                  value={diasVigencia}
                  onChange={(e) => setDiasVigencia(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Sucursal inicial</label>
                <input
                  type="text"
                  value={sucursalInicial}
                  onChange={(e) => setSucursalInicial(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Primer Administrador del Cliente (opcional)
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <input
                  type="text"
                  placeholder="Nombre del responsable"
                  value={adminNombre}
                  onChange={(e) => setAdminNombre(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  placeholder="Correo de acceso al panel"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="PIN (4 a 8 dígitos)"
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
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
            </div>
          </form>
        )}

        {/* Modal edición de cupos */}
        {editandoCupos && (
          <form
            onSubmit={handleGuardarCupos}
            className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-300 bg-white p-4 shadow-sm"
          >
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Ajustar cupos: {editandoCupos.nombre}
              </p>
              <p className="text-[11px] text-slate-500">
                Los topes deben ser mayores o iguales a los activos actuales.
              </p>
            </div>
            <div className="flex items-end gap-3">
              <div>
                <label className="block text-[11px] text-slate-600">Max Sucursales</label>
                <input
                  type="number"
                  min={1}
                  value={editandoCupos.max_sucursales}
                  onChange={(e) =>
                    setEditandoCupos({ ...editandoCupos, max_sucursales: Number(e.target.value) })
                  }
                  className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600">Max Empleados</label>
                <input
                  type="number"
                  min={1}
                  value={editandoCupos.max_empleados}
                  onChange={(e) =>
                    setEditandoCupos({ ...editandoCupos, max_empleados: Number(e.target.value) })
                  }
                  className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditandoCupos(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
              >
                Cerrar
              </button>
            </div>
          </form>
        )}

        {/* Filtros rápidos */}
        <div className="flex flex-wrap gap-2">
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
              {label}
            </button>
          ))}
        </div>

        {/* Tabla de Organizaciones */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Organización</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Vencimiento</th>
                <th className="px-4 py-3">Sucursales</th>
                <th className="px-4 py-3">Empleados</th>
                <th className="px-4 py-3 text-right">Acciones de Licencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orgsFiltradas.map((org) => {
                const expDate = new Date(org.expires_at);
                const diasRestantes = Math.ceil((expDate.getTime() - ahoraMs) / 86400000);
                const fechaFmt = expDate.toLocaleDateString("es-AR", {
                  timeZone: "America/Argentina/Tucuman",
                });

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
                      <p className="font-semibold text-slate-900">{org.nombre}</p>
                      <p className="font-mono text-[11px] text-slate-500">{org.slug}</p>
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
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {org.sucursales_activas} / {org.max_sucursales}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {org.empleados_activos} / {org.max_empleados}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          onClick={() => handleRenovar(org, 30)}
                          disabled={isPending}
                          className="rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                        >
                          +30d Activar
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
                            setEditandoCupos({
                              id: org.id,
                              nombre: org.nombre,
                              max_sucursales: org.max_sucursales,
                              max_empleados: org.max_empleados,
                            })
                          }
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Cupos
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
      </div>
    </main>
  );
}
