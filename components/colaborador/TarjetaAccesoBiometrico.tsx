"use client";

interface Props {
  empresaNombre: string;
  colorPrimario: string;
  identificador: string;
  pin: string;
  modoAcceso: "huella" | "pin";
  soportaHuella: boolean;
  cargando: boolean;
  error: string;
  enlaceVolverHref: string;
  enlaceVolverTexto: string;
  onCambiarIdentificador: (v: string) => void;
  onCambiarPin: (v: string) => void;
  onCambiarModo: (m: "huella" | "pin") => void;
  onIngresarHuella: () => void;
  onIngresarPin: () => void;
}

export function TarjetaAccesoBiometrico({
  empresaNombre,
  colorPrimario,
  identificador,
  pin,
  modoAcceso,
  soportaHuella,
  cargando,
  error,
  enlaceVolverHref,
  enlaceVolverTexto,
  onCambiarIdentificador,
  onCambiarPin,
  onCambiarModo,
  onIngresarHuella,
  onIngresarPin,
}: Props) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-slate-50 px-4 py-6">
      <header className="flex w-full max-w-md items-center justify-between border-b border-slate-200 pb-3">
        <span className="text-xs font-semibold text-slate-500">totesh.com · Colaborador</span>
        <a href={enlaceVolverHref} className="text-xs font-semibold text-teal-700 hover:text-teal-900">
          {enlaceVolverTexto}
        </a>
      </header>

      <section className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="h-1.5 w-full" style={{ backgroundColor: colorPrimario }} />
        <div className="space-y-5 p-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {empresaNombre}
            </p>
            <h1 className="text-xl font-bold text-slate-900">Acceso con Huella</h1>
            <p className="mt-1 text-xs text-slate-500">
              Validá tu identidad con la biometría del dispositivo. El PIN queda solo como contingencia.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onCambiarModo("huella")}
              className={`rounded-lg py-2 transition ${
                modoAcceso === "huella"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Huella (WebAuthn)
            </button>
            <button
              type="button"
              onClick={() => onCambiarModo("pin")}
              className={`rounded-lg py-2 transition ${
                modoAcceso === "pin"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Contingencia PIN
            </button>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Correo o legajo</span>
              <input
                type="text"
                value={identificador}
                onChange={(e) => onCambiarIdentificador(e.target.value)}
                placeholder="nombre@empresa.com o legajo"
                autoComplete="username"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
              />
            </label>

            {modoAcceso === "pin" && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">PIN de contingencia</span>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => onCambiarPin(e.target.value)}
                  placeholder="••••"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </label>
            )}
          </div>

          {modoAcceso === "huella" ? (
            <button
              type="button"
              onClick={onIngresarHuella}
              disabled={cargando}
              style={{ backgroundColor: colorPrimario }}
              className="w-full rounded-2xl py-3.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {cargando ? "Leyendo huella..." : "Ingresar con Huella"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onIngresarPin}
              disabled={cargando}
              style={{ backgroundColor: colorPrimario }}
              className="w-full rounded-2xl py-3.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              {cargando ? "Verificando PIN..." : "Ingresar con PIN"}
            </button>
          )}

          {!soportaHuella && modoAcceso === "huella" && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Este navegador no expone WebAuthn en este contexto. Usá &ldquo;Contingencia PIN&rdquo;.
            </p>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900">
              {error}
            </div>
          )}
        </div>
      </section>

      <footer className="text-[11px] text-slate-400">
        Tote&apos;s · totesh.com · Biometría WebAuthn
      </footer>
    </main>
  );
}
