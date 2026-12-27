"use client";

interface Props {
  totalEmpleados: number;
  totalSucursales: number;
  totalFichajes: number;
  kioscosOnline: number;
  instanciasActivas: number;
  qrsOfflinePendientes: number;
  colorPrimario: string;
}

export function ResumenKpisPanel({
  totalEmpleados,
  totalSucursales,
  totalFichajes,
  kioscosOnline,
  instanciasActivas,
  qrsOfflinePendientes,
  colorPrimario,
}: Props) {
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:hidden">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Colaboradores</p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{totalEmpleados}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          {totalSucursales} sucursal{totalSucursales === 1 ? "" : "es"}
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Marcas en rango</p>
        <p className="mt-1 text-2xl font-bold" style={{ color: colorPrimario }}>{totalFichajes}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">Entradas y salidas</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Tótems online</p>
        <p className="mt-1 text-2xl font-bold text-emerald-700">{kioscosOnline}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">{instanciasActivas} instancia(s) activa(s)</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">QRs offline</p>
        <p className="mt-1 text-2xl font-bold text-slate-900">{qrsOfflinePendientes}</p>
        <p className="mt-0.5 text-[11px] text-slate-400">Disponibles en contingencia</p>
      </div>
    </section>
  );
}
