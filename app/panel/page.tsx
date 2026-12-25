"use client";

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { obtenerDatosAdministrativos, type AdminSession } from '../actions/admin';
import {
  obtenerKioscosTelemetria,
  type KioscoTelemetria,
} from '../actions/kiosk-heartbeat-telemetry';
import { ReportesTab } from '@/components/panel/ReportesTab';
import { RegistrosTab } from '@/components/panel/RegistrosTab';
import { SucursalesEmpleadosTab } from '@/components/panel/SucursalesEmpleadosTab';
import { UsuariosAdminTab } from '@/components/panel/UsuariosAdminTab';
import { ConfiguracionEmpresaTab } from '@/components/panel/ConfiguracionEmpresaTab';
import { MonitorKioscosPanel } from '@/components/MonitorKioscosPanel';
import { QrsOfflinePanel } from '@/components/panel/QrsOfflinePanel';
import { AyudaYDemoButtons } from '@/components/AyudaYDemo';
import { GuardiaLicencia, type OrganizacionLicencia } from '@/components/GuardiaLicencia';
import { BrandHeader } from '@/components/BrandHeader';
import { normalizarErrorApp } from '@/lib/errores';

type TabKey = 'reportes' | 'registros' | 'sucursales' | 'terminales' | 'admins' | 'empresa';

function getFechaArgentinaISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export default function PanelAdministrativo() {
  const [identificador, setIdentificador] = useState('');
  const [pin, setPin] = useState('');
  const [session, setSession] = useState<AdminSession | null>(null);
  const [organizacion, setOrganizacion] = useState<OrganizacionLicencia | null>(null);
  const [organizacionesDisponibles, setOrganizacionesDisponibles] = useState<OrganizacionLicencia[]>([]);
  const [orgFiltroGlobal, setOrgFiltroGlobal] = useState('TODAS');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TabKey>('reportes');

  const hoy = getFechaArgentinaISO();
  const inicioMes = `${hoy.slice(0, 8)}01`;
  const [fechaDesde, setFechaDesde] = useState(inicioMes);
  const [fechaHasta, setFechaHasta] = useState(hoy);
  const [sucursalFiltro, setSucursalFiltro] = useState('TODAS');

  const [datos, setDatos] = useState<{
    sucursales: any[];
    empleados: any[];
    fichajes: any[];
    usuariosAdmin: any[];
  } | null>(null);

  const [kioscos, setKioscos] = useState<KioscoTelemetria[]>([]);
  const [cargandoKioscos, setCargandoKioscos] = useState(false);

  const [isPending, startTransition] = useTransition();

  // Paleta por defecto acorde a www.totesh.com (teal confiable + slate limpio), respetando branding por empresa
  const colorPrimario = organizacion?.branding?.color_primario || '#0f766e';
  const colorSecundario = (organizacion?.branding as any)?.color_secundario || '#0f172a';

  const cerrarSesion = () => {
    setSession(null);
    setOrganizacion(null);
    setOrganizacionesDisponibles([]);
    setOrgFiltroGlobal('TODAS');
    setKioscos([]);
    setDatos(null);
    setPin('');
  };

  const refrescarKioscos = useCallback(
    async (
      _credId = identificador,
      _credPin = pin,
      orgFiltro = orgFiltroGlobal,
      orgIdActual?: string | null
    ) => {
      if (!_credPin) return;
      setCargandoKioscos(true);
      try {
        const orgScope =
          orgFiltro && orgFiltro !== 'TODAS'
            ? orgFiltro
            : orgIdActual ?? organizacion?.id ?? null;
        const estadoKioscos = await obtenerKioscosTelemetria(orgScope);
        setKioscos(estadoKioscos);
      } catch {
        // evitar romper el panel si falla consulta de telemetría
      } finally {
        setCargandoKioscos(false);
      }
    },
    [identificador, pin, orgFiltroGlobal, organizacion?.id]
  );

  const cargarDatos = (
    customDesde = fechaDesde,
    customHasta = fechaHasta,
    customSuc = sucursalFiltro,
    customOrg = orgFiltroGlobal
  ) => {
    startTransition(async () => {
      try {
        setError('');
        const res = await obtenerDatosAdministrativos(
          { identificador, pin },
          {
            fechaDesde: customDesde,
            fechaHasta: customHasta,
            sucursalId: customSuc,
            organizationIdFiltro: customOrg,
          }
        );
        setSession(res.session);
        setOrganizacion(res.organizacion ?? null);
        setOrganizacionesDisponibles(res.organizacionesDisponibles ?? []);
        setDatos({
          sucursales: res.sucursales,
          empleados: res.empleados,
          fichajes: res.fichajes,
          usuariosAdmin: res.usuariosAdmin,
        });
        await refrescarKioscos(
          identificador,
          pin,
          customOrg,
          res.organizacion?.id ?? res.session?.organization_id ?? null
        );
      } catch (e) {
        const infoErr = normalizarErrorApp(e, 'login_panel');
        setError(`${infoErr.titulo}: ${infoErr.mensaje}`);
      }
    });
  };

  useEffect(() => {
    if (!session || !datos) return;
    const timer = setInterval(() => {
      refrescarKioscos(
        identificador,
        pin,
        orgFiltroGlobal,
        organizacion?.id ?? session.organization_id ?? null
      );
    }, 30_000);
    return () => clearInterval(timer);
  }, [session, datos, identificador, pin, orgFiltroGlobal, organizacion?.id, refrescarKioscos]);

  if (!session || !datos) {
    return (
      <main className="flex min-h-screen flex-col justify-between bg-slate-50 px-5 py-6">
        <header className="mx-auto flex w-full max-w-md items-center justify-between border-b border-slate-200 pb-4">
          <Link href="/" className="text-xs font-semibold text-teal-700 hover:text-teal-900">
            ← Terminal de Fichaje
          </Link>
          <span className="text-xs font-semibold text-slate-400">totesh.com · Administración</span>
        </header>

        <section className="mx-auto my-auto w-full max-w-md">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="h-1.5 w-full bg-teal-700" />
            <div className="space-y-6 p-7">
              <div className="border-b border-slate-100 pb-4">
                <h1 className="text-xl font-bold text-slate-900">Consola Administrativa</h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Dirección General: ingresar únicamente PIN maestro.<br />
                  Operadores RRHH: ingresar correo y PIN asignado.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Correo del operador
                  </label>
                  <input
                    type="email"
                    placeholder="Opcional para Dirección General"
                    value={identificador}
                    onChange={(e) => setIdentificador(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    PIN de seguridad
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="••••"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && cargarDatos()}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>

              <button
                onClick={() => cargarDatos()}
                disabled={isPending}
                className="w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50"
              >
                {isPending ? 'Verificando...' : 'Iniciar Sesión'}
              </button>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-900">
                  {error}
                </div>
              )}
            </div>
          </div>
        </section>

        <footer className="mx-auto w-full max-w-md text-center text-[11px] text-slate-400">
          Tote&apos;s · totesh.com · Gestión de Tiempo y Asistencia
        </footer>
      </main>
    );
  }

  const esSuperadminGlobal = session.rol === 'superadmin' && session.organization_id === null;
  const kioscosVisibles =
    sucursalFiltro === 'TODAS' || session.sucursal_id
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
        {/* Barra superior de identidad de marca */}
        <div
          className="h-1.5 w-full print:hidden"
          style={{ backgroundColor: colorPrimario }}
        />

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
                <Link
                  href="/maestro"
                  className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                >
                  Panel Maestro
                </Link>
              )}
              <Link
                href={organizacion?.slug ? `/?org=${organizacion.slug}` : '/'}
                target="_blank"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Abrir terminal de fichaje con la marca de esta empresa"
              >
                Terminal ↗
              </Link>
              <Link
                href="/operador"
                className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Monitor En Vivo
              </Link>
              <AyudaYDemoButtons />
              <button
                onClick={() => cargarDatos()}
                disabled={isPending}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {isPending ? 'Actualizando...' : 'Sincronizar'}
              </button>
              <button
                onClick={cerrarSesion}
                style={{ backgroundColor: colorSecundario }}
                className="rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
              >
                Cerrar Sesión
              </button>
            </div>
          </div>

          <div className="mx-auto max-w-7xl px-4 md:px-8 print:hidden">
            <nav className="-mb-px flex space-x-5 overflow-x-auto">
              {[
                { key: 'reportes' as TabKey, label: 'Resumen e Informes' },
                { key: 'registros' as TabKey, label: `Marcas (${datos.fichajes.length})` },
                { key: 'sucursales' as TabKey, label: `Personal y Sedes (${datos.empleados.length})` },
                {
                  key: 'terminales' as TabKey,
                  label: `Tótems y QR Offline (${instanciasActivas})`,
                },
                ...(session.rol === 'superadmin' || session.rol === 'administrativo'
                  ? [{ key: 'admins' as TabKey, label: 'Operadores' }]
                  : []),
                ...(organizacion && (session.rol === 'superadmin' || session.rol === 'administrativo')
                  ? [{ key: 'empresa' as TabKey, label: 'Empresa y Marca' }]
                  : []),
              ].map((item) => {
                const activo = tab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setTab(item.key)}
                    style={
                      activo
                        ? { borderBottomColor: colorPrimario, color: colorPrimario }
                        : undefined
                    }
                    className={`whitespace-nowrap border-b-2 py-3 text-xs font-semibold transition-colors ${
                      activo
                        ? ''
                        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-8">
          {/* Resumen ejecutivo (KPIs) siempre visible en tabs operativos */}
          {tab !== 'empresa' && (
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Colaboradores
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {datos.empleados.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {datos.sucursales.length} sucursal{datos.sucursales.length === 1 ? '' : 'es'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Marcas en rango
                </p>
                <p className="mt-1 text-2xl font-bold" style={{ color: colorPrimario }}>
                  {datos.fichajes.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {fechaDesde} al {fechaHasta}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('terminales')}
                className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-300"
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Tótems en línea
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {kioscosOnline}/{kioscosVisibles.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {instanciasActivas} instancia{instanciasActivas === 1 ? '' : 's'} activa{instanciasActivas === 1 ? '' : 's'}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setTab('terminales')}
                className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-amber-300"
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  QR offline pendientes
                </p>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    qrsOfflinePendientes > 0 ? 'text-amber-600' : 'text-slate-900'
                  }`}
                >
                  {qrsOfflinePendientes}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Ver y purgar en Tótems
                </p>
              </button>
            </section>
          )}

          {/* Barra de filtros */}
          {tab !== 'empresa' && (
            <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
              {esSuperadminGlobal && organizacionesDisponibles.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-teal-800">
                    Empresa (Superadmin)
                  </label>
                  <select
                    value={orgFiltroGlobal}
                    onChange={(e) => {
                      setOrgFiltroGlobal(e.target.value);
                      setSucursalFiltro('TODAS');
                      cargarDatos(fechaDesde, fechaHasta, 'TODAS', e.target.value);
                    }}
                    className="rounded-lg border border-teal-300 bg-teal-50/40 px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-teal-700 focus:outline-none"
                  >
                    <option value="TODAS">Todas las empresas (Global)</option>
                    {organizacionesDisponibles.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.branding?.nombre_fantasia || o.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Fecha desde</label>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => {
                    setFechaDesde(e.target.value);
                    cargarDatos(e.target.value, fechaHasta, sucursalFiltro);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Fecha hasta</label>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => {
                    setFechaHasta(e.target.value);
                    cargarDatos(fechaDesde, e.target.value, sucursalFiltro);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                />
              </div>
              {!session.sucursal_id && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Sucursal</label>
                  <select
                    value={sucursalFiltro}
                    onChange={(e) => {
                      setSucursalFiltro(e.target.value);
                      cargarDatos(fechaDesde, fechaHasta, e.target.value);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                  >
                    <option value="TODAS">Todas las sucursales</option>
                    {datos.sucursales.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Contenido por pestaña */}
          {tab === 'reportes' && (
            <ReportesTab
              fichajes={datos.fichajes}
              totalEmpleados={datos.empleados.length}
              rangoFechas={{ desde: fechaDesde, hasta: fechaHasta }}
            />
          )}

          {tab === 'registros' && (
            <RegistrosTab
              credenciales={{ identificador, pin }}
              fichajes={datos.fichajes}
              empleados={datos.empleados}
              onRefresh={() => cargarDatos()}
            />
          )}

          {tab === 'sucursales' && (
            <SucursalesEmpleadosTab
              credenciales={{ identificador, pin }}
              sucursales={datos.sucursales}
              empleados={datos.empleados}
              onRefresh={() => cargarDatos()}
            />
          )}

          {tab === 'terminales' && (
            <div className="space-y-5">
              <MonitorKioscosPanel
                kioscos={kioscosVisibles}
                cargando={cargandoKioscos}
                onActualizar={() => refrescarKioscos()}
              />
              <QrsOfflinePanel
                sucursalId={
                  sucursalFiltro === 'TODAS' ? null : Number(sucursalFiltro)
                }
                operadorNombre={session.nombre}
              />
            </div>
          )}

          {tab === 'admins' && (session.rol === 'superadmin' || session.rol === 'administrativo') && (
            <UsuariosAdminTab
              credenciales={{ identificador, pin }}
              usuariosAdmin={datos.usuariosAdmin}
              sucursales={datos.sucursales}
              onRefresh={() => cargarDatos()}
            />
          )}

          {tab === 'empresa' && organizacion && (
            <ConfiguracionEmpresaTab
              credenciales={{ identificador, pin }}
              organizacion={organizacion}
              onRefresh={() => cargarDatos()}
            />
          )}
        </div>
      </GuardiaLicencia>
    </main>
  );
}
