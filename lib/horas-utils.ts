export interface FichajeRaw {
  id: number;
  tipo: string;
  hora_registro: string;
  empleado_id: string;
  sucursal_id?: number | null;
  sucursales?: { nombre: string } | null;
  empleados?: {
    nombre: string;
    email: string;
    sucursal_id: number | null;
    sucursales?: { nombre: string } | null;
  } | null;
}

export interface ResumenEmpleado {
  empleadoId: string;
  nombre: string;
  email: string;
  sucursal: string;
  totalMinutos: number;
  horasFormateadas: string;
  cantidadEntradas: number;
  cantidadSalidas: number;
  estadoActual: 'En turno' | 'Fuera de turno' | 'Incompleto';
  ultimoMovimiento: string;
}

export type CriterioOrdenResumen =
  | 'horas_desc'
  | 'horas_asc'
  | 'nombre_asc'
  | 'nombre_desc'
  | 'sucursal_asc'
  | 'estado_alerta';

export type CriterioOrdenFichajes =
  | 'fecha_desc'
  | 'fecha_asc'
  | 'empleado_asc'
  | 'sucursal_asc'
  | 'tipo_asc';

const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';

export function formatearDuracion(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos % 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatearFechaHoraArgentina(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', {
    timeZone: TZ_ARGENTINA,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatearFechaArgentinaISO(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_ARGENTINA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

export function calcularEstadisticasEmpleados(fichajes: FichajeRaw[]): ResumenEmpleado[] {
  const ordenados = [...fichajes].sort(
    (a, b) => new Date(a.hora_registro).getTime() - new Date(b.hora_registro).getTime()
  );

  const porEmpleado = new Map<string, {
    nombre: string;
    email: string;
    sucursal: string;
    entradaPendiente: Date | null;
    totalMinutos: number;
    entradas: number;
    salidas: number;
    ultimoMovimiento: string;
  }>();

  for (const f of ordenados) {
    const empId = f.empleado_id;
    if (!empId) continue;

    if (!porEmpleado.has(empId)) {
      porEmpleado.set(empId, {
        nombre: f.empleados?.nombre || 'Desconocido',
        email: f.empleados?.email || '',
        sucursal: f.sucursales?.nombre || f.empleados?.sucursales?.nombre || 'Sin sucursal',
        entradaPendiente: null,
        totalMinutos: 0,
        entradas: 0,
        salidas: 0,
        ultimoMovimiento: f.hora_registro,
      });
    }

    const acc = porEmpleado.get(empId)!;
    const tipo = String(f.tipo).toLowerCase();
    const fecha = new Date(f.hora_registro);
    acc.ultimoMovimiento = f.hora_registro;

    if (tipo === 'entrada') {
      acc.entradas += 1;
      acc.entradaPendiente = fecha;
    } else if (tipo === 'salida') {
      acc.salidas += 1;
      if (acc.entradaPendiente) {
        const diffMin = Math.max(0, (fecha.getTime() - acc.entradaPendiente.getTime()) / 60000);
        if (diffMin <= 18 * 60) {
          acc.totalMinutos += diffMin;
        }
        acc.entradaPendiente = null;
      }
    }
  }

  const resultado: ResumenEmpleado[] = [];
  for (const [empleadoId, data] of porEmpleado.entries()) {
    let estadoActual: ResumenEmpleado['estadoActual'] = 'Fuera de turno';
    if (data.entradaPendiente) {
      const horasAbierto = (Date.now() - data.entradaPendiente.getTime()) / 3600000;
      estadoActual = horasAbierto > 16 ? 'Incompleto' : 'En turno';
    }

    resultado.push({
      empleadoId,
      nombre: data.nombre,
      email: data.email,
      sucursal: data.sucursal,
      totalMinutos: Math.round(data.totalMinutos),
      horasFormateadas: formatearDuracion(data.totalMinutos),
      cantidadEntradas: data.entradas,
      cantidadSalidas: data.salidas,
      estadoActual,
      ultimoMovimiento: data.ultimoMovimiento,
    });
  }

  return resultado.sort((a, b) => b.totalMinutos - a.totalMinutos);
}

export function ordenarResumenEmpleados(
  lista: ResumenEmpleado[],
  criterio: CriterioOrdenResumen
): ResumenEmpleado[] {
  const copia = [...lista];
  const pesoEstado = (e: ResumenEmpleado['estadoActual']) =>
    e === 'Incompleto' ? 0 : e === 'En turno' ? 1 : 2;

  switch (criterio) {
    case 'horas_asc':
      return copia.sort((a, b) => a.totalMinutos - b.totalMinutos);
    case 'nombre_asc':
      return copia.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    case 'nombre_desc':
      return copia.sort((a, b) => b.nombre.localeCompare(a.nombre, 'es'));
    case 'sucursal_asc':
      return copia.sort((a, b) => a.sucursal.localeCompare(b.sucursal, 'es') || b.totalMinutos - a.totalMinutos);
    case 'estado_alerta':
      return copia.sort((a, b) => pesoEstado(a.estadoActual) - pesoEstado(b.estadoActual) || b.totalMinutos - a.totalMinutos);
    case 'horas_desc':
    default:
      return copia.sort((a, b) => b.totalMinutos - a.totalMinutos);
  }
}

export function ordenarFichajes(
  fichajes: FichajeRaw[],
  criterio: CriterioOrdenFichajes
): FichajeRaw[] {
  const copia = [...fichajes];
  switch (criterio) {
    case 'fecha_asc':
      return copia.sort((a, b) => new Date(a.hora_registro).getTime() - new Date(b.hora_registro).getTime());
    case 'empleado_asc':
      return copia.sort((a, b) =>
        (a.empleados?.nombre || '').localeCompare(b.empleados?.nombre || '', 'es') ||
        new Date(b.hora_registro).getTime() - new Date(a.hora_registro).getTime()
      );
    case 'sucursal_asc':
      return copia.sort((a, b) =>
        (a.sucursales?.nombre || a.empleados?.sucursales?.nombre || '').localeCompare(
          b.sucursales?.nombre || b.empleados?.sucursales?.nombre || '',
          'es'
        ) || new Date(b.hora_registro).getTime() - new Date(a.hora_registro).getTime()
      );
    case 'tipo_asc':
      return copia.sort((a, b) =>
        String(a.tipo).localeCompare(String(b.tipo), 'es') ||
        new Date(b.hora_registro).getTime() - new Date(a.hora_registro).getTime()
      );
    case 'fecha_desc':
    default:
      return copia.sort((a, b) => new Date(b.hora_registro).getTime() - new Date(a.hora_registro).getTime());
  }
}
