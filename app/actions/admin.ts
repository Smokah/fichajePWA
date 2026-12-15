"use server";

import { getSupabaseAdmin } from '@/lib/supabase';
import { normalizeEmail, normalizeName, sha256Hex } from '@/lib/validators';

export interface AdminSession {
  id: string;
  nombre: string;
  email: string;
  rol: 'superadmin' | 'administrativo' | 'supervisor';
  sucursal_id: number | null;
}

export async function autenticarAdmin(identificador: string, pin: string): Promise<AdminSession> {
  const cleanPin = String(pin ?? '').trim();
  const cleanId = String(identificador ?? '').trim().toLowerCase();
  if (!cleanPin) throw new Error('Ingresá tu PIN de acceso.');

  const envMasterPin = (process.env.ADMIN_PIN || '').trim();
  if (!envMasterPin && process.env.NODE_ENV === 'production') {
    throw new Error('Configuración incompleta: definí ADMIN_PIN en las variables de entorno de producción.');
  }
  const masterPin = envMasterPin || '1234';
  if ((!cleanId || cleanId === 'admin' || cleanId === 'dueno') && cleanPin === masterPin) {
    return {
      id: 'master-owner',
      nombre: 'Dirección General',
      email: 'admin@sistema.local',
      rol: 'superadmin',
      sucursal_id: null,
    };
  }

  if (!cleanId) throw new Error('Ingresá tu correo corporativo o usá la clave maestra.');

  const supabase = getSupabaseAdmin();
  const pinHash = await sha256Hex(cleanPin);

  const { data: user, error } = await supabase
    .from('usuarios_admin')
    .select('id, nombre, email, rol, sucursal_id, activo, pin_hash')
    .eq('email', cleanId)
    .maybeSingle();

  if (error) throw new Error('Error verificando credenciales.');
  if (!user || !user.activo) throw new Error('Usuario inexistente o suspendido.');
  if (user.pin_hash !== pinHash) throw new Error('PIN incorrecto.');

  return {
    id: user.id,
    nombre: user.nombre,
    email: user.email,
    rol: user.rol as AdminSession['rol'],
    sucursal_id: user.sucursal_id,
  };
}

async function verificarAutorizacion(credenciales: { identificador: string; pin: string }, requiereSuperadmin = false) {
  const session = await autenticarAdmin(credenciales.identificador, credenciales.pin);
  if (requiereSuperadmin && session.rol !== 'superadmin') {
    throw new Error('Operación restringida a Superadmin.');
  }
  return session;
}

export async function obtenerDatosAdministrativos(
  credenciales: { identificador: string; pin: string },
  filtros?: { fechaDesde?: string; fechaHasta?: string; sucursalId?: string }
) {
  const session = await verificarAutorizacion(credenciales);
  const supabase = getSupabaseAdmin();

  let queryFichajes = supabase
    .from('fichajes')
    .select('id, tipo, hora_registro, empleado_id, sucursal_id, sucursales(nombre), empleados(nombre, email, sucursal_id, sucursales(nombre))')
    .order('hora_registro', { ascending: false })
    .limit(10000);

  // Límites exactos en horario de Argentina (UTC-3)
  if (filtros?.fechaDesde) {
    queryFichajes = queryFichajes.gte('hora_registro', `${filtros.fechaDesde}T00:00:00.000-03:00`);
  }
  if (filtros?.fechaHasta) {
    queryFichajes = queryFichajes.lte('hora_registro', `${filtros.fechaHasta}T23:59:59.999-03:00`);
  }

  const [sucursalesRes, empleadosRes, fichajesRes, adminsRes] = await Promise.all([
    supabase.from('sucursales').select('id, nombre, kiosk_key').order('id', { ascending: true }),
    supabase
      .from('empleados')
      .select('*, sucursales(nombre), credenciales_biometricas(id)')
      .order('nombre', { ascending: true }),
    queryFichajes,
    session.rol === 'superadmin'
      ? supabase
          .from('usuarios_admin')
          .select('id, nombre, email, rol, sucursal_id, activo, created_at, sucursales(nombre)')
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (sucursalesRes.error) throw new Error(sucursalesRes.error.message);
  if (empleadosRes.error) throw new Error(empleadosRes.error.message);
  if (fichajesRes.error) throw new Error(fichajesRes.error.message);

  const empleadosNormalizados = (empleadosRes.data ?? []).map((emp: any) => ({
    ...emp,
    telefono: emp.telefono ?? emp.celular ?? emp.whatsapp ?? null,
  }));

  const sucursalForzada = session.sucursal_id ? String(session.sucursal_id) : filtros?.sucursalId;

  let fichajes = fichajesRes.data ?? [];
  let empleados = empleadosNormalizados;

  if (sucursalForzada && sucursalForzada !== 'TODAS') {
    fichajes = fichajes.filter((f: any) => String(f.sucursal_id ?? f.empleados?.sucursal_id) === sucursalForzada);
    empleados = empleados.filter((e: any) => String(e.sucursal_id) === sucursalForzada);
  }

  return {
    session,
    sucursales: sucursalesRes.data ?? [],
    empleados,
    fichajes,
    usuariosAdmin: adminsRes.data ?? [],
  };
}

// --- CRUD EMPLEADOS ---

export async function editarEmpleadoAdmin(
  credenciales: { identificador: string; pin: string },
  empleadoId: string,
  datos: { nombre: string; email: string; telefono?: string | null; sucursalId: number | null }
) {
  await verificarAutorizacion(credenciales);
  const nombre = normalizeName(datos.nombre);
  const email = normalizeEmail(datos.email);
  const telefonoLimpio = String(datos.telefono ?? '').trim() || null;
  const sucursalId = datos.sucursalId ? Number(datos.sucursalId) : null;

  const supabase = getSupabaseAdmin();
  let { error } = await supabase
    .from('empleados')
    .update({ nombre, email, telefono: telefonoLimpio, sucursal_id: sucursalId })
    .eq('id', empleadoId);

  if (error && /column.*telefono.*does not exist/i.test(error.message)) {
    const retryCel = await supabase
      .from('empleados')
      .update({ nombre, email, celular: telefonoLimpio, sucursal_id: sucursalId })
      .eq('id', empleadoId);
    if (retryCel.error && /column.*celular.*does not exist/i.test(retryCel.error.message)) {
      const retryPlain = await supabase
        .from('empleados')
        .update({ nombre, email, sucursal_id: sucursalId })
        .eq('id', empleadoId);
      error = retryPlain.error;
    } else {
      error = retryCel.error;
    }
  }

  if (error) {
    if (error.message.includes('duplicate')) throw new Error('Ya existe otro empleado con ese correo.');
    throw new Error('No se pudo actualizar el empleado: ' + error.message);
  }
  return { success: true };
}

export async function eliminarEmpleadoAdmin(
  credenciales: { identificador: string; pin: string },
  empleadoId: string
) {
  await verificarAutorizacion(credenciales);
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('empleados').delete().eq('id', empleadoId);
  if (error) throw new Error('No se pudo eliminar el empleado: ' + error.message);
  return { success: true };
}

// --- CRUD USUARIOS ADMINISTRATIVOS ---

export async function crearUsuarioAdmin(
  credenciales: { identificador: string; pin: string },
  datos: { nombre: string; email: string; pinNuevo: string; rol: string; sucursalId: string }
) {
  await verificarAutorizacion(credenciales, true);
  const nombre = normalizeName(datos.nombre);
  const email = normalizeEmail(datos.email);
  const pinNuevo = String(datos.pinNuevo ?? '').trim();

  if (!/^\d{4,8}$/.test(pinNuevo)) {
    throw new Error('El PIN debe tener entre 4 y 8 dígitos.');
  }

  const rolValido = ['superadmin', 'administrativo', 'supervisor'].includes(datos.rol)
    ? datos.rol
    : 'administrativo';

  const pinHash = await sha256Hex(pinNuevo);
  const sucursalId = datos.sucursalId && datos.sucursalId !== 'TODAS' ? Number(datos.sucursalId) : null;

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('usuarios_admin').insert({
    nombre,
    email,
    pin_hash: pinHash,
    rol: rolValido,
    sucursal_id: sucursalId,
    activo: true,
  });

  if (error) {
    if (error.message.includes('duplicate')) throw new Error('Ya existe un usuario con ese correo.');
    throw new Error('Error creando usuario: ' + error.message);
  }
  return { success: true };
}

export async function actualizarUsuarioAdmin(
  credenciales: { identificador: string; pin: string },
  id: string,
  datos: { nombre: string; rol: string; sucursalId: string; activo: boolean; pinNuevo?: string }
) {
  await verificarAutorizacion(credenciales, true);
  const nombre = normalizeName(datos.nombre);
  const rolValido = ['superadmin', 'administrativo', 'supervisor'].includes(datos.rol)
    ? datos.rol
    : 'administrativo';
  const sucursalId = datos.sucursalId && datos.sucursalId !== 'TODAS' ? Number(datos.sucursalId) : null;

  const updatePayload: Record<string, unknown> = {
    nombre,
    rol: rolValido,
    sucursal_id: sucursalId,
    activo: Boolean(datos.activo),
  };

  if (datos.pinNuevo && datos.pinNuevo.trim()) {
    const cleanPin = datos.pinNuevo.trim();
    if (!/^\d{4,8}$/.test(cleanPin)) throw new Error('El nuevo PIN debe tener entre 4 y 8 dígitos.');
    updatePayload.pin_hash = await sha256Hex(cleanPin);
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('usuarios_admin').update(updatePayload).eq('id', id);
  if (error) throw new Error('Error actualizando usuario: ' + error.message);
  return { success: true };
}

export async function eliminarUsuarioAdmin(credenciales: { identificador: string; pin: string }, id: string) {
  await verificarAutorizacion(credenciales, true);
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('usuarios_admin').delete().eq('id', id);
  if (error) throw new Error('Error eliminando usuario: ' + error.message);
  return { success: true };
}

// --- SUCURSALES, CÓDIGOS Y PASSKEYS ---

export async function crearSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  nombre: string,
  codigoSeguridadAdmin?: string
) {
  // Alta de sucursal restringida a superadmin + validación de código de seguridad operativo
  const session = await verificarAutorizacion(credenciales, true);
  const cleanName = normalizeName(nombre);

  const requiredBranchCode = (process.env.BRANCH_CREATE_CODE || '').trim();
  const providedCode = String(codigoSeguridadAdmin ?? '').trim();

  if (requiredBranchCode) {
    if (!providedCode || providedCode !== requiredBranchCode) {
      throw new Error('Código de seguridad para alta de sucursal inválido.');
    }
  } else {
    // Si no está configurada BRANCH_CREATE_CODE en entorno, exigir un código explícito de al menos 6 caracteres
    if (providedCode.length < 6) {
      throw new Error(
        'Ingresá un código de seguridad de al menos 6 caracteres para autorizar el alta de la sucursal.'
      );
    }
  }

  const supabase = getSupabaseAdmin();

  // Evitar altas duplicadas por nombre normalizado (case-insensitive)
  const { data: existentes } = await supabase.from('sucursales').select('id, nombre');
  const duplicada = (existentes ?? []).some(
    (s: any) => String(s.nombre || '').trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicada) {
    throw new Error('Ya existe una sucursal registrada con ese nombre.');
  }

  const kioskBytes = new Uint8Array(12);
  crypto.getRandomValues(kioskBytes);
  const kioskKey = Array.from(kioskBytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);

  const { data: creada, error } = await supabase
    .from('sucursales')
    .insert({ nombre: cleanName, kiosk_key: kioskKey })
    .select('id, nombre, kiosk_key')
    .single();

  if (error) throw new Error(error.message);
  return { success: true, sucursal: creada, autorizadoPor: session.email };
}

export async function editarSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number,
  nombre: string
) {
  await verificarAutorizacion(credenciales);
  const cleanId = Number(sucursalId);
  if (!cleanId) throw new Error('Sucursal inválida.');
  const cleanName = normalizeName(nombre);

  const supabase = getSupabaseAdmin();

  const { data: existentes } = await supabase.from('sucursales').select('id, nombre');
  const duplicada = (existentes ?? []).some(
    (s: any) =>
      Number(s.id) !== cleanId &&
      String(s.nombre || '').trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicada) {
    throw new Error('Ya existe otra sucursal registrada con ese nombre.');
  }

  const { error } = await supabase
    .from('sucursales')
    .update({ nombre: cleanName })
    .eq('id', cleanId);

  if (error) throw new Error('No se pudo actualizar la sucursal: ' + error.message);
  return { success: true };
}

export async function eliminarSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number
) {
  await verificarAutorizacion(credenciales, true);
  const cleanId = Number(sucursalId);
  if (!cleanId) throw new Error('Sucursal inválida.');

  const supabase = getSupabaseAdmin();
  const { count: totalSucursales } = await supabase
    .from('sucursales')
    .select('id', { count: 'exact', head: true });

  if ((totalSucursales ?? 0) <= 1) {
    throw new Error('Debe quedar al menos una sucursal registrada en el sistema.');
  }

  const { error } = await supabase.from('sucursales').delete().eq('id', cleanId);
  if (error) throw new Error('No se pudo eliminar la sucursal: ' + error.message);
  return { success: true };
}

export async function generarCodigoSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number,
  maxUsos = 10,
  diasValidez = 7
) {
  await verificarAutorizacion(credenciales);
  if (!sucursalId) throw new Error('Seleccioná una sucursal.');

  const usosLimitados = Math.min(200, Math.max(1, Number(maxUsos) || 10));
  const diasLimitados = Math.min(90, Math.max(1, Number(diasValidez) || 7));

  const randomBytes = new Uint8Array(8);
  crypto.getRandomValues(randomBytes);
  const codigoPlano = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const codigoHash = await sha256Hex(codigoPlano);
  const expiresAt = new Date(Date.now() + diasLimitados * 24 * 60 * 60 * 1000).toISOString();

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('codigos_alta_sucursal').insert({
    sucursal_id: Number(sucursalId),
    codigo_hash: codigoHash,
    expires_at: expiresAt,
    max_usos: usosLimitados,
    usos: 0,
    activo: true,
  });

  if (error) throw new Error(error.message);
  return { codigoPlano, maxUsos: usosLimitados, diasValidez: diasLimitados };
}

export async function resetearPasskeyEmpleado(credenciales: { identificador: string; pin: string }, empleadoId: string) {
  await verificarAutorizacion(credenciales);
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('credenciales_biometricas').delete().eq('empleado_id', empleadoId);
  if (error) throw new Error(error.message);
  return { success: true };
}

export async function registrarFichajeManualAdmin(
  credenciales: { identificador: string; pin: string },
  empleadoId: string,
  tipo: 'entrada' | 'salida',
  fechaHoraLocal: string
) {
  await verificarAutorizacion(credenciales);
  const supabase = getSupabaseAdmin();

  // Interpretar el input datetime-local (YYYY-MM-DDTHH:mm) explícitamente en horario Argentina (-03:00)
  const cleanFecha = String(fechaHoraLocal ?? '').trim();
  const isoArgentina = cleanFecha.includes('Z') || /[+-]\d{2}:\d{2}$/.test(cleanFecha)
    ? new Date(cleanFecha).toISOString()
    : new Date(`${cleanFecha}:00-03:00`).toISOString();

  const { data: empRow } = await supabase
    .from('empleados')
    .select('sucursal_id')
    .eq('id', empleadoId)
    .maybeSingle();

  const { error } = await supabase.from('fichajes').insert({
    empleado_id: empleadoId,
    sucursal_id: empRow?.sucursal_id ?? null,
    tipo,
    hora_registro: isoArgentina,
  });
  if (error) throw new Error('Error registrando fichaje manual: ' + error.message);
  return { success: true };
}

export async function regenerarKioskKeySucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number
) {
  await verificarAutorizacion(credenciales);
  const randomBytes = new Uint8Array(12);
  crypto.getRandomValues(randomBytes);
  const nuevoToken = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('sucursales')
    .update({ kiosk_key: nuevoToken.slice(0, 16) })
    .eq('id', sucursalId);

  if (error) throw new Error('No se pudo regenerar el QR: ' + error.message);
  return { kioskKey: nuevoToken.slice(0, 16) };
}
