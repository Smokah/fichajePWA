"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  obtenerQrsOfflinePanel,
  marcarQrOfflineActualizadoYEliminar,
  type QrOfflineEmitido,
} from '@/app/actions/kiosco-offline-qrs';

function formatearHora24(iso: string) {
  return new Date(iso).toLocaleString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function QrsOfflinePanel({
  sucursalId,
  operadorNombre,
}: {
  sucursalId?: number | null;
  operadorNombre: string;
}) {
  const [items, setItems] = useState<QrOfflineEmitido[]>([]);
  const [cargando, setCargando] = useState(false);
  const [procesando, setProcesando] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const res = await obtenerQrsOfflinePanel(sucursalId);
      if (res.success) {
        setItems(res.items);
      }
    } finally {
      setCargando(false);
    }
  }, [sucursalId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const actualizarYEliminar = async (item: QrOfflineEmitido) => {
    setProcesando(item.id);
    setMensaje('');
    try {
      const res = await marcarQrOfflineActualizadoYEliminar(
        item.kiosk_key,
        [item.qr_token],
        operadorNombre
      );
      if (res.success) {
        setMensaje(`QR ${item.qr_token.slice(0, 12)}... marcado como actualizado y programado para eliminarse del kiosco.`);
        await cargar();
      } else {
        setMensaje(res.error || 'No se pudo actualizar el QR.');
      }
    } finally {
      setProcesando(null);
    }
  };

  const pendientes = items.filter((i) => !i.eliminado_en_kiosco);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            QR Offline emitidos por Kioscos ({pendientes.length} pendientes)
          </h3>
          <p className="text-[11px] text-slate-500">
            Revisá los códigos offline emitidos. Al marcarlos como actualizados, se eliminan automáticamente del kiosco.
          </p>
        </div>
        <button
          type="button"
          onClick={cargar}
          disabled={cargando}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {cargando ? 'Cargando...' : 'Refrescar QR'}
        </button>
      </div>

      {mensaje && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {mensaje}
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-400">No hay QR offline registrados para revisar.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">Fecha / Hora (24 hs)</th>
                <th className="py-2 pr-3">Kiosco</th>
                <th className="py-2 pr-3">Token</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-700">
                    {formatearHora24(item.emitido_at)}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-600">
                    {item.kiosk_key}
                  </td>
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-800">
                    {item.qr_token.slice(0, 18)}...
                  </td>
                  <td className="py-2 pr-3">
                    {item.eliminado_en_kiosco ? (
                      <span className="inline-flex rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Actualizado / Eliminado
                      </span>
                    ) : (
                      <span className="inline-flex rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Pendiente de revisión
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {!item.eliminado_en_kiosco && (
                      <button
                        type="button"
                        disabled={procesando === item.id}
                        onClick={() => actualizarYEliminar(item)}
                        className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {procesando === item.id ? 'Actualizando...' : 'Marcar actualizado y eliminar'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
