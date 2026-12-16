"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import {
  mergeBranding,
  mergeLicenseMessages,
  type TenantBranding,
  type TenantLicenseMessages,
  type EstadoLicencia,
} from "@/lib/tenant-config";

export interface IdentidadKiosco {
  sucursal_id: number;
  sucursal_nombre: string;
  organization_id: string | null;
  empresa_nombre: string;
  empresa_slug: string | null;
  license_status: EstadoLicencia;
  expires_at: string | null;
  branding: TenantBranding;
  license_messages: TenantLicenseMessages;
}

/**
 * Resuelve la identidad visual de la empresa y sede para el Kiosco
 * a partir de kiosk_key (saved o ?k= / ?key=).
 */
export async function obtenerIdentidadKioscoPorClave(
  kioskKey: string
): Promise<IdentidadKiosco | null> {
  const cleanKey = String(kioskKey ?? "").trim();
  if (!cleanKey) return null;

  const supabase = getSupabaseAdmin();
  const { data: suc, error } = await supabase
    .from("sucursales")
    .select(
      "id, nombre, organization_id, organizaciones(id, nombre, slug, license_status, expires_at, branding, license_messages)"
    )
    .eq("kiosk_key", cleanKey)
    .maybeSingle();

  if (error || !suc) return null;

  const orgRel = Array.isArray((suc as any).organizaciones)
    ? (suc as any).organizaciones[0]
    : (suc as any).organizaciones;

  const branding = mergeBranding(orgRel?.branding);
  const license_messages = mergeLicenseMessages(orgRel?.license_messages);

  return {
    sucursal_id: suc.id,
    sucursal_nombre: suc.nombre,
    organization_id: suc.organization_id ?? null,
    empresa_nombre: branding.nombre_fantasia || orgRel?.nombre || "AccesoMóvil",
    empresa_slug: orgRel?.slug ?? null,
    license_status: (orgRel?.license_status ?? "active") as EstadoLicencia,
    expires_at: orgRel?.expires_at ?? null,
    branding,
    license_messages,
  };
}
