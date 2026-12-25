export interface ErrorEstructurado {
  codigo: string;
  titulo: string;
  mensaje: string;
  tecnico?: string;
}

export function normalizarErrorApp(err: unknown, contexto?: string): ErrorEstructurado {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : typeof err === "object" && err !== null && "message" in err
          ? String((err as { message?: unknown }).message ?? "")
          : "";

  const texto = raw.trim();
  const lower = texto.toLowerCase();

  if (lower.includes("441") || lower.includes("minified react error")) {
    return {
      codigo: "REACT_RENDER_441",
      titulo: "Fallo de renderizado / hidratación",
      mensaje:
        "Se intentó actualizar o montar un componente con un estado incompatible o fuera de ciclo. No se completó la acción.",
      tecnico: texto || undefined,
    };
  }

  if (
    lower.includes("otra empresa") ||
    lower.includes("organizacion") && (lower.includes("no coincide") || lower.includes("distinta") || lower.includes("denegad")) ||
    lower.includes("tenant") ||
    lower.includes("cross-org")
  ) {
    return {
      codigo: "EMPRESA_NO_AUTORIZADA",
      titulo: "Acceso denegado por empresa",
      mensaje:
        "No podés iniciar sesión ni operar con este usuario, QR o terminal porque pertenece a otra empresa.",
      tecnico: texto || undefined,
    };
  }

  if (lower.includes("pin") || lower.includes("credencial") || lower.includes("invalid login")) {
    return {
      codigo: "CREDENCIALES_INVALIDAS",
      titulo: "Credenciales inválidas",
      mensaje:
        "El correo o PIN ingresado no es válido para esta consola o no tiene permisos activos.",
      tecnico: texto || undefined,
    };
  }

  if (lower.includes("licencia") || lower.includes("suspendid") || lower.includes("vencid")) {
    return {
      codigo: "LICENCIA_BLOQUEADA",
      titulo: "Licencia inactiva",
      mensaje:
        "La operación fue bloqueada porque la licencia de la empresa está vencida o suspendida.",
      tecnico: texto || undefined,
    };
  }

  if (lower.includes("row-level security") || lower.includes("permission denied") || lower.includes("42501")) {
    return {
      codigo: "RLS_DENEGADO",
      titulo: "Permiso denegado en base de datos",
      mensaje:
        "La base de datos rechazó la operación por políticas de seguridad (RLS) o falta de rol autorizado.",
      tecnico: texto || undefined,
    };
  }

  if (lower.includes("fetch failed") || lower.includes("network") || lower.includes("offline")) {
    return {
      codigo: "RED_NO_DISPONIBLE",
      titulo: "Sin conexión con el servidor",
      mensaje:
        "No se pudo comunicar con el servidor. Verificá internet, VPN/Tailscale o el estado del tótem.",
      tecnico: texto || undefined,
    };
  }

  if (lower.includes("duplicate key") || lower.includes("23505")) {
    return {
      codigo: "REGISTRO_DUPLICADO",
      titulo: "Registro duplicado",
      mensaje:
        "Ya existe un registro idéntico para esta clave o período; no se generó duplicado.",
      tecnico: texto || undefined,
    };
  }

  return {
    codigo: contexto ? `ERR_${contexto.toUpperCase()}` : "ERR_OPERACION",
    titulo: contexto ? `Error en ${contexto}` : "Error de operación",
    mensaje:
      texto ||
      "La operación no está contemplada o fue rechazada por el servidor sin detalle adicional.",
    tecnico: texto || undefined,
  };
}
