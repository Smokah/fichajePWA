"use client";

import type { KioscoTelemetria } from '@/app/actions/kiosk-heartbeat-telemetry';

function formato24(iso?: string | null) {
  if (!iso) return '--:--:--';
  return new Date(iso).toLocaleTimeString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function MonitorKioscosPanel({
  kioscos,
  cargando,
  onActualizar,
}: {
  kioscos: KioscoTelemetria[];
  cargando: boolean;
  onActualizar: () => void;
}) {
  const totalInstanciasActivas = kioscos.reduce(
    (acc, k) => acc + (k.active_instances ?? (k.is_online ? 1 : 0)),
    0
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Estado de Tótems / Kioscos ({totalInstanciasActivas} instancias activas)
          </h3>
          <p className="text-[11px] text-slate-500">
            Telemetría de red (IP Tailscale, LAN y pública), host, ubicación y último reporte en 24 hs.
          </p>
        </div>
        <button
          type="button"
          onClick={onActualizar}
          disabled={cargando}
          className="rounded-lg border border-teal-300 bg-teal-50/50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
        >
          {cargando ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>

      {kioscos.length === 0 ? (
        <p className="text-xs text-slate-400">No hay tótems reportando telemetría todavía.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {kioscos.map((k) => (
            <article
              key={k.kiosk_key}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {k.sucursal_nombre || k.hostname || k.kiosk_key}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {k.empresa_nombre ? `${k.empresa_nombre} · ` : ''}
                    <span className="font-mono">{k.kiosk_key}</span>
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    k.is_online
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {k.is_online ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 text-[11px]">
                <div>
                  <span className="block text-[10px] uppercase text-slate-400">Instancias activas</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {k.active_instances ?? (k.is_online ? 1 : 0)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-slate-400">Último reporte (24h)</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formato24(k.last_seen_at)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-slate-400">IP Tailscale</span>
                  <span className="font-mono text-slate-800">
                    {k.tailscale_ip || '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-slate-400">IP LAN / Pública</span>
                  <span className="font-mono text-slate-800">
                    {k.local_ip || k.public_ip || '—'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                <span className="truncate">
                  Host: <strong className="font-mono">{k.hostname || 'sin dato'}</strong>
                  {k.location_label ? ` · ${k.location_label}` : ''}
                </span>
                {(k.pending_offline_qrs ?? 0) > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                    {k.pending_offline_qrs} QR offline
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
