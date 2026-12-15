"use client";

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  crearSucursalAdmin,
  editarSucursalAdmin,
  eliminarSucursalAdmin,
  generarCodigoSucursalAdmin,
  resetearPasskeyEmpleado,
  editarEmpleadoAdmin,
  eliminarEmpleadoAdmin,
  regenerarKioskKeySucursalAdmin,
} from '@/app/actions/admin';

interface SucursalesTabProps {
  credenciales: { identificador: string; pin: string };
  sucursales: any[];
  empleados: any[];
  onRefresh: () => void;
}

export function SucursalesEmpleadosTab({
  credenciales,
  sucursales,
  empleados,
  onRefresh,
}: SucursalesTabProps) {
  const [nuevaSucursal, setNuevaSucursal] = useState('');
  const [codigoSeguridadSucursal, setCodigoSeguridadSucursal] = useState('');
  const [sucursalCodigo, setSucursalCodigo] = useState<number>(sucursales[0]?.id || 1);

  useEffect(() => {
    if (sucursales.length > 0 && !sucursales.some((s) => Number(s.id) === Number(sucursalCodigo))) {
      setSucursalCodigo(Number(sucursales[0].id));
    }
  }, [sucursales, sucursalCodigo]);
  const [maxUsosCodigo, setMaxUsosCodigo] = useState<number>(10);
  const [diasValidezCodigo, setDiasValidezCodigo] = useState<number>(7);
  const [codigoGenerado, setCodigoGenerado] = useState('');

  // Edición inline de sucursal
  const [editSucursalRowId, setEditSucursalRowId] = useState<number | null>(null);
  const [editSucursalRowNombre, setEditSucursalRowNombre] = useState('');

  // Edición inline de empleado
  const [editId, setEditId] = useState<string | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editSucursalId, setEditSucursalId] = useState<string>('');
  const [busqueda, setBusqueda] = useState('');

  const [isPending, startTransition] = useTransition();

  const handleCrearSucursal = () => {
    if (!nuevaSucursal.trim()) {
      alert('Ingresá el nombre de la nueva sucursal.');
      return;
    }
    if (codigoSeguridadSucursal.trim().length < 6) {
      alert('Ingresá el código de seguridad de autorización (mínimo 6 caracteres).');
      return;
    }
    if (!confirm(`Confirmar alta segura de la sucursal "${nuevaSucursal.trim()}"?`)) return;

    startTransition(async () => {
      try {
        await crearSucursalAdmin(credenciales, nuevaSucursal, codigoSeguridadSucursal);
        setNuevaSucursal('');
        setCodigoSeguridadSucursal('');
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error creando sucursal');
      }
    });
  };

  const handleGenerarCodigo = () => {
    startTransition(async () => {
      try {
        const res = await generarCodigoSucursalAdmin(
          credenciales,
          sucursalCodigo,
          maxUsosCodigo,
          diasValidezCodigo
        );
        setCodigoGenerado(res.codigoPlano);
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error generando código');
      }
    });
  };

  const abrirEdicionSucursal = (suc: any) => {
    setEditSucursalRowId(Number(suc.id));
    setEditSucursalRowNombre(suc.nombre || '');
  };

  const guardarEdicionSucursal = () => {
    if (!editSucursalRowId) return;
    if (!editSucursalRowNombre.trim()) {
      alert('Ingresá un nombre válido para la sucursal.');
      return;
    }
    startTransition(async () => {
      try {
        await editarSucursalAdmin(credenciales, editSucursalRowId, editSucursalRowNombre);
        setEditSucursalRowId(null);
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error actualizando sucursal');
      }
    });
  };

  const handleEliminarSucursal = (suc: any) => {
    if (sucursales.length <= 1) {
      alert('Debe existir al menos una sucursal en el sistema.');
      return;
    }
    if (
      !confirm(
        `¿Eliminar la sucursal "${suc.nombre}"? Se quitará su referencia en empleados/fichajes asignados a ella.`
      )
    ) {
      return;
    }
    startTransition(async () => {
      try {
        await eliminarSucursalAdmin(credenciales, Number(suc.id));
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error eliminando sucursal');
      }
    });
  };

  const handleRotarKioskKey = (sucursal: any) => {
    if (!confirm(`¿Rotar la clave de terminal QR de ${sucursal.nombre}? La pantalla actual deberá volver a vincularse.`)) return;
    startTransition(async () => {
      try {
        await regenerarKioskKeySucursalAdmin(credenciales, sucursal.id);
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error rotando clave de terminal');
      }
    });
  };

  const abrirEdicion = (emp: any) => {
    setEditId(emp.id);
    setEditNombre(emp.nombre);
    setEditEmail(emp.email || '');
    setEditTelefono(emp.telefono || emp.celular || emp.whatsapp || '');
    setEditSucursalId(emp.sucursal_id ? String(emp.sucursal_id) : '');
  };

  const guardarEdicion = () => {
    if (!editId) return;
    startTransition(async () => {
      try {
        await editarEmpleadoAdmin(credenciales, editId, {
          nombre: editNombre,
          email: editEmail,
          telefono: editTelefono,
          sucursalId: editSucursalId ? Number(editSucursalId) : null,
        });
        setEditId(null);
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error actualizando empleado');
      }
    });
  };

  const handleEliminarEmpleado = (emp: any) => {
    if (!confirm(`¿Eliminar al empleado ${emp.nombre} y todo su historial de marcas?`)) return;
    startTransition(async () => {
      try {
        await eliminarEmpleadoAdmin(credenciales, emp.id);
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error eliminando empleado');
      }
    });
  };

  const handleResetPasskey = (empleadoId: string, nombre: string) => {
    if (!confirm(`¿Desvincular el dispositivo móvil de ${nombre}?`)) return;
    startTransition(async () => {
      try {
        await resetearPasskeyEmpleado(credenciales, empleadoId);
        onRefresh();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Error desvinculando dispositivo');
      }
    });
  };

  const empleadosFiltrados = empleados.filter((e) => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return true;
    return (
      String(e.nombre).toLowerCase().includes(q) ||
      String(e.email).toLowerCase().includes(q) ||
      String(e.telefono || '').toLowerCase().includes(q) ||
      String(e.sucursales?.nombre || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Gestión de Sucursales + Terminales QR Dinámicos + Códigos de Alta */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Tarjeta 1: Terminales QR Dinámicos por Sede */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Sucursales y Terminales QR Dinámicos</h2>
              <p className="text-xs text-slate-500">
                Alta protegida (Superadmin + código de seguridad) y terminales QR de un solo uso por sede
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                placeholder="Nombre nueva sucursal..."
                value={nuevaSucursal}
                onChange={(e) => setNuevaSucursal(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
              />
              <input
                type="password"
                placeholder="Código de seguridad (mín. 6)"
                value={codigoSeguridadSucursal}
                onChange={(e) => setCodigoSeguridadSucursal(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCrearSucursal}
                disabled={isPending}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                + Alta Segura de Sede
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-2">Sede</th>
                  <th className="py-2.5 px-2">Clave Kiosco</th>
                  <th className="py-2.5 px-2 text-right">Pantalla QR Dinámico</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sucursales.map((s) => {
                  const editandoSuc = editSucursalRowId === Number(s.id);
                  if (editandoSuc) {
                    return (
                      <tr key={s.id} className="bg-slate-50">
                        <td className="py-2.5 px-2">
                          <input
                            type="text"
                            value={editSucursalRowNombre}
                            onChange={(e) => setEditSucursalRowNombre(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && guardarEdicionSucursal()}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="py-2.5 px-2 font-mono text-slate-500">{s.kiosk_key || '-'}</td>
                        <td className="py-2.5 px-2 text-right space-x-2">
                          <button
                            type="button"
                            onClick={guardarEdicionSucursal}
                            disabled={isPending}
                            className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditSucursalRowId(null)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            Cancelar
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-2 font-semibold text-slate-900">{s.nombre}</td>
                      <td className="py-3 px-2 font-mono text-slate-600 select-all">{s.kiosk_key || '-'}</td>
                      <td className="py-3 px-2 text-right space-x-2.5">
                        {s.kiosk_key && (
                          <Link
                            href={`/kiosco?k=${s.kiosk_key}`}
                            target="_blank"
                            className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                          >
                            Abrir Pantalla QR ↗
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => abrirEdicionSucursal(s)}
                          className="text-[11px] font-medium text-slate-700 underline hover:text-slate-950"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRotarKioskKey(s)}
                          className="text-[11px] text-slate-500 underline hover:text-slate-800"
                        >
                          Rotar clave
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEliminarSucursal(s)}
                          disabled={isPending || sucursales.length <= 1}
                          className="text-[11px] text-rose-700 underline hover:text-rose-900 disabled:opacity-40"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Tarjeta 2: Código de Alta Única */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Código de Alta Única</h2>
            <p className="text-xs text-slate-500">Clave de 16 caracteres para vincular el celular del empleado por única vez</p>
          </div>
          <div className="space-y-2">
            <select
              value={sucursalCodigo}
              onChange={(e) => setSucursalCodigo(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-slate-900 focus:outline-none"
            >
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>
                  Sede base: {s.nombre}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Máx. altas</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxUsosCodigo}
                  onChange={(e) => setMaxUsosCodigo(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">Vigencia (días)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={diasValidezCodigo}
                  onChange={(e) => setDiasValidezCodigo(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleGenerarCodigo}
              disabled={isPending}
              className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Emitir Código de Vinculación
            </button>
          </div>
          {codigoGenerado && (
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-500">Código generado:</p>
                <p className="font-mono text-sm font-semibold tracking-wider text-slate-900 select-all">
                  {codigoGenerado}
                </p>
              </div>
              <button
                onClick={() => navigator.clipboard?.writeText(codigoGenerado)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Copiar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Nómina de Empleados */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Nómina de Personal ({empleados.length})</h2>
            <p className="text-xs text-slate-500">
              Pueden registrar asistencia en cualquier sucursal habilitada usando su dispositivo vinculado
            </p>
          </div>
          <input
            type="search"
            placeholder="Buscar por nombre, correo o sede..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full sm:w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Colaborador</th>
                <th className="py-3 px-3">Correo / WhatsApp</th>
                <th className="py-3 px-3">Sede Base</th>
                <th className="py-3 px-3">Dispositivo</th>
                <th className="py-3 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {empleadosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    No se encontraron colaboradores.
                  </td>
                </tr>
              ) : (
                empleadosFiltrados.map((emp) => {
                  const vinculado = (emp.credenciales_biometricas?.length ?? 0) > 0;
                  const enEdicion = editId === emp.id;

                  if (enEdicion) {
                    return (
                      <tr key={emp.id} className="bg-slate-50">
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={editNombre}
                            onChange={(e) => setEditNombre(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </td>
                        <td className="py-2.5 px-3 space-y-1.5">
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            placeholder="Correo electrónico"
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="tel"
                            value={editTelefono}
                            onChange={(e) => setEditTelefono(e.target.value)}
                            placeholder="WhatsApp (ej. 3815123456)"
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={editSucursalId}
                            onChange={(e) => setEditSucursalId(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Sin asignar</option>
                            {sucursales.map((s) => (
                              <option key={s.id} value={String(s.id)}>
                                {s.nombre}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-400">Editando...</td>
                        <td className="py-2.5 px-3 text-right space-x-2">
                          <button
                            onClick={guardarEdicion}
                            disabled={isPending}
                            className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                          >
                            Guardar
                          </button>
                          <button
                            onClick={() => setEditId(null)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600"
                          >
                            Cancelar
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 font-medium text-slate-900">{emp.nombre}</td>
                      <td className="py-3 px-3 text-slate-600">
                        <div>{emp.email}</div>
                        <div className="text-[11px] text-slate-400">
                          {emp.telefono || emp.celular || emp.whatsapp || 'Sin WhatsApp'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{emp.sucursales?.nombre || 'Sin asignar'}</td>
                      <td className="py-3 px-3">
                        {vinculado ? (
                          <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                            Vinculado
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            Pendiente
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right space-x-3 text-xs font-medium">
                        <button
                          onClick={() => abrirEdicion(emp)}
                          className="text-slate-700 hover:text-slate-950 underline"
                        >
                          Editar
                        </button>
                        {vinculado && (
                          <button
                            onClick={() => handleResetPasskey(emp.id, emp.nombre)}
                            className="text-amber-700 hover:text-amber-900 underline"
                          >
                            Resetear huella
                          </button>
                        )}
                        <button
                          onClick={() => handleEliminarEmpleado(emp)}
                          className="text-rose-700 hover:text-rose-900 underline"
                        >
                          Eliminar
                        </button>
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
