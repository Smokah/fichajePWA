"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { obtenerDatosAdministrativos, type AdminSession } from "../actions/admin";
import { obtenerKioscosTelemetria, type KioscoTelemetria } from "../actions/kiosk-heartbeat-telemetry";
import { ReportesTab } from "@/components/panel/ReportesTab";
import { RegistrosTab } from "@/components/panel/RegistrosTab";
import { SucursalesEmpleadosTab } from "@/components/panel/SucursalesEmpleadosTab";
import { UsuariosAdminTab } from "@/components/panel/UsuariosAdminTab";
import { ConfiguracionEmpresaTab } from "@/components/panel/ConfiguracionEmpresaTab";
import { ResumenKpisPanel } from "@/components/panel/ResumenKpisPanel";
import { NavegacionPanel, type TabPanelKey } from "@/components/panel/NavegacionPanel";
import { MonitorKioscosPanel } from "@/components/MonitorKioscosPanel";
import { QrsOfflinePanel } from "@/components/panel/QrsOfflinePanel";
import { AyudaYDemoButtons } from "@/components/AyudaYDemo";
import { GuardiaLicencia, type OrganizacionLicencia } from "@/components/GuardiaLicencia";
import { BrandHeader } from "@/components/BrandHeader";
import { TarjetaAccesoPin } from "@/components/ui/TarjetaAccesoPin";
import { normalizarErrorApp } from "@/lib/errores";

function getFechaArgentinaISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function PanelAdministrativo() {
  const [identificador, setIdentificador] = useState("");
  const [pin, setPin] = useState("");
  const [session, setSession] = useState<AdminSession | null>(null);
  const [organizacion, setOrganizacion] = useState<OrganizacionLicencia | null>(null);
  const [orgFiltroGlobal, setOrgFiltroGlobal] = useState("TODAS");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabPanelKey>("reportes");

  const hoy = getFechaArgentinaISO();
  const [fechaDesde, setFechaDesde] = useState(`${hoy.slice(0, 8)}01`);
  const [fechaHasta, setFechaHasta] = useState(hoy);
  const [sucursalFiltro, setSucursalFiltro] = useState("TODAS");

  const [datos, setDatos] = useState<{
    sucursales: any[];
    empleados: any[];
    fichajes: any[];
    usuariosAdmin: any[];
  } | null>(null);

  const [kioscos, setKioscos] = useState<KioscoTelemetria[]>([]);
  const [cargandoKioscos, setCargandoKioscos] = useState(false);
  const [isPending, startTransition] = useTransition();

  const colorPrimario = organizacion?.branding?.color_primario || "#0f766e";
  const colorSecundario = (organizacion?.branding as any)?.color_secundario || "#0f172a";

  const cerrarSesion = () => {
    setSession(null);
    setDatos(null);
    setOrganizacion(null);
    setKioscos([]);
    setPin("");
    setError("");
  };

  const refrescarKioscos = useCallback(
    async (_orgOverride?: string) => {
      if (!pin) return;
      try {
        setCargandoKioscos(true);
        const orgScope =
          _orgOverride ?? (orgFiltroGlobal !== "TODAS" ? orgFiltroGlobal : organizacion?.id);
        const lista = await obtenerKioscosTelemetria(orgScope);
        setKioscos(lista);
      } catch (err) {
        console.warn("[panel:kioscos]", normalizarErrorApp(err, "telemetria_kioscos").mensaje);
      } finally {
        setCargandoKioscos(false);
      }
    },
    [pin, orgFiltroGlobal, organizacion?.id]
  );

  const cargarDatos = (desde = fechaDesde, hasta = fechaHasta, suc = sucursalFiltro) => {
    startTransition(async () => {
      try {
        setError("");
        const res = await obtenerDatosAdministrativos(
          { identificador, pin },
          { fechaDesde: desde, fechaHasta: hasta, sucursalId: suc === "TODAS" ? null : Number(suc) }
        );
        setSession(res.session);
        setOrganizacion(res.organizacion ?? null);
        setDatos({
          sucursales: res.sucursales,
          empleados: res.empleados,
          fichajes: res.fichajes,
          usuariosAdmin: res.usuariosAdmin,
        });
        refrescarKioscos(res.organizacion?.id);
      } catch (e) {
        const infoErr = normalizarErrorApp(e, "login_panel");
        setError(`${infoErr.titulo}: ${infoErr.mensaje}`);
      }
    });
  };

  useEffect(() => {
    if (!session || !datos) return;
    const timer = setInterval(() => refrescarKioscos(), 20_000);
    return () => clearInterval(timer);
  }, [session, datos, refrescarKioscos]);

  if (!session || !datos) {
    return (
      <TarjetaAccesoPin
        titulo="Consola Administrativa"
        descripcion="Dirección General: ingresar únicamente PIN maestro. Operadores RRHH: ingresar correo y PIN asignado."
        enlaceVolverHref="/"
        enlaceVolverTexto="Terminal de Fichaje"
        etiquetaCabecera="totesh.com · Administración"
        identificador={identificador}
        pin={pin}
        onCambiarIdentificador={setIdentificador}
        onCambiarPin={setPin}
        onEnviar={() => cargarDatos()}
        cargando={isPending}
        error={error}
        textoBoton="Iniciar Sesión"
        placeholderCorreo="Opcional para Dirección General"
      />
    );
  }

  const esSuperadminGlobal = session.rol === "superadmin" && session.organization_id === null;
  const kioscosVisibles =
    sucursalFiltro === "TODAS" || session.sucursal_id
      ? kioscos
      : kioscos.filter((k) => String(k.sucursal_id) === String(sucursalFiltro));

  const kioscosOnline = kioscosVisibles.filter((k) => k.is_online).length;
  const instanciasActivas = kioscosVisibles.reduce(
    (acc, k) => acc + (k.active_instances ?? (k.is_online ? 1 : 0)),
    0
  );
  const qrsOfflinePendientes = kioscosVisibles.reduce(
    (acc, k) => acc + (k.pending_offline_qrs ?? 0),
    0
  );

  return (
    <main className="min-h-screen bg-slate-50">
      <GuardiaLicencia org={esSuperadminGlobal ? null : organizacion} modo="admin" onCerrarSesion={cerrarSesion}>
        <div className="h-1.5 w-full print:hidden" style={{ backgroundColor: colorPrimario }} />

        <header className="border-b border-slate-200 bg-white print:border-none">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
            <BrandHeader
              orgNombre={organizacion?.nombre ?? "Tote's · totesh.com"}
              branding={organizacion?.branding}
              subtitulo={session.nombre}
              badgeText={session.rol}
            />
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {esSuperadminGlobal && (
                <Link href="/maestro" className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100">
                  Panel Maestro
                </Link>
              )}
              <Link href={organizacion?.slug ? `/?org=${organizacion.slug}` : "/"} target="_blank" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                Terminal ↗
              </Link>
              <Link href="/operador" className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100">
                Monitor En Vivo
              </Link>
              <AyudaYDemoButtons />
              <button onClick={() => cargarDatos()} disabled={isPending} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                {isPending ? "Actualizando..." : "Sincronizar"}
              </button>
              <button onClick={cerrarSesion} style={{ backgroundColor: colorSecundario }} className="rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90">
                Cerrar Sesión
              </button>
            </div>
          </div>

          <NavegacionPanel
            tab={tab}
            onCambiarTab={setTab}
            totalFichajes={datos.fichajes.length}
            totalEmpleados={datos.empleados.length}
            instanciasActivas={instanciasActivas}
            rol={session.rol}
            tieneOrganizacion={Boolean(organizacion)}
            colorPrimario={colorPrimario}
          />
        </header>

        <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-8">
          {tab !== "empresa" && (
            <ResumenKpisPanel
              totalEmpleados={datos.empleados.length}
              totalSucursales={datos.sucursales.length}
              totalFichajes={datos.fichajes.length}
              kioscosOnline={kioscosOnline}
              instanciasActivas={instanciasActivas}
              qrsOfflinePendientes={qrsOfflinePendientes}
              colorPrimario={colorPrimario}
            />
          )}

          {(tab === "reportes" || tab === "registros" || tab === "terminales") && (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm print:hidden">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Desde</label>
                <input type="date" value={fechaDesde} onChange={(e) => { setFechaDesde(e.target.value); cargarDatos(e.target.value, fechaHasta, sucursalFiltro); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Hasta</label>
                <input type="date" value={fechaHasta} onChange={(e) => { setFechaHasta(e.target.value); cargarDatos(fechaDesde, e.target.value, sucursalFiltro); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none" />
              </div>
              {!session.sucursal_id && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Sucursal</label>
                  <select value={sucursalFiltro} onChange={(e) => { setSucursalFiltro(e.target.value); cargarDatos(fechaDesde, fechaHasta, e.target.value); }} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none">
                    <option value="TODAS">Todas las sucursales</option>
                    {datos.sucursales.map((s) => (
                      <option key={s.id} value={String(s.id)}>{s.nombre}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {tab === "reportes" && <ReportesTab fichajes={datos.fichajes} totalEmpleados={datos.empleados.length} rangoFechas={{ desde: fechaDesde, hasta: fechaHasta }} />}
          {tab === "registros" && <RegistrosTab credenciales={{ identificador, pin }} fichajes={datos.fichajes} empleados={datos.empleados} onRefresh={() => cargarDatos()} />}
          {tab === "sucursales" && <SucursalesEmpleadosTab credenciales={{ identificador, pin }} sucursales={datos.sucursales} empleados={datos.empleados} onRefresh={() => cargarDatos()} />}
          {tab === "terminales" && (
            <div className="space-y-5">
              <MonitorKioscosPanel kioscos={kioscosVisibles} cargando={cargandoKioscos} onActualizar={() => refrescarKioscos()} />
              <QrsOfflinePanel sucursalId={sucursalFiltro === "TODAS" ? null : Number(sucursalFiltro)} operadorNombre={session.nombre} />
            </div>
          )}
          {tab === "admins" && (session.rol === "superadmin" || session.rol === "administrativo") && (
            <UsuariosAdminTab credenciales={{ identificador, pin }} usuariosAdmin={datos.usuariosAdmin} sucursales={datos.sucursales} onRefresh={() => cargarDatos()} />
          )}
          {tab === "empresa" && organizacion && (
            <ConfiguracionEmpresaTab credenciales={{ identificador, pin }} organizacion={organizacion} onRefresh={() => cargarDatos()} />
          )}
        </div>
      </GuardiaLicencia>
    </main>
  );
}
