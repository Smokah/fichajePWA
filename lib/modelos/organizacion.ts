import type { PlanKey, EstadoLicencia, TenantBranding, TenantLicenseMessages } from "@/lib/tenant-config";

export interface CredencialesAdmin {
  identificador: string;
  pin: string;
}

export interface OrganizacionBase {
  id: string;
  nombre: string;
  slug: string;
  plan_id: PlanKey;
  billing_cycle_days: number;
  license_status: EstadoLicencia;
  expires_at: string;
  max_sucursales: number;
  max_empleados: number;
  branding: TenantBranding;
  license_messages: TenantLicenseMessages;
  sucursales_activas: number;
  empleados_activos: number;
}

export function generarSlug(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function calcularDiasRestantes(expiresAt: string, ahoraMs = Date.now()): number {
  return Math.ceil((new Date(expiresAt).getTime() - ahoraMs) / 86_400_000);
}

/**
 * Helper recursivo para fusionar objetos de configuración anidados (ej. branding)
 * sin perder valores por defecto de totesh.com.
 */
export function fusionarConfiguracionRecursiva<T extends Record<string, any>>(
  base: T,
  override?: Partial<T> | null
): T {
  if (!override || typeof override !== "object") return { ...base };
  const resultado: Record<string, any> = { ...base };
  for (const clave of Object.keys(override)) {
    const valBase = resultado[clave];
    const valNuevo = (override as Record<string, any>)[clave];
    if (
      valNuevo &&
      typeof valNuevo === "object" &&
      !Array.isArray(valNuevo) &&
      valBase &&
      typeof valBase === "object"
    ) {
      resultado[clave] = fusionarConfiguracionRecursiva(valBase, valNuevo);
    } else if (valNuevo !== undefined && valNuevo !== null) {
      resultado[clave] = valNuevo;
    }
  }
  return resultado as T;
}

/**
 * Reintento recursivo con backoff exponencial para operaciones de red/heartbeat.
 */
export async function reintentarConBackoff<T>(
  operacion: () => Promise<T>,
  intentosRestantes = 3,
  demoraMs = 800
): Promise<T> {
  try {
    return await operacion();
  } catch (err) {
    if (intentosRestantes <= 1) throw err;
    await new Promise((resolve) => setTimeout(resolve, demoraMs));
    return reintentarConBackoff(operacion, intentosRestantes - 1, demoraMs * 2);
  }
}
