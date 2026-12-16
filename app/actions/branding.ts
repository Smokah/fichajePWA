"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { mergeBranding, type TenantBranding } from "@/lib/tenant-config";

export interface IdentidadPublicaEmpresa {
  organization_id: string;
  nombre: string;
  slug: string;
  sucursal_nombre?: string | null;
  branding: TenantBranding;
}

/**
 * Resuelve la identidad visual (logo, nombre de fantasía, color primario, datos de soporte)
 * para mostrarla en la Terminal de Colaboradores (/) antes o durante el fichaje.
 * Soporta búsqueda por:
 * 1) ?org=slug-empresa
 * 2) ?sucursalId=... o ?kiosk=...
 * 3) email del colaborador (cuando ingresa su correo para fichar o enrolarse)
 */
export async function obtenerIdentidadEmpresaPublica(params: {
  orgSlug?: string | null;
  sucursalId?: string | number | null;
  kioskKey?: string | null;
  empleadoEmail?: string | null;
}): Promise<IdentidadPublicaEmpresa | null> {
  const supabase = getSupabaseAdmin();

  // 1. Por slug explícito en URL (?org=distribuidora-norte)
  const cleanSlug = String(params.orgSlug ?? "").trim().toLowerCase();
  if (cleanSlug) {
    const { data: org } = await supabase
      .from("organizaciones")
      .select("id, nombre, slug, branding")
      .eq("slug", cleanSlug)
      .maybeSingle();

    if (org) {
      return {
        organization_id: org.id,
        nombre: org.nombre,
        slug: org.slug,
        branding: mergeBranding(org.branding),
      };
    }
  }

  // 2. Por sucursalId o kioskKey (cuando el colaborador escanea el QR del tótem/kiosco)
  const cleanSucId = Number(params.sucursalId);
  const cleanKiosk = String(params.kioskKey ?? "").trim();

  if (cleanSucId || cleanKiosk) {
    let sucQuery = supabase
      .from("sucursales")
      .select("id, nombre, organization_id, organizaciones(id, nombre, slug, branding)");

    if (cleanSucId) {
      sucQuery = sucQuery.eq("id", cleanSucId);
    } else {
      sucQuery = sucQuery.eq("kiosk_key", cleanKiosk);
    }

    const { data: suc } = await sucQuery.maybeSingle();
    const orgRel = Array.isArray((suc as any)?.organizaciones)
      ? (suc as any).organizaciones[0]
      : (suc as any)?.organizaciones;

    if (orgRel) {
      return {
        organization_id: orgRel.id,
        nombre: orgRel.nombre,
        slug: orgRel.slug,
        sucursal_nombre: suc?.nombre ?? null,
        branding: mergeBranding(orgRel.branding),
      };
    }
  }

  // 3. Por correo del empleado (cuando el colaborador escribe su email en el celular)
  const cleanEmail = String(params.empleadoEmail ?? "").trim().toLowerCase();
  if (cleanEmail && cleanEmail.includes("@")) {
    const { data: emp } = await supabase
      .from("empleados")
      .select("id, organization_id, sucursales(nombre), organizaciones(id, nombre, slug, branding)")
      .ilike("email", cleanEmail)
      .limit(1)
      .maybeSingle();

    const orgRel = Array.isArray((emp as any)?.organizaciones)
      ? (emp as any).organizaciones[0]
      : (emp as any)?.organizaciones;
    const sucRel = Array.isArray((emp as any)?.sucursales)
      ? (emp as any).sucursales[0]
      : (emp as any)?.sucursales;

    if (orgRel) {
      return {
        organization_id: orgRel.id,
        nombre: orgRel.nombre,
        slug: orgRel.slug,
        sucursal_nombre: sucRel?.nombre ?? null,
        branding: mergeBranding(orgRel.branding),
      };
    }
  }

  return null;
}
