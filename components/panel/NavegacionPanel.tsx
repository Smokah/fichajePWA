"use client";

export type TabPanelKey = "reportes" | "registros" | "sucursales" | "terminales" | "admins" | "empresa";

interface Props {
  tab: TabPanelKey;
  onCambiarTab: (tab: TabPanelKey) => void;
  totalFichajes: number;
  totalEmpleados: number;
  instanciasActivas: number;
  rol: string;
  tieneOrganizacion: boolean;
  colorPrimario: string;
}

export function NavegacionPanel({
  tab,
  onCambiarTab,
  totalFichajes,
  totalEmpleados,
  instanciasActivas,
  rol,
  tieneOrganizacion,
  colorPrimario,
}: Props) {
  const esAdmin = rol === "superadmin" || rol === "administrativo";
  const items: { key: TabPanelKey; label: string }[] = [
    { key: "reportes", label: "Resumen e Informes" },
    { key: "registros", label: `Marcas (${totalFichajes})` },
    { key: "sucursales", label: `Personal y Sedes (${totalEmpleados})` },
    { key: "terminales", label: `Tótems y QR Offline (${instanciasActivas})` },
    ...(esAdmin ? [{ key: "admins" as TabPanelKey, label: "Operadores" }] : []),
    ...(tieneOrganizacion && esAdmin ? [{ key: "empresa" as TabPanelKey, label: "Empresa y Marca" }] : []),
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 md:px-8 print:hidden">
      <nav className="-mb-px flex space-x-5 overflow-x-auto">
        {items.map((item) => {
          const activo = tab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onCambiarTab(item.key)}
              style={activo ? { borderBottomColor: colorPrimario, color: colorPrimario } : undefined}
              className={`whitespace-nowrap border-b-2 py-3 text-xs font-semibold transition-colors ${
                activo ? "" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
