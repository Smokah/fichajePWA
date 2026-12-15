"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  obtenerEstadoOnlineColaboradores,
  type EstadoColaboradorOnline,
} from '../actions/operador';
import type { AdminSession } from '../actions/admin';


const STORAGE_WA_PLANTILLA_KEY = 'accesomovil_wa_plantilla_v1';
const PLANTILLA_WA_DEFAULT =
  'Hola {nombre}, te contacto desde Operación ({sucursal}) por disponibilidad en el turno.';

function renderPlantillaWhatsApp(
  plantilla: string,
  colab: EstadoColaboradorOnline
): string {
  const situacionTexto =
    colab.situacion === 'EN_TURNO'
      ? 'En turno'
      : colab.situacion === 'SALIO_O_DESCANSO'
      ? 'En descanso / Salió'
      : 'Sin ingreso hoy';

  return (plantilla || PLANTILLA_WA_DEFAULT)
    .replace(/\{nombre\}/gi, colab.nombre)
    .replace(/\{sucursal\}/gi, colab.sucursalActual)
    .replace(/\{situacion\}/gi, situacionTexto)
    .replace(/\{hora\}/gi, colab.ultimaMarcaHora || colab.horaEntradaActual || '');
}

function buildWhatsAppUrl(
  colab: EstadoColaboradorOnline,
  plantilla: string
): string | null {
  if (!colab.telefono) return null;
  let digits = colab.telefono.replace(/\D+/g, '');
  if (!digits) return null;
  // Normalizar teléfonos móviles argentinos si vienen locales (ej. 381xxxxxxx o 15xxxxxxx)
  if (digits.length === 10) {
    digits = `549${digits}`;
  } else if (digits.startsWith('54') && !digits.startsWith('549') && digits.length >= 12) {
    digits = `549${digits.slice(2)}`;
  }
  const mensaje = renderPlantillaWhatsApp(plantilla, colab);
  return `https://wa.me/${digits}?text=${encodeURIComponent(mensaje)}`;
}

export default function PanelOperadorEnVivo() {
  const [identificador, setIdentificador] = useState('');
  const [pin, setPin] = useState('');
  const [session, setSession] = useState<AdminSession | null>(null);
  const [error, setError] = useState('');

  const [sucursales, setSucursales] = useState<{ id: number; nombre: string }[]>([]);
  const [colaboradores, setColaboradores] = useState<EstadoColaboradorOnline[]>([]);
  const [actualizadoHora, setActualizadoHora] = useState('');

  const [filtroSituacion, setFiltroSituacion] = useState<'TODOS' | EstadoColaboradorOnline['situacion']>('EN_TURNO');
  const [filtroSucursal, setFiltroSucursal] = useState('TODAS');
  const [busqueda, setBusqueda] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [plantillaWa, setPlantillaWa] = useState(PLANTILLA_WA_DEFAULT);
  const [editandoPlantillaWa, setEditandoPlantillaWa] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_WA_PLANTILLA_KEY);
      if (saved && saved.trim()) {
        setPlantillaWa(saved);
      }
    } catch {
      // ignorar
    }
  }, []);

  const actualizarPlantillaWa = (valor: string) => {
    setPlantillaWa(valor);
    try {
      window.localStorage.setItem(STORAGE_WA_PLANTILLA_KEY, valor);
    } catch {
      // ignorar
    }
  };

  const [isPending, startTransition] = useTransition();

  const consultarEstado = useCallback(
    (silencioso = false) => {
      if (!pin.trim()) return;
      const run = async () => {
        try {
          if (!silencioso) setError('');
          const res = await obtenerEstadoOnlineColaboradores({ identificador, pin });
          setSession(res.session);
          setSucursales(res.sucursales);
          setColaboradores(res.colaboradores);
          setActualizadoHora(res.actualizadoHora);
        } catch (e) {
          if (!silencioso) {
            setError(e instanceof Error ? e.message : 'No se pudo validar el acceso del operador.');
          }
        }
      };

      if (silencioso) {
        run();
      } else {
        startTransition(run);
      }
    },
    [identificador, pin]
  );

  // Auto-actualización cada 30 segundos mientras esté abierta la pantalla del operador
  useEffect(() => {
    if (!session || !autoRefresh) return;
    const timer = setInterval(() => {
      consultarEstado(true);
    }, 30_000);
    return () => clearInterval(timer);
  }, [session, autoRefresh, consultarEstado]);

  const conteos = useMemo(() => {
    const base =
      filtroSucursal === 'TODAS'
        ? colaboradores
        : colaboradores.filter(
            (c) => c.sucursalActual === filtroSucursal || c.sucursalAsignada === filtroSucursal
          );

    return {
      enTurno: base.filter((c) => c.situacion === 'EN_TURNO').length,
      salioDescanso: base.filter((c) => c.situacion === 'SALIO_O_DESCANSO').length,
      sinIngreso: base.filter((c) => c.situacion === 'SIN_INGRESO_HOY').length,
      total: base.length,
    };
  }, [colaboradores, filtroSucursal]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return colaboradores.filter((c) => {
      if (filtroSituacion !== 'TODOS' && c.situacion !== filtroSituacion) return false;
      if (
        filtroSucursal !== 'TODAS' &&
        c.sucursalActual !== filtroSucursal &&
        c.sucursalAsignada !== filtroSucursal
      ) {
        return false;
      }
      if (q) {
        if (
          !c.nombre.toLowerCase().includes(q) &&
          !c.email.toLowerCase().includes(q) &&
          !c.sucursalActual.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [colaboradores, filtroSituacion, filtroSucursal, busqueda]);

  if (!session) {
    return (
      <main className="flex min-h-screen flex-col justify-between bg-slate-50 px-5 py-6">
        <header className="mx-auto flex w-full max-w-sm items-center justify-between border-b border-slate-200 pb-4">
          <Link href="/" className="text-xs font-medium text-slate-600 hover:text-slate-900">
            ← Portal Colaborador
          </Link>
          <span className="text-xs font-semibold text-slate-400">Monitor Operativo</span>
        </header>

        <section className="mx-auto my-auto w-full max-w-sm">
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h1 className="text-lg font-semibold text-slate-900">Personal en Turno (En Vivo)</h1>
              <p className="text-xs text-slate-500 mt-1">
                Ingresá tu usuario operador y PIN para consultar qué colaboradores están activos ahora.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Correo del operador</label>
                <input
                  type="email"
                  placeholder="operador@empresa.com (o vacío para PIN maestro)"
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">PIN de acceso</label>
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && consultarEstado(false)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => consultarEstado(false)}
              disabled={isPending}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              {isPending ? 'Ingresando...' : 'Abrir Monitor en Vivo'}
            </button>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-900">
                {error}
              </div>
            )}
          </div>
        </section>

        <footer className="mx-auto w-full max-w-sm text-center text-[11px] text-slate-400">
          AccesoMóvil · Disponibilidad Operativa en Tiempo Real
        </footer>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold tracking-wider text-white">
              AM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">Monitor de Personal en Turno</h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  En vivo
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Operador: {session.nombre} · Última lectura: {actualizadoHora} hs
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-slate-300"
              />
              Auto-actualizar (30s)
            </label>
            <button
              type="button"
              onClick={() => consultarEstado(false)}
              disabled={isPending}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {isPending ? 'Actualizando...' : 'Actualizar ahora'}
            </button>
            <Link
              href="/panel"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Panel Admin
            </Link>
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setPin('');
                setColaboradores([]);
              }}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
        {/* Tarjetas resumen clicables para filtrar rápido */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <button
            type="button"
            onClick={() => setFiltroSituacion('EN_TURNO')}
            className={`rounded-xl border p-5 text-left transition-all ${
              filtroSituacion === 'EN_TURNO'
                ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-emerald-800">En Turno Ahora</p>
            <p className="mt-2 font-mono text-3xl font-bold text-emerald-900">{conteos.enTurno}</p>
            <p className="mt-1 text-[11px] text-slate-500">Disponibles para servicio</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSituacion('SALIO_O_DESCANSO')}
            className={`rounded-xl border p-5 text-left transition-all ${
              filtroSituacion === 'SALIO_O_DESCANSO'
                ? 'border-amber-600 bg-amber-50/40 ring-1 ring-amber-600'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-amber-800">En Descanso / Salió</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900">{conteos.salioDescanso}</p>
            <p className="mt-1 text-[11px] text-slate-500">Ya registraron salida hoy</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSituacion('SIN_INGRESO_HOY')}
            className={`rounded-xl border p-5 text-left transition-all ${
              filtroSituacion === 'SIN_INGRESO_HOY'
                ? 'border-slate-900 bg-slate-100/70 ring-1 ring-slate-900'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-slate-600">Sin Ingreso Hoy</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900">{conteos.sinIngreso}</p>
            <p className="mt-1 text-[11px] text-slate-500">Entra más tarde o franco</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSituacion('TODOS')}
            className={`rounded-xl border p-5 text-left transition-all ${
              filtroSituacion === 'TODOS'
                ? 'border-slate-900 bg-slate-100/70 ring-1 ring-slate-900'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-slate-600">Dotación Total</p>
            <p className="mt-2 font-mono text-3xl font-bold text-slate-900">{conteos.total}</p>
            <p className="mt-1 text-[11px] text-slate-500">Ver toda la plantilla</p>
          </button>
        </div>

        {/* Barra de filtros */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <input
              type="text"
              placeholder="Buscar colaborador por nombre o correo..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
            />
            {!session.sucursal_id && (
              <select
                value={filtroSucursal}
                onChange={(e) => setFiltroSucursal(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                <option value="TODAS">Todas las sucursales</option>
                {sucursales.map((s) => (
                  <option key={s.id} value={s.nombre}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            )}
            <select
              value={filtroSituacion}
              onChange={(e) =>
                setFiltroSituacion(e.target.value as 'TODOS' | EstadoColaboradorOnline['situacion'])
              }
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              <option value="EN_TURNO">Solo En Turno (Disponibles)</option>
              <option value="SALIO_O_DESCANSO">En Descanso / Salió</option>
              <option value="SIN_INGRESO_HOY">Sin Ingreso Hoy (Entra más tarde / Franco)</option>
              <option value="TODOS">Todos los colaboradores</option>
            </select>
          </div>

          {/* Personalización del mensaje predefinido de WhatsApp */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Mensaje predefinido WhatsApp:</span>{' '}
                {!editandoPlantillaWa && (
                  <span className="italic text-slate-500">"{plantillaWa}"</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {editandoPlantillaWa && (
                  <button
                    type="button"
                    onClick={() => actualizarPlantillaWa(PLANTILLA_WA_DEFAULT)}
                    className="text-[11px] font-medium text-slate-500 underline hover:text-slate-800"
                  >
                    Restaurar original
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditandoPlantillaWa((prev) => !prev)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  {editandoPlantillaWa ? 'Listo' : 'Personalizar mensaje'}
                </button>
              </div>
            </div>

            {editandoPlantillaWa && (
              <div className="space-y-1.5 pt-1">
                <textarea
                  rows={2}
                  value={plantillaWa}
                  onChange={(e) => actualizarPlantillaWa(e.target.value)}
                  placeholder="Escribí el mensaje para WhatsApp..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Variables disponibles (clic para insertar):</span>
                  {['{nombre}', '{sucursal}', '{situacion}', '{hora}'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => actualizarPlantillaWa(`${plantillaWa} ${tag}`.trim())}
                      className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Tabla ejecutiva de disponibilidad */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">Colaborador</th>
                  <th className="py-3 px-3">Situación Laboral</th>
                  <th className="py-3 px-3">Sucursal</th>
                  <th className="py-3 px-3">Detalle de Horario Hoy</th>
                  <th className="py-3 px-3 text-right">Acumulado Hoy</th>
                  <th className="py-3 px-3 text-right">Contacto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                      No hay colaboradores en esta situación para los filtros elegidos.
                    </td>
                  </tr>
                ) : (
                  filtrados.map((c) => (
                    <tr key={c.empleadoId} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-slate-900">{c.nombre}</p>
                        <p className="text-xs text-slate-500">{c.email}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        {c.situacion === 'EN_TURNO' && (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            En turno
                          </span>
                        )}
                        {c.situacion === 'SALIO_O_DESCANSO' && (
                          <span className="inline-flex items-center rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                            En descanso / Salió
                          </span>
                        )}
                        {c.situacion === 'SIN_INGRESO_HOY' && (
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                            Sin ingreso hoy
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-medium text-slate-700">{c.sucursalActual}</td>
                      <td className="py-3.5 px-3 text-xs text-slate-600">
                        {c.situacion === 'EN_TURNO' && (
                          <span>
                            Ingresó a las <strong className="font-mono text-slate-900">{c.horaEntradaActual} hs</strong>{' '}
                            <span className="text-slate-400">({c.tiempoEnTurnoTexto} en curso)</span>
                          </span>
                        )}
                        {c.situacion === 'SALIO_O_DESCANSO' && (
                          <span>
                            Última salida a las <strong className="font-mono text-slate-900">{c.ultimaMarcaHora} hs</strong>
                          </span>
                        )}
                        {c.situacion === 'SIN_INGRESO_HOY' && (
                          <span className="text-slate-400">Aún no registró entrada en la jornada</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-800">
                        {c.horasAcumuladasTexto}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        {(() => {
                          const waHref = buildWhatsAppUrl(c, plantillaWa);
                          if (!waHref) {
                            return <span className="text-[11px] text-slate-400">Sin número</span>;
                          }
                          return (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              WhatsApp ↗
                            </a>
                          );
                        })()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
