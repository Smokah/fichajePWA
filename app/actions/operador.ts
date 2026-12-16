"use server";

import { getSupabaseAdmin } from '@/lib/supabase';
import { autenticarAdmin, type AdminSession } from './admin';
import { mergeBranding, type TenantBranding } from '@/lib/tenant-config';

export interface EstadoColaboradorOnline {
  id: string;
  nombre: string;
  email: string;
  telefono: string | null;
  sucursalAsignada: string;
  sucursalActual: string;
  situacion: 'EN_TURNO' | 'SALIO_O_DESCANSO' | 'SIN_INGRESO_HOY';
  ultimaMarcaTipo: 'entrada' | 'salida' | null;
  ultimaMarcaHora: string | null;
  horaEntradaActual: string | null;
}

export interface OrganizacionOperadorInfo {
  id: string;
  nombre: string;
  slug: string;
  branding: TenantBranding;
}

function getInicioDiaArgentinaISO(): string {
  const hoyAr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return `${hoyAr}T00:00:00.000-03:00`;
}

function formatearHoraArgentina(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function obtenerEstadoOnlineColaboradores(credenciales: {
  identificador: string;
  pin: string;
}): Promise<{
  session: AdminSession;
  organizacion: OrganizacionOperadorInfo | null;
  sucursales: { id: number; nombre: string }[];
  colaboradores: EstadoColaboradorOnline[];
  actualizadoHora: string;
}> {
  const session = await autenticarAdmin(credenciales.identificador, credenciales.pin);
  const supabase = getSupabaseAdmin();
  const inicioDiaIso = getInicioDiaArgentinaISO();

  let organizacion: OrganizacionOperadorInfo | null = null;
  if (session.organization_id) {
    const { data: orgRow } = await supabase
      .from('organizaciones')
      .select('id, nombre, slug, branding')
      .eq('id', session.organization_id)
      .maybeSingle();

    if (orgRow) {
      organizacion = {
        id: orgRow.id,
        nombre: orgRow.nombre,
        slug: orgRow.slug,
        branding: mergeBranding(orgRow.branding),
      };
    }
  }

  let querySucursales = supabase
    .from('sucursales')
    .select('id, nombre')
    .order('nombre', { ascending: true });

  let queryEmpleados = supabase
    .from('empleados')
    .select('*, sucursales(nombre)')
    .order('nombre', { ascending: true });

  let queryFichajesHoy = supabase
    .from('fichajes')
    .select('id, empleado_id, sucursal_id, tipo, hora_registro, sucursales(nombre)')
    .gte('hora_registro', inicioDiaIso)
    .order('hora_registro', { ascending: true });

  if (session.organization_id) {
    querySucursales = querySucursales.eq('organization_id', session.organization_id);
    queryEmpleados = queryEmpleados.eq('organization_id', session.organization_id);
    queryFichajesHoy = queryFichajesHoy.eq('organization_id', session.organization_id);
  }

  const [sucursalesRes, empleadosRes, fichajesHoyRes] = await Promise.all([
    querySucursales,
    queryEmpleados,
    queryFichajesHoy,
  ]);

  if (sucursalesRes.error) throw new Error(sucursalesRes.error.message);
  if (empleadosRes.error) throw new Error(empleadosRes.error.message);
  if (fichajesHoyRes.error) throw new Error(fichajesHoyRes.error.message);

  const fichajesPorEmpleado = new Map<string, any[]>();
  for (const f of fichajesHoyRes.data ?? []) {
    const list = fichajesPorEmpleado.get(f.empleado_id) ?? [];
    list.push(f);
    fichajesPorEmpleado.set(f.empleado_id, list);
  }

  const sucursalForzada = session.sucursal_id ? Number(session.sucursal_id) : null;

  const colaboradores: EstadoColaboradorOnline[] = (empleadosRes.data ?? [])
    .filter((emp: any) => !sucursalForzada || Number(emp.sucursal_id) === sucursalForzada)
    .map((emp: any) => {
      const marcasHoy = fichajesPorEmpleado.get(emp.id) ?? [];
      const ultima = marcasHoy.length > 0 ? marcasHoy[marcasHoy.length - 1] : null;
      const sucursalAsignada = emp.sucursales?.nombre || 'Sin asignar';

      if (!ultima) {
        return {
          id: emp.id,
          nombre: emp.nombre,
          email: emp.email,
          telefono: emp.telefono ?? emp.celular ?? emp.whatsapp ?? null,
          sucursalAsignada,
          sucursalActual: sucursalAsignada,
          situacion: 'SIN_INGRESO_HOY',
          ultimaMarcaTipo: null,
          ultimaMarcaHora: null,
          horaEntradaActual: null,
        };
      }

      const tipoUltima = String(ultima.tipo).toLowerCase() === 'salida' ? 'salida' : 'entrada';
      const sucursalActual = ultima.sucursales?.nombre || sucursalAsignada;
      const horaUltima = formatearHoraArgentina(ultima.hora_registro);

      return {
        id: emp.id,
        nombre: emp.nombre,
        email: emp.email,
        telefono: emp.telefono ?? emp.celular ?? emp.whatsapp ?? null,
        sucursalAsignada,
        sucursalActual,
        situacion: tipoUltima === 'entrada' ? 'EN_TURNO' : 'SALIO_O_DESCANSO',
        ultimaMarcaTipo: tipoUltima,
        ultimaMarcaHora: horaUltima,
        horaEntradaActual: tipoUltima === 'entrada' ? horaUltima : null,
      };
    });

  return {
    session,
    organizacion,
    sucursales: sucursalesRes.data ?? [],
    colaboradores,
    actualizadoHora: formatearHoraArgentina(new Date().toISOString()),
  };
}
