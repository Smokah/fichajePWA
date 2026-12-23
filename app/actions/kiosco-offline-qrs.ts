"use server";

import { getSupabaseAdmin } from '@/lib/supabase';

export interface QrOfflineEmitido {
  id: string;
  kiosk_key: string;
  organization_id: string | null;
  sucursal_id: number | null;
  qr_token: string;
  emitido_at: string;
  revisado: boolean;
  revisado_at: string | null;
  revisado_por: string | null;
  eliminado_en_kiosco: boolean;
}

/**
 * Registra QR offline emitidos por el kiosco para revisión en el Panel Administrativo.
 */
export async function registrarQrsOfflineEmitidos(
  kioskKey: string,
  sucursalId: number | null,
  qrs: { token: string; emitidoIso: string }[],
  organizationId?: string | null
) {
  if (!kioskKey || qrs.length === 0) return { success: true, count: 0 };
  const supabase = getSupabaseAdmin();

  let orgIdFinal = organizationId ?? null;
  if (!orgIdFinal && sucursalId) {
    const { data: suc } = await supabase
      .from('sucursales')
      .select('organization_id')
      .eq('id', sucursalId)
      .maybeSingle();
    orgIdFinal = suc?.organization_id ?? null;
  }

  const rows = qrs.map((q) => ({
    kiosk_key: kioskKey,
    organization_id: orgIdFinal,
    sucursal_id: sucursalId,
    qr_token: q.token,
    emitido_at: q.emitidoIso,
    revisado: false,
    eliminado_en_kiosco: false,
  }));

  const { error } = await supabase
    .from('kiosk_offline_qrs')
    .upsert(rows, { onConflict: 'kiosk_key,qr_token', ignoreDuplicates: true });

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true, count: rows.length };
}

/**
 * Lista los QR offline emitidos filtrando por sucursal y organización.
 */
export async function obtenerQrsOfflinePanel(
  sucursalId?: number | null,
  organizationId?: string | null
) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('kiosk_offline_qrs')
    .select('*')
    .order('emitido_at', { ascending: false })
    .limit(100);

  if (sucursalId) {
    query = query.eq('sucursal_id', sucursalId);
  }
  if (organizationId) {
    query = query.eq('organization_id', organizationId);
  }

  const { data, error } = await query;
  if (error) {
    return { success: false, error: error.message, items: [] as QrOfflineEmitido[] };
  }
  return { success: true, items: (data ?? []) as QrOfflineEmitido[] };
}

/**
 * Marca los QR offline como revisados/actualizados desde el panel y ordena al kiosco eliminarlos.
 */
export async function marcarQrOfflineActualizadoYEliminar(
  kioskKey: string,
  qrTokens: string[],
  operador: string,
  organizationId?: string | null
) {
  if (!kioskKey || qrTokens.length === 0) return { success: true };
  const supabase = getSupabaseAdmin();

  let updateQuery = supabase
    .from('kiosk_offline_qrs')
    .update({
      revisado: true,
      revisado_at: new Date().toISOString(),
      revisado_por: operador || 'admin',
      eliminado_en_kiosco: true,
    })
    .eq('kiosk_key', kioskKey)
    .in('qr_token', qrTokens);

  if (organizationId) {
    updateQuery = updateQuery.eq('organization_id', organizationId);
  }

  const { error } = await updateQuery;
  if (error) {
    return { success: false, error: error.message };
  }

  const { count } = await supabase
    .from('kiosk_offline_qrs')
    .select('*', { count: 'exact', head: true })
    .eq('kiosk_key', kioskKey)
    .eq('eliminado_en_kiosco', false);

  await supabase
    .from('kiosk_heartbeats')
    .update({ pending_offline_qrs: count ?? 0 })
    .eq('kiosk_key', kioskKey);

  return { success: true, pendientesRestantes: count ?? 0 };
}

/**
 * El kiosco consulta qué tokens ya fueron actualizados/revisados desde el panel para borrarlos de su cola local.
 */
export async function obtenerTokensOfflineParaPurgar(kioskKey: string) {
  if (!kioskKey) return { tokens: [] as string[] };
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('kiosk_offline_qrs')
    .select('qr_token')
    .eq('kiosk_key', kioskKey)
    .eq('eliminado_en_kiosco', true);

  return { tokens: (data ?? []).map((r: any) => String(r.qr_token)) };
}
