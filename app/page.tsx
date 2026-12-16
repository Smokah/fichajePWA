"use client";

import { useCallback, useEffect, useRef, useState, useTransition, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { startAuthentication } from '@simplewebauthn/browser';
import {
  iniciarFichajeConQR,
  confirmarFichajeConQR,
  obtenerSugerenciaTurno,
  iniciarRecuperacionSesionColaborador,
  verificarRecuperacionSesionColaborador,
  sincronizarMarcaOfflineQR,
  obtenerUltimosMovimientosColaborador,
  type MovimientoColaboradorLectura,
} from './actions/fichaje';
import {
  obtenerIdentidadEmpresaPublica,
  type IdentidadPublicaEmpresa,
} from './actions/branding';
import { QrScanner } from '@/components/QrScanner';
import { AyudaColaboradorButton } from '@/components/AyudaColaborador';
import { STORAGE_PERFIL_KEY } from './registro/page';

interface PerfilVinculado {
  empleadoId: string;
  nombre: string;
  email: string;
  sucursal: string;
}

const STORAGE_COLA_OFFLINE_KEY = 'accesomovil_cola_qr_offline_v1';
const STORAGE_IDENTIDAD_EMPRESA_KEY = 'accesomovil_identidad_empresa_v1';

interface MarcaOfflinePendiente {
  id: string;
  empleadoId: string;
  qrRaw: string;
  tipoFichaje: 'entrada' | 'salida';
  horaCapturadaIso: string;
}

function leerColaOffline(): MarcaOfflinePendiente[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLA_OFFLINE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function guardarColaOffline(items: MarcaOfflinePendiente[]) {
  try {
    window.localStorage.setItem(STORAGE_COLA_OFFLINE_KEY, JSON.stringify(items));
  } catch {
    // ignorar
  }
}

function leerIdentidadCache(): IdentidadPublicaEmpresa | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_IDENTIDAD_EMPRESA_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function guardarIdentidadCache(data: IdentidadPublicaEmpresa) {
  try {
    window.localStorage.setItem(STORAGE_IDENTIDAD_EMPRESA_KEY, JSON.stringify(data));
  } catch {
    // ignorar
  }
}

function RelojEnVivo() {
  const [horaActual, setHoraActual] = useState('');

  useEffect(() => {
    const actualizar = () => {
      setHoraActual(
        new Date().toLocaleTimeString('es-AR', {
          timeZone: 'America/Argentina/Buenos_Aires',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };
    actualizar();
    const timer = setInterval(actualizar, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="text-right">
      <p className="font-mono text-xl font-semibold tabular-nums text-slate-900">
        {horaActual || '--:--:--'}
      </p>
      <p className="text-[11px] text-slate-400">Hora Argentina</p>
    </div>
  );
}

function TerminalContenido() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [perfil, setPerfil] = useState<PerfilVinculado | null>(null);
  const [identidadEmpresa, setIdentidadEmpresa] = useState<IdentidadPublicaEmpresa | null>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [escaneando, setEscaneando] = useState(false);

  // Estado para volver a iniciar sesión si cerró sesión sin querer
  const [emailLogin, setEmailLogin] = useState('');

  // Control de marcación (Entrada / Salida sugerida por el sistema)
  const [tipoSeleccionado, setTipoSeleccionado] = useState<'entrada' | 'salida'>('entrada');
  const [tipoSugerido, setTipoSugerido] = useState<'entrada' | 'salida'>('entrada');
  const [ultimaMarca, setUltimaMarca] = useState<{ tipo: string; hora: string; sucursal: string } | null>(null);

  const [estado, setEstado] = useState('');
  const [tipoEstado, setTipoEstado] = useState<'idle' | 'ok' | 'err'>('idle');
  const [ultimosMovimientos, setUltimosMovimientos] = useState<MovimientoColaboradorLectura[]>([]);
  const [mostrarMovimientos, setMostrarMovimientos] = useState(true);
  const [pendientesOffline, setPendientesOffline] = useState<MarcaOfflinePendiente[]>([]);
  const [sincronizandoOffline, setSincronizandoOffline] = useState(false);
  const [isPending, startTransition] = useTransition();

  const tipoSeleccionadoRef = useRef<'entrada' | 'salida'>('entrada');
  useEffect(() => {
    tipoSeleccionadoRef.current = tipoSeleccionado;
  }, [tipoSeleccionado]);

  const resolverIdentidadEmpresa = useCallback(
    async (opciones: {
      orgSlug?: string | null;
      sucursalId?: string | number | null;
      kioskKey?: string | null;
      empleadoEmail?: string | null;
    }) => {
      try {
        const data = await obtenerIdentidadEmpresaPublica(opciones);
        if (data) {
          setIdentidadEmpresa(data);
          guardarIdentidadCache(data);
        }
      } catch {
        // mantener caché si no hay red
      }
    },
    []
  );

  const cargarSugerencia = useCallback(async (empId: string) => {
    const [res, movs] = await Promise.all([
      obtenerSugerenciaTurno(empId),
      obtenerUltimosMovimientosColaborador(empId, 5),
    ]);
    setTipoSugerido(res.sugerencia);
    setTipoSeleccionado(res.sugerencia);
    setUltimaMarca(res.ultimaMarca);
    setUltimosMovimientos(movs);
  }, []);

  const sincronizarColaPendiente = useCallback(async () => {
    const cola = leerColaOffline();
    setPendientesOffline(cola);
    if (cola.length === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    setSincronizandoOffline(true);
    const restantes: MarcaOfflinePendiente[] = [];
    let sincronizadasCount = 0;

    for (const item of cola) {
      const res = await sincronizarMarcaOfflineQR({
        empleadoId: item.empleadoId,
        qrRaw: item.qrRaw,
        tipoFichaje: item.tipoFichaje,
        horaCapturadaIso: item.horaCapturadaIso,
      });
      if (res.success) {
        sincronizadasCount += 1;
      } else {
        restantes.push(item);
      }
    }

    guardarColaOffline(restantes);
    setPendientesOffline(restantes);
    setSincronizandoOffline(false);

    if (sincronizadasCount > 0) {
      setTipoEstado('ok');
      setEstado(
        `Se volcaron ${sincronizadasCount} marcación(es) tomadas sin internet a la base de datos.`
      );
      if (perfil?.empleadoId) {
        cargarSugerencia(perfil.empleadoId);
      }
    }
  }, [perfil?.empleadoId, cargarSugerencia]);

  useEffect(() => {
    const cachedBrand = leerIdentidadCache();
    if (cachedBrand) {
      setIdentidadEmpresa(cachedBrand);
    }

    const orgParam = searchParams.get('org');
    const sucParam = searchParams.get('sucursalId') || searchParams.get('sucursal');
    const kioskParam = searchParams.get('kiosk') || searchParams.get('kioskKey');

    let parsedPerfil: PerfilVinculado | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_PERFIL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.empleadoId) {
          parsedPerfil = parsed;
          setPerfil(parsed);
          cargarSugerencia(parsed.empleadoId);
        }
      }
      setPendientesOffline(leerColaOffline());
    } catch {
      // ignorar
    } finally {
      setCargandoPerfil(false);
    }

    resolverIdentidadEmpresa({
      orgSlug: orgParam,
      sucursalId: sucParam,
      kioskKey: kioskParam,
      empleadoEmail: parsedPerfil?.email ?? null,
    });
  }, [cargarSugerencia, resolverIdentidadEmpresa, searchParams]);

  // Si escribe su email para recuperar sesión, resolvemos la marca de su empresa al vuelo
  useEffect(() => {
    const clean = emailLogin.trim();
    if (!clean.includes('@') || clean.length < 6) return;
    const t = setTimeout(() => {
      resolverIdentidadEmpresa({ empleadoEmail: clean });
    }, 450);
    return () => clearTimeout(t);
  }, [emailLogin, resolverIdentidadEmpresa]);

  useEffect(() => {
    const onOnline = () => {
      sincronizarColaPendiente();
    };
    window.addEventListener('online', onOnline);
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      sincronizarColaPendiente();
    }
    return () => window.removeEventListener('online', onOnline);
  }, [sincronizarColaPendiente]);

  const handleVolverAIniciarSesion = () => {
    if (!emailLogin.trim()) {
      setTipoEstado('err');
      setEstado('Ingresá tu correo electrónico registrado.');
      return;
    }

    startTransition(async () => {
      try {
        setTipoEstado('idle');
        setEstado('Buscando cuenta de colaborador...');
        const prep = await iniciarRecuperacionSesionColaborador(emailLogin);

        setEstado('Confirmá tu huella o bloqueo en el teléfono...');
        const authResponse = await startAuthentication({ optionsJSON: prep.options });

        setEstado('Restaurando sesión...');
        const res = await verificarRecuperacionSesionColaborador(
          prep.empleadoId,
          authResponse,
          prep.challengeId
        );

        if (res.success) {
          window.localStorage.setItem(STORAGE_PERFIL_KEY, JSON.stringify(res.perfil));
          setPerfil(res.perfil);
          setEmailLogin('');
          setEstado('');
          setTipoEstado('idle');
          cargarSugerencia(res.perfil.empleadoId);
          resolverIdentidadEmpresa({ empleadoEmail: res.perfil.email });
        } else {
          setTipoEstado('err');
          setEstado(res.error);
        }
      } catch (error) {
        setTipoEstado('err');
        setEstado(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
      }
    });
  };

  const encolarMarcaOffline = useCallback(
    (qrLeido: string, perfilActual: PerfilVinculado, tipoAEnviar: 'entrada' | 'salida') => {
      const nuevaMarca: MarcaOfflinePendiente = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        empleadoId: perfilActual.empleadoId,
        qrRaw: qrLeido,
        tipoFichaje: tipoAEnviar,
        horaCapturadaIso: new Date().toISOString(),
      };
      const actualizada = [...leerColaOffline(), nuevaMarca];
      guardarColaOffline(actualizada);
      setPendientesOffline(actualizada);

      const horaLocal = new Date(nuevaMarca.horaCapturadaIso).toLocaleTimeString('es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires',
        hour: '2-digit',
        minute: '2-digit',
      });
      setTipoEstado('ok');
      setEstado(
        `Sin conexión: ${tipoAEnviar === 'entrada' ? 'Entrada' : 'Salida'} guardada a las ${horaLocal} hs. Se enviará automáticamente al volver internet.`
      );
      setTipoSugerido(tipoAEnviar === 'entrada' ? 'salida' : 'entrada');
      setTipoSeleccionado(tipoAEnviar === 'entrada' ? 'salida' : 'entrada');
    },
    []
  );

  const procesarCodigoQR = useCallback(
    (qrLeido: string, perfilActual: PerfilVinculado) => {
      setEscaneando(false);
      const tipoAEnviar = tipoSeleccionadoRef.current;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        encolarMarcaOffline(qrLeido, perfilActual, tipoAEnviar);
        return;
      }

      startTransition(async () => {
        try {
          setTipoEstado('idle');
          setEstado('Validando QR de sucursal...');
          const prep = await iniciarFichajeConQR(perfilActual.empleadoId, qrLeido);

          const etiqueta = tipoAEnviar === 'entrada' ? 'ENTRADA' : 'SALIDA';
          setEstado(`Sede: ${prep.sucursalNombre} · Confirmá ${etiqueta} con tu huella...`);

          const response = await startAuthentication({ optionsJSON: prep.options });

          setEstado('Registrando asistencia...');
          const res = await confirmarFichajeConQR(
            perfilActual.empleadoId,
            prep.sucursalId,
            response,
            prep.challengeId,
            tipoAEnviar,
            prep.qrToken
          );

          if (res.success) {
            setTipoEstado('ok');
            setEstado(
              `${res.tipo === 'entrada' ? 'Entrada' : 'Salida'} registrada en ${res.sucursal} a las ${res.hora} hs.`
            );
            cargarSugerencia(perfilActual.empleadoId);
            resolverIdentidadEmpresa({
              sucursalId: prep.sucursalId,
              empleadoEmail: perfilActual.email,
            });
            if (searchParams.get('qr')) {
              router.replace('/');
            }
          } else {
            setTipoEstado('err');
            setEstado(res.error);
          }
        } catch (error) {
          const msg = error instanceof Error ? error.message : 'Operación cancelada.';
          const esFallaRed =
            (typeof navigator !== 'undefined' && !navigator.onLine) ||
            /fetch|network|failed to fetch|load failed|connection/i.test(msg);

          if (esFallaRed) {
            encolarMarcaOffline(qrLeido, perfilActual, tipoAEnviar);
          } else {
            setTipoEstado('err');
            setEstado(msg);
          }
        }
      });
    },
    [cargarSugerencia, encolarMarcaOffline, resolverIdentidadEmpresa, router, searchParams]
  );

  // Si escaneó el QR directamente desde la cámara nativa del teléfono (/?qr=TOKEN)
  useEffect(() => {
    const qrParam = searchParams.get('qr');
    if (!cargandoPerfil && perfil && qrParam && !isPending && tipoEstado === 'idle' && !estado) {
      procesarCodigoQR(qrParam, perfil);
    }
  }, [cargandoPerfil, perfil, searchParams, isPending, tipoEstado, estado, procesarCodigoQR]);

  const b = identidadEmpresa?.branding;
  const nombreEmpresa = b?.nombre_fantasia || identidadEmpresa?.nombre || 'AccesoMóvil';
  const colorPrimario = b?.color_primario || '#0f172a';
  const inicialesEmpresa =
    nombreEmpresa
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'AM';
  const sucursalActivaLabel = perfil?.sucursal || identidadEmpresa?.sucursal_nombre || null;

  return (
    <main className="flex min-h-screen flex-col justify-between bg-slate-50 px-5 py-6">
      {/* Cabecera personalizada con la identidad propietaria de la empresa */}
      <header className="mx-auto w-full max-w-md space-y-2.5 border-b border-slate-200 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {b?.logo_url ? (
              <div className="flex h-9 max-w-[140px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white px-2 py-1 shadow-2xs">
                <img
                  src={b.logo_url}
                  alt={nombreEmpresa}
                  className="max-h-7 w-auto object-contain"
                />
              </div>
            ) : (
              <div
                style={{ backgroundColor: colorPrimario }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold tracking-wider text-white"
              >
                {inicialesEmpresa}
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-slate-900">
                {nombreEmpresa}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {identidadEmpresa
                  ? `Sistema de Asistencia${sucursalActivaLabel ? ` · ${sucursalActivaLabel}` : ''}`
                  : 'Portal del Colaborador'}
              </p>
            </div>
          </div>

          <AyudaColaboradorButton />
        </div>

        {identidadEmpresa && (b?.cuit || b?.direccion || b?.telefono_soporte) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100/80 px-3 py-1.5 text-[11px] text-slate-600">
            <span className="truncate">
              {[b.cuit ? `CUIT ${b.cuit}` : '', b.direccion].filter(Boolean).join(' · ')}
            </span>
            {b.telefono_soporte && (
              <span className="shrink-0 font-medium text-slate-700">
                RRHH: {b.telefono_soporte}
              </span>
            )}
          </div>
        )}
      </header>

      <section className="mx-auto my-auto w-full max-w-md py-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-7 shadow-sm space-y-6">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-5">
            <div>
              <h1 className="text-lg font-semibold text-slate-900">Marcación de Asistencia</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {identidadEmpresa ? `Uso exclusivo · ${nombreEmpresa}` : 'Portal del Colaborador'}
              </p>
            </div>
            <RelojEnVivo />
          </div>

          {cargandoPerfil ? (
            <p className="py-8 text-center text-xs text-slate-400">Verificando sesión...</p>
          ) : !perfil ? (
            /* PANTALLA CUANDO NO HAY SESIÓN INICIADA */
            <div className="space-y-5">
              <div className="space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Iniciar Sesión</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Si ya vinculaste este teléfono anteriormente, ingresá tu correo y confirmá tu huella.
                  </p>
                </div>

                <input
                  type="email"
                  autoComplete="email"
                  placeholder="Tu correo electrónico registrado"
                  value={emailLogin}
                  onChange={(e) => setEmailLogin(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleVolverAIniciarSesion()}
                  disabled={isPending}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />

                <button
                  type="button"
                  onClick={handleVolverAIniciarSesion}
                  disabled={isPending}
                  style={{ backgroundColor: colorPrimario }}
                  className="w-full rounded-xl py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                >
                  {isPending ? 'Verificando...' : 'Ingresar con mi Huella'}
                </button>
              </div>

              {estado && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                    tipoEstado === 'err'
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {estado}
                </div>
              )}

              <div className="border-t border-slate-100 pt-4 space-y-2.5 text-center">
                <p className="text-xs text-slate-500">¿Es tu primer día o cambiaste de celular?</p>
                <Link
                  href="/registro"
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Alta de Colaborador (Con Código de Sucursal)
                </Link>
              </div>
            </div>
          ) : (
            /* PANTALLA DEL COLABORADOR CON SESIÓN INICIADA */
            <div className="space-y-5">
              {/* Tarjeta de Usuario Iniciado */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                    <p className="truncate text-sm font-semibold text-slate-900">{perfil.nombre}</p>
                  </div>
                  <p className="truncate text-xs text-slate-500 mt-0.5">{perfil.email}</p>
                </div>
                <span className="ml-3 shrink-0 rounded-md bg-white px-2 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                  {perfil.sucursal || 'Sesión activa'}
                </span>
              </div>

              {/* Marcación Sugerida (Entrada / Salida) con botones grandes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">Marcación</span>
                  <span className="text-xs text-slate-500">
                    Sugerido: <strong className="font-semibold text-slate-900 capitalize">{tipoSugerido}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-100 p-1.5">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setTipoSeleccionado('entrada')}
                    className={`min-h-[54px] rounded-xl px-4 py-3 text-sm font-bold tracking-wide transition-all ${
                      tipoSeleccionado === 'entrada'
                        ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Entrada
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setTipoSeleccionado('salida')}
                    className={`min-h-[54px] rounded-xl px-4 py-3 text-sm font-bold tracking-wide transition-all ${
                      tipoSeleccionado === 'salida'
                        ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Salida
                  </button>
                </div>

                {ultimaMarca && String(ultimaMarca.tipo).toLowerCase() === tipoSeleccionado && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                    Atención: tu última marca fue <strong>{ultimaMarca.tipo}</strong> a las {ultimaMarca.hora} hs. Si repetís el mismo movimiento, debe pasar al menos 1 minuto.
                  </p>
                )}

                {ultimaMarca && (
                  <p className="text-[11px] text-slate-500">
                    Última marca hoy: {ultimaMarca.tipo} a las {ultimaMarca.hora} hs ({ultimaMarca.sucursal})
                  </p>
                )}
              </div>

              {pendientesOffline.length > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <span>
                    {sincronizandoOffline
                      ? 'Volcando marcas guardadas sin internet...'
                      : `${pendientesOffline.length} marca(s) QR guardada(s) sin internet pendiente(s) de envío.`}
                  </span>
                  <button
                    type="button"
                    disabled={sincronizandoOffline}
                    onClick={() => sincronizarColaPendiente()}
                    className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    {sincronizandoOffline ? 'Enviando...' : 'Sincronizar'}
                  </button>
                </div>
              )}

              {/* Botón de Escaneo QR */}
              {!escaneando ? (
                <button
                  onClick={() => {
                    setEstado('');
                    setTipoEstado('idle');
                    setEscaneando(true);
                  }}
                  disabled={isPending}
                  style={{ backgroundColor: colorPrimario }}
                  className="flex w-full items-center justify-between rounded-xl px-5 py-4 text-left text-white shadow-sm transition-all hover:opacity-95 active:scale-[0.99] disabled:opacity-50"
                >
                  <div>
                    <span className="block text-sm font-semibold tracking-tight">
                      {isPending
                        ? 'Validando...'
                        : `Marcar ${tipoSeleccionado === 'entrada' ? 'Entrada' : 'Salida'} con QR`}
                    </span>
                    <span className="block text-xs text-white/75 mt-0.5">
                      Apuntá a la pantalla de la sucursal
                    </span>
                  </div>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 font-mono text-xs font-bold">
                    QR
                  </span>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      Marcando: <strong className="uppercase">{tipoSeleccionado}</strong>
                    </span>
                    <span className="text-slate-400">Enfocá el código QR</span>
                  </div>

                  <QrScanner
                    onScanSuccess={(code) => procesarCodigoQR(code, perfil)}
                    onScanError={(err) => {
                      setEscaneando(false);
                      setTipoEstado('err');
                      setEstado(err);
                    }}
                  />

                  <button
                    onClick={() => setEscaneando(false)}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar escaneo
                  </button>
                </div>
              )}

              {estado && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                    tipoEstado === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : tipoEstado === 'err'
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {estado}
                </div>
              )}

              {/* Historial de solo lectura: últimos 5 movimientos del colaborador */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Últimos 5 movimientos (Solo lectura)
                  </span>
                  <button
                    type="button"
                    onClick={() => setMostrarMovimientos((prev) => !prev)}
                    className="text-[11px] font-medium text-slate-500 underline hover:text-slate-800"
                  >
                    {mostrarMovimientos ? 'Ocultar' : 'Ver'}
                  </button>
                </div>

                {mostrarMovimientos && (
                  <>
                    {ultimosMovimientos.length === 0 ? (
                      <p className="text-[11px] text-slate-400">Aún no hay movimientos registrados.</p>
                    ) : (
                      <ul className="divide-y divide-slate-200/80 text-xs">
                        {ultimosMovimientos.map((m) => (
                          <li key={m.id} className="flex items-center justify-between py-1.5 gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                  m.tipo === 'entrada'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {m.tipo}
                              </span>
                              <span className="truncate text-slate-700 font-medium">{m.sucursal}</span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-slate-500">
                              {m.fechaHoraTexto}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>

              {/* Cierre de sesión protegido con doble confirmación para evitar toques accidentales */}
              <div className="border-t border-slate-100 pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (
                      confirm(
                        '¿Querés cerrar tu sesión de colaborador? Podrás volver a ingresar luego con tu correo y huella.'
                      )
                    ) {
                      window.localStorage.removeItem(STORAGE_PERFIL_KEY);
                      setPerfil(null);
                      setEstado('');
                      setTipoEstado('idle');
                    }
                  }}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-700"
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <footer className="mx-auto w-full max-w-md text-center text-[11px] text-slate-400">
        {identidadEmpresa
          ? `${nombreEmpresa} · Control de Asistencia`
          : 'AccesoMóvil · Portal del Colaborador'}
      </footer>
    </main>
  );
}

export default function PantallaFichaje() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <TerminalContenido />
    </Suspense>
  );
}
