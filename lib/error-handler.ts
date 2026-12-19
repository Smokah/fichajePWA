/**
 * Normalizador central de errores para Server Actions y cliente.
 * Evita mensajes técnicos en inglés o el error genérico de React en producción.
 */
export function normalizarErrorEs(error: unknown, fallback = "Ocurrió un error inesperado. Intentá nuevamente."): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
      ? error
      : "";

  const msg = raw.trim();
  const lower = msg.toLowerCase();

  if (!msg) return fallback;

  // Errores genéricos de Next.js / React en producción (cuando una Server Action lanza throw)
  if (
    lower.includes("an error occurred in the server components render") ||
    lower.includes("omitted in production builds") ||
    lower.includes("server action") && lower.includes("digest") ||
    lower.includes("unexpected response from server")
  ) {
    return "El servidor rechazó la operación o hubo un problema temporal. Revisá permisos, licencia o conexión.";
  }

  // Red / Fetch
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("fetch failed") ||
    lower.includes("econnrefused") ||
    lower.includes("etimedout")
  ) {
    return "No hay conexión con el servidor. Verificá tu internet e intentá de nuevo.";
  }

  // WebAuthn / Huella / Passkeys
  if (lower.includes("notallowederror") || lower.includes("the operation either timed out or was not allowed")) {
    return "Cancelaste o no se completó la validación con huella/bloqueo en el dispositivo.";
  }
  if (lower.includes("notsupportederror") || lower.includes("webauthn")) {
    return "Este navegador o dispositivo no soporta validación biométrica (Passkey).";
  }
  if (lower.includes("invalidstateerror")) {
    return "Este dispositivo ya tiene una credencial biométrica registrada.";
  }

  // Postgres / Supabase comunes
  if (lower.includes("duplicate key") || lower.includes("unique constraint")) {
    return "Ya existe un registro con esos datos (correo o identificador duplicado).";
  }
  if (lower.includes("foreign key constraint")) {
    return "No se puede completar la operación porque hay registros relacionados.";
  }
  if (lower.includes("row-level security") || lower.includes("permission denied")) {
    return "No tenés permisos suficientes en la base de datos para esta acción.";
  }
  if (lower.includes("jwt expired") || lower.includes("invalid api key")) {
    return "Error de autenticación con la base de datos. Verificá las claves del servidor.";
  }

  // Si ya viene en español claro (sin trazas de stack ni códigos raros), devolverlo
  const pareceInglesTecnico =
    /(error|undefined|null|cannot read properties|typeerror|referenceerror|syntaxerror|pgrst\d+|column .* does not exist|relation .* does not exist)/i.test(
      msg
    );

  if (!pareceInglesTecnico) {
    return msg;
  }

  if (lower.includes("does not exist")) {
    return "Falta una tabla o columna en la base de datos. Revisá la migración SQL.";
  }

  return fallback;
}
