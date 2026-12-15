"use client";

import { useMemo, useState, useTransition } from 'react';
import { registrarFichajeManualAdmin } from '@/app/actions/admin';
import {
  formatearFechaArgentinaISO,
  formatearFechaHoraArgentina,
  ordenarFichajes,
  type CriterioOrdenFichajes,
  type FichajeRaw,
} from '@/lib/horas-utils';

interface RegistrosTabProps {
  credenciales: { identificador: string; pin: string };
  fichajes: FichajeRaw[];
  empleados: any[];
  onRefresh: () => void;
}

export function RegistrosTab({ credenciales, fichajes, empleados, onRefresh }: RegistrosTabProps) {
  const [empManual, setEmpManual] = useState('');
  const [tipoManual, setTipoManual] = useState<'entrada' | 'salida'>('salida');
  const [fechaManual, setFechaManual] = useState('');

  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'TODAS' | 'entrada' | 'salida'>('TODAS');
  const [filtroEmpleadoId, setFiltroEmpleadoId] = useState('TODOS');
  const [orden, setOrden] = useState<CriterioOrdenFichajes>('fecha_desc');

  const [isPending, startTransition] = useTransition();

  const handleFichajeManual = () => {
    if (!empManual || !fechaManual) return alert('Seleccioná colaborador y fecha/hora.');
    startTransition(async () => {
      try {
        await registrarFichajeManualAdmin(credenciales, empManual, tipoManual, fechaManual);
        setFechaManual('');
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error cargando registro');
      }
    });
  };

  const fichajesFiltradosYOrdenados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = fichajes.filter((f) => {
      if (filtroEmpleadoId !== 'TODOS' && f.empleado_id !== filtroEmpleadoId) return false;
      if (filtroTipo !== 'TODAS' && String(f.tipo).toLowerCase() !== filtroTipo) return false;
      if (q) {
        const nombre = (f.empleados?.nombre || '').toLowerCase();
        const email = (f.empleados?.email || '').toLowerCase();
        const sede = (f.sucursales?.nombre || f.empleados?.sucursales?.nombre || '').toLowerCase();
        const tipo = String(f.tipo).toLowerCase();
        if (!nombre.includes(q) && !email.includes(q) && !sede.includes(q) && !tipo.includes(q)) {
          return false;
        }
      }
      return true;
    });
    return ordenarFichajes(filtrados, orden);
  }, [fichajes, busqueda, filtroTipo, filtroEmpleadoId, orden]);

  const exportarLogCSV = () => {
    const sep = ';';
    const headers = ['ID', 'Colaborador', 'Correo', 'Sucursal', 'Movimiento', 'Fecha (ART)', 'Hora (ART)'];
    const rows = fichajesFiltradosYOrdenados.map((f) => {
      const dt = new Date(f.hora_registro);
      return [
        f.id,
        `"${f.empleados?.nombre || ''}"`,
        `"${f.empleados?.email || ''}"`,
        `"${f.sucursales?.nombre || f.empleados?.sucursales?.nombre || 'Sin sede'}"`,
        `"${String(f.tipo).toUpperCase()}"`,
        `"${formatearFechaArgentinaISO(f.hora_registro)}"`,
        `"${dt.toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', second: '2-digit' })}"`,
      ];
    });
    const bom = '\uFEFF';
    const csvContent = bom + [headers.join(sep), ...rows.map((e) => e.join(sep))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `log_marcas_${orden}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Corrección Manual de Asistencia</h3>
          <p className="text-xs text-slate-500">Carga administrativa ante omisión de marca biométrica (Hora Argentina)</p>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          <select
            value={empManual}
            onChange={(e) => setEmpManual(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-slate-900 focus:outline-none"
          >
            <option value="">Seleccionar colaborador...</option>
            {empleados.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre} ({e.sucursales?.nombre || 'Sin sede'})
              </option>
            ))}
          </select>
          <select
            value={tipoManual}
            onChange={(e) => setTipoManual(e.target.value as 'entrada' | 'salida')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-slate-900 focus:outline-none"
          >
            <option value="entrada">Entrada</option>
            <option value="salida">Salida</option>
          </select>
          <input
            type="datetime-local"
            value={fechaManual}
            onChange={(e) => setFechaManual(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
          />
          <button
            onClick={handleFichajeManual}
            disabled={isPending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {isPending ? 'Registrando...' : 'Registrar Marca'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Log de Auditoría ({fichajesFiltradosYOrdenados.length} de {fichajes.length})
            </h2>
            <p className="text-xs text-slate-500">Filtrá por colaborador, tipo o sucursal y ordená las marcas</p>
          </div>
          <button
            type="button"
            onClick={exportarLogCSV}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Exportar Vista (CSV)
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <input
            type="text"
            placeholder="Buscar colaborador, correo o sede..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
          />
          <select
            value={filtroEmpleadoId}
            onChange={(e) => setFiltroEmpleadoId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="TODOS">Todos los colaboradores</option>
            {empleados.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
          <select
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value as 'TODAS' | 'entrada' | 'salida')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="TODAS">Entradas y Salidas</option>
            <option value="entrada">Solo Entradas</option>
            <option value="salida">Solo Salidas</option>
          </select>
          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value as CriterioOrdenFichajes)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="fecha_desc">Orden: Más recientes primero</option>
            <option value="fecha_asc">Orden: Más antiguos primero</option>
            <option value="empleado_asc">Orden: Colaborador (A-Z)</option>
            <option value="sucursal_asc">Orden: Sucursal (A-Z)</option>
            <option value="tipo_asc">Orden: Tipo de marca</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Colaborador</th>
                <th className="py-3 px-3">Sucursal</th>
                <th className="py-3 px-3">Movimiento</th>
                <th className="py-3 px-3 text-right">Fecha y Hora (ART)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fichajesFiltradosYOrdenados.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-400">
                    No hay movimientos que coincidan con el filtro aplicado.
                  </td>
                </tr>
              ) : (
                fichajesFiltradosYOrdenados.map((f) => {
                  const esEntrada = String(f.tipo).toLowerCase() === 'entrada';
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3 font-medium text-slate-900">{f.empleados?.nombre || 'Desconocido'}</td>
                      <td className="py-3 px-3 text-slate-600">
                        {f.sucursales?.nombre || f.empleados?.sucursales?.nombre || 'Sin sede'}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
                            esEntrada
                              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/20'
                              : 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-600/20'
                          }`}
                        >
                          {f.tipo}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-600">
                        {formatearFechaHoraArgentina(f.hora_registro)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
