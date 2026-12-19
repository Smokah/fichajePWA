"use client";

export const STORAGE_KIOSK_KEY = "accesomovil_kiosk_key_v1";
export const STORAGE_KIOSK_BRAND_KEY = "accesomovil_kiosk_brand_v1";
export const STORAGE_KIOSK_OFFLINE_POOL_KEY = "accesomovil_kiosk_offline_pool_v1";
export const STORAGE_KIOSK_OFFLINE_ISSUED_KEY = "accesomovil_kiosk_offline_issued_v1";
const COOKIE_KIOSK_KEY = "am_kiosk_key";

export interface QrOfflineItem {
  token: string;
  sucursalId: number;
  organizationId: string | null;
  expiresAtMs: number;
  createdAtMs: number;
  source: "server-pool" | "local-fallback";
}

export function persistirClaveKiosco(clave: string) {
  const clean = clave.trim();
  if (!clean) return;
  try {
    window.localStorage.setItem(STORAGE_KIOSK_KEY, clean);
  } catch {
    // ignorar
  }
  try {
    document.cookie = `${COOKIE_KIOSK_KEY}=${encodeURIComponent(clean)}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
  } catch {
    // ignorar
  }
}

export function leerClaveKioscoPersistida(): string {
  try {
    const ls = window.localStorage.getItem(STORAGE_KIOSK_KEY);
    if (ls && ls.trim()) return ls.trim();
  } catch {
    // ignorar
  }
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_KIOSK_KEY}=([^;]*)`));
    if (match?.[1]) return decodeURIComponent(match[1]).trim();
  } catch {
    // ignorar
  }
  return "";
}

export function limpiarClaveKioscoPersistida() {
  try {
    window.localStorage.removeItem(STORAGE_KIOSK_KEY);
    window.localStorage.removeItem(STORAGE_KIOSK_BRAND_KEY);
    window.localStorage.removeItem(STORAGE_KIOSK_OFFLINE_POOL_KEY);
    window.localStorage.removeItem(STORAGE_KIOSK_OFFLINE_ISSUED_KEY);
  } catch {
    // ignorar
  }
  try {
    document.cookie = `${COOKIE_KIOSK_KEY}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // ignorar
  }
}

export function leerPoolOffline(): QrOfflineItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KIOSK_OFFLINE_POOL_KEY);
    const arr: QrOfflineItem[] = raw ? JSON.parse(raw) : [];
    const now = Date.now();
    return arr.filter((item) => item && item.token && item.expiresAtMs > now);
  } catch {
    return [];
  }
}

export function guardarPoolOffline(items: QrOfflineItem[]) {
  try {
    window.localStorage.setItem(STORAGE_KIOSK_OFFLINE_POOL_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignorar
  }
}

export function generarTokenOfflineLocal(params: {
  sucursalId: number;
  organizationId: string | null;
  nowMs: number;
  ttlSeconds?: number;
}): QrOfflineItem {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const orgPart = params.organizationId ? params.organizationId.replace(/[^a-zA-Z0-9-]/g, "") : "none";
  const expMs = params.nowMs + (params.ttlSeconds ?? 120) * 1000;
  // Formato compatible con escaneo QR: off_<sucursalId>_<orgPart>_<expMs>_<hex>
  const token = `off_${params.sucursalId}_${orgPart}_${expMs}_${hex}`;
  return {
    token,
    sucursalId: params.sucursalId,
    organizationId: params.organizationId,
    expiresAtMs: expMs,
    createdAtMs: params.nowMs,
    source: "local-fallback",
  };
}

export function registrarQrOfflineEmitido(item: QrOfflineItem) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KIOSK_OFFLINE_ISSUED_KEY);
    const list: QrOfflineItem[] = raw ? JSON.parse(raw) : [];
    const next = [item, ...list].slice(0, 100);
    window.localStorage.setItem(STORAGE_KIOSK_OFFLINE_ISSUED_KEY, JSON.stringify(next));
  } catch {
    // ignorar
  }
}

export function contarQrOfflineEmitidos(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KIOSK_OFFLINE_ISSUED_KEY);
    const list: QrOfflineItem[] = raw ? JSON.parse(raw) : [];
    return list.length;
  } catch {
    return 0;
  }
}
