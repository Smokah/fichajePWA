"use client";

import { useMemo, useState } from 'react';
import {
  calcularDetalleDiarioColaboradores,
  calcularEstadisticasEmpleados,
  formatearDuracion,
  ordenarResumenEmpleados,
  type CriterioOrdenResumen,
  type FichajeRaw,
  type ResumenEmpleado,
} from '@/lib/horas-utils';

const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';

interface ReportesTabProps {
  fichajes: FichajeRaw[];
  totalEmpleados: number;
  rangoFechas: { desde: string; hasta: string };
}

export function ReportesTab({ fichajes, totalEmpleados, rangoFechas }: ReportesTabProps) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | ResumenEmpleado['estadoActual']>('TODOS');
  const [orden, setOrden] = useState<CriterioOrdenResumen>('horas_desc');
  const [vistaReporte, setVistaReporte] = useState<'consolidado' | 'diario'>('consolidado');
  const [empleadoSeleccionadoId, setEmpleadoSeleccionadoId] = useState<string>('TODOS');

  const resumenBase = useMemo(() => calcularEstadisticasEmpleados(fichajes), [fichajes]);
  const detalleDiarioBase = useMemo(() => calcularDetalleDiarioColaboradores(fichajes), [fichajes]);

  const resumenEmpleados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = resumenBase.filter((r) => {
      if (empleadoSeleccionadoId !== 'TODOS' && r.empleadoId !== empleadoSeleccionadoId) return false;
      if (filtroEstado !== 'TODOS' && r.estadoActual !== filtroEstado) return false;
      if (q) {
        if (
          !r.nombre.toLowerCase().includes(q) &&
          !r.email.toLowerCase().includes(q) &&
          !r.sucursal.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
    return ordenarResumenEmpleados(filtrados, orden);
  }, [resumenBase, busqueda, filtroEstado, orden, empleadoSeleccionadoId]);

  const jornadasDiariasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return detalleDiarioBase.filter((j) => {
      if (empleadoSeleccionadoId !== 'TODOS' && j.empleadoId !== empleadoSeleccionadoId) return false;
      if (q) {
        if (
          !j.nombre.toLowerCase().includes(q) &&
          !j.email.toLowerCase().includes(q) &&
          !j.sucursal.toLowerCase().includes(q) &&
          !j.fechaLegible.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [detalleDiarioBase, busqueda, empleadoSeleccionadoId]);

  const kpis = useMemo(() => {
    const totalMinutos = resumenEmpleados.reduce((acc, e) => acc + e.totalMinutos, 0);
    const enTurno = resumenEmpleados.filter((e) => e.estadoActual === 'En turno').length;
    const incompletos = resumenEmpleados.filter((e) => e.estadoActual === 'Incompleto').length;
    return {
      totalHoras: formatearDuracion(totalMinutos),
      enTurno,
      incompletos,
      totalRegistros: fichajes.length,
    };
  }, [resumenEmpleados, fichajes.length]);

  const exportarCSVResumen = () => {
    const sep = ';';
    const headers = ['Colaborador', 'Correo', 'Sucursal', 'Entradas', 'Salidas', 'Horas Trabajadas', 'Minutos', 'Estado'];
    const rows = resumenEmpleados.map((r) => [
      `"${r.nombre}"`,
      `"${r.email}"`,
      `"${r.sucursal}"`,
      r.cantidadEntradas,
      r.cantidadSalidas,
      `"${r.horasFormateadas}"`,
      r.totalMinutos,
      `"${r.estadoActual}"`,
    ]);
    const bom = '\uFEFF';
    const csvContent = bom + [headers.join(sep), ...rows.map((e) => e.join(sep))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `informe_horas_${rangoFechas.desde}_a_${rangoFechas.hasta}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportarCSVDiario = () => {
    const sep = ';';
    const headers = ['Fecha', 'Colaborador', 'Correo', 'Sucursal', 'Turnos (Entrada - Salida)', 'Total Día', 'Minutos'];
    const rows = jornadasDiariasFiltradas.map((j) => {
      const detalleTramos = j.tramos
        .map((t) => `${t.entradaHora} a ${t.salidaHora ?? 'En curso'}`)
        .join(' | ');
      return [
        `"${j.fechaLegible}"`,
        `"${j.nombre}"`,
        `"${j.email}"`,
        `"${j.sucursal}"`,
        `"${detalleTramos}"`,
        `"${j.horasFormateadas}"`,
        j.totalMinutos,
      ];
    });
    const bom = '\uFEFF';
    const csvContent = bom + [headers.join(sep), ...rows.map((e) => e.join(sep))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `desglose_diario_${rangoFechas.desde}_a_${rangoFechas.hasta}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportarCSVDetallado = () => {
    const sep = ';';
    const headers = ['ID', 'Colaborador', 'Correo', 'Sucursal', 'Movimiento', 'Fecha (ART)', 'Hora (ART)'];
    const rows = fichajes.map((f) => {
      const dt = new Date(f.hora_registro);
      return [
        f.id,
        `"${f.empleados?.nombre || ''}"`,
        `"${f.empleados?.email || ''}"`,
        `"${(f as any).sucursales?.nombre || f.empleados?.sucursales?.nombre || 'Sin sucursal'}"`,
        `"${String(f.tipo).toUpperCase()}"`,
        `"${dt.toLocaleDateString('es-AR', { timeZone: TZ_ARGENTINA })}"`,
        `"${dt.toLocaleTimeString('es-AR', { timeZone: TZ_ARGENTINA, hour: '2-digit', minute: '2-digit', second: '2-digit' })}"`,
      ];
    });
    const bom = '\uFEFF';
    const csvContent = bom + [headers.join(sep), ...rows.map((e) => e.join(sep))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `detalle_marcas_${rangoFechas.desde}_a_${rangoFechas.hasta}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Horas Computadas</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900">{kpis.totalHoras}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Personal en Turno</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {kpis.enTurno} <span className="text-sm font-normal text-slate-400">/ {totalEmpleados}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total de Marcas</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{kpis.totalRegistros}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Jornadas Abiertas (+16h)</p>
          <p className={`mt-2 text-2xl font-semibold ${kpis.incompletos > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {kpis.incompletos}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                {vistaReporte === 'consolidado'
                  ? 'Consolidado de Horas por Colaborador'
                  : 'Desglose Diario por Colaborador'}
              </h2>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setVistaReporte('consolidado')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    vistaReporte === 'consolidado'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Consolidado
                </button>
                <button
                  type="button"
                  onClick={() => setVistaReporte('diario')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    vistaReporte === 'diario'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Día por Día ({jornadasDiariasFiltradas.length})
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Período: {rangoFechas.desde} al {rangoFechas.hasta} (Hora Argentina)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              onClick={vistaReporte === 'consolidado' ? exportarCSVResumen : exportarCSVDiario}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {vistaReporte === 'consolidado' ? 'Exportar Resumen (CSV)' : 'Exportar Desglose Diario (CSV)'}
            </button>
            <button
              onClick={exportarCSVDetallado}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Marcas Crudas (CSV)
            </button>
            <button
              onClick={() => window.print()}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
            >
              Imprimir / PDF
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-4 print:hidden">
          <input
            type="text"
            placeholder="Filtrar por nombre, correo o sucursal..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
          />
          <select
            value={empleadoSeleccionadoId}
            onChange={(e) => setEmpleadoSeleccionadoId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="TODOS">Todos los colaboradores</option>
            {resumenBase.map((e) => (
              <option key={e.empleadoId} value={e.empleadoId}>
                {e.nombre}
              </option>
            ))}
          </select>
          {vistaReporte === 'consolidado' && (
            <>
              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value as 'TODOS' | ResumenEmpleado['estadoActual'])}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                <option value="TODOS">Todos los estados</option>
                <option value="En turno">En turno</option>
                <option value="Fuera de turno">Fuera de turno</option>
                <option value="Incompleto">Jornada abierta / Incompleto</option>
              </select>
              <select
                value={orden}
                onChange={(e) => setOrden(e.target.value as CriterioOrdenResumen)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                <option value="horas_desc">Orden: Mayor carga horaria</option>
                <option value="horas_asc">Orden: Menor carga horaria</option>
                <option value="estado_alerta">Orden: Alertas / Incompletos primero</option>
                <option value="nombre_asc">Orden: Colaborador (A-Z)</option>
                <option value="sucursal_asc">Orden: Sucursal (A-Z)</option>
              </select>
            </>
          )}
        </div>

        {vistaReporte === 'consolidado' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">Colaborador</th>
                  <th className="py-3 px-3">Sucursal</th>
                  <th className="py-3 px-3 text-center">Marcas (E/S)</th>
                  <th className="py-3 px-3">Total Horas</th>
                  <th className="py-3 px-3 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resumenEmpleados.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                      No existen registros en el período seleccionado.
                    </td>
                  </tr>
                ) : (
                  resumenEmpleados.map((r) => (
                    <tr key={r.empleadoId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEmpleadoSeleccionadoId(r.empleadoId);
                            setVistaReporte('diario');
                          }}
                          className="text-left group"
                          title="Ver detalle día por día de este colaborador"
                        >
                          <p className="font-medium text-slate-900 group-hover:underline">{r.nombre}</p>
                          <p className="text-xs text-slate-500">{r.email}</p>
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">{r.sucursal}</td>
                      <td className="py-3.5 px-3 text-center font-mono text-xs text-slate-600">
                        {r.cantidadEntradas} / {r.cantidadSalidas}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-sm font-semibold text-slate-900">
                        {r.horasFormateadas}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                            r.estadoActual === 'En turno'
                              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/20'
                              : r.estadoActual === 'Incompleto'
                              ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {r.estadoActual}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">Fecha</th>
                  <th className="py-3 px-3">Colaborador</th>
                  <th className="py-3 px-3">Sucursal</th>
                  <th className="py-3 px-3">Horarios (Entrada → Salida)</th>
                  <th className="py-3 px-3 text-right">Total Día</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jornadasDiariasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                      No hay jornadas diarias registradas para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  jornadasDiariasFiltradas.map((j) => (
                    <tr key={`${j.empleadoId}-${j.fechaISO}`} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-800">{j.fechaLegible}</td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-900">{j.nombre}</p>
                        <p className="text-[11px] text-slate-500">{j.email}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">{j.sucursal}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          {j.tramos.map((t, idx) => (
                            <span
                              key={idx}
                              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-xs ${
                                t.enCurso
                                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/20'
                                  : !t.salidaHora || t.entradaHora === '—'
                                  ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              <span>{t.entradaHora}</span>
                              <span>→</span>
                              <span>{t.salidaHora ?? 'En curso'}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm font-semibold text-slate-900">
                        {j.horasFormateadas}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
