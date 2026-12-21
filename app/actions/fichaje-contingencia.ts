"use server";

import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizarErrorEs } from "@/lib/error-handler";

const TZ_ARGENTINA = "America/Argentina/Buenos_Aires";

export interface ItemContingenciaEntrada {
  id: string;
  empleadoId: string;
  origen: "qr_kiosco" | "contingencia_sin_kiosco";
  qrRaw: string;
  tipoFichaje: "entrada" | "salida";
  horaCapturadaIso: string;
  motivoContingencia?: string;
  coords?: { lat: number; lng: number; accuracy?: number } | null;
}

export interface ResultadoItemContingencia {
  id: string;
  success: boolean;
  mensaje: string;
}

function extraerToken(qrRaw: string): string {
  const raw = String(qrRaw ?? "").trim();
  if (!raw) return "";
  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      const url = new URL(raw);
      return (url.searchParams.get("qr") || raw).trim();
    }
  } catch {
    // mantener raw
  }
  return raw;
}

/**
 * Sincroniza marcas tomadas en cualquiera de los escenarios:
 * - QR emitido offline por el kiosco (formato off_...)
 * - QR estándar retrasado en sincronización
 * - Fichaje de contingencia sin kiosco (ej. corte de luz)
 *
 * Nunca rechaza la marca del colaborador por falta de kiosco; la registra
 * y la marca como contingencia para auditoría en el panel.
 */
export async function sincronizarMarcasContingencia(
  items: ItemContingenciaEntrada[]
): Promise<ResultadoItemContingencia[]> {
  const supabase = getSupabaseAdmin();
  const resultados: ResultadoItemContingencia[] = [];

  for (const item of items) {
    try {
      const { data: emp, error: empErr } = await supabase
        .from("empleados")
        .select("id, nombre, sucursal_id, organization_id, is_active, sucursales(nombre, organization_id)")
        .eq("id", item.empleadoId)
        .maybeSingle();

      if (empErr || !emp) {
        resultados.push({ id: item.id, success: false, mensaje: "Colaborador no encontrado." });
        continue;
      }

      const orgIdEmp = emp.organization_id ?? (emp.sucursales as any)?.organization_id ?? null;
      let sucursalId = emp.sucursal_id ?? null;
      let sucursalNombre = (emp.sucursales as any)?.nombre || "Sede asignada";
      let orgIdFinal = orgIdEmp;
      let esContingencia = item.origen === "contingencia_sin_kiosco";

      if (item.origen === "qr_kiosco") {
        const token = extraerToken(item.qrRaw);
        const matchOff = token.match(/^off_(\d+)_([a-zA-Z0-9-]+)_(\d+)_([a-f0-9]+)$/i);

        if (matchOff) {
          sucursalId = Number(matchOff[1]) || sucursalId;
          const orgPart = matchOff[2];
          if (orgPart !== "none") {
            orgIdFinal = orgPart;
          }
          esContingencia = true;

          if (sucursalId) {
            const { data: suc } = await supabase
              .from("sucursales")
              .select("nombre, organization_id")
              .eq("id", sucursalId)
              .maybeSingle();
            if (suc?.nombre) sucursalNombre = suc.nombre;
            if (suc?.organization_id) orgIdFinal = suc.organization_id;
          }
        } else if (/^[a-f0-9]{48}$/i.test(token)) {
          const { data: qrRow } = await supabase
            .from("qr_tokens_dinamicos")
            .select("id, sucursal_id, organization_id, consumed_at, sucursales(nombre, organization_id)")
            .eq("token", token.toLowerCase())
            .maybeSingle();

          if (qrRow) {
            sucursalId = qrRow.sucursal_id ?? sucursalId;
            orgIdFinal = qrRow.organization_id ?? (qrRow.sucursales as any)?.organization_id ?? orgIdFinal;
            sucursalNombre = (qrRow.sucursales as any)?.nombre || sucursalNombre;

            if (!qrRow.consumed_at) {
              await supabase
                .from("qr_tokens_dinamicos")
                .update({ consumed_at: new Date().toISOString(), consumed_by: emp.id })
                .eq("id", qrRow.id)
                .is("consumed_at", null);
            }
          } else {
            // Si el token no está en tabla (p.ej. kiosco cayó antes de persistir), igual se acepta como contingencia
            esContingencia = true;
          }
        } else {
          esContingencia = true;
        }
      }

      const fechaMarca =
        item.horaCapturadaIso && !Number.isNaN(Date.parse(item.horaCapturadaIso))
          ? new Date(item.horaCapturadaIso)
          : new Date();

      const tipoFinal = item.tipoFichaje === "salida" ? "salida" : "entrada";
      const detalleCoords = item.coords
        ? `GPS ${item.coords.lat.toFixed(5)}, ${item.coords.lng.toFixed(5)}`
        : "sin GPS";
      const observacion = esContingencia
        ? `Contingencia (${item.motivoContingencia || "sin kiosco / corte de luz"} · ${detalleCoords})`
        : null;

      // Intentar insertar con observación/origen si existen; si el esquema no tiene esas columnas, insertar base
      const payloadBase: Record<string, unknown> = {
        empleado_id: emp.id,
        sucursal_id: sucursalId,
        organization_id: orgIdFinal,
        tipo: tipoFinal,
        hora_registro: fechaMarca.toISOString(),
      };

      let { error: insErr } = await supabase.from("fichajes").insert({
        ...payloadBase,
        ...(observacion ? { observacion } : {}),
      });

      if (insErr && /column.*observacion.*does not exist/i.test(insErr.message)) {
        const retry = await supabase.from("fichajes").insert(payloadBase);
        insErr = retry.error;
      }

      if (insErr) {
        resultados.push({
          id: item.id,
          success: false,
          mensaje: normalizarErrorEs(insErr.message, "No se pudo guardar la marca."),
        });
        continue;
      }

      const horaAr = fechaMarca.toLocaleTimeString("es-AR", {
        timeZone: TZ_ARGENTINA,
        hour: "2-digit",
        minute: "2-digit",
      });

      resultados.push({
        id: item.id,
        success: true,
        mensaje: `${tipoFinal === "entrada" ? "Entrada" : "Salida"} sincronizada (${horaAr} hs · ${sucursalNombre})`,
      });
    } catch (err) {
      resultados.push({
        id: item.id,
        success: false,
        mensaje: normalizarErrorEs(err, "Error sincronizando marca."),
      });
    }
  }

  return resultados;
}
