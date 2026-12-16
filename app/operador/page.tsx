"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  obtenerEstadoOnlineColaboradores,
  type EstadoColaboradorOnline,
  type OrganizacionOperadorInfo,
} from '../actions/operador';
import type { AdminSession } from '../actions/admin';
import { BrandHeader } from '@/components/BrandHeader';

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
  const [organizacion, setOrganizacion] = useState<OrganizacionOperadorInfo | null>(null);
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
          setOrganizacion(res.organizacion ?? null);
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
              <h1 className="text-lg font-semibold text-slate-900">Monitor En Vivo</h1>
              <p className="text-xs text-slate-500 mt-1">
                Consultá en tiempo real quién está trabajando en cada sucursal y quién está disponible.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Correo del operador</label>
                <input
                  type="email"
                  placeholder="Opcional para Dirección General"
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">PIN de seguridad</label>
                <input
                  type="password"
                  inputMode="numeric"
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && consultarEstado()}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <button
              onClick={() => consultarEstado()}
              disabled={isPending}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              {isPending ? 'Conectando...' : 'Abrir Monitor En Vivo'}
            </button>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-medium text-rose-900">
                {error}
              </div>
            )}
          </div>
        </section>

        <footer className="mx-auto w-full max-w-sm text-center text-[11px] text-slate-400">
          AccesoMóvil Enterprise · Monitor Operativo en Tiempo Real
        </footer>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-8">
          <BrandHeader
            orgNombre={organizacion?.nombre ?? 'Monitor En Vivo'}
            branding={organizacion?.branding}
            subtitulo={`Monitor En Vivo · Actualizado ${actualizadoHora} hs`}
            badgeText={session.rol}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-slate-300"
              />
              Auto 30s
            </label>
            <button
              onClick={() => consultarEstado()}
              disabled={isPending}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {isPending ? 'Actualizando...' : 'Actualizar'}
            </button>
            <Link
              href="/panel"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Panel Admin
            </Link>
            <button
              onClick={() => {
                setSession(null);
                setOrganizacion(null);
                setPin('');
              }}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
        {/* Resumen en tiempo real */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <button
            type="button"
            onClick={() => setFiltroSituacion('EN_TURNO')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              filtroSituacion === 'EN_TURNO'
                ? 'border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-emerald-800">En Turno Ahora</p>
            <p className="mt-1 text-2xl font-bold text-emerald-950">{conteos.enTurno}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSituacion('SALIO_O_DESCANSO')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              filtroSituacion === 'SALIO_O_DESCANSO'
                ? 'border-amber-500 bg-amber-50/60 ring-1 ring-amber-500'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-amber-800">Descanso / Salió</p>
            <p className="mt-1 text-2xl font-bold text-amber-950">{conteos.salioDescanso}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSituacion('SIN_INGRESO_HOY')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              filtroSituacion === 'SIN_INGRESO_HOY'
                ? 'border-slate-900 bg-slate-100 ring-1 ring-slate-900'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-slate-600">Sin Ingreso Hoy</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{conteos.sinIngreso}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSituacion('TODOS')}
            className={`rounded-2xl border p-4 text-left transition-all ${
              filtroSituacion === 'TODOS'
                ? 'border-slate-900 bg-slate-100 ring-1 ring-slate-900'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xs font-medium text-slate-600">Dotación Total</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{conteos.total}</p>
          </button>
        </div>

        {/* Barra de filtros y plantilla WhatsApp */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={filtroSucursal}
                onChange={(e) => setFiltroSucursal(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
              >
                <option value="TODAS">Todas las sucursales</option>
                {sucursales.map((s) => (
                  <option key={s.id} value={s.nombre}>
                    {s.nombre}
                  </option>
                ))}
              </select>

              <input
                type="search"
                placeholder="Buscar colaborador..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-56 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={() => setEditandoPlantillaWa((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {editandoPlantillaWa ? 'Ocultar mensaje WhatsApp' : 'Personalizar WhatsApp'}
            </button>
          </div>

          {editandoPlantillaWa && (
            <div className="border-t border-slate-100 pt-3 space-y-1.5">
              <label className="block text-[11px] font-medium text-slate-600">
                Plantilla WhatsApp (variables: {'{nombre}'}, {'{sucursal}'}, {'{situacion}'}, {'{hora}'})
              </label>
              <input
                type="text"
                value={plantillaWa}
                onChange={(e) => actualizarPlantillaWa(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
          )}
        </div>

        {/* Listado en vivo */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Colaborador</th>
                <th className="px-4 py-3">Sucursal</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Última Marca</th>
                <th className="px-4 py-3 text-right">Contacto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtrados.map((c) => {
                const waUrl = buildWhatsAppUrl(c, plantillaWa);
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{c.nombre}</p>
                      <p className="text-[11px] text-slate-500">{c.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{c.sucursalActual}</td>
                    <td className="px-4 py-3">
                      {c.situacion === 'EN_TURNO' ? (
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                          En turno
                        </span>
                      ) : c.situacion === 'SALIO_O_DESCANSO' ? (
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          Salió / Descanso
                        </span>
                      ) : (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          Sin ingreso hoy
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {c.ultimaMarcaHora
                        ? `${c.ultimaMarcaTipo === 'entrada' ? 'Entrada' : 'Salida'} ${c.ultimaMarcaHora} hs`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                        >
                          WhatsApp
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400">Sin teléfono</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                    No hay colaboradores en esta vista.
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
