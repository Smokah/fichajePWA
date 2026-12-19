"use server";

import { getSupabaseAdmin } from '@/lib/supabase';
import { normalizeEmail, normalizeName, sha256Hex } from '@/lib/validators';
import { normalizarErrorEs } from '@/lib/error-handler';
import type { OrganizacionLicencia } from '@/components/GuardiaLicencia';
import {
  mergeBranding,
  mergeLicenseMessages,
  type TenantBranding,
  type TenantLicenseMessages,
} from '@/lib/tenant-config';

export interface AdminSession {
  id: string;
  nombre: string;
  email: string;
  rol: 'superadmin' | 'administrativo' | 'supervisor';
  sucursal_id: number | null;
  organization_id: string | null;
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
      organization_id: null,
    };
  }

  if (!cleanId) throw new Error('Ingresá tu correo corporativo o usá la clave maestra.');

  const supabase = getSupabaseAdmin();
  const pinHash = await sha256Hex(cleanPin);

  const { data: user, error } = await supabase
    .from('usuarios_admin')
    .select('id, nombre, email, rol, sucursal_id, activo, pin_hash, organization_id')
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
    organization_id: user.organization_id ?? null,
  };
}

async function obtenerOrganizacionSiAplica(organizationId: string | null): Promise<OrganizacionLicencia | null> {
  if (!organizationId) return null;
  const supabase = getSupabaseAdmin();
  const { data: org, error } = await supabase
    .from('organizaciones')
    .select('id, nombre, slug, plan_id, billing_cycle_days, license_status, expires_at, max_sucursales, max_empleados, branding, license_messages')
    .eq('id', organizationId)
    .maybeSingle();

  if (error || !org) {
    throw new Error('No se encontró la organización asociada a este usuario.');
  }
  return {
    ...org,
    branding: mergeBranding(org.branding),
    license_messages: mergeLicenseMessages(org.license_messages),
  } as OrganizacionLicencia;
}

function exigirPanelHabilitado(org: OrganizacionLicencia | null) {
  if (!org) return;
  if (org.license_status === 'suspended') {
    throw new Error('Licencia suspendida. Regularizá el abono para operar el panel.');
  }
  if (org.license_status === 'grace_period') {
    throw new Error('Licencia en período de gracia. El panel administrativo está pausado hasta regularizar el pago.');
  }
  if (new Date(org.expires_at).getTime() <= Date.now()) {
    throw new Error('La licencia de esta organización se encuentra vencida.');
  }
}

async function verificarAutorizacion(
  credenciales: { identificador: string; pin: string },
  opciones: { requiereSuperadmin?: boolean; validarLicenciaActiva?: boolean } = {}
) {
  const session = await autenticarAdmin(credenciales.identificador, credenciales.pin);
  if (opciones.requiereSuperadmin && session.rol !== 'superadmin') {
    throw new Error('Operación restringida a Superadmin.');
  }
  const organizacion = await obtenerOrganizacionSiAplica(session.organization_id);
  if (opciones.validarLicenciaActiva !== false) {
    exigirPanelHabilitado(organizacion);
  }
  return { session, organizacion };
}

export async function obtenerDatosAdministrativos(
  credenciales: { identificador: string; pin: string },
  filtros?: { fechaDesde?: string; fechaHasta?: string; sucursalId?: string; organizationIdFiltro?: string }
) {
  try {
    const { session, organizacion } = await verificarAutorizacion(credenciales, {
      validarLicenciaActiva: false,
    });

    const panelBloqueado =
      organizacion !== null &&
      (organizacion.license_status !== 'active' ||
        new Date(organizacion.expires_at).getTime() <= Date.now());

    if (panelBloqueado) {
      return {
        session,
        organizacion,
        organizacionesDisponibles: [],
        sucursales: [],
        empleados: [],
        fichajes: [],
        usuariosAdmin: [],
      };
    }

    const supabase = getSupabaseAdmin();

    let organizacionesDisponibles: OrganizacionLicencia[] = [];
    let orgVisualizada: OrganizacionLicencia | null = organizacion;

    if (session.organization_id === null) {
      const { data: todasOrgs } = await supabase
        .from('organizaciones')
        .select('id, nombre, slug, plan_id, billing_cycle_days, license_status, expires_at, max_sucursales, max_empleados, branding, license_messages')
        .order('nombre', { ascending: true });

      organizacionesDisponibles = (todasOrgs ?? []).map((o: any) => ({
        ...o,
        branding: mergeBranding(o.branding),
        license_messages: mergeLicenseMessages(o.license_messages),
      }));

      if (filtros?.organizationIdFiltro && filtros.organizationIdFiltro !== 'TODAS') {
        orgVisualizada =
          organizacionesDisponibles.find((o) => o.id === filtros.organizationIdFiltro) ?? null;
      }
    }

    const orgIdEfectivo =
      session.organization_id ??
      (filtros?.organizationIdFiltro && filtros.organizationIdFiltro !== 'TODAS'
        ? filtros.organizationIdFiltro
        : null);

    let querySucursales = supabase
      .from('sucursales')
      .select('id, nombre, kiosk_key, organization_id, is_active')
      .order('id', { ascending: true });

    let queryEmpleados = supabase
      .from('empleados')
      .select('*, sucursales(nombre), credenciales_biometricas(id)')
      .order('nombre', { ascending: true });

    let queryFichajes = supabase
      .from('fichajes')
      .select('id, tipo, hora_registro, empleado_id, sucursal_id, organization_id, sucursales(nombre), empleados(nombre, email, sucursal_id, sucursales(nombre))')
      .order('hora_registro', { ascending: false })
      .limit(10000);

    if (orgIdEfectivo) {
      querySucursales = querySucursales.eq('organization_id', orgIdEfectivo);
      queryEmpleados = queryEmpleados.eq('organization_id', orgIdEfectivo);
      queryFichajes = queryFichajes.eq('organization_id', orgIdEfectivo);
    }

    if (filtros?.fechaDesde) {
      queryFichajes = queryFichajes.gte('hora_registro', `${filtros.fechaDesde}T00:00:00.000-03:00`);
    }
    if (filtros?.fechaHasta) {
      queryFichajes = queryFichajes.lte('hora_registro', `${filtros.fechaHasta}T23:59:59.999-03:00`);
    }

    let queryAdmins = supabase
      .from('usuarios_admin')
      .select('id, nombre, email, rol, sucursal_id, activo, created_at, organization_id, sucursales(nombre)')
      .order('created_at', { ascending: false });

    if (orgIdEfectivo) {
      queryAdmins = queryAdmins.eq('organization_id', orgIdEfectivo);
    }

    const [sucursalesRes, empleadosRes, fichajesRes, adminsRes] = await Promise.all([
      querySucursales,
      queryEmpleados,
      queryFichajes,
      session.rol === 'superadmin' || session.rol === 'administrativo'
        ? queryAdmins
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
      organizacion: orgVisualizada,
      organizacionesDisponibles,
      sucursales: sucursalesRes.data ?? [],
      empleados,
      fichajes,
      usuariosAdmin: adminsRes.data ?? [],
    };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudieron cargar los datos administrativos.'));
  }
}

export async function actualizarBrandingEmpresaCliente(
  credenciales: { identificador: string; pin: string },
  datos: {
    branding: TenantBranding;
    license_messages?: TenantLicenseMessages;
    targetOrganizationId?: string;
  }
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const targetOrgId = session.organization_id ?? datos.targetOrganizationId;

    if (!targetOrgId) {
      throw new Error('Seleccioná una organización para guardar su configuración.');
    }
    if (session.rol !== 'superadmin' && session.rol !== 'administrativo') {
      throw new Error('No tenés permisos para editar la configuración de la empresa.');
    }

    const supabase = getSupabaseAdmin();
    const updatePayload: Record<string, unknown> = {
      branding: mergeBranding(datos.branding),
      updated_at: new Date().toISOString(),
    };

    if (datos.license_messages) {
      updatePayload.license_messages = mergeLicenseMessages(datos.license_messages);
    }

    const { error } = await supabase
      .from('organizaciones')
      .update(updatePayload)
      .eq('id', targetOrgId);

    if (error) throw new Error(normalizarErrorEs(error.message, 'Error guardando datos de la empresa.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo guardar la identidad de la empresa.'));
  }
}

export async function editarEmpleadoAdmin(
  credenciales: { identificador: string; pin: string },
  empleadoId: string,
  datos: { nombre: string; email: string; telefono?: string | null; sucursalId: number | null }
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const nombre = normalizeName(datos.nombre);
    const email = normalizeEmail(datos.email);
    const telefonoLimpio = String(datos.telefono ?? '').trim() || null;
    const sucursalId = datos.sucursalId ? Number(datos.sucursalId) : null;

    const supabase = getSupabaseAdmin();

    let updateQuery = supabase
      .from('empleados')
      .update({ nombre, email, telefono: telefonoLimpio, sucursal_id: sucursalId })
      .eq('id', empleadoId);

    if (session.organization_id) {
      updateQuery = updateQuery.eq('organization_id', session.organization_id);
    }

    let { error } = await updateQuery;

    if (error && /column.*telefono.*does not exist/i.test(error.message)) {
      let retryCelQuery = supabase
        .from('empleados')
        .update({ nombre, email, celular: telefonoLimpio, sucursal_id: sucursalId })
        .eq('id', empleadoId);
      if (session.organization_id) {
        retryCelQuery = retryCelQuery.eq('organization_id', session.organization_id);
      }
      const retryCel = await retryCelQuery;

      if (retryCel.error && /column.*celular.*does not exist/i.test(retryCel.error.message)) {
        let retryPlainQuery = supabase
          .from('empleados')
          .update({ nombre, email, sucursal_id: sucursalId })
          .eq('id', empleadoId);
        if (session.organization_id) {
          retryPlainQuery = retryPlainQuery.eq('organization_id', session.organization_id);
        }
        const retryPlain = await retryPlainQuery;
        error = retryPlain.error;
      } else {
        error = retryCel.error;
      }
    }

    if (error) {
      if (error.message.includes('duplicate')) throw new Error('Ya existe otro empleado con ese correo.');
      throw new Error(normalizarErrorEs(error.message, 'No se pudo actualizar el empleado.'));
    }
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo editar el empleado.'));
  }
}

export async function eliminarEmpleadoAdmin(
  credenciales: { identificador: string; pin: string },
  empleadoId: string
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const supabase = getSupabaseAdmin();
    let query = supabase.from('empleados').delete().eq('id', empleadoId);
    if (session.organization_id) {
      query = query.eq('organization_id', session.organization_id);
    }
    const { error } = await query;
    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo eliminar el empleado.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo eliminar el empleado.'));
  }
}

export async function crearUsuarioAdmin(
  credenciales: { identificador: string; pin: string },
  datos: { nombre: string; email: string; pinNuevo: string; rol: string; sucursalId: string }
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    if (session.rol !== 'superadmin' && session.rol !== 'administrativo') {
      throw new Error('No tenés permisos para crear usuarios administrativos.');
    }

    const nombre = normalizeName(datos.nombre);
    const email = normalizeEmail(datos.email);
    const pinNuevo = String(datos.pinNuevo ?? '').trim();

    if (!/^\d{4,8}$/.test(pinNuevo)) {
      throw new Error('El PIN debe tener entre 4 y 8 dígitos.');
    }

    const rolesPermitidos =
      session.organization_id === null
        ? ['superadmin', 'administrativo', 'supervisor']
        : ['administrativo', 'supervisor'];

    const rolValido = rolesPermitidos.includes(datos.rol) ? datos.rol : 'administrativo';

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
      organization_id: session.organization_id,
    });

    if (error) {
      if (error.message.includes('duplicate')) throw new Error('Ya existe un usuario con ese correo.');
      throw new Error(normalizarErrorEs(error.message, 'Error creando usuario.'));
    }
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo crear el usuario administrativo.'));
  }
}

export async function actualizarUsuarioAdmin(
  credenciales: { identificador: string; pin: string },
  id: string,
  datos: { nombre: string; rol: string; sucursalId: string; activo: boolean; pinNuevo?: string }
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    if (session.rol !== 'superadmin' && session.rol !== 'administrativo') {
      throw new Error('No tenés permisos para editar usuarios administrativos.');
    }

    const nombre = normalizeName(datos.nombre);
    const rolesPermitidos =
      session.organization_id === null
        ? ['superadmin', 'administrativo', 'supervisor']
        : ['administrativo', 'supervisor'];
    const rolValido = rolesPermitidos.includes(datos.rol) ? datos.rol : 'administrativo';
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
    let query = supabase.from('usuarios_admin').update(updatePayload).eq('id', id);
    if (session.organization_id) {
      query = query.eq('organization_id', session.organization_id);
    }
    const { error } = await query;
    if (error) throw new Error(normalizarErrorEs(error.message, 'Error actualizando usuario.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo actualizar el usuario.'));
  }
}

export async function eliminarUsuarioAdmin(credenciales: { identificador: string; pin: string }, id: string) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    if (session.rol !== 'superadmin' && session.rol !== 'administrativo') {
      throw new Error('No tenés permisos para eliminar usuarios administrativos.');
    }
    const supabase = getSupabaseAdmin();
    let query = supabase.from('usuarios_admin').delete().eq('id', id);
    if (session.organization_id) {
      query = query.eq('organization_id', session.organization_id);
    }
    const { error } = await query;
    if (error) throw new Error(normalizarErrorEs(error.message, 'Error eliminando usuario.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo eliminar el usuario.'));
  }
}

export async function crearSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  nombre: string,
  codigoSeguridadAdmin?: string
) {
  try {
    const { session, organizacion } = await verificarAutorizacion(credenciales);
    if (session.rol !== 'superadmin' && session.rol !== 'administrativo') {
      throw new Error('No tenés permisos para dar de alta sucursales.');
    }

    const cleanName = normalizeName(nombre);

    if (session.organization_id === null) {
      const requiredBranchCode = (process.env.BRANCH_CREATE_CODE || '').trim();
      const providedCode = String(codigoSeguridadAdmin ?? '').trim();

      if (requiredBranchCode) {
        if (!providedCode || providedCode !== requiredBranchCode) {
          throw new Error('Código de seguridad para alta de sucursal inválido.');
        }
      } else if (providedCode.length < 6) {
        throw new Error(
          'Ingresá un código de seguridad de al menos 6 caracteres para autorizar el alta de la sucursal.'
        );
      }
    }

    const supabase = getSupabaseAdmin();

    let dupQuery = supabase.from('sucursales').select('id, nombre, is_active');
    if (session.organization_id) {
      dupQuery = dupQuery.eq('organization_id', session.organization_id);
    }
    const { data: existentes } = await dupQuery;

    const duplicada = (existentes ?? []).some(
      (s: any) => String(s.nombre || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicada) {
      throw new Error('Ya existe una sucursal registrada con ese nombre.');
    }

    if (organizacion) {
      const activas = (existentes ?? []).filter((s: any) => s.is_active !== false).length;
      if (activas >= organizacion.max_sucursales) {
        throw new Error(
          `Alcanzaste el tope de ${organizacion.max_sucursales} sucursal(es) activa(s) de tu plan.`
        );
      }
    }

    const kioskBytes = new Uint8Array(12);
    crypto.getRandomValues(kioskBytes);
    const kioskKey = Array.from(kioskBytes, (b) => b.toString(16).padStart(2, "0"))
      .join('')
      .slice(0, 16);

    const { data: creada, error } = await supabase
      .from('sucursales')
      .insert({
        nombre: cleanName,
        kiosk_key: kioskKey,
        organization_id: session.organization_id,
        is_active: true,
      })
      .select('id, nombre, kiosk_key')
      .single();

    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo crear la sucursal.'));
    return { success: true, sucursal: creada, autorizadoPor: session.email };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo crear la sucursal.'));
  }
}

export async function editarSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number,
  nombre: string
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const cleanId = Number(sucursalId);
    if (!cleanId) throw new Error('Sucursal inválida.');
    const cleanName = normalizeName(nombre);

    const supabase = getSupabaseAdmin();

    let dupQuery = supabase.from('sucursales').select('id, nombre');
    if (session.organization_id) {
      dupQuery = dupQuery.eq('organization_id', session.organization_id);
    }
    const { data: existentes } = await dupQuery;

    const duplicada = (existentes ?? []).some(
      (s: any) =>
        Number(s.id) !== cleanId &&
        String(s.nombre || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicada) {
      throw new Error('Ya existe otra sucursal registrada con ese nombre.');
    }

    let updateQuery = supabase
      .from('sucursales')
      .update({ nombre: cleanName })
      .eq('id', cleanId);
    if (session.organization_id) {
      updateQuery = updateQuery.eq('organization_id', session.organization_id);
    }

    const { error } = await updateQuery;
    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo actualizar la sucursal.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo editar la sucursal.'));
  }
}

export async function eliminarSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    if (session.rol !== 'superadmin' && session.rol !== 'administrativo') {
      throw new Error('No tenés permisos para eliminar sucursales.');
    }
    const cleanId = Number(sucursalId);
    if (!cleanId) throw new Error('Sucursal inválida.');

    const supabase = getSupabaseAdmin();
    let countQuery = supabase
      .from('sucursales')
      .select('id', { count: 'exact', head: true });
    if (session.organization_id) {
      countQuery = countQuery.eq('organization_id', session.organization_id);
    }
    const { count: totalSucursales } = await countQuery;

    if ((totalSucursales ?? 0) <= 1) {
      throw new Error('Debe quedar al menos una sucursal registrada en el sistema.');
    }

    let delQuery = supabase.from('sucursales').delete().eq('id', cleanId);
    if (session.organization_id) {
      delQuery = delQuery.eq('organization_id', session.organization_id);
    }
    const { error } = await delQuery;
    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo eliminar la sucursal.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo eliminar la sucursal.'));
  }
}

export async function generarCodigoSucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number,
  maxUsos = 10,
  diasValidez = 7
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    if (!sucursalId) throw new Error('Seleccioná una sucursal.');

    const usosLimitados = Math.min(200, Math.max(1, Number(maxUsos) || 10));
    const diasLimitados = Math.min(90, Math.max(1, Number(diasValidez) || 7));

    const randomBytes = new Uint8Array(8);
    crypto.getRandomValues(randomBytes);
    const codigoPlano = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const codigoHash = await sha256Hex(codigoPlano);
    const expiresAt = new Date(Date.now() + diasLimitados * 24 * 60 * 60 * 1000).toISOString();

    const supabase = getSupabaseAdmin();
    const { data: sucRow } = await supabase
      .from('sucursales')
      .select('id, organization_id')
      .eq('id', Number(sucursalId))
      .maybeSingle();

    if (!sucRow || (session.organization_id && sucRow.organization_id !== session.organization_id)) {
      throw new Error('La sucursal seleccionada no pertenece a tu organización.');
    }

    const { error } = await supabase.from('codigos_alta_sucursal').insert({
      sucursal_id: Number(sucursalId),
      organization_id: sucRow.organization_id,
      codigo_hash: codigoHash,
      expires_at: expiresAt,
      max_usos: usosLimitados,
      usos: 0,
      activo: true,
    });

    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo generar el código.'));
    return { codigoPlano, maxUsos: usosLimitados, diasValidez: diasLimitados };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo generar el código de sucursal.'));
  }
}

export async function resetearPasskeyEmpleado(credenciales: { identificador: string; pin: string }, empleadoId: string) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const supabase = getSupabaseAdmin();
    let query = supabase.from('credenciales_biometricas').delete().eq('empleado_id', empleadoId);
    if (session.organization_id) {
      query = query.eq('organization_id', session.organization_id);
    }
    const { error } = await query;
    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo resetear la huella.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo resetear la huella del colaborador.'));
  }
}

export async function registrarFichajeManualAdmin(
  credenciales: { identificador: string; pin: string },
  empleadoId: string,
  tipo: 'entrada' | 'salida',
  fechaHoraLocal: string
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const supabase = getSupabaseAdmin();

    const cleanFecha = String(fechaHoraLocal ?? '').trim();
    const isoArgentina = cleanFecha.includes('Z') || /[+-]\d{2}:\d{2}$/.test(cleanFecha)
      ? new Date(cleanFecha).toISOString()
      : new Date(`${cleanFecha}:00-03:00`).toISOString();

    const { data: empRow } = await supabase
      .from('empleados')
      .select('sucursal_id, organization_id')
      .eq('id', empleadoId)
      .maybeSingle();

    if (!empRow || (session.organization_id && empRow.organization_id !== session.organization_id)) {
      throw new Error('El colaborador no pertenece a tu organización.');
    }

    const { error } = await supabase.from('fichajes').insert({
      empleado_id: empleadoId,
      sucursal_id: empRow.sucursal_id ?? null,
      organization_id: empRow.organization_id,
      tipo,
      hora_registro: isoArgentina,
    });
    if (error) throw new Error(normalizarErrorEs(error.message, 'Error registrando fichaje manual.'));
    return { success: true };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo registrar el fichaje manual.'));
  }
}

export async function regenerarKioskKeySucursalAdmin(
  credenciales: { identificador: string; pin: string },
  sucursalId: number
) {
  try {
    const { session } = await verificarAutorizacion(credenciales);
    const randomBytes = new Uint8Array(12);
    crypto.getRandomValues(randomBytes);
    const nuevoToken = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('sucursales')
      .update({ kiosk_key: nuevoToken.slice(0, 16) })
      .eq('id', sucursalId);
    if (session.organization_id) {
      query = query.eq('organization_id', session.organization_id);
    }
    const { error } = await query;

    if (error) throw new Error(normalizarErrorEs(error.message, 'No se pudo regenerar el QR.'));
    return { kioskKey: nuevoToken.slice(0, 16) };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo regenerar la clave del kiosco.'));
  }
}
