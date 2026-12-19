"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { autenticarAdmin } from "./admin";
import { normalizarErrorEs } from "@/lib/error-handler";

export interface EstadoKioscoMonitor {
  kiosk_key: string;
  sucursal_id: number | null;
  sucursal_nombre: string;
  empresa_nombre: string;
  organization_id: string | null;
  is_online: boolean;
  estado_conexion: "ONLINE" | "OFFLINE";
  last_seen_at: string;
  segundos_sin_reporte: number;
  clock_source: string | null;
  pending_offline_qrs: number;
}

export async function registrarHeartbeatKiosco(payload: {
  kioskKey: string;
  isOnline: boolean;
  clockSource?: string;
  pendingOfflineQrs?: number;
}): Promise<{ ok: boolean }> {
  try {
    const cleanKey = String(payload.kioskKey ?? "").trim();
    if (!cleanKey) return { ok: false };

    const supabase = getSupabaseAdmin();
    const { data: suc } = await supabase
      .from("sucursales")
      .select("id, nombre, organization_id, organizaciones(nombre, branding)")
      .eq("kiosk_key", cleanKey)
      .maybeSingle();

    if (!suc) return { ok: false };

    const orgRel = Array.isArray((suc as any).organizaciones)
      ? (suc as any).organizaciones[0]
      : (suc as any).organizaciones;

    const empresaNombre =
      orgRel?.branding?.nombre_fantasia || orgRel?.nombre || "Empresa";

    const nowIso = new Date().toISOString();
    const { error } = await supabase.from("kiosk_heartbeats").upsert(
      {
        kiosk_key: cleanKey,
        sucursal_id: suc.id,
        organization_id: suc.organization_id ?? null,
        sucursal_nombre: suc.nombre,
        empresa_nombre: empresaNombre,
        is_online: Boolean(payload.isOnline),
        clock_source: payload.clockSource ?? "NTP",
        pending_offline_qrs: Math.max(0, Number(payload.pendingOfflineQrs) || 0),
        last_seen_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: "kiosk_key" }
    );

    if (error) {
      // Si aún no se corrió la migración SQL de kiosk_heartbeats, no romper el kiosco
      return { ok: false };
    }

    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function obtenerEstadoKioscosAdmin(
  credenciales: { identificador: string; pin: string },
  organizationIdFiltro?: string
): Promise<EstadoKioscoMonitor[]> {
  try {
    const session = await autenticarAdmin(credenciales.identificador, credenciales.pin);
    const supabase = getSupabaseAdmin();

    const orgIdEfectivo =
      session.organization_id ??
      (organizationIdFiltro && organizationIdFiltro !== "TODAS"
        ? organizationIdFiltro
        : null);

    let sucQuery = supabase
      .from("sucursales")
      .select("id, nombre, kiosk_key, organization_id, is_active, organizaciones(nombre, branding)")
      .order("nombre", { ascending: true });

    if (orgIdEfectivo) {
      sucQuery = sucQuery.eq("organization_id", orgIdEfectivo);
    }
    if (session.sucursal_id) {
      sucQuery = sucQuery.eq("id", session.sucursal_id);
    }

    const { data: sucursales } = await sucQuery;

    let hbQuery = supabase.from("kiosk_heartbeats").select("*");
    if (orgIdEfectivo) {
      hbQuery = hbQuery.eq("organization_id", orgIdEfectivo);
    }
    const { data: heartbeats, error: hbErr } = await hbQuery;

    if (hbErr) {
      // Tabla no creada aún: devolver sucursales como sin reporte
      return (sucursales ?? []).map((s: any) => {
        const orgRel = Array.isArray(s.organizaciones) ? s.organizaciones[0] : s.organizaciones;
        return {
          kiosk_key: s.kiosk_key,
          sucursal_id: s.id,
          sucursal_nombre: s.nombre,
          empresa_nombre: orgRel?.branding?.nombre_fantasia || orgRel?.nombre || "Empresa",
          organization_id: s.organization_id ?? null,
          is_online: false,
          estado_conexion: "OFFLINE",
          last_seen_at: "",
          segundos_sin_reporte: 999999,
          clock_source: null,
          pending_offline_qrs: 0,
        };
      });
    }

    const hbMap = new Map<string, any>();
    for (const h of heartbeats ?? []) {
      hbMap.set(h.kiosk_key, h);
    }

    const nowMs = Date.now();
    // Umbral: si reportó is_online=false o pasaron > 55s sin heartbeat, se considera OFFLINE
    const UMBRAL_SEG = 55;

    return (sucursales ?? []).map((s: any) => {
      const h = hbMap.get(s.kiosk_key);
      const orgRel = Array.isArray(s.organizaciones) ? s.organizaciones[0] : s.organizaciones;
      const lastSeenMs = h?.last_seen_at ? new Date(h.last_seen_at).getTime() : 0;
      const segSinReporte = lastSeenMs ? Math.max(0, Math.floor((nowMs - lastSeenMs) / 1000)) : 999999;
      const onlineReal = Boolean(h?.is_online) && segSinReporte <= UMBRAL_SEG;

      return {
        kiosk_key: s.kiosk_key,
        sucursal_id: s.id,
        sucursal_nombre: s.nombre,
        empresa_nombre:
          h?.empresa_nombre || orgRel?.branding?.nombre_fantasia || orgRel?.nombre || "Empresa",
        organization_id: s.organization_id ?? null,
        is_online: onlineReal,
        estado_conexion: onlineReal ? "ONLINE" : "OFFLINE",
        last_seen_at: h?.last_seen_at || "",
        segundos_sin_reporte: segSinReporte,
        clock_source: h?.clock_source ?? null,
        pending_offline_qrs: Number(h?.pending_offline_qrs) || 0,
      };
    });
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo consultar el estado de los kioscos."));
  }
}
