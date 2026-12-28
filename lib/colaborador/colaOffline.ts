export interface MarcaPendienteUniversal {
  id: string;
  empleadoId: string;
  tipo: "entrada" | "salida";
  origen: "qr_kiosco" | "contingencia";
  qrToken?: string;
  biometriaVerificada?: boolean;
  credentialId?: string;
  assertion?: Record<string, unknown>;
  creadoAt: string;
}

const STORAGE_COLA_KEY = "accesomovil_cola_universal_v1";
const STORAGE_COLA_LEGACY_KEY = "accesomovil_cola_offline";
const STORAGE_IDENTIDAD_KEY = "accesomovil_identidad_empresa_v1";

export function leerColaUniversal(): MarcaPendienteUniversal[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLA_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function guardarColaUniversal(items: MarcaPendienteUniversal[]) {
  try {
    window.localStorage.setItem(STORAGE_COLA_KEY, JSON.stringify(items));
  } catch {
    // ignorar cuota excedida
  }
}

export function leerColaLegacy(): MarcaPendienteUniversal[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLA_LEGACY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function limpiarColaLegacy() {
  try {
    window.localStorage.removeItem(STORAGE_COLA_LEGACY_KEY);
  } catch {
    // ignorar
  }
}

export function deduplicarCola(items: MarcaPendienteUniversal[]): MarcaPendienteUniversal[] {
  const vistos = new Set<string>();
  return items.filter((item) => {
    if (!item?.id || vistos.has(item.id)) return false;
    vistos.add(item.id);
    return true;
  });
}

export function leerIdentidadCache<T>(): T | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_IDENTIDAD_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function guardarIdentidadCache<T>(data: T) {
  try {
    window.localStorage.setItem(STORAGE_IDENTIDAD_KEY, JSON.stringify(data));
  } catch {
    // ignorar
  }
}
