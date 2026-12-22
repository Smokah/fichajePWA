"use server";

import { createClient } from '@supabase/supabase-js';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

export interface QrOfflineEmitido {
  id: string;
  kiosk_key: string;
  sucursal_id: number | null;
  qr_token: string;
  emitido_at: string;
  revisado: boolean;
  revisado_at: string | null;
  revisado_por: string | null;
  eliminado_en_kiosco: boolean;
}

/**
 * Registra un QR offline emitido por el kiosco (o lo actualiza si ya existe)
 * para que pueda ser revisado desde el Panel Administrativo.
 */
export async function registrarQrsOfflineEmitidos(
  kioskKey: string,
  sucursalId: number | null,
  qrs: { token: string; emitidoIso: string }[]
) {
  if (!kioskKey || qrs.length === 0) return { success: true, count: 0 };
  const supabase = getSupabaseAdmin();

  const rows = qrs.map((q) => ({
    kiosk_key: kioskKey,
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
 * Lista los QR offline emitidos para revisar desde el Panel Administrativo.
 */
export async function obtenerQrsOfflinePanel(sucursalId?: number | null) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('kiosk_offline_qrs')
    .select('*')
    .order('emitido_at', { ascending: false })
    .limit(100);

  if (sucursalId) {
    query = query.eq('sucursal_id', sucursalId);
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
  operador: string
) {
  if (!kioskKey || qrTokens.length === 0) return { success: true };
  const supabase = getSupabaseAdmin();

  const { error } = await supabase
    .from('kiosk_offline_qrs')
    .update({
      revisado: true,
      revisado_at: new Date().toISOString(),
      revisado_por: operador || 'admin',
      eliminado_en_kiosco: true,
    })
    .eq('kiosk_key', kioskKey)
    .in('qr_token', qrTokens);

  if (error) {
    return { success: false, error: error.message };
  }

  // También reinicia el contador visual pending_offline_qrs en kiosk_heartbeats si ya no quedan pendientes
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
