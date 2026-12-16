"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { autenticarAdmin } from "./admin";
import { normalizeEmail, normalizeName, sha256Hex } from "@/lib/validators";
import {
  CATALOGO_PLANES,
  DEFAULT_BRANDING,
  DEFAULT_LICENSE_MESSAGES,
  mergeBranding,
  mergeLicenseMessages,
  type PlanKey,
  type EstadoLicencia,
  type TenantBranding,
  type TenantLicenseMessages,
} from "@/lib/tenant-config";

export interface OrganizacionMaestro {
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
  created_at: string;
  updated_at?: string;
  sucursales_activas: number;
  empleados_activos: number;
}

async function exigirSuperadminGlobal(credenciales: { identificador: string; pin: string }) {
  const session = await autenticarAdmin(credenciales.identificador, credenciales.pin);
  if (session.rol !== "superadmin" || session.organization_id !== null) {
    throw new Error("Acceso exclusivo para Superadmin global.");
  }
  return session;
}

export async function listarOrganizacionesMaestro(credenciales: {
  identificador: string;
  pin: string;
}): Promise<OrganizacionMaestro[]> {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const { data: orgs, error } = await supabase
    .from("organizaciones")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error("Error cargando organizaciones: " + error.message);

  const [{ data: sucursales }, { data: empleados }] = await Promise.all([
    supabase.from("sucursales").select("organization_id, is_active"),
    supabase.from("empleados").select("organization_id, is_active"),
  ]);

  return (orgs ?? []).map((org: any) => {
    const sucActivas = (sucursales ?? []).filter(
      (s: any) => s.organization_id === org.id && s.is_active !== false
    ).length;
    const empActivos = (empleados ?? []).filter(
      (e: any) => e.organization_id === org.id && e.is_active !== false
    ).length;

    return {
      ...org,
      plan_id: (org.plan_id ?? "inicial") as PlanKey,
      billing_cycle_days: Number(org.billing_cycle_days) || 30,
      branding: mergeBranding(org.branding),
      license_messages: mergeLicenseMessages(org.license_messages),
      sucursales_activas: sucActivas,
      empleados_activos: empActivos,
    };
  });
}

export async function crearOrganizacionMaestro(
  credenciales: { identificador: string; pin: string },
  datos: {
    nombre: string;
    slug: string;
    plan: PlanKey;
    max_sucursales?: number;
    max_empleados?: number;
    dias_vigencia: number;
    admin_nombre: string;
    admin_email: string;
    admin_pin: string;
    sucursal_inicial?: string;
    branding?: Partial<TenantBranding>;
  }
) {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const nombre = normalizeName(datos.nombre);
  const slug = String(datos.slug ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const dias = Math.max(1, Number(datos.dias_vigencia) || 30);

  if (!nombre || !slug) {
    throw new Error("Nombre y slug de la organización son obligatorios.");
  }

  const limits =
    datos.plan === "custom"
      ? {
          max_sucursales: Math.max(1, Number(datos.max_sucursales) || 1),
          max_empleados: Math.max(1, Number(datos.max_empleados) || 10),
        }
      : {
          max_sucursales: CATALOGO_PLANES[datos.plan].max_sucursales,
          max_empleados: CATALOGO_PLANES[datos.plan].max_empleados,
        };

  const expiresAt = new Date(Date.now() + dias * 86400 * 1000).toISOString();
  const brandingInicial = mergeBranding({
    ...DEFAULT_BRANDING,
    nombre_fantasia: nombre,
    ...(datos.branding ?? {}),
  });

  const { data: org, error: orgErr } = await supabase
    .from("organizaciones")
    .insert({
      nombre,
      slug,
      plan_id: datos.plan,
      billing_cycle_days: dias,
      license_status: "active",
      expires_at: expiresAt,
      max_sucursales: limits.max_sucursales,
      max_empleados: limits.max_empleados,
      branding: brandingInicial,
      license_messages: DEFAULT_LICENSE_MESSAGES,
    })
    .select()
    .single();

  if (orgErr) {
    if (orgErr.message.includes("duplicate")) {
      throw new Error("Ya existe una organización con ese identificador (slug).");
    }
    throw new Error(orgErr.message);
  }

  const nombreSucursal = normalizeName(datos.sucursal_inicial || "Casa Central");
  const kioskBytes = new Uint8Array(12);
  crypto.getRandomValues(kioskBytes);
  const kioskKey = Array.from(kioskBytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);

  const { data: sucursal, error: sucErr } = await supabase
    .from("sucursales")
    .insert({
      organization_id: org.id,
      nombre: nombreSucursal,
      kiosk_key: kioskKey,
      is_active: true,
    })
    .select("id")
    .single();

  if (sucErr) {
    throw new Error("Organización creada, pero falló el alta de la sucursal inicial: " + sucErr.message);
  }

  if (datos.admin_email && datos.admin_pin) {
    const adminEmail = normalizeEmail(datos.admin_email);
    const adminNombre = normalizeName(datos.admin_nombre || "Administrador");
    const cleanPin = String(datos.admin_pin).trim();
    if (!/^\d{4,8}$/.test(cleanPin)) {
      throw new Error("El PIN del administrador debe tener entre 4 y 8 dígitos.");
    }
    const pinHash = await sha256Hex(cleanPin);

    const { error: userErr } = await supabase.from("usuarios_admin").insert({
      nombre: adminNombre,
      email: adminEmail,
      pin_hash: pinHash,
      rol: "administrativo",
      sucursal_id: sucursal?.id ?? null,
      activo: true,
      organization_id: org.id,
    });

    if (userErr) {
      throw new Error("Organización creada, pero falló el alta del usuario administrativo: " + userErr.message);
    }
  }

  return { ok: true, organization_id: org.id };
}

/**
 * Cambia únicamente el estado de la licencia ('active' | 'grace_period' | 'suspended')
 * SIN sumar días adicionales. Si la licencia ya estaba vencida y se pasa a 'active',
 * aplica los días correspondientes al ciclo del plan adquirido (billing_cycle_days).
 */
export async function cambiarEstadoLicenciaMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  nuevoEstado: EstadoLicencia
) {
  await exigirSuperadminGlobal(credenciales);
  if (!["active", "grace_period", "suspended"].includes(nuevoEstado)) {
    throw new Error("Estado de licencia inválido.");
  }

  const supabase = getSupabaseAdmin();
  const { data: org, error: fetchErr } = await supabase
    .from("organizaciones")
    .select("id, expires_at, billing_cycle_days")
    .eq("id", organizationId)
    .single();

  if (fetchErr || !org) throw new Error("Organización no encontrada.");

  const updatePayload: Record<string, unknown> = {
    license_status: nuevoEstado,
    updated_at: new Date().toISOString(),
  };

  // Solo si se activa una licencia que ya había vencido, se asignan los días del ciclo del plan adquirido
  if (nuevoEstado === "active" && new Date(org.expires_at).getTime() <= Date.now()) {
    const diasPlan = Math.max(1, Number(org.billing_cycle_days) || 30);
    updatePayload.expires_at = new Date(Date.now() + diasPlan * 86400 * 1000).toISOString();
  }

  const { error } = await supabase
    .from("organizaciones")
    .update(updatePayload)
    .eq("id", organizationId);

  if (error) throw new Error(error.message);
  return { ok: true };
}

/**
 * Renueva un nuevo ciclo según el plan adquirido (billing_cycle_days),
 * sumando desde el vencimiento vigente (o desde hoy si ya estaba vencida).
 */
export async function renovarCicloPlanMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  diasCustom?: number
) {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const { data: org, error } = await supabase
    .from("organizaciones")
    .select("id, expires_at, billing_cycle_days")
    .eq("id", organizationId)
    .single();

  if (error || !org) throw new Error("Organización no encontrada.");

  const diasASumar = Math.max(1, Number(diasCustom) || Number(org.billing_cycle_days) || 30);
  const nowMs = Date.now();
  const currentExpMs = new Date(org.expires_at).getTime();
  const baseMs = currentExpMs > nowMs ? currentExpMs : nowMs;
  const nextExpiresAt = new Date(baseMs + diasASumar * 86400 * 1000).toISOString();

  const { error: updErr } = await supabase
    .from("organizaciones")
    .update({
      expires_at: nextExpiresAt,
      license_status: "active",
      updated_at: new Date().toISOString(),
    })
    .eq("id", organizationId);

  if (updErr) throw new Error(updErr.message);
  return { ok: true, expires_at: nextExpiresAt, dias_aplicados: diasASumar };
}

export async function actualizarPlanYCuposMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  datos: {
    plan_id: PlanKey;
    max_sucursales: number;
    max_empleados: number;
    billing_cycle_days: number;
  }
) {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const cleanSuc = Math.max(1, Number(datos.max_sucursales) || 1);
  const cleanEmp = Math.max(1, Number(datos.max_empleados) || 1);
  const cleanDias = Math.max(1, Number(datos.billing_cycle_days) || 30);

  const [{ count: sucActivas }, { count: empActivos }] = await Promise.all([
    supabase
      .from("sucursales")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_active", true),
    supabase
      .from("empleados")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_active", true),
  ]);

  if ((sucActivas ?? 0) > cleanSuc || (empActivos ?? 0) > cleanEmp) {
    throw new Error(
      `No podés fijar topes menores a los registros activos (${sucActivas ?? 0} sucursales, ${empActivos ?? 0} empleados).`
    );
  }

  const { error } = await supabase
    .from("organizaciones")
    .update({
      plan_id: datos.plan_id,
      max_sucursales: cleanSuc,
      max_empleados: cleanEmp,
      billing_cycle_days: cleanDias,
      updated_at: new Date().toISOString(),
    })
    .eq("id", organizationId);

  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function actualizarConfiguracionEmpresaMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  datos: {
    branding: TenantBranding;
    license_messages: TenantLicenseMessages;
  }
) {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const { error } = await supabase
    .from("organizaciones")
    .update({
      branding: mergeBranding(datos.branding),
      license_messages: mergeLicenseMessages(datos.license_messages),
      updated_at: new Date().toISOString(),
    })
    .eq("id", organizationId);

  if (error) throw new Error("Error guardando configuración de empresa: " + error.message);
  return { ok: true };
}
