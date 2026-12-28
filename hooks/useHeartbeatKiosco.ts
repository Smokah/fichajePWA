"use client";

import { useCallback, useEffect, useRef } from "react";
import { reintentarConBackoff } from "@/lib/modelos/organizacion";

interface ParamsHeartbeat {
  kioskKey: string;
  instanceId: string;
  qrId: string;
  qrEsOffline: boolean;
  pendientesOffline: number;
  enviarHeartbeat: (payload: {
    kioskKey: string;
    instanceId: string;
    qrToken: string;
    esOffline: boolean;
    pendientesOffline: number;
  }) => Promise<void>;
  onEstadoRed?: (online: boolean) => void;
}

export function useHeartbeatKiosco({
  kioskKey,
  instanceId,
  qrId,
  qrEsOffline,
  pendientesOffline,
  enviarHeartbeat,
  onEstadoRed,
}: ParamsHeartbeat) {
  const envioRef = useRef(false);

  const ejecutar = useCallback(async () => {
    if (!kioskKey || !instanceId || envioRef.current) return;
    envioRef.current = true;
    try {
      await reintentarConBackoff(
        () =>
          enviarHeartbeat({
            kioskKey,
            instanceId,
            qrToken: qrId,
            esOffline: qrEsOffline,
            pendientesOffline,
          }),
        2,
        700
      );
      onEstadoRed?.(true);
    } catch {
      onEstadoRed?.(false);
    } finally {
      envioRef.current = false;
    }
  }, [kioskKey, instanceId, qrId, qrEsOffline, pendientesOffline, enviarHeartbeat, onEstadoRed]);

  useEffect(() => {
    if (!kioskKey) return;
    ejecutar();
    const timer = setInterval(ejecutar, 25_000);
    return () => clearInterval(timer);
  }, [kioskKey, ejecutar]);

  return { ejecutarHeartbeat: ejecutar };
}
