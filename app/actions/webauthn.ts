"use server";

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { normalizeBranchCode, normalizeEmail, normalizeName, sha256Hex } from '@/lib/validators';
import { CHALLENGE_TTL_MINUTES, RP_NAME, getWebAuthnConfig } from '@/lib/webauthn-config';
import { normalizarErrorEs } from '@/lib/error-handler';

const TZ_ARGENTINA = 'America/Argentina/Buenos_Aires';

type ChallengePurpose = 'registration' | 'authentication';
type ActionResult =
  | {
      success: true;
      tipo: 'entrada' | 'salida';
      sucursal: string;
      hora: string;
      qrToken?: string;
      sucursalId?: number;
      horaIso?: string;
    }
  | { success: false; error: string };

function getInicioDiaArgentinaISO(): string {
  const fechaAr = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_ARGENTINA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${fechaAr}T00:00:00.000-03:00`).toISOString();
}

function normalizarOrgId(val: unknown): string {
  return String(val ?? '').trim();
}

function validarMismaOrganizacion(
  empleadoOrgId: unknown,
  destinoOrgId: unknown,
  mensajeError: string
) {
  const empOrg = normalizarOrgId(empleadoOrgId);
  const dstOrg = normalizarOrgId(destinoOrgId);

  if (!empOrg || !dstOrg || empOrg !== dstOrg) {
    throw new Error(mensajeError);
  }
}

async function verificarLicenciaParaFichaje(organizationId: string | null | undefined) {
  if (!organizationId) return;
  const supabase = getSupabaseAdmin();
  const { data: org } = await supabase
    .from('organizaciones')
    .select('license_status, expires_at')
    .eq('id', organizationId)
    .maybeSingle();

  if (org?.license_status === 'suspended') {
    throw new Error('Licencia suspendida: el registro de fichajes está pausado. Contactá a administración.');
  }
}

async function getEmpleadoByEmail(email: string) {
  const supabase = getSupabaseAdmin();
  const normalizedEmail = normalizeEmail(email);
  const { data, error } = await supabase
    .from('empleados')
    .select('id, nombre, email, sucursal_id, organization_id, is_active, sucursales(nombre, organization_id)')
    .eq('email', normalizedEmail)
    .maybeSingle();

  if (error) throw new Error('No se pudo consultar el empleado.');
  if (!data) throw new Error('El correo no está registrado.');
  if (data.is_active === false) throw new Error('Colaborador dado de baja. Contactá a administración.');
  return {
    ...data,
    organization_id: data.organization_id ?? (data.sucursales as any)?.organization_id ?? null,
  };
}

async function getEmpleadoById(empleadoId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('empleados')
    .select('id, nombre, email, sucursal_id, organization_id, is_active, sucursales(nombre, organization_id)')
    .eq('id', empleadoId)
    .maybeSingle();

  if (error || !data) throw new Error('Dispositivo no vinculado. Realizá el alta por única vez.');
  if (data.is_active === false) throw new Error('Colaborador dado de baja. Contactá a administración.');
  return {
    ...data,
    organization_id: data.organization_id ?? (data.sucursales as any)?.organization_id ?? null,
  };
}

async function guardarChallenge(args: {
  empleadoId: string;
  purpose: ChallengePurpose;
  challenge: string;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const challengeId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MINUTES * 30_000).toISOString();

  await supabase.from('webauthn_challenges').delete().lt('expires_at', now.toISOString());

  const { error } = await supabase.from('webauthn_challenges').insert({
    id: challengeId,
    employee_id: args.empleadoId,
    purpose: args.purpose,
    challenge: args.challenge,
    expires_at: expiresAt,
  });

  if (error) throw new Error('No se pudo iniciar la validación biométrica.');
  return challengeId;
}

async function consumirChallenge(
  challengeId: string,
  empleadoId: string,
  purpose: ChallengePurpose,
): Promise<{ challenge: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(String(challengeId ?? ''))) {
    throw new Error('La sesión biométrica expiró.');
  }

  const supabase = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('webauthn_challenges')
    .update({ consumed_at: now })
    .eq('id', challengeId)
    .eq('employee_id', empleadoId)
    .eq('purpose', purpose)
    .is('consumed_at', null)
    .gt('expires_at', now)
    .select('challenge')
    .maybeSingle();

  if (error || !data) throw new Error('El desafío expiró. Volvé a escanear el QR.');
  return data;
}

export async function obtenerSugerenciaTurno(empleadoId: string): Promise<{
  sugerencia: 'entrada' | 'salida';
  ultimaMarca: { tipo: string; hora: string; sucursal: string } | null;
}> {
  try {
    const supabase = getSupabaseAdmin();
    const inicioDiaIso = getInicioDiaArgentinaISO();

    const { data: ultimo } = await supabase
      .from('fichajes')
      .select('tipo, hora_registro, sucursales(nombre)')
      .eq('empleado_id', empleadoId)
      .gte('hora_registro', inicioDiaIso)
      .order('hora_registro', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ultimo) {
      return { sugerencia: 'entrada', ultimaMarca: null };
    }

    const esEntrada = String(ultimo.tipo).toLowerCase() === 'entrada';
    return {
      sugerencia: esEntrada ? 'salida' : 'entrada',
      ultimaMarca: {
        tipo: esEntrada ? 'Entrada' : 'Salida',
        hora: new Date(ultimo.hora_registro).toLocaleTimeString('es-AR', {
          timeZone: TZ_ARGENTINA,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
        sucursal: (ultimo.sucursales as any)?.nombre || 'Sede',
      },
    };
  } catch {
    return { sugerencia: 'entrada', ultimaMarca: null };
  }
}

export async function iniciarAltaEmpleado(nombre: string, email: string, branchCode: string) {
  try {
    const normalizedName = normalizeName(nombre);
    const normalizedEmail = normalizeEmail(email);
    const code = normalizeBranchCode(branchCode);
    const codeHash = await sha256Hex(code);
    const supabase = getSupabaseAdmin();

    const { data: codigoRow } = await supabase
      .from('codigos_alta_sucursal')
      .select('sucursal_id, organization_id, sucursales(organization_id)')
      .eq('codigo_hash', codeHash)
      .eq('activo', true)
      .maybeSingle();

    const orgIdCodigo =
      codigoRow?.organization_id ??
      (codigoRow?.sucursales as { organization_id?: string } | null)?.organization_id ??
      null;

    if (orgIdCodigo) {
      const { data: org } = await supabase
        .from('organizaciones')
        .select('license_status, max_empleados')
        .eq('id', orgIdCodigo)
        .maybeSingle();

      if (org?.license_status === 'suspended') {
        throw new Error('La licencia de esta organización está suspendida.');
      }

      if (org?.max_empleados) {
        const { data: existente } = await supabase
          .from('empleados')
          .select('id, is_active')
          .eq('email', normalizedEmail)
          .eq('organization_id', orgIdCodigo)
          .maybeSingle();

        if (!existente) {
          const { count: activosCount } = await supabase
            .from('empleados')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', orgIdCodigo)
            .eq('is_active', true);

          if ((activosCount ?? 0) >= org.max_empleados) {
            throw new Error(
              `La empresa alcanzó el tope de ${org.max_empleados} colaboradores activos de su plan.`
            );
          }
        }
      }
    }

    const { data, error } = await supabase.rpc('registrar_empleado_con_codigo_sucursal', {
      p_nombre: normalizedName,
      p_email: normalizedEmail,
      p_codigo_hash: codeHash,
    });

    if (error) {
      const msg = String(error.message ?? '');
      if (msg.includes('CODIGO_SUCURSAL_INVALIDO')) throw new Error('Código de sucursal incorrecto, vencido o revocado.');
      if (msg.includes('CODIGO_SUCURSAL_SIN_CUPOS')) throw new Error('El código alcanzó el máximo de altas permitido.');
      if (msg.includes('EMAIL_OTRA_SUCURSAL')) throw new Error('Este correo ya está registrado en otra sucursal.');
      if (msg.includes('EMAIL_DUPLICADO')) throw new Error('Correo duplicado. Contactá a administración.');
      if (msg.includes('CUPO_EMPLEADOS_EXCEDIDO')) throw new Error('Se alcanzó el cupo máximo de colaboradores activos del plan.');
      throw new Error('No se pudo completar el alta.');
    }

    const empleado = Array.isArray(data) ? data[0] : data;
    if (!empleado?.id || !empleado?.nombre) throw new Error('Error al crear el registro.');

    if (orgIdCodigo && !empleado.organization_id) {
      await supabase
        .from('empleados')
        .update({ organization_id: orgIdCodigo, is_active: true })
        .eq('id', empleado.id);
    }

    const { data: existingCredentials } = await supabase
      .from('credenciales_biometricas')
      .select('credential_id')
      .eq('empleado_id', empleado.id);

    if (existingCredentials && existingCredentials.length > 0) {
      throw new Error('Este usuario ya tiene un celular vinculado. Si cambiaste de teléfono, pedí resetearlo en Administración.');
    }

    const { rpID } = getWebAuthnConfig();
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID,
      userID: new Uint8Array(Buffer.from(empleado.id, 'utf8')),
      userName: normalizedEmail,
      userDisplayName: empleado.nombre || normalizedEmail,
      attestationType: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'discouraged',
        userVerification: 'required',
      },
    });

    const challengeId = await guardarChallenge({
      empleadoId: empleado.id,
      purpose: 'registration',
      challenge: options.challenge,
    });

    return { options, challengeId, empleadoNombre: empleado.nombre };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo iniciar el alta del colaborador.'));
  }
}

export async function verificarRegistro(
  email: string,
  response: unknown,
  challengeId: string,
) {
  try {
    const empleado = await getEmpleadoByEmail(email);
    await verificarLicenciaParaFichaje(empleado.organization_id);

    const pending = await consumirChallenge(challengeId, empleado.id, 'registration');
    const { rpID, origin } = getWebAuthnConfig();

    const verification = await verifyRegistrationResponse({
      response: response as Parameters<typeof verifyRegistrationResponse>[0]['response'],
      expectedChallenge: pending.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return { success: false as const, error: 'El sensor biométrico no pudo verificarse.' };
    }

    const { credential } = verification.registrationInfo;
    const supabase = getSupabaseAdmin();
    const { error: insertError } = await supabase.from('credenciales_biometricas').insert({
      empleado_id: empleado.id,
      organization_id: empleado.organization_id ?? null,
      credential_id: credential.id,
      public_key: JSON.stringify(Array.from(credential.publicKey)),
      counter: credential.counter,
      created_at: new Date().toISOString(),
    });

    if (insertError) return { success: false as const, error: 'No se pudo guardar la credencial biométrica.' };

    return {
      success: true as const,
      perfil: {
        empleadoId: empleado.id,
        nombre: empleado.nombre,
        email: empleado.email,
        sucursal: (empleado.sucursales as any)?.nombre || 'Sede asignada',
      },
    };
  } catch (error) {
    return { success: false as const, error: normalizarErrorEs(error, 'Error en registro biométrico.') };
  }
}

export async function iniciarFichajeConQR(empleadoId: string, qrRaw: string) {
  try {
    const raw = String(qrRaw ?? '').trim();
    if (!raw) throw new Error('Código QR vacío o ilegible.');

    let extractedToken = raw;
    try {
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const url = new URL(raw);
        extractedToken = url.searchParams.get('qr') || raw;
      }
    } catch {
      // mantener token original
    }

    if (!/^[a-f0-9]{48}$/i.test(extractedToken)) {
      throw new Error('Código QR inválido. Escaneá el código dinámico en la pantalla de la sucursal.');
    }

    const empleado = await getEmpleadoById(empleadoId);
    await verificarLicenciaParaFichaje(empleado.organization_id);

    const supabase = getSupabaseAdmin();

    const { data: credentials, error: credError } = await supabase
      .from('credenciales_biometricas')
      .select('credential_id')
      .eq('empleado_id', empleado.id);

    if (credError || !credentials || credentials.length === 0) {
      throw new Error('Tu dispositivo ya no está vinculado. Realizá el alta nuevamente.');
    }

    const nowIso = new Date().toISOString();
    const tokenNormalizado = extractedToken.toLowerCase();
    const { data: qrValido, error: qrError } = await supabase
      .from('qr_tokens_dinamicos')
      .select('id, sucursal_id, organization_id, sucursales(id, nombre, organization_id)')
      .eq('token', tokenNormalizado)
      .is('consumed_at', null)
      .gt('expires_at', nowIso)
      .maybeSingle();

    if (qrError || !qrValido) {
      throw new Error('Código QR vencido o ya utilizado. Escaneá el nuevo código en pantalla.');
    }

    const sucursalObj = qrValido.sucursales as any;
    const qrOrgId = qrValido.organization_id ?? sucursalObj?.organization_id ?? null;

    await verificarLicenciaParaFichaje(qrOrgId);

    // Validación multi-empresa estricta (falla cerrado si falta alguno o no coinciden)
    validarMismaOrganizacion(
      empleado.organization_id,
      qrOrgId,
      'Acceso denegado: este código QR pertenece a otra organización.'
    );

    const sucursalId = qrValido.sucursal_id;
    const sucursalNombre = sucursalObj?.nombre || 'Sucursal';

    const { rpID } = getWebAuthnConfig();
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
      allowCredentials: credentials.map((c) => ({ id: c.credential_id })),
    });

    const challengeId = await guardarChallenge({
      empleadoId: empleado.id,
      purpose: 'authentication',
      challenge: options.challenge,
    });

    return {
      options,
      challengeId,
      sucursalId,
      sucursalNombre,
      empleadoNombre: empleado.nombre,
      qrToken: tokenNormalizado,
    };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo iniciar el fichaje con QR.'));
  }
}

export async function confirmarFichajeConQR(
  empleadoId: string,
  sucursalId: number,
  response: unknown,
  challengeId: string,
  tipoFichaje: 'entrada' | 'salida',
  qrToken?: string,
): Promise<ActionResult> {
  try {
    const empleado = await getEmpleadoById(empleadoId);
    await verificarLicenciaParaFichaje(empleado.organization_id);

    const responseId = (response as { id?: unknown } | null)?.id;
    if (typeof responseId !== 'string' || !responseId) {
      throw new Error('Identificador biométrico inválido.');
    }

    const supabase = getSupabaseAdmin();
    const { data: credentialRow } = await supabase
      .from('credenciales_biometricas')
      .select('credential_id, public_key, counter')
      .eq('credential_id', responseId)
      .eq('empleado_id', empleado.id)
      .maybeSingle();

    if (!credentialRow) throw new Error('La huella no coincide con el titular de este dispositivo.');

    const pending = await consumirChallenge(challengeId, empleado.id, 'authentication');
    const { rpID, origin } = getWebAuthnConfig();
    const publicKeyBytes: number[] = JSON.parse(credentialRow.public_key);

    const verification = await verifyAuthenticationResponse({
      response: response as Parameters<typeof verifyAuthenticationResponse>[0]['response'],
      expectedChallenge: pending.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: credentialRow.credential_id,
        publicKey: new Uint8Array(publicKeyBytes),
        counter: Number(credentialRow.counter ?? 0),
      },
    });

    if (!verification.verified) return { success: false, error: 'Verificación biométrica rechazada.' };

    await supabase
      .from('credenciales_biometricas')
      .update({ counter: verification.authenticationInfo.newCounter })
      .eq('credential_id', credentialRow.credential_id)
      .eq('empleado_id', empleado.id);

    const { data: suc } = await supabase
      .from('sucursales')
      .select('nombre, organization_id')
      .eq('id', sucursalId)
      .maybeSingle();

    await verificarLicenciaParaFichaje(suc?.organization_id);

    // Validación multi-empresa estricta (falla cerrado si falta alguno o no coinciden)
    try {
      validarMismaOrganizacion(
        empleado.organization_id,
        suc?.organization_id,
        'Acceso denegado: la sucursal no pertenece a tu organización.'
      );
    } catch (e: any) {
      return { success: false, error: e.message };
    }

    if (tipoFichaje !== 'entrada' && tipoFichaje !== 'salida') {
      return { success: false, error: 'Tipo de marcación inválido.' };
    }
    const tipoFinal = tipoFichaje;
    const now = new Date();

    const { data: ultimaMarcaReciente } = await supabase
      .from('fichajes')
      .select('tipo, hora_registro')
      .eq('empleado_id', empleado.id)
      .order('hora_registro', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (ultimaMarcaReciente) {
      const diffMs = now.getTime() - new Date(ultimaMarcaReciente.hora_registro).getTime();

      if (diffMs < 15_000) {
        const faltan = Math.max(1, Math.ceil((15_000 - diffMs) / 1000));
        return {
          success: false,
          error: `Marcación demasiado rápida. Esperá ${faltan} s antes de volver a fichar.`,
        };
      }

      if (String(ultimaMarcaReciente.tipo).toLowerCase() === tipoFinal && diffMs < 60_000) {
        const segundosFaltantes = Math.max(1, Math.ceil((60_000 - diffMs) / 1000));
        return {
          success: false,
          error: `Repetiste la marca de ${tipoFinal.toUpperCase()}. Debe pasar al menos 60 segundos entre marcas iguales (esperá ${segundosFaltantes} s).`,
        };
      }
    }

    if (qrToken && /^[a-f0-9]{48}$/i.test(qrToken)) {
      const { data: qrConsumido } = await supabase
        .from('qr_tokens_dinamicos')
        .update({
          consumed_at: now.toISOString(),
          consumed_by: empleado.id,
        })
        .eq('token', qrToken.toLowerCase())
        .is('consumed_at', null)
        .gt('expires_at', now.toISOString())
        .select('id')
        .maybeSingle();

      if (!qrConsumido) {
        return {
          success: false,
          error: 'El código QR venció o ya fue usado mientras confirmabas tu huella. Escaneá uno nuevo.',
        };
      }
    }

    const { error: fichajeError } = await supabase.from('fichajes').insert({
      empleado_id: empleado.id,
      sucursal_id: sucursalId,
      organization_id: empleado.organization_id,
      tipo: tipoFinal,
      hora_registro: now.toISOString(),
    });

    if (fichajeError) throw new Error('Error guardando la marca en base de datos.');

    return {
      success: true,
      tipo: tipoFinal,
      sucursal: suc?.nombre || 'Sede registrada',
      sucursalId,
      horaIso: now.toISOString(),
      hora: now.toLocaleTimeString('es-AR', {
        timeZone: TZ_ARGENTINA,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    };
  } catch (error) {
    return { success: false, error: normalizarErrorEs(error, 'No se pudo registrar la asistencia.') };
  }
}

export async function iniciarRecuperacionSesionColaborador(email: string) {
  try {
    const empleado = await getEmpleadoByEmail(email);
    await verificarLicenciaParaFichaje(empleado.organization_id);

    const supabase = getSupabaseAdmin();

    const { data: credentials, error } = await supabase
      .from('credenciales_biometricas')
      .select('credential_id')
      .eq('empleado_id', empleado.id);

    if (error || !credentials || credentials.length === 0) {
      throw new Error('Este colaborador aún no vinculó un dispositivo. Realizá el alta única con código de sucursal.');
    }

    const { rpID } = getWebAuthnConfig();
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
      allowCredentials: credentials.map((c) => ({ id: c.credential_id })),
    });

    const challengeId = await guardarChallenge({
      empleadoId: empleado.id,
      purpose: 'authentication',
      challenge: options.challenge,
    });

    return {
      options,
      challengeId,
      empleadoId: empleado.id,
    };
  } catch (error) {
    throw new Error(normalizarErrorEs(error, 'No se pudo iniciar la recuperación de sesión.'));
  }
}

export async function verificarRecuperacionSesionColaborador(
  empleadoId: string,
  response: unknown,
  challengeId: string,
) {
  try {
    const empleado = await getEmpleadoById(empleadoId);
    await verificarLicenciaParaFichaje(empleado.organization_id);

    const responseId = (response as { id?: unknown } | null)?.id;
    if (typeof responseId !== 'string' || !responseId) {
      throw new Error('Identificador biométrico inválido.');
    }

    const supabase = getSupabaseAdmin();
    const { data: credentialRow } = await supabase
      .from('credenciales_biometricas')
      .select('credential_id, public_key, counter')
      .eq('credential_id', responseId)
      .eq('empleado_id', empleado.id)
      .maybeSingle();

    if (!credentialRow) {
      throw new Error('La huella o clave del dispositivo no corresponde a este colaborador.');
    }

    const pending = await consumirChallenge(challengeId, empleado.id, 'authentication');
    const { rpID, origin } = getWebAuthnConfig();
    const publicKeyBytes: number[] = JSON.parse(credentialRow.public_key);

    const verification = await verifyAuthenticationResponse({
      response: response as Parameters<typeof verifyAuthenticationResponse>[0]['response'],
      expectedChallenge: pending.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: credentialRow.credential_id,
        publicKey: new Uint8Array(publicKeyBytes),
        counter: Number(credentialRow.counter ?? 0),
      },
    });

    if (!verification.verified) {
      return { success: false as const, error: 'Verificación biométrica rechazada.' };
    }

    await supabase
      .from('credenciales_biometricas')
      .update({ counter: verification.authenticationInfo.newCounter })
      .eq('credential_id', credentialRow.credential_id)
      .eq('empleado_id', empleado.id);

    return {
      success: true as const,
      perfil: {
        empleadoId: empleado.id,
        nombre: empleado.nombre,
        email: empleado.email,
        sucursal: (empleado.sucursales as any)?.nombre || 'Sede asignada',
      },
    };
  } catch (error) {
    return {
      success: false as const,
      error: normalizarErrorEs(error, 'No se pudo iniciar sesión en este dispositivo.'),
    };
  }
}

export async function sincronizarMarcaOfflineQR(payload: {
  empleadoId: string;
  qrRaw: string;
  tipoFichaje: 'entrada' | 'salida';
  horaCapturadaIso: string;
}): Promise<{ success: boolean; mensaje: string }> {
  try {
    const raw = String(payload.qrRaw ?? '').trim();
    let extractedToken = raw;
    try {
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const url = new URL(raw);
        extractedToken = url.searchParams.get('qr') || raw;
      }
    } catch {
      // mantener raw
    }

    if (!/^[a-f0-9]{48}$/i.test(extractedToken)) {
      return { success: false, mensaje: 'QR offline con formato inválido.' };
    }

    const empleado = await getEmpleadoById(payload.empleadoId);
    await verificarLicenciaParaFichaje(empleado.organization_id);

    const supabase = getSupabaseAdmin();

    const { data: credentials } = await supabase
      .from('credenciales_biometricas')
      .select('credential_id')
      .eq('empleado_id', empleado.id);

    if (!credentials || credentials.length === 0) {
      return { success: false, mensaje: 'Dispositivo sin credencial biométrica válida.' };
    }

    const nowIso = new Date().toISOString();
    const tokenNorm = extractedToken.toLowerCase();

    const { data: qrRow } = await supabase
      .from('qr_tokens_dinamicos')
      .select('id, sucursal_id, organization_id, consumed_at, consumed_by, sucursales(nombre, organization_id)')
      .eq('token', tokenNorm)
      .maybeSingle();

    if (!qrRow) {
      return { success: false, mensaje: 'El código QR escaneado sin conexión no pertenece a ninguna terminal válida.' };
    }

    const qrOrgId = qrRow.organization_id ?? (qrRow.sucursales as any)?.organization_id ?? null;
    await verificarLicenciaParaFichaje(qrOrgId);

    // Validación multi-empresa estricta (falla cerrado si falta alguno o no coinciden)
    try {
      validarMismaOrganizacion(
        empleado.organization_id,
        qrOrgId,
        'Acceso denegado: el código QR escaneado pertenece a otra organización.'
      );
    } catch (e: any) {
      return { success: false, mensaje: e.message };
    }

    if (qrRow.consumed_at && qrRow.consumed_by !== empleado.id) {
      return { success: false, mensaje: 'Ese código QR ya fue utilizado por otro colaborador.' };
    }

    if (!qrRow.consumed_at) {
      await supabase
        .from('qr_tokens_dinamicos')
        .update({ consumed_at: nowIso, consumed_by: empleado.id })
        .eq('id', qrRow.id)
        .is('consumed_at', null);
    }

    const sucursalId = qrRow.sucursal_id ?? empleado.sucursal_id;
    const sucursalNombre = (qrRow.sucursales as any)?.nombre || (empleado.sucursales as any)?.nombre || 'Sucursal';

    if (!sucursalId) {
      return { success: false, mensaje: 'No se pudo determinar la sucursal del fichaje offline.' };
    }

    const fechaMarca = payload.horaCapturadaIso && !Number.isNaN(Date.parse(payload.horaCapturadaIso))
      ? new Date(payload.horaCapturadaIso)
      : new Date();

    const { error: insertErr } = await supabase.from('fichajes').insert({
      empleado_id: empleado.id,
      sucursal_id: sucursalId,
      organization_id: empleado.organization_id,
      tipo: payload.tipoFichaje === 'salida' ? 'salida' : 'entrada',
      hora_registro: fechaMarca.toISOString(),
    });

    if (insertErr) {
      return { success: false, mensaje: normalizarErrorEs(insertErr.message, 'Error al volcar marca offline.') };
    }

    const horaAr = fechaMarca.toLocaleTimeString('es-AR', {
      timeZone: TZ_ARGENTINA,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    return {
      success: true,
      mensaje: `Sincronizada ${payload.tipoFichaje} (${horaAr} hs · ${sucursalNombre})`,
    };
  } catch (err) {
    return {
      success: false,
      mensaje: normalizarErrorEs(err, 'Error sincronizando marca offline.'),
    };
  }
}

export interface MovimientoColaboradorLectura {
  id: string;
  tipo: 'entrada' | 'salida';
  sucursal: string;
  fechaHoraTexto: string;
}

export async function obtenerUltimosMovimientosColaborador(
  empleadoId: string,
  limite = 5
): Promise<MovimientoColaboradorLectura[]> {
  try {
    const cleanId = String(empleadoId ?? '').trim();
    if (!cleanId) return [];

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('fichajes')
      .select('id, tipo, hora_registro, sucursales(nombre)')
      .eq('empleado_id', cleanId)
      .order('hora_registro', { ascending: false })
      .limit(Math.max(1, Math.min(20, Number(limite) || 5)));

    if (error || !data) return [];

    return data.map((row: any) => {
      const esEntrada = String(row.tipo).toLowerCase() === 'entrada';
      const dt = new Date(row.hora_registro);
      const fechaHoraTexto = dt.toLocaleString('es-AR', {
        timeZone: TZ_ARGENTINA,
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      return {
        id: String(row.id),
        tipo: esEntrada ? 'entrada' : 'salida',
        sucursal: (row.sucursales as any)?.nombre || 'Sede asignada',
        fechaHoraTexto: `${fechaHoraTexto} hs`,
      };
    });
  } catch {
    return [];
  }
}
