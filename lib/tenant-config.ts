export type PlanKey = "inicial" | "crecimiento" | "empresa" | "custom";
export type EstadoLicencia = "active" | "grace_period" | "suspended";

export interface PlanDefinicion {
  id: Exclude<PlanKey, "custom">;
  nombre: string;
  descripcion: string;
  max_sucursales: number;
  max_empleados: number;
  dias_ciclo: number;
  setup_multiplicador: string;
  destacado?: boolean;
}

export const CATALOGO_PLANES: Record<Exclude<PlanKey, "custom">, PlanDefinicion> = {
  inicial: {
    id: "inicial",
    nombre: "Plan Inicial",
    descripcion: "Comercio, taller, local único o PYME chica",
    max_sucursales: 1,
    max_empleados: 15,
    dias_ciclo: 30,
    setup_multiplicador: "1,5x abono mensual",
  },
  crecimiento: {
    id: "crecimiento",
    nombre: "Plan Crecimiento",
    descripcion: "Empresa multi-sucursal o dotación media/alta",
    max_sucursales: 3,
    max_empleados: 45,
    dias_ciclo: 30,
    setup_multiplicador: "1,5x abono mensual",
    destacado: true,
  },
  empresa: {
    id: "empresa",
    nombre: "Plan Empresa",
    descripcion: "Operación amplia, múltiples sedes o turnos continuos",
    max_sucursales: 8,
    max_empleados: 120,
    dias_ciclo: 30,
    setup_multiplicador: "2x abono mensual (incluye despliegue)",
  },
};

export interface TenantBranding {
  logo_url: string;
  nombre_fantasia: string;
  cuit: string;
  direccion: string;
  telefono_soporte: string;
  email_soporte: string;
  color_primario: string;
}

export interface TenantLicenseMessages {
  aviso_vencimiento: string;
  gracia_titulo: string;
  gracia_cuerpo: string;
  gracia_pie: string;
  suspendida_titulo: string;
  suspendida_cuerpo: string;
  suspendida_pie: string;
}

export const DEFAULT_BRANDING: TenantBranding = {
  logo_url: "",
  nombre_fantasia: "",
  cuit: "",
  direccion: "",
  telefono_soporte: "",
  email_soporte: "",
  color_primario: "#0f172a",
};

export const DEFAULT_LICENSE_MESSAGES: TenantLicenseMessages = {
  aviso_vencimiento:
    "Tu licencia vence el {fecha} ({dias} día(s)). Coordiná la renovación para evitar la pausa del panel de gestión.",
  gracia_titulo: "Panel administrativo pausado",
  gracia_cuerpo:
    "Tu licencia venció el {fecha}. Mientras regularizás el pago, el acceso a informes, altas y configuración permanece bloqueado.",
  gracia_pie:
    "Operación garantizada: tus colaboradores siguen pudiendo registrar sus fichajes con normalidad.",
  suspendida_titulo: "Servicio pausado por falta de pago",
  suspendida_cuerpo:
    "El acceso al panel administrativo y el registro de nuevos fichajes se encuentran suspendidos hasta regularizar el abono vigente (vencimiento: {fecha}).",
  suspendida_pie: "Contactá a soporte comercial para rehabilitar la licencia de inmediato.",
};

export function mergeBranding(raw?: Partial<TenantBranding> | null): TenantBranding {
  return {
    ...DEFAULT_BRANDING,
    ...(raw ?? {}),
  };
}

export function mergeLicenseMessages(
  raw?: Partial<TenantLicenseMessages> | null
): TenantLicenseMessages {
  return {
    ...DEFAULT_LICENSE_MESSAGES,
    ...(raw ?? {}),
  };
}

export function interpolarMensajeLicencia(
  plantilla: string,
  vars: { fecha: string; dias: number; empresa: string }
): string {
  return String(plantilla ?? "")
    .replace(/\{fecha\}/g, vars.fecha)
    .replace(/\{dias\}/g, String(Math.max(0, vars.dias)))
    .replace(/\{empresa\}/g, vars.empresa);
}
