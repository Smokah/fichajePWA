"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { autenticarAdmin } from "./admin";
import { normalizeEmail, normalizeName, sha256Hex } from "@/lib/validators";
import { normalizarErrorEs } from "@/lib/error-handler";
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
  try {
    await exigirSuperadminGlobal(credenciales);
    const supabase = getSupabaseAdmin();

    const { data: orgs, error } = await supabase
      .from("organizaciones")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw new Error(normalizarErrorEs(error.message, "Error cargando organizaciones."));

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
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudieron listar las organizaciones."));
  }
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
  try {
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
      throw new Error(normalizarErrorEs(orgErr.message, "No se pudo crear la organización."));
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
      throw new Error("Organización creada, pero falló el alta de la sucursal inicial.");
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
        throw new Error("Organización creada, pero falló el alta del usuario administrativo.");
      }
    }

    return { ok: true, organization_id: org.id };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo crear la organización."));
  }
}

/**
 * Cambia el estado de la licencia ('active' | 'grace_period' | 'suspended')
 * y verifica que el cambio se haya persistido realmente en Supabase.
 */
export async function cambiarEstadoLicenciaMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  nuevoEstado: EstadoLicencia
) {
  try {
    await exigirSuperadminGlobal(credenciales);
    if (!["active", "grace_period", "suspended"].includes(nuevoEstado)) {
      throw new Error("Estado de licencia inválido.");
    }

    const supabase = getSupabaseAdmin();
    const { data: org, error: fetchErr } = await supabase
      .from("organizaciones")
      .select("id, expires_at, billing_cycle_days")
      .eq("id", organizationId)
      .maybeSingle();

    if (fetchErr || !org) {
      throw new Error("Organización no encontrada en la base de datos.");
    }

    const updatePayload: Record<string, unknown> = {
      license_status: nuevoEstado,
      updated_at: new Date().toISOString(),
    };

    if (nuevoEstado === "active" && new Date(org.expires_at).getTime() <= Date.now()) {
      const diasPlan = Math.max(1, Number(org.billing_cycle_days) || 30);
      updatePayload.expires_at = new Date(Date.now() + diasPlan * 86400 * 1000).toISOString();
    }

    const { data: updated, error } = await supabase
      .from("organizaciones")
      .update(updatePayload)
      .eq("id", organizationId)
      .select("id, license_status, expires_at")
      .maybeSingle();

    if (error) {
      throw new Error(normalizarErrorEs(error.message, "No se pudo actualizar el estado de la licencia."));
    }
    if (!updated || updated.license_status !== nuevoEstado) {
      throw new Error("No se confirmó el cambio de estado en la base de datos.");
    }

    return { ok: true, license_status: updated.license_status, expires_at: updated.expires_at };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo cambiar el estado de la licencia."));
  }
}

export async function renovarCicloPlanMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  diasCustom?: number
) {
  try {
    await exigirSuperadminGlobal(credenciales);
    const supabase = getSupabaseAdmin();

    const { data: org, error } = await supabase
      .from("organizaciones")
      .select("id, expires_at, billing_cycle_days")
      .eq("id", organizationId)
      .maybeSingle();

    if (error || !org) throw new Error("Organización no encontrada.");

    const diasASumar = Math.max(1, Number(diasCustom) || Number(org.billing_cycle_days) || 30);
    const nowMs = Date.now();
    const currentExpMs = new Date(org.expires_at).getTime();
    const baseMs = currentExpMs > nowMs ? currentExpMs : nowMs;
    const nextExpiresAt = new Date(baseMs + diasASumar * 86400 * 1000).toISOString();

    const { data: updated, error: updErr } = await supabase
      .from("organizaciones")
      .update({
        expires_at: nextExpiresAt,
        license_status: "active",
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId)
      .select("id, expires_at")
      .maybeSingle();

    if (updErr || !updated) {
      throw new Error(normalizarErrorEs(updErr?.message, "No se pudo renovar el ciclo del plan."));
    }
    return { ok: true, expires_at: updated.expires_at, dias_aplicados: diasASumar };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo renovar el ciclo del plan."));
  }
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
  try {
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

    if (error) throw new Error(normalizarErrorEs(error.message, "No se pudo actualizar el plan."));
    return { ok: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo actualizar el plan y cupos."));
  }
}

export async function actualizarConfiguracionEmpresaMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  datos: {
    branding: TenantBranding;
    license_messages: TenantLicenseMessages;
  }
) {
  try {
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

    if (error) throw new Error(normalizarErrorEs(error.message, "Error guardando configuración."));
    return { ok: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo guardar la configuración de la empresa."));
  }
}
