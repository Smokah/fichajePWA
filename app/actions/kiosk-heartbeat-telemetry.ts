"use server";

import { headers } from 'next/headers';
import { getSupabaseAdmin } from '@/lib/supabase';

export interface HeartbeatPayload {
  kioskKey: string;
  isOnline: boolean;
  clockSource?: string;
  pendingOfflineQrs?: number;
  instanceId?: string;
  hostname?: string;
  tailscaleIp?: string;
  localIp?: string;
  osInfo?: string;
  userAgent?: string;
  locationLabel?: string;
}

export interface KioscoTelemetria {
  kiosk_key: string;
  sucursal_id: number | null;
  sucursal_nombre?: string | null;
  empresa_nombre?: string | null;
  organization_id?: string | null;
  is_online: boolean;
  last_seen_at: string;
  active_instances: number;
  instance_id: string | null;
  hostname: string | null;
  tailscale_ip: string | null;
  local_ip: string | null;
  public_ip: string | null;
  os_info: string | null;
  location_label: string | null;
  pending_offline_qrs: number;
  clock_source: string | null;
}

async function resolverIdentidadDesdeKioskKey(kioskKey: string) {
  const supabase = getSupabaseAdmin();
  try {
    const { data: suc } = await supabase
      .from('sucursales')
      .select('id, nombre, organization_id, organizaciones(nombre)')
      .eq('kiosk_key', kioskKey)
      .maybeSingle();

    if (suc) {
      return {
        sucursal_id: suc.id ?? null,
        sucursal_nombre: suc.nombre ?? null,
        organization_id: suc.organization_id ?? null,
        empresa_nombre: (suc.organizaciones as any)?.nombre ?? null,
      };
    }
  } catch {
    // Fallback silencioso si el esquema no usa sucursales.kiosk_key
  }
  return {
    sucursal_id: null,
    sucursal_nombre: null,
    organization_id: null,
    empresa_nombre: null,
  };
}

export async function registrarHeartbeatKiosco(payload: HeartbeatPayload) {
  const cleanKey = String(payload.kioskKey ?? '').trim();
  if (!cleanKey) return { ok: false };

  const hdrs = await headers();
  const forwardedFor = hdrs.get('x-forwarded-for') || '';
  const realIp = hdrs.get('x-real-ip') || '';
  const cfIp = hdrs.get('cf-connecting-ip') || '';
  const detectedPublicIp =
    (cfIp || forwardedFor.split(',')[0] || realIp || '').trim() || null;

  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const instanceId = String(payload.instanceId ?? '').trim() || 'default';
  const identidad = await resolverIdentidadDesdeKioskKey(cleanKey);

  const rowPayload = {
    kiosk_key: cleanKey,
    instance_id: instanceId,
    organization_id: identidad.organization_id,
    sucursal_id: identidad.sucursal_id,
    sucursal_nombre: identidad.sucursal_nombre,
    empresa_nombre: identidad.empresa_nombre,
    is_online: Boolean(payload.isOnline),
    clock_source: payload.clockSource ?? null,
    pending_offline_qrs: Math.max(0, Number(payload.pendingOfflineQrs ?? 0)),
    hostname: payload.hostname ?? null,
    tailscale_ip: payload.tailscaleIp ?? null,
    local_ip: payload.localIp ?? null,
    public_ip: detectedPublicIp,
    os_info: payload.osInfo ?? null,
    user_agent: payload.userAgent ?? hdrs.get('user-agent') ?? null,
    location_label: payload.locationLabel ?? null,
    last_seen_at: nowIso,
  };

  const { error } = await supabase
    .from('kiosk_heartbeats')
    .upsert(rowPayload, { onConflict: 'kiosk_key,instance_id' });

  if (error) {
    // Fallback si aún no se corrió la migración del índice compuesto
    await supabase.from('kiosk_heartbeats').upsert(
      {
        ...rowPayload,
        instance_id: undefined,
      },
      { onConflict: 'kiosk_key' }
    );
  }

  return { ok: true, publicIp: detectedPublicIp };
}

export async function obtenerKioscosTelemetria(
  organizationId?: string | null
): Promise<KioscoTelemetria[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('kiosk_heartbeats')
    .select('*')
    .order('last_seen_at', { ascending: false })
    .limit(250);

  if (error || !data) return [];

  const nowMs = Date.now();
  const ventanaActivaMs = 90_000; // instancia activa si reportó en los últimos 90s
  const agrupados = new Map<string, KioscoTelemetria>();

  for (const row of data as any[]) {
    const key = String(row.kiosk_key || '');
    if (!key) continue;

    if (
      organizationId &&
      row.organization_id &&
      String(row.organization_id) !== String(organizationId)
    ) {
      continue;
    }

    const seenMs = row.last_seen_at ? Date.parse(row.last_seen_at) : 0;
    const activa = seenMs > 0 && nowMs - seenMs <= ventanaActivaMs && row.is_online !== false;

    const prev = agrupados.get(key);
    if (!prev) {
      agrupados.set(key, {
        kiosk_key: key,
        sucursal_id: row.sucursal_id ?? null,
        sucursal_nombre: row.sucursal_nombre ?? null,
        empresa_nombre: row.empresa_nombre ?? null,
        organization_id: row.organization_id ?? null,
        is_online: activa,
        last_seen_at: row.last_seen_at,
        active_instances: activa ? 1 : 0,
        instance_id: row.instance_id ?? null,
        hostname: row.hostname ?? null,
        tailscale_ip: row.tailscale_ip ?? null,
        local_ip: row.local_ip ?? null,
        public_ip: row.public_ip ?? null,
        os_info: row.os_info ?? null,
        location_label: row.location_label ?? null,
        pending_offline_qrs: Number(row.pending_offline_qrs ?? 0),
        clock_source: row.clock_source ?? null,
      });
    } else if (activa) {
      prev.active_instances += 1;
      prev.is_online = true;
      if (!prev.tailscale_ip && row.tailscale_ip) prev.tailscale_ip = row.tailscale_ip;
      if (!prev.local_ip && row.local_ip) prev.local_ip = row.local_ip;
      if (!prev.public_ip && row.public_ip) prev.public_ip = row.public_ip;
      if (!prev.hostname && row.hostname) prev.hostname = row.hostname;
      if (!prev.sucursal_nombre && row.sucursal_nombre) prev.sucursal_nombre = row.sucursal_nombre;
      if (!prev.empresa_nombre && row.empresa_nombre) prev.empresa_nombre = row.empresa_nombre;
    }
  }

  return Array.from(agrupados.values());
}
