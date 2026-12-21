"use client";

export interface QrParseado {
  valido: boolean;
  modo: "online" | "offline_local" | "invalido";
  token: string;
  sucursalId: number | null;
  organizationId: string | null;
  expiradoLocal: boolean;
}

export interface MarcaPendienteUniversal {
  id: string;
  empleadoId: string;
  origen: "qr_kiosco" | "contingencia_sin_kiosco";
  qrRaw: string;
  tipoFichaje: "entrada" | "salida";
  horaCapturadaIso: string;
  motivoContingencia?: string;
  coords?: { lat: number; lng: number; accuracy?: number } | null;
}

export const STORAGE_COLA_UNIVERSAL_KEY = "accesomovil_cola_universal_v1";

/**
 * Interpreta tanto el QR dinámico estándar (48 hex) como el QR emitido
 * en contingencia offline del kiosco (off_<sucursalId>_<orgId>_<expMs>_<hex>)
 * sin depender de red.
 */
export function parsearQrLocal(qrRaw: string): QrParseado {
  const raw = String(qrRaw ?? "").trim();
  if (!raw) {
    return { valido: false, modo: "invalido", token: "", sucursalId: null, organizationId: null, expiradoLocal: false };
  }

  let token = raw;
  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      const url = new URL(raw);
      token = (url.searchParams.get("qr") || raw).trim();
    }
  } catch {
    token = raw;
  }

  if (/^[a-f0-9]{48}$/i.test(token)) {
    return {
      valido: true,
      modo: "online",
      token: token.toLowerCase(),
      sucursalId: null,
      organizationId: null,
      expiradoLocal: false,
    };
  }

  // Formato offline: off_<sucursalId>_<orgPart>_<expMs>_<hex>
  const match = token.match(/^off_(\d+)_([a-zA-Z0-9-]+)_(\d+)_([a-f0-9]+)$/i);
  if (match) {
    const sucursalId = Number(match[1]) || null;
    const orgPart = match[2];
    const organizationId = orgPart === "none" ? null : orgPart;
    const expMs = Number(match[3]) || 0;
    const expiradoLocal = expMs > 0 ? Date.now() > expMs + 1000 * 60 * 60 * 6 : false; // tolerancia amplia offline

    return {
      valido: true,
      modo: "offline_local",
      token,
      sucursalId,
      organizationId,
      expiradoLocal,
    };
  }

  return { valido: false, modo: "invalido", token, sucursalId: null, organizationId: null, expiradoLocal: false };
}

export function leerColaUniversal(): MarcaPendienteUniversal[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLA_UNIVERSAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function guardarColaUniversal(items: MarcaPendienteUniversal[]) {
  try {
    window.localStorage.setItem(STORAGE_COLA_UNIVERSAL_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignorar
  }
}

export function encolarMarcaUniversal(item: MarcaPendienteUniversal): MarcaPendienteUniversal[] {
  const actual = leerColaUniversal();
  const siguiente = [...actual, item];
  guardarColaUniversal(siguiente);
  return siguiente;
}

/**
 * Obtiene ubicación GPS si el usuario/teléfono la permite, pero NUNCA bloquea
 * el fichaje si está denegada, apagada o sin señal.
 */
export function obtenerUbicacionSinBloquear(timeoutMs = 3500): Promise<{
  lat: number;
  lng: number;
  accuracy?: number;
} | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60_000 }
    );
  });
}
