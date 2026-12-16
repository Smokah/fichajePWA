"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { autenticarAdmin } from "./admin";
import { normalizeEmail, normalizeName, sha256Hex } from "@/lib/validators";

export type PlanKey = "inicial" | "crecimiento" | "empresa" | "custom";
export type LicenseStatus = "active" | "grace_period" | "suspended";

export interface OrganizacionMaestro {
  id: string;
  nombre: string;
  slug: string;
  license_status: LicenseStatus;
  expires_at: string;
  max_sucursales: number;
  max_empleados: number;
  created_at: string;
  updated_at?: string;
  sucursales_activas: number;
  empleados_activos: number;
}

const PLAN_LIMITS: Record<Exclude<PlanKey, "custom">, { max_sucursales: number; max_empleados: number }> = {
  inicial: { max_sucursales: 1, max_empleados: 15 },
  crecimiento: { max_sucursales: 3, max_empleados: 45 },
  empresa: { max_sucursales: 8, max_empleados: 120 },
};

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
      : PLAN_LIMITS[datos.plan];

  const expiresAt = new Date(Date.now() + dias * 86400 * 1000).toISOString();

  const { data: org, error: orgErr } = await supabase
    .from("organizaciones")
    .insert({
      nombre,
      slug,
      license_status: "active",
      expires_at: expiresAt,
      max_sucursales: limits.max_sucursales,
      max_empleados: limits.max_empleados,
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

export async function renovarLicenciaMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  diasASumar = 30
) {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const { data: org, error } = await supabase
    .from("organizaciones")
    .select("id, expires_at")
    .eq("id", organizationId)
    .single();

  if (error || !org) throw new Error("Organización no encontrada.");

  const nowMs = Date.now();
  const currentExpMs = new Date(org.expires_at).getTime();
  const baseMs = currentExpMs > nowMs ? currentExpMs : nowMs;
  const nextExpiresAt = new Date(baseMs + Math.max(1, diasASumar) * 86400 * 1000).toISOString();

  const { error: updErr } = await supabase
    .from("organizaciones")
    .update({
      expires_at: nextExpiresAt,
      license_status: "active",
      updated_at: new Date().toISOString(),
    })
    .eq("id", organizationId);

  if (updErr) throw new Error(updErr.message);
  return { ok: true, expires_at: nextExpiresAt };
}

export async function cambiarEstadoLicenciaMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  nuevoEstado: LicenseStatus
) {
  await exigirSuperadminGlobal(credenciales);
  if (!["active", "grace_period", "suspended"].includes(nuevoEstado)) {
    throw new Error("Estado de licencia inválido.");
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("organizaciones")
    .update({
      license_status: nuevoEstado,
      updated_at: new Date().toISOString(),
    })
    .eq("id", organizationId);

  if (error) throw new Error(error.message);
  return { ok: true };
}

export async function actualizarCuposMaestro(
  credenciales: { identificador: string; pin: string },
  organizationId: string,
  maxSucursales: number,
  maxEmpleados: number
) {
  await exigirSuperadminGlobal(credenciales);
  const supabase = getSupabaseAdmin();

  const cleanSuc = Math.max(1, Number(maxSucursales) || 1);
  const cleanEmp = Math.max(1, Number(maxEmpleados) || 1);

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
      max_sucursales: cleanSuc,
      max_empleados: cleanEmp,
      updated_at: new Date().toISOString(),
    })
    .eq("id", organizationId);

  if (error) throw new Error(error.message);
  return { ok: true };
}
