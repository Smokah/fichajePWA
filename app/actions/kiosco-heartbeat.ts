"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { autenticarAdmin } from "./admin";
import { normalizarErrorEs } from "@/lib/error-handler";

export type DiagnosticoKiosco =
  | "ONLINE_AC"
  | "ONLINE_BATERIA"
  | "OFFLINE_SIN_CONEXION"
  | "SIN_LUZ_O_APAGADO";

export interface EstadoKioscoMonitor {
  kiosk_key: string;
  sucursal_id: number | null;
  sucursal_nombre: string;
  empresa_nombre: string;
  organization_id: string | null;
  is_online: boolean;
  estado_conexion: "ONLINE" | "OFFLINE";
  diagnostico: DiagnosticoKiosco;
  on_battery: boolean;
  power_source: "ac" | "battery" | "unknown";
  last_seen_at: string;
  segundos_sin_reporte: number;
  minutos_offline: number;
  contingencia_habilitada: boolean;
  clock_source: string | null;
  pending_offline_qrs: number;
}

export async function registrarHeartbeatKiosco(payload: {
  kioskKey: string;
  isOnline: boolean;
  onBattery?: boolean;
  powerSource?: "ac" | "battery" | "unknown";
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
    const onBattery = Boolean(payload.onBattery);
    const powerSource =
      payload.powerSource ?? (onBattery ? "battery" : "ac");

    const row: Record<string, unknown> = {
      kiosk_key: cleanKey,
      sucursal_id: suc.id,
      organization_id: suc.organization_id ?? null,
      sucursal_nombre: suc.nombre,
      empresa_nombre: empresaNombre,
      is_online: Boolean(payload.isOnline),
      on_battery: onBattery,
      power_source: powerSource,
      clock_source: payload.clockSource ?? "NTP",
      pending_offline_qrs: Math.max(0, Number(payload.pendingOfflineQrs) || 0),
      last_seen_at: nowIso,
      updated_at: nowIso,
    };

    let { error } = await supabase
      .from("kiosk_heartbeats")
      .upsert(row, { onConflict: "kiosk_key" });

    if (error && /column.*(on_battery|power_source).*does not exist/i.test(error.message)) {
      delete row.on_battery;
      delete row.power_source;
      const retry = await supabase
        .from("kiosk_heartbeats")
        .upsert(row, { onConflict: "kiosk_key" });
      error = retry.error;
    }

    if (error) return { ok: false };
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

    const nowMs = Date.now();
    const UMBRAL_OFFLINE_SEG = 55;
    const UMBRAL_SIN_LUZ_SEG = 300; // 5 min sin reporte -> probable corte de luz / apagado
    const UMBRAL_CONTINGENCIA_SEG = 300; // 5 min offline -> habilita contingencia en móvil

    if (hbErr) {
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
          diagnostico: "OFFLINE_SIN_CONEXION",
          on_battery: false,
          power_source: "unknown",
          last_seen_at: "",
          segundos_sin_reporte: 999999,
          minutos_offline: 999,
          contingencia_habilitada: false,
          clock_source: null,
          pending_offline_qrs: 0,
        };
      });
    }

    const hbMap = new Map<string, any>();
    for (const h of heartbeats ?? []) {
      hbMap.set(h.kiosk_key, h);
    }

    return (sucursales ?? []).map((s: any) => {
      const h = hbMap.get(s.kiosk_key);
      const orgRel = Array.isArray(s.organizaciones) ? s.organizaciones[0] : s.organizaciones;
      const lastSeenMs = h?.last_seen_at ? new Date(h.last_seen_at).getTime() : 0;
      const segSinReporte = lastSeenMs ? Math.max(0, Math.floor((nowMs - lastSeenMs) / 1000)) : 999999;
      const minutosOffline = Math.floor(segSinReporte / 60);
      const onlineReal = Boolean(h?.is_online) && segSinReporte <= UMBRAL_OFFLINE_SEG;
      const onBattery = Boolean(h?.on_battery);
      const powerSource: "ac" | "battery" | "unknown" =
        h?.power_source === "battery" || onBattery
          ? "battery"
          : h?.power_source === "ac"
          ? "ac"
          : "unknown";

      let diagnostico: DiagnosticoKiosco = "OFFLINE_SIN_CONEXION";
      if (onlineReal) {
        diagnostico = onBattery ? "ONLINE_BATERIA" : "ONLINE_AC";
      } else if (segSinReporte >= UMBRAL_SIN_LUZ_SEG || onBattery) {
        diagnostico = "SIN_LUZ_O_APAGADO";
      }

      const contingenciaHabilitada = !onlineReal && segSinReporte >= UMBRAL_CONTINGENCIA_SEG;

      return {
        kiosk_key: s.kiosk_key,
        sucursal_id: s.id,
        sucursal_nombre: s.nombre,
        empresa_nombre:
          h?.empresa_nombre || orgRel?.branding?.nombre_fantasia || orgRel?.nombre || "Empresa",
        organization_id: s.organization_id ?? null,
        is_online: onlineReal,
        estado_conexion: onlineReal ? "ONLINE" : "OFFLINE",
        diagnostico,
        on_battery: onBattery,
        power_source: powerSource,
        last_seen_at: h?.last_seen_at || "",
        segundos_sin_reporte: segSinReporte,
        minutos_offline: minutosOffline,
        contingencia_habilitada: contingenciaHabilitada,
        clock_source: h?.clock_source ?? null,
        pending_offline_qrs: Number(h?.pending_offline_qrs) || 0,
      };
    });
  } catch (error) {
    throw new Error(normalizarErrorEs(error, "No se pudo consultar el estado de los kioscos."));
  }
}

/**
 * Consulta pública de solo lectura para el móvil del colaborador:
 * indica si la sucursal lleva al menos `minutosUmbral` (por defecto 5 min) sin conexión
 * para habilitar automáticamente el botón de contingencia sin kiosco.
 */
export async function consultarContingenciaHabilitadaSucursal(
  sucursalId: number | null | undefined,
  organizationId?: string | null,
  minutosUmbral = 5
): Promise<{
  habilitada: boolean;
  motivo: "ok" | "kiosco_offline_umbral" | "sin_luz_probable";
  minutosSinReporte: number;
}> {
  try {
    if (!sucursalId && !organizationId) {
      return { habilitada: false, motivo: "ok", minutosSinReporte: 0 };
    }

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("kiosk_heartbeats")
      .select("is_online, on_battery, last_seen_at");

    if (sucursalId) {
      query = query.eq("sucursal_id", sucursalId);
    } else if (organizationId) {
      query = query.eq("organization_id", organizationId);
    }

    const { data: rows, error } = await query;
    if (error || !rows || rows.length === 0) {
      return { habilitada: false, motivo: "ok", minutosSinReporte: 0 };
    }

    const nowMs = Date.now();
    const umbralMs = Math.max(1, minutosUmbral) * 60_000;

    // Si TODOS los kioscos de la sucursal/empresa están offline hace >= umbral
    const todosOfflinePorUmbral = rows.every((r: any) => {
      const lastSeenMs = r.last_seen_at ? new Date(r.last_seen_at).getTime() : 0;
      const elapsed = lastSeenMs ? nowMs - lastSeenMs : Number.MAX_SAFE_INTEGER;
      return (!r.is_online || elapsed > 55_000) && elapsed >= umbralMs;
    });

    const minElapsedMs = Math.min(
      ...rows.map((r: any) => {
        const lastSeenMs = r.last_seen_at ? new Date(r.last_seen_at).getTime() : 0;
        return lastSeenMs ? Math.max(0, nowMs - lastSeenMs) : 0;
      })
    );

    const algunEnBateria = rows.some((r: any) => Boolean(r.on_battery));

    if (todosOfflinePorUmbral) {
      return {
        habilitada: true,
        motivo: algunEnBateria ? "sin_luz_probable" : "kiosco_offline_umbral",
        minutosSinReporte: Math.floor(minElapsedMs / 60_000),
      };
    }

    return {
      habilitada: false,
      motivo: "ok",
      minutosSinReporte: Math.floor(minElapsedMs / 60_000),
    };
  } catch {
    return { habilitada: false, motivo: "ok", minutosSinReporte: 0 };
  }
}
