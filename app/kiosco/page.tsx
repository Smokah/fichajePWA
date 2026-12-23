"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import QRCode from 'qrcode';
import { emitirQrDinamicoKiosco, verificarEstadoQrKiosco } from '../actions/kiosco';
import {
  obtenerIdentidadKioscoPorClave,
  type IdentidadKiosco,
} from '../actions/kiosco-brand';
import { registrarHeartbeatKiosco } from '../actions/kiosk-heartbeat-telemetry';
import {
  registrarQrsOfflineEmitidos,
  obtenerTokensOfflineParaPurgar,
} from '../actions/kiosco-offline-qrs';
import { interpolarMensajeLicencia } from '@/lib/tenant-config';
import { useServerClock } from '@/hooks/useServerClock';
import {
  STORAGE_KIOSK_BRAND_KEY,
  persistirClaveKiosco,
  leerClaveKioscoPersistida,
  limpiarClaveKioscoPersistida,
  leerPoolOffline,
  guardarPoolOffline,
  generarTokenOfflineLocal,
  registrarQrOfflineEmitido,
  contarQrOfflineEmitidos,
} from '@/lib/kiosk-offline';

const STORAGE_OFFLINE_EMITIDOS_KEY = 'accesomovil_qrs_offline_emitidos_v1';

interface QrOfflineEmitidoLocal {
  token: string;
  emitidoIso: string;
}

function leerQrsOfflineEmitidosLocal(): QrOfflineEmitidoLocal[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_OFFLINE_EMITIDOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarQrsOfflineEmitidosLocal(items: QrOfflineEmitidoLocal[]) {
  try {
    window.localStorage.setItem(STORAGE_OFFLINE_EMITIDOS_KEY, JSON.stringify(items));
  } catch {
    // ignorar
  }
}

function obtenerInstanceIdSesion(): string {
  if (typeof window === 'undefined') return 'default';
  const key = 'accesomovil_kiosk_instance_id';
  let id = window.sessionStorage.getItem(key);
  if (!id) {
    id =
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `inst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    window.sessionStorage.setItem(key, id);
  }
  return id;
}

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
  const [qrEsOffline, setQrEsOffline] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [generando, setGenerando] = useState(false);
  const [ultimoFichajeAviso, setUltimoFichajeAviso] = useState('');
  const [error, setError] = useState('');
  const [redOnline, setRedOnline] = useState(true);
  const [offlineEmitidosCount, setOfflineEmitidosCount] = useState(0);

  const identidadRef = useRef<IdentidadKiosco | null>(null);
  useEffect(() => {
    identidadRef.current = identidad;
  }, [identidad]);

  const {
    horaFormateada: reloj,
    getTrustedNowMs,
    sincronizado: relojSincronizado,
    fuente: fuenteReloj,
  } = useServerClock(45_000);

  // Reloj en formato 24 horas (Argentina)
  const reloj24 = new Date(getTrustedNowMs()).toLocaleTimeString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const sincronizarYPurgarOfflineQrs = useCallback(async (clave: string) => {
    const clean = clave.trim();
    if (!clean) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    try {
      const colaLocal = leerQrsOfflineEmitidosLocal();
      const sucId = identidadRef.current?.sucursal_id ?? null;

      if (colaLocal.length > 0) {
        await registrarQrsOfflineEmitidos(clean, sucId, colaLocal, identidadRef.current?.organization_id ?? null);
      }

      const { tokens } = await obtenerTokensOfflineParaPurgar(clean);
      if (tokens.length > 0) {
        const purgables = new Set(tokens);
        const restantes = colaLocal.filter((item) => !purgables.has(item.token));
        guardarQrsOfflineEmitidosLocal(restantes);
        setOfflineEmitidosCount(restantes.length);
      } else if (colaLocal.length > 0) {
        setOfflineEmitidosCount(colaLocal.length);
      }
    } catch {
      // ignorar si no hay red
    }
  }, []);

  const enviarHeartbeat = useCallback(
    async (clave: string, onlineFlag: boolean) => {
      const clean = clave.trim();
      if (!clean) return;
      try {
        const colaLocal = leerQrsOfflineEmitidosLocal();
        const pendientes = Math.max(contarQrOfflineEmitidos(), colaLocal.length);

        const urlHost = searchParams.get('host') || undefined;
        const urlTsIp = searchParams.get('ts') || undefined;
        const urlLanIp = searchParams.get('lan') || undefined;
        const urlLoc = searchParams.get('loc') || undefined;

        await registrarHeartbeatKiosco({
          kioskKey: clean,
          isOnline: onlineFlag,
          clockSource: fuenteReloj,
          pendingOfflineQrs: pendientes,
          instanceId: obtenerInstanceIdSesion(),
          hostname:
            urlHost ||
            (typeof window !== 'undefined' ? window.location.hostname : undefined),
          tailscaleIp: urlTsIp,
          localIp: urlLanIp,
          locationLabel: urlLoc,
        });
        if (onlineFlag) {
          await sincronizarYPurgarOfflineQrs(clean);
        }
      } catch {
        // ignorar si no hay red
      }
    },
    [fuenteReloj, searchParams, sincronizarYPurgarOfflineQrs]
  );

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
      // mantener caché si no hay red
    }
  }, []);

  const reponerPoolOffline = useCallback(
    async (clave: string, infoActual: IdentidadKiosco | null) => {
      if (!infoActual || typeof navigator === 'undefined' || !navigator.onLine) return;
      const poolActual = leerPoolOffline();
      if (poolActual.length >= 15) return;

      const faltantes = 20 - poolActual.length;
      const nuevos = [...poolActual];
      const nowMs = getTrustedNowMs();

      for (let i = 0; i < faltantes; i++) {
        try {
          const res = await emitirQrDinamicoKiosco(clave);
          nuevos.push({
            token: res.token,
            sucursalId: infoActual.sucursal_id,
            organizationId: infoActual.organization_id,
            expiresAtMs: nowMs + 1000 * 60 * 60 * 12,
            createdAtMs: nowMs,
            source: 'server-pool',
          });
        } catch {
          break;
        }
      }
      guardarPoolOffline(nuevos);
    },
    [getTrustedNowMs]
  );

  const generarNuevoQR = useCallback(
    async (clave: string) => {
      const clean = clave.trim();
      if (!clean) {
        setError('Ingresá la clave de kiosco para activar la terminal.');
        return;
      }

      persistirClaveKiosco(clean);
      setKeyActiva(clean);
      setError('');
      setGenerando(true);

      const sinRed = typeof navigator !== 'undefined' && !navigator.onLine;

      try {
        if (!sinRed) {
          const [res] = await Promise.all([
            emitirQrDinamicoKiosco(clean),
            cargarIdentidadKiosco(clean),
          ]);
          setSucursalNombre(res.sucursalNombre);
          setQrId(res.qrId);
          setQrEsOffline(false);
          setSegundosRestantes(res.ttlSeconds);

          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const payload = `${origin}/?qr=${res.token}`;
          const url = await QRCode.toDataURL(payload, {
            width: 380,
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' },
          });
          setQrDataUrl(url);
          enviarHeartbeat(clean, true);
          reponerPoolOffline(clean, identidadRef.current);
          return;
        }
      } catch {
        // Si falló la red durante el intento, caer transparentemente a contingencia offline
      }

      // Contingencia offline transparente para el colaborador
      try {
        const cached = identidadRef.current || leerBrandCache();
        const nowMs = getTrustedNowMs();
        const pool = leerPoolOffline();
        let elegido = pool.shift();

        if (!elegido) {
          elegido = generarTokenOfflineLocal({
            sucursalId: cached?.sucursal_id ?? 1,
            organizationId: cached?.organization_id ?? null,
            nowMs,
            ttlSeconds: 180,
          });
        } else {
          guardarPoolOffline(pool);
        }

        registrarQrOfflineEmitido(elegido);
        const colaActual = leerQrsOfflineEmitidosLocal();
        const nuevaCola = [
          ...colaActual.filter((item) => item.token !== elegido.token),
          { token: elegido.token, emitidoIso: new Date(nowMs).toISOString() },
        ];
        guardarQrsOfflineEmitidosLocal(nuevaCola);
        setOfflineEmitidosCount(Math.max(contarQrOfflineEmitidos(), nuevaCola.length));

        setSucursalNombre(cached?.sucursal_nombre || 'Sucursal');
        setQrId(elegido.token);
        setQrEsOffline(true);
        setSegundosRestantes(180);

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const payload = `${origin}/?qr=${encodeURIComponent(elegido.token)}`;
        const url = await QRCode.toDataURL(payload, {
          width: 380,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        setQrDataUrl(url);
        setRedOnline(false);
      } catch {
        setError('No se pudo generar el código QR.');
      } finally {
        setGenerando(false);
      }
    },
    [cargarIdentidadKiosco, enviarHeartbeat, getTrustedNowMs, reponerPoolOffline]
  );

  // Asegurar que al terminar el try online también se apague `generando`
  useEffect(() => {
    if (qrDataUrl && generando) {
      setGenerando(false);
    }
  }, [qrDataUrl, generando]);

  const limpiarQrActivo = useCallback(() => {
    setQrId('');
    setQrEsOffline(false);
    setQrDataUrl('');
    setSegundosRestantes(0);
  }, []);

  // Carga persistente de clave al reiniciar el tótem (URL > localStorage > cookie)
  useEffect(() => {
    const cachedBrand = leerBrandCache();
    if (cachedBrand) {
      setIdentidad(cachedBrand);
      setSucursalNombre(cachedBrand.sucursal_nombre);
    }
    const colaInicial = leerQrsOfflineEmitidosLocal();
    setOfflineEmitidosCount(Math.max(contarQrOfflineEmitidos(), colaInicial.length));

    const onlineInicial = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setRedOnline(onlineInicial);

    const paramKey = searchParams.get('k') || searchParams.get('key');
    const saved = typeof window !== 'undefined' ? leerClaveKioscoPersistida() : '';
    const inicial = (paramKey || saved || '').trim();

    if (inicial) {
      persistirClaveKiosco(inicial);
      setKioskKey(inicial);
      setKeyActiva(inicial);
      cargarIdentidadKiosco(inicial).then(() => {
        reponerPoolOffline(inicial, identidadRef.current);
      });
      enviarHeartbeat(inicial, onlineInicial);
    }
  }, [searchParams, cargarIdentidadKiosco, reponerPoolOffline, enviarHeartbeat]);

  // Listeners de red + Heartbeat periódico cada 25 segundos para el Panel Admin
  useEffect(() => {
    const onOnline = () => {
      setRedOnline(true);
      if (keyActiva) {
        cargarIdentidadKiosco(keyActiva);
        reponerPoolOffline(keyActiva, identidadRef.current);
        enviarHeartbeat(keyActiva, true);
      }
    };
    const onOffline = () => {
      setRedOnline(false);
      if (keyActiva) {
        enviarHeartbeat(keyActiva, false);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const hbTimer = setInterval(() => {
      if (!keyActiva) return;
      const isNowOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setRedOnline(isNowOnline);
      enviarHeartbeat(keyActiva, isNowOnline);
    }, 25_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(hbTimer);
    };
  }, [keyActiva, cargarIdentidadKiosco, reponerPoolOffline, enviarHeartbeat]);

  // Cuenta regresiva del QR activo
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

  // Limpiar automáticamente el aviso de quien marcó a los 40 segundos
  useEffect(() => {
    if (!ultimoFichajeAviso) return;

    const timer = setTimeout(() => {
      setUltimoFichajeAviso('');
    }, 40_000);

    return () => clearTimeout(timer);
  }, [ultimoFichajeAviso]);

  // Polling de consumo solo para QRs online
  useEffect(() => {
    if (!qrId || !qrDataUrl || qrEsOffline || !redOnline) return;

    const poll = setInterval(async () => {
      try {
        const status = await verificarEstadoQrKiosco(qrId);
        if (status.consumido) {
          const nombre = status.empleadoNombre || 'Colaborador';
          const hora = new Date(getTrustedNowMs()).toLocaleTimeString('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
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
  }, [qrId, qrDataUrl, qrEsOffline, redOnline, limpiarQrActivo, getTrustedNowMs]);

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
                  : 'QR de un solo uso · Contingencia offline activa'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="font-mono text-xl font-semibold tabular-nums text-white">
                {reloj24 || reloj || '--:--:--'}
              </p>
              <p className="flex items-center justify-end gap-1.5 text-[11px] text-slate-400">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    redOnline && relojSincronizado ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{redOnline ? fuenteReloj : 'Contingencia offline'}</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center justify-center py-6">
        {licenciaSuspendida && identidad && redOnline ? (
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
                Ingresá la clave de kiosco una sola vez; quedará guardada aunque se reinicie el tótem.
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
              {generando ? 'Activando...' : 'Habilitar Kiosco y Guardar Llave'}
            </button>

            {error && <p className="text-xs text-rose-400">{error}</p>}
          </div>
        ) : qrDataUrl ? (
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
          <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center space-y-5">
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-white">
                {identidad ? `${empresaNombre} · QR en espera` : 'Código QR en espera'}
              </p>
              <p className="text-xs text-slate-400">
                Presioná el botón para emitir un código de asistencia (funciona incluso sin internet).
              </p>
            </div>

            <button
              type="button"
              onClick={() => generarNuevoQR(keyActiva)}
              disabled={generando}
              className="flex min-h-[112px] w-full flex-col items-center justify-center rounded-2xl bg-white px-6 py-8 text-center text-lg font-bold text-slate-950 shadow-lg transition hover:bg-slate-200 active:scale-[0.99] disabled:opacity-50"
            >
              {generando ? 'Generando código QR...' : 'Presione aquí para generar QR'}
            </button>

            {keyActiva && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('¿Desvincular y cambiar la clave de sucursal de este kiosco?')) {
                    limpiarClaveKioscoPersistida();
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
            ? `${empresaNombre}${sedeActiva ? ` · ${sedeActiva}` : ''} · Llave vinculada`
            : 'AccesoMóvil Kiosk · Contingencia offline'}
        </span>
        <span>
          {offlineEmitidosCount > 0 ? `${offlineEmitidosCount} QR offline emitidos · ` : ''}
          {b?.cuit ? `CUIT ${b.cuit}` : ''}
        </span>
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
