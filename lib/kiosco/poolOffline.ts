export interface QrOfflineItem {
  token: string;
  sucursal_nombre?: string;
  expira_en?: number;
}

const PREFIJO_POOL = "totesh_qr_pool_v1_";

export function leerPoolOffline(kioskKey: string): QrOfflineItem[] {
  try {
    const raw = window.localStorage.getItem(`${PREFIJO_POOL}${kioskKey}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function guardarPoolOffline(kioskKey: string, items: QrOfflineItem[]) {
  try {
    window.localStorage.setItem(`${PREFIJO_POOL}${kioskKey}`, JSON.stringify(items));
  } catch {
    // ignorar cuota local
  }
}

export function tomarQrVigente(kioskKey: string, ahoraMs = Date.now()): QrOfflineItem | null {
  const vigentes = leerPoolOffline(kioskKey).filter(
    (item) => item?.token && (!item.expira_en || item.expira_en > ahoraMs)
  );
  if (vigentes.length === 0) return null;
  const [elegido, ...resto] = vigentes;
  guardarPoolOffline(kioskKey, resto);
  return elegido;
}
