"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface ServerClockState {
  /** Hora formateada HH:mm:ss en America/Argentina/Buenos_Aires */
  horaFormateada: string;
  /** Timestamp epoch ms actual calculado con offset NTP/servidor (no BIOS) */
  getTrustedNowMs: () => number;
  /** ISO string UTC confiable calculado con offset NTP/servidor */
  getTrustedNowIso: () => string;
  /** Indica si ya se sincronizó al menos una vez contra reloj de red */
  sincronizado: boolean;
  /** Desviación detectada entre reloj del dispositivo y hora oficial (ms) */
  offsetMs: number;
  /** Fuente activa de la última sincronización exitosa */
  fuente: string;
  /** Fuerza una resincronización inmediata */
  resincronizar: () => Promise<void>;
}

const STORAGE_CLOCK_OFFSET_KEY = "accesomovil_trusted_clock_offset_v1";

/**
 * Sincroniza un reloj de alta precisión contra tiempo de red/NTP con compensación de latencia (RTT/2),
 * utilizando performance.now() como cronómetro monotónico para que el avance de segundos
 * jamás dependa del reloj del sistema operativo / BIOS.
 */
export function useServerClock(syncIntervalMs = 60_000): ServerClockState {
  const [horaFormateada, setHoraFormateada] = useState("");
  const [sincronizado, setSincronizado] = useState(false);
  const [offsetMs, setOffsetMs] = useState(0);
  const [fuente, setFuente] = useState("Sincronizando...");

  // Base monotónica: ancla (serverEpochMs - performance.now()) inmune a cambios de reloj del SO/BIOS
  const baseAnchorRef = useRef<number | null>(null);

  const sincronizar = useCallback(async () => {
    // 1. Fuente primaria: nuestro propio backend (/api/time) con cálculo de RTT/2
    try {
      const t0Perf = performance.now();
      const t0Date = Date.now();
      const res = await fetch(`/api/time?t=${t0Date}`, {
        cache: "no-store",
      });
      const t1Perf = performance.now();

      if (res.ok) {
        const data = await res.json();
        const rtt = Math.max(0, t1Perf - t0Perf);
        const serverMs = Number(data.unixMs) + rtt / 2;

        baseAnchorRef.current = serverMs - t1Perf;
        const diff = Math.round(serverMs - Date.now());
        setOffsetMs(diff);
        setSincronizado(true);
        setFuente("Servidor NTP");

        try {
          window.localStorage.setItem(STORAGE_CLOCK_OFFSET_KEY, String(diff));
        } catch {
          // ignorar
        }
        return;
      }
    } catch {
      // Si falla /api/time, probar respaldo público NTP HTTP
    }

    // 2. Respaldo secundario: TimeAPI / WorldTimeAPI (America/Argentina/Buenos_Aires)
    try {
      const t0Perf = performance.now();
      const res = await fetch(
        "https://timeapi.io/api/time/current/zone?timeZone=America%2FArgentina%2FBuenos_Aires",
        { cache: "no-store" }
      );
      const t1Perf = performance.now();

      if (res.ok) {
        const data = await res.json();
        if (data?.dateTime) {
          const parsedMs = new Date(`${data.dateTime}-03:00`).getTime();
          if (!Number.isNaN(parsedMs)) {
            const rtt = Math.max(0, t1Perf - t0Perf);
            const serverMs = parsedMs + rtt / 2;
            baseAnchorRef.current = serverMs - t1Perf;
            const diff = Math.round(serverMs - Date.now());
            setOffsetMs(diff);
            setSincronizado(true);
            setFuente("NTP Externo");
            try {
              window.localStorage.setItem(STORAGE_CLOCK_OFFSET_KEY, String(diff));
            } catch {
              // ignorar
            }
            return;
          }
        }
      }
    } catch {
      // Si está completamente sin internet, usar el último offset calibrado en localStorage
    }

    // 3. Modo offline: aplicar el último offset conocido en vez de confiar ciegamente en BIOS
    if (baseAnchorRef.current === null) {
      try {
        const savedOffset = Number(window.localStorage.getItem(STORAGE_CLOCK_OFFSET_KEY) || "0");
        baseAnchorRef.current = Date.now() + savedOffset - performance.now();
        setOffsetMs(savedOffset);
        setFuente(savedOffset !== 0 ? "Offset NTP en caché" : "Reloj local (sin red)");
      } catch {
        baseAnchorRef.current = Date.now() - performance.now();
      }
    }
  }, []);

  const getTrustedNowMs = useCallback(() => {
    if (baseAnchorRef.current !== null) {
      return Math.round(baseAnchorRef.current + performance.now());
    }
    return Date.now();
  }, []);

  const getTrustedNowIso = useCallback(() => {
    return new Date(getTrustedNowMs()).toISOString();
  }, [getTrustedNowMs]);

  useEffect(() => {
    sincronizar();
    const syncTimer = setInterval(sincronizar, syncIntervalMs);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        sincronizar();
      }
    };
    const onOnline = () => sincronizar();

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    return () => {
      clearInterval(syncTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [sincronizar, syncIntervalMs]);

  // Tick visual cada 250ms para que el cambio de segundo sea exacto y sin saltos
  useEffect(() => {
    const renderTick = () => {
      const nowMs = getTrustedNowMs();
      setHoraFormateada(
        new Date(nowMs).toLocaleTimeString("es-AR", {
          timeZone: "America/Argentina/Buenos_Aires",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    renderTick();
    const uiTimer = setInterval(renderTick, 250);
    return () => clearInterval(uiTimer);
  }, [getTrustedNowMs]);

  return {
    horaFormateada,
    getTrustedNowMs,
    getTrustedNowIso,
    sincronizado,
    offsetMs,
    fuente,
    resincronizar: sincronizar,
  };
}
