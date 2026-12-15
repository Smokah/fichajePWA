"use server";

import { getSupabaseAdmin } from '@/lib/supabase';
import { autenticarAdmin } from './admin';
import { formatearDuracion } from '@/lib/horas-utils';

const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';

export interface EstadoColaboradorOnline {
  empleadoId: string;
  nombre: string;
  email: string;
  telefono: string | null;
  sucursalAsignada: string;
  sucursalActual: string;
  situacion: 'EN_TURNO' | 'SALIO_O_DESCANSO' | 'SIN_INGRESO_HOY';
  horaEntradaActual: string | null;
  tiempoEnTurnoTexto: string | null;
  ultimaMarcaHora: string | null;
  ultimaMarcaTipo: 'entrada' | 'salida' | null;
  minutosAcumuladosHoy: number;
  horasAcumuladasTexto: string;
}

function getInicioDiaArgentinaISO(): string {
  const fechaAr = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_ARGENTINA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${fechaAr}T00:00:00.000-03:00`).toISOString();
}

export async function obtenerEstadoOnlineColaboradores(credenciales: {
  identificador: string;
  pin: string;
}) {
  const session = await autenticarAdmin(credenciales.identificador, credenciales.pin);
  const supabase = getSupabaseAdmin();
  const inicioDiaIso = getInicioDiaArgentinaISO();

  const [sucursalesRes, empleadosRes, fichajesHoyRes] = await Promise.all([
    supabase.from('sucursales').select('id, nombre').order('id', { ascending: true }),
    supabase
      .from('empleados')
      .select('*')
      .order('nombre', { ascending: true }),
    supabase
      .from('fichajes')
      .select('id, empleado_id, sucursal_id, tipo, hora_registro, sucursales(nombre)')
      .gte('hora_registro', inicioDiaIso)
      .order('hora_registro', { ascending: true }),
  ]);

  if (sucursalesRes.error) throw new Error(sucursalesRes.error.message);
  if (empleadosRes.error) throw new Error(empleadosRes.error.message);
  if (fichajesHoyRes.error) throw new Error(fichajesHoyRes.error.message);

  const ahora = new Date();
  const marcasPorEmpleado = new Map<string, any[]>();
  for (const f of fichajesHoyRes.data ?? []) {
    const arr = marcasPorEmpleado.get(f.empleado_id) ?? [];
    arr.push(f);
    marcasPorEmpleado.set(f.empleado_id, arr);
  }

  let empleadosLista = empleadosRes.data ?? [];
  if (session.sucursal_id) {
    empleadosLista = empleadosLista.filter((e: any) => e.sucursal_id === session.sucursal_id);
  }

  const listado: EstadoColaboradorOnline[] = empleadosLista.map((emp: any) => {
    const marcas = marcasPorEmpleado.get(emp.id) ?? [];
    const sedePorId = new Map<number, string>(
      (sucursalesRes.data ?? []).map((s: any) => [Number(s.id), String(s.nombre)])
    );
    const sucursalAsignada =
      emp.sucursales?.nombre ||
      (emp.sucursal_id ? sedePorId.get(Number(emp.sucursal_id)) : null) ||
      'Sin sede';

    if (marcas.length === 0) {
      const telefonoRaw =
        emp.telefono || emp.celular || emp.whatsapp || emp.phone || null;
      return {
        empleadoId: emp.id,
        nombre: emp.nombre,
        email: emp.email,
        telefono: telefonoRaw ? String(telefonoRaw) : null,
        sucursalAsignada,
        sucursalActual: sucursalAsignada,
        situacion: 'SIN_INGRESO_HOY',
        horaEntradaActual: null,
        tiempoEnTurnoTexto: null,
        ultimaMarcaHora: null,
        ultimaMarcaTipo: null,
        minutosAcumuladosHoy: 0,
        horasAcumuladasTexto: '0h 00m',
      };
    }

    let entradaAbierta: Date | null = null;
    let sucursalActiva = sucursalAsignada;
    let minutosCerrados = 0;

    for (const m of marcas) {
      const tipo = String(m.tipo).toLowerCase();
      const dt = new Date(m.hora_registro);
      const sedeMarca = m.sucursales?.nombre || sucursalAsignada;

      if (tipo === 'entrada') {
        entradaAbierta = dt;
        sucursalActiva = sedeMarca;
      } else if (tipo === 'salida') {
        if (entradaAbierta) {
          const diff = Math.max(0, (dt.getTime() - entradaAbierta.getTime()) / 60000);
          if (diff <= 18 * 60) minutosCerrados += diff;
          entradaAbierta = null;
        }
        sucursalActiva = sedeMarca;
      }
    }

    const ultima = marcas[marcas.length - 1];
    const ultimaTipo = String(ultima.tipo).toLowerCase() === 'entrada' ? 'entrada' : 'salida';
    const ultimaHora = new Date(ultima.hora_registro).toLocaleTimeString('es-AR', {
      timeZone: TZ_ARGENTINA,
      hour: '2-digit',
      minute: '2-digit',
    });

    if (entradaAbierta) {
      const minEnCurso = Math.max(0, Math.round((ahora.getTime() - entradaAbierta.getTime()) / 60000));
      const totalHoy = Math.round(minutosCerrados + minEnCurso);
      const telefonoRaw =
        emp.telefono || emp.celular || emp.whatsapp || emp.phone || null;
      return {
        empleadoId: emp.id,
        nombre: emp.nombre,
        email: emp.email,
        telefono: telefonoRaw ? String(telefonoRaw) : null,
        sucursalAsignada,
        sucursalActual: sucursalActiva,
        situacion: 'EN_TURNO',
        horaEntradaActual: entradaAbierta.toLocaleTimeString('es-AR', {
          timeZone: TZ_ARGENTINA,
          hour: '2-digit',
          minute: '2-digit',
        }),
        tiempoEnTurnoTexto: formatearDuracion(minEnCurso),
        ultimaMarcaHora: ultimaHora,
        ultimaMarcaTipo: ultimaTipo,
        minutosAcumuladosHoy: totalHoy,
        horasAcumuladasTexto: formatearDuracion(totalHoy),
      };
    }

    const telefonoRaw =
      emp.telefono || emp.celular || emp.whatsapp || emp.phone || null;
    return {
      empleadoId: emp.id,
      nombre: emp.nombre,
      email: emp.email,
      telefono: telefonoRaw ? String(telefonoRaw) : null,
      sucursalAsignada,
      sucursalActual: sucursalActiva,
      situacion: 'SALIO_O_DESCANSO',
      horaEntradaActual: null,
      tiempoEnTurnoTexto: null,
      ultimaMarcaHora: ultimaHora,
      ultimaMarcaTipo: ultimaTipo,
      minutosAcumuladosHoy: Math.round(minutosCerrados),
      horasAcumuladasTexto: formatearDuracion(minutosCerrados),
    };
  });

  // Ordenar: primero los que están EN_TURNO, luego SALIO_O_DESCANSO, luego SIN_INGRESO_HOY
  const prioridad = { EN_TURNO: 0, SALIO_O_DESCANSO: 1, SIN_INGRESO_HOY: 2 };
  listado.sort(
    (a, b) => prioridad[a.situacion] - prioridad[b.situacion] || a.nombre.localeCompare(b.nombre, 'es')
  );

  return {
    session,
    sucursales: sucursalesRes.data ?? [],
    colaboradores: listado,
    actualizadoHora: ahora.toLocaleTimeString('es-AR', {
      timeZone: TZ_ARGENTINA,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}
