"use client";

import { useCallback, useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { emitirQrDinamicoKiosco, verificarEstadoQrKiosco } from '../actions/kiosco';
import {
  obtenerIdentidadKioscoPorClave,
  type IdentidadKiosco,
} from '../actions/kiosco-brand';
import { interpolarMensajeLicencia } from '@/lib/tenant-config';
import { useServerClock } from '@/hooks/useServerClock';

const STORAGE_KIOSK_KEY = 'accesomovil_kiosk_key_v1';
const STORAGE_KIOSK_BRAND_KEY = 'accesomovil_kiosk_brand_v1';

function leerBrandCache(): IdentidadKiosco | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KIOSK_BRAND_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function guardarBrandCache(data: IdentidadKiosco) {
  try {
    window.localStorage.setItem(STORAGE_KIOSK_BRAND_KEY, JSON.stringify(data));
  } catch {
    // ignorar
  }
}

function KioscoContenido() {
  const searchParams = useSearchParams();
  const [kioskKey, setKioskKey] = useState('');
  const [keyActiva, setKeyActiva] = useState('');
  const [sucursalNombre, setSucursalNombre] = useState('');
  const [identidad, setIdentidad] = useState<IdentidadKiosco | null>(null);
  const [qrId, setQrId] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [generando, setGenerando] = useState(false);
  const [ultimoFichajeAviso, setUltimoFichajeAviso] = useState('');
  const [error, setError] = useState('');

  // Reloj sincronizado por red/NTP (no toma la hora de la BIOS)
  const {
    horaFormateada: reloj,
    getTrustedNowMs,
    sincronizado: relojSincronizado,
    fuente: fuenteReloj,
  } = useServerClock(45_000);

  const cargarIdentidadKiosco = useCallback(async (clave: string) => {
    const clean = clave.trim();
    if (!clean) return;
    try {
      const info = await obtenerIdentidadKioscoPorClave(clean);
      if (info) {
        setIdentidad(info);
        setSucursalNombre(info.sucursal_nombre);
        guardarBrandCache(info);
      }
    } catch {
      // mantener caché si hay falla transitoria
    }
  }, []);

  const generarNuevoQR = useCallback(
    async (clave: string) => {
      try {
        setError('');
        setGenerando(true);
        const [res] = await Promise.all([
          emitirQrDinamicoKiosco(clave),
          cargarIdentidadKiosco(clave),
        ]);
        setKeyActiva(clave);
        setSucursalNombre(res.sucursalNombre);
        setQrId(res.qrId);
        setSegundosRestantes(res.ttlSeconds);

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const payload = `${origin}/?qr=${res.token}`;
        const url = await QRCode.toDataURL(payload, {
          width: 380,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        setQrDataUrl(url);
        window.localStorage.setItem(STORAGE_KIOSK_KEY, clave);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al generar el QR de sucursal.');
      } finally {
        setGenerando(false);
      }
    },
    [cargarIdentidadKiosco]
  );

  const limpiarQrActivo = useCallback(() => {
    setQrId('');
    setQrDataUrl('');
    setSegundosRestantes(0);
  }, []);

  useEffect(() => {
    const cachedBrand = leerBrandCache();
    if (cachedBrand) {
      setIdentidad(cachedBrand);
      setSucursalNombre(cachedBrand.sucursal_nombre);
    }

    const paramKey = searchParams.get('k') || searchParams.get('key');
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KIOSK_KEY) : '';
    const inicial = (paramKey || saved || '').trim();
    if (inicial) {
      setKioskKey(inicial);
      setKeyActiva(inicial);
      cargarIdentidadKiosco(inicial);
    }
  }, [searchParams, cargarIdentidadKiosco]);

  // Cuenta regresiva del QR activo (1 minuto): al vencer vuelve al botón de generar
  useEffect(() => {
    if (!qrId || !qrDataUrl) return;

    const interval = setInterval(() => {
      setSegundosRestantes((prev) => {
        if (prev <= 1) {
          limpiarQrActivo();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [qrId, qrDataUrl, limpiarQrActivo]);

  // Verifica si el QR de un solo uso ya fue consumido por un colaborador; al usarse vuelve al botón
  useEffect(() => {
    if (!qrId || !qrDataUrl) return;

    const poll = setInterval(async () => {
      try {
        const status = await verificarEstadoQrKiosco(qrId);
        if (status.consumido) {
          const nombre = status.empleadoNombre || 'Colaborador';
          const hora = new Date(getTrustedNowMs()).toLocaleTimeString('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
            hour: '2-digit',
            minute: '2-digit',
          });
          setUltimoFichajeAviso(
            `QR utilizado por ${nombre} (${hora} hs). Generá un nuevo código para el próximo turno.`
          );
          limpiarQrActivo();
        }
      } catch {
        // ignorar error transitorio de red
      }
    }, 2000);

    return () => clearInterval(poll);
  }, [qrId, qrDataUrl, limpiarQrActivo, getTrustedNowMs]);

  const b = identidad?.branding;
  const empresaNombre = identidad?.empresa_nombre || 'AccesoMóvil';
  const sedeActiva = sucursalNombre || identidad?.sucursal_nombre || '';
  const colorPrimario = b?.color_primario || '#0f172a';
  const inicialesEmpresa =
    empresaNombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'AM';

  const licenciaSuspendida = identidad?.license_status === 'suspended';

  return (
    <main className="flex min-h-screen flex-col justify-between bg-slate-950 px-6 py-6 text-white">
      {/* Cabecera con identidad visual de la empresa (logo, nombre, color primario y sede) */}
      <header className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg">
        <div style={{ backgroundColor: colorPrimario }} className="h-1.5 w-full" />

        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {b?.logo_url ? (
              <div className="flex h-12 max-w-[170px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white px-2.5 py-1.5 shadow-sm">
                <img
                  src={b.logo_url}
                  alt={empresaNombre}
                  className="max-h-9 w-auto object-contain"
                />
              </div>
            ) : (
              <div
                style={{ backgroundColor: colorPrimario }}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 text-sm font-bold tracking-wider text-white"
              >
                {inicialesEmpresa}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-base font-bold tracking-tight text-white">
                  {identidad ? empresaNombre : 'Modo Kiosco · Terminal de Sucursal'}
                </p>
                {sedeActiva && (
                  <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-200">
                    {sedeActiva}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {identidad
                  ? `Terminal Oficial de Asistencia${b?.direccion ? ` · ${b.direccion}` : ''}`
                  : 'QR de un solo uso · Duración máxima 60 segundos'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="font-mono text-xl font-semibold tabular-nums text-white">
                {reloj || '--:--:--'}
              </p>
              <p className="flex items-center justify-end gap-1.5 text-[11px] text-slate-400">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    relojSincronizado ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{fuenteReloj}</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center justify-center py-6">
        {licenciaSuspendida && identidad ? (
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-rose-950/60 p-7 text-center space-y-3">
            <span className="inline-block rounded-md bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
              Terminal Pausada
            </span>
            <h2 className="text-base font-bold text-white">
              {interpolarMensajeLicencia(identidad.license_messages.suspendida_titulo, {
                fecha: identidad.expires_at
                  ? new Date(identidad.expires_at).toLocaleDateString('es-AR', {
                      timeZone: 'America/Argentina/Tucuman',
                    })
                  : '',
                dias: 0,
                empresa: empresaNombre,
              })}
            </h2>
            <p className="text-xs leading-relaxed text-rose-200">
              {interpolarMensajeLicencia(identidad.license_messages.suspendida_cuerpo, {
                fecha: identidad.expires_at
                  ? new Date(identidad.expires_at).toLocaleDateString('es-AR', {
                      timeZone: 'America/Argentina/Tucuman',
                    })
                  : '',
                dias: 0,
                empresa: empresaNombre,
              })}
            </p>
          </div>
        ) : !keyActiva ? (
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 space-y-5">
            <div>
              <h1 className="text-base font-semibold">Activar Terminal de Sucursal</h1>
              <p className="text-xs text-slate-400 mt-1">
                Ingresá la clave de kiosco configurada en el panel administrativo para esta sede.
              </p>
            </div>

            <input
              type="text"
              placeholder="Clave de kiosco (ej: kiosk_suc1_...)"
              value={kioskKey}
              onChange={(e) => setKioskKey(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white focus:border-white focus:outline-none"
            />

            <button
              type="button"
              onClick={() => generarNuevoQR(kioskKey)}
              disabled={generando}
              className="w-full rounded-xl bg-white py-3 text-sm font-semibold text-slate-950 hover:bg-slate-200 disabled:opacity-50"
            >
              {generando ? 'Activando...' : 'Habilitar Kiosco y Generar Primer QR'}
            </button>

            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>
        ) : qrDataUrl ? (
          /* QR ACTIVO (1 solo uso, hasta 60 segundos) */
          <div className="flex flex-col items-center space-y-5 text-center">
            <div className="rounded-3xl bg-white p-5 shadow-2xl space-y-3">
              {identidad && (
                <div className="flex items-center justify-center gap-2 border-b border-slate-100 pb-2 text-slate-900">
                  {b?.logo_url && (
                    <img
                      src={b.logo_url}
                      alt={empresaNombre}
                      className="h-6 w-auto max-w-[110px] object-contain"
                    />
                  )}
                  <span className="text-xs font-bold tracking-tight">
                    {empresaNombre}
                    {sedeActiva ? ` · ${sedeActiva}` : ''}
                  </span>
                </div>
              )}

              <img
                src={qrDataUrl}
                alt="Código QR dinámico de sucursal"
                className="h-72 w-72 sm:h-80 sm:w-80 object-contain"
              />
            </div>

            <div className="space-y-1">
              <p className="text-base font-semibold text-white">
                Escaneá este código para marcar asistencia
              </p>
              <p className="text-xs text-slate-400">
                Válido por <span className="font-mono font-semibold text-amber-400">{segundosRestantes}s</span> · Se desactiva al usarse o al vencer
              </p>
            </div>

            <button
              type="button"
              onClick={limpiarQrActivo}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Ocultar QR ahora
            </button>
          </div>
        ) : (
          /* ESTADO EN REPOSO: BOTÓN PARA GENERAR EL QR BAJO DEMANDA */
          <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center space-y-5">
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-white">
                {identidad ? `${empresaNombre} · QR en espera` : 'Código QR en espera'}
              </p>
              <p className="text-xs text-slate-400">
                Presioná el botón para emitir un código de 1 minuto cuando haya un colaborador listo para marcar.
              </p>
            </div>

            <button
              type="button"
              onClick={() => generarNuevoQR(keyActiva)}
              disabled={generando}
              className="w-full rounded-2xl bg-white px-6 py-4 text-base font-bold text-slate-950 shadow-lg transition hover:bg-slate-200 active:scale-[0.99] disabled:opacity-50"
            >
              {generando ? 'Generando QR...' : 'Generar Código QR (1 min)'}
            </button>

            {keyActiva && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('¿Cambiar la clave de sucursal vinculada a este kiosco?')) {
                    window.localStorage.removeItem(STORAGE_KIOSK_KEY);
                    window.localStorage.removeItem(STORAGE_KIOSK_BRAND_KEY);
                    setKeyActiva('');
                    setKioskKey('');
                    setIdentidad(null);
                    setSucursalNombre('');
                  }
                }}
                className="text-[11px] text-slate-500 hover:text-slate-300"
              >
                Cambiar sede / clave de kiosco
              </button>
            )}

            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>
        )}

        {ultimoFichajeAviso && (
          <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-950/50 px-4 py-2.5 text-xs text-emerald-300">
            {ultimoFichajeAviso}
          </div>
        )}
      </section>

      <footer className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4 text-[11px] text-slate-500">
        <span>
          {identidad
            ? `${empresaNombre}${sedeActiva ? ` · ${sedeActiva}` : ''} · Terminal de Asistencia`
            : 'AccesoMóvil Kiosk · Emisión bajo demanda'}
        </span>
        {b?.cuit && <span>CUIT {b.cuit}</span>}
      </footer>
    </main>
  );
}

export default function KioscoPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <KioscoContenido />
    </Suspense>
  );
}
