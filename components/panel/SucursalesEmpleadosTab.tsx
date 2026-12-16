"use client";

import { useState, useTransition } from "react";
import {
  crearSucursalAdmin,
  editarSucursalAdmin,
  eliminarSucursalAdmin,
  generarCodigoSucursalAdmin,
  editarEmpleadoAdmin,
  eliminarEmpleadoAdmin,
  resetearPasskeyEmpleado,
  regenerarKioskKeySucursalAdmin,
} from "@/app/actions/admin";

interface SucursalesEmpleadosTabProps {
  credenciales: { identificador: string; pin: string };
  sucursales: any[];
  empleados: any[];
  orgSlug?: string | null;
  onRefresh: () => void;
}

export function SucursalesEmpleadosTab({
  credenciales,
  sucursales,
  empleados,
  orgSlug,
  onRefresh,
}: SucursalesEmpleadosTabProps) {
  const [nombreSucursal, setNombreSucursal] = useState("");
  const [codigoSeguridad, setCodigoSeguridad] = useState("");
  const [editandoSucursal, setEditandoSucursal] = useState<{ id: number; nombre: string } | null>(null);
  const [sucursalCodigo, setSucursalCodigo] = useState<string>(
    sucursales[0]?.id ? String(sucursales[0].id) : ""
  );
  const [maxUsos, setMaxUsos] = useState(15);
  const [diasValidez, setDiasValidez] = useState(7);
  const [codigoGenerado, setCodigoGenerado] = useState<string | null>(null);

  const [editandoEmpleado, setEditandoEmpleado] = useState<{
    id: string;
    nombre: string;
    email: string;
    telefono: string;
    sucursalId: string;
  } | null>(null);

  const [busqueda, setBusqueda] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const handleCrearSucursal = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await crearSucursalAdmin(credenciales, nombreSucursal, codigoSeguridad);
        setNombreSucursal("");
        setCodigoSeguridad("");
        setMensaje("Sucursal creada correctamente.");
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error creando sucursal.");
      }
    });
  };

  const handleGuardarEdicionSucursal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoSucursal) return;
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await editarSucursalAdmin(credenciales, editandoSucursal.id, editandoSucursal.nombre);
        setEditandoSucursal(null);
        setMensaje("Sucursal actualizada.");
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error editando sucursal.");
      }
    });
  };

  const handleEliminarSucursal = (id: number, nombre: string) => {
    if (!confirm(`¿Eliminar la sucursal "${nombre}"?`)) return;
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await eliminarSucursalAdmin(credenciales, id);
        setMensaje("Sucursal eliminada.");
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error eliminando sucursal.");
      }
    });
  };

  const handleRegenerarKiosk = (sucursalId: number) => {
    startTransition(async () => {
      try {
        setError("");
        await regenerarKioskKeySucursalAdmin(credenciales, sucursalId);
        setMensaje("Clave QR de kiosco regenerada.");
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error regenerando clave QR.");
      }
    });
  };

  const handleGenerarCodigo = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        const res = await generarCodigoSucursalAdmin(
          credenciales,
          Number(sucursalCodigo || sucursales[0]?.id),
          maxUsos,
          diasValidez
        );
        setCodigoGenerado(res.codigoPlano);
        setMensaje("Código de enrolamiento generado.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error generando código.");
      }
    });
  };

  const handleGuardarEmpleado = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editandoEmpleado) return;
    startTransition(async () => {
      try {
        setError("");
        setMensaje("");
        await editarEmpleadoAdmin(credenciales, editandoEmpleado.id, {
          nombre: editandoEmpleado.nombre,
          email: editandoEmpleado.email,
          telefono: editandoEmpleado.telefono,
          sucursalId: editandoEmpleado.sucursalId ? Number(editandoEmpleado.sucursalId) : null,
        });
        setEditandoEmpleado(null);
        setMensaje("Datos del colaborador actualizados.");
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error editando colaborador.");
      }
    });
  };

  const handleResetPasskey = (empleadoId: string, nombre: string) => {
    if (!confirm(`¿Resetear la huella/Passkey de ${nombre}? Deberá volver a vincular su dispositivo.`)) {
      return;
    }
    startTransition(async () => {
      try {
        setError("");
        await resetearPasskeyEmpleado(credenciales, empleadoId);
        setMensaje(`Passkey de ${nombre} reseteado.`);
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error reseteando Passkey.");
      }
    });
  };

  const handleEliminarEmpleado = (empleadoId: string, nombre: string) => {
    if (!confirm(`¿Eliminar definitivamente a ${nombre}?`)) return;
    startTransition(async () => {
      try {
        setError("");
        await eliminarEmpleadoAdmin(credenciales, empleadoId);
        setMensaje(`Colaborador ${nombre} eliminado.`);
        onRefresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error eliminando colaborador.");
      }
    });
  };

  const empleadosFiltrados = empleados.filter((emp) => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    return (
      String(emp.nombre ?? "").toLowerCase().includes(q) ||
      String(emp.email ?? "").toLowerCase().includes(q) ||
      String(emp.sucursales?.nombre ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900">
          {error}
        </div>
      )}
      {mensaje && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {mensaje}
        </div>
      )}

      {/* Gestión de Sucursales + Enlace personalizado de Terminal */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Sucursales y Terminales</h2>

          <form onSubmit={handleCrearSucursal} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              placeholder="Nombre nueva sucursal"
              value={nombreSucursal}
              onChange={(e) => setNombreSucursal(e.target.value)}
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            {!credenciales.identificador && (
              <input
                type="password"
                placeholder="Código autorización"
                value={codigoSeguridad}
                onChange={(e) => setCodigoSeguridad(e.target.value)}
                className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            )}
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              + Agregar
            </button>
          </form>

          {editandoSucursal && (
            <form onSubmit={handleGuardarEdicionSucursal} className="flex gap-2 rounded-lg bg-slate-50 p-2.5">
              <input
                type="text"
                required
                value={editandoSucursal.nombre}
                onChange={(e) =>
                  setEditandoSucursal({ ...editandoSucursal, nombre: e.target.value })
                }
                className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-slate-900 px-3 py-1 text-xs font-semibold text-white"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditandoSucursal(null)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                ✕
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {sucursales.map((s) => {
              const urlTerminal = `${origin}/?sucursalId=${s.id}${
                orgSlug ? `&org=${encodeURIComponent(orgSlug)}` : ""
              }`;
              return (
                <div key={s.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{s.nombre}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        Kiosk Key: {s.kiosk_key || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(urlTerminal);
                          setMensaje(`Enlace de terminal de "${s.nombre}" copiado.`);
                        }}
                        className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-900 hover:bg-indigo-100"
                        title="Copiar enlace directo con marca de empresa para el celular o tótem"
                      >
                        Copiar Link Terminal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerarKiosk(s.id)}
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                      >
                        Nuevo QR
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditandoSucursal({ id: s.id, nombre: s.nombre })}
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminarSucursal(s.id, s.nombre)}
                        className="rounded border border-rose-200 px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Generador de Códigos de Alta */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Código de Enrolamiento para Colaboradores</h2>
          <p className="text-xs text-slate-500">
            Generá un código temporal para que los empleados se registren y vinculen su huella/Passkey en una sucursal.
          </p>

          <form onSubmit={handleGenerarCodigo} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Sucursal destino</label>
              <select
                value={sucursalCodigo}
                onChange={(e) => setSucursalCodigo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                {sucursales.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Cupo de usos</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxUsos}
                  onChange={(e) => setMaxUsos(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Validez (días)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={diasValidez}
                  onChange={(e) => setDiasValidez(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Generar Código de Alta
            </button>
          </form>

          {codigoGenerado && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-center">
              <p className="text-[11px] font-medium text-emerald-800">Código activo (copialo ahora):</p>
              <p className="mt-1 font-mono text-base font-bold tracking-wider text-emerald-950">
                {codigoGenerado}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Nómina de Colaboradores */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Nómina de Colaboradores ({empleados.length})
          </h2>
          <input
            type="search"
            placeholder="Buscar por nombre, email o sucursal..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full sm:w-64 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
        </div>

        {editandoEmpleado && (
          <form
            onSubmit={handleGuardarEmpleado}
            className="grid grid-cols-1 gap-3 rounded-xl border border-slate-300 bg-slate-50 p-4 md:grid-cols-5"
          >
            <input
              type="text"
              required
              value={editandoEmpleado.nombre}
              onChange={(e) => setEditandoEmpleado({ ...editandoEmpleado, nombre: e.target.value })}
              placeholder="Nombre"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="email"
              required
              value={editandoEmpleado.email}
              onChange={(e) => setEditandoEmpleado({ ...editandoEmpleado, email: e.target.value })}
              placeholder="Correo"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={editandoEmpleado.telefono}
              onChange={(e) => setEditandoEmpleado({ ...editandoEmpleado, telefono: e.target.value })}
              placeholder="Teléfono"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <select
              value={editandoEmpleado.sucursalId}
              onChange={(e) =>
                setEditandoEmpleado({ ...editandoEmpleado, sucursalId: e.target.value })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Sin sucursal</option>
              {sucursales.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.nombre}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditandoEmpleado(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                ✕
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Colaborador</th>
                <th className="px-3 py-2.5">Sucursal</th>
                <th className="px-3 py-2.5">Biometría</th>
                <th className="px-3 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {empleadosFiltrados.map((emp) => {
                const tienePasskey = Array.isArray(emp.credenciales_biometricas)
                  ? emp.credenciales_biometricas.length > 0
                  : false;

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{emp.nombre}</p>
                      <p className="text-[11px] text-slate-500">{emp.email}</p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {emp.sucursales?.nombre || "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      {tienePasskey ? (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-900">
                          Passkey Activo
                        </span>
                      ) : (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          Pendiente
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditandoEmpleado({
                              id: emp.id,
                              nombre: emp.nombre ?? "",
                              email: emp.email ?? "",
                              telefono: emp.telefono ?? "",
                              sucursalId: emp.sucursal_id ? String(emp.sucursal_id) : "",
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
                        >
                          Editar
                        </button>
                        {tienePasskey && (
                          <button
                            type="button"
                            onClick={() => handleResetPasskey(emp.id, emp.nombre)}
                            className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] text-amber-900 hover:bg-amber-100"
                          >
                            Reset Huella
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEliminarEmpleado(emp.id, emp.nombre)}
                          className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-800 hover:bg-rose-100"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
