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
import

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
