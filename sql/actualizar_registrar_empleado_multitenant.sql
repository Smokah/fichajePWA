-- Actualización multi-tenant de la función RPC registrar_empleado_con_codigo_sucursal
-- Ejecutar en el SQL Editor de Supabase

CREATE OR REPLACE FUNCTION public.registrar_empleado_con_codigo_sucursal(
  p_nombre text,
  p_email text,
  p_codigo_hash text
)
RETURNS TABLE(id uuid, nombre text, sucursal_id integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  v_email text := lower(trim(coalesce(p_email, '')));
  v_codigo public.codigos_alta_sucursal%rowtype;
  v_empleado public.empleados%rowtype;
  v_org public.organizaciones%rowtype;
  v_org_id uuid;
  v_count integer;
  v_activos integer;
begin
  if length(v_nombre) < 2 or length(v_nombre) > 120 then
    raise exception using message = 'NOMBRE_INVALIDO';
  end if;
  if length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using message = 'EMAIL_INVALIDO';
  end if;
  if coalesce(p_codigo_hash, '') !~ '^[a-f0-9]{64}$' then
    raise exception using message = 'CODIGO_SUCURSAL_INVALIDO';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_email, 0));

  select * into v_codigo
  from public.codigos_alta_sucursal c
  where c.codigo_hash = lower(p_codigo_hash)
  for update;

  if not found or v_codigo.activo is not true or v_codigo.expires_at <= now() then
    raise exception using message = 'CODIGO_SUCURSAL_INVALIDO';
  end if;

  -- Resolver organization_id desde el código o desde la sucursal asociada
  v_org_id := v_codigo.organization_id;
  if v_org_id is null then
    select s.organization_id into v_org_id
    from public.sucursales s
    where s.id = v_codigo.sucursal_id;
  end if;

  -- Verificar estado de licencia de la organización (si está asociada)
  if v_org_id is not null then
    select * into v_org
    from public.organizaciones o
    where o.id = v_org_id
    for share;

    if found and v_org.license_status = 'suspended' then
      raise exception using message = 'LICENCIA_SUSPENDIDA';
    end if;
  end if;

  select count(*) into v_count
  from public.empleados e
  where lower(trim(e.email)) = v_email;

  if v_count > 1 then
    raise exception using message = 'EMAIL_DUPLICADO';
  elsif v_count = 1 then
    select * into v_empleado
    from public.empleados e
    where lower(trim(e.email)) = v_email
    limit 1;

    if v_empleado.sucursal_id is distinct from v_codigo.sucursal_id then
      raise exception using message = 'EMAIL_OTRA_SUCURSAL';
    end if;

    -- Si el empleado estaba dado de baja (is_active = false), validar cupo antes de reactivar
    if v_org_id is not null and v_org.id is not null and coalesce(v_empleado.is_active, true) = false then
      select count(*) into v_activos
      from public.empleados e
      where e.organization_id = v_org_id
        and coalesce(e.is_active, true) = true;

      if v_activos >= v_org.max_empleados then
        raise exception using message = 'CUPO_EMPLEADOS_EXCEDIDO';
      end if;
    end if;

    update public.empleados e
    set
      email = v_email,
      organization_id = coalesce(e.organization_id, v_org_id),
      is_active = true
    where e.id = v_empleado.id
    returning * into v_empleado;

    return query select v_empleado.id, v_empleado.nombre, v_empleado.sucursal_id;
    return;
  end if;

  if v_codigo.usos >= v_codigo.max_usos then
    raise exception using message = 'CODIGO_SUCURSAL_SIN_CUPOS';
  end if;

  -- Validar cupo de colaboradores activos del plan antes de insertar nuevo empleado
  if v_org_id is not null and v_org.id is not null then
    select count(*) into v_activos
    from public.empleados e
    where e.organization_id = v_org_id
      and coalesce(e.is_active, true) = true;

    if v_activos >= v_org.max_empleados then
      raise exception using message = 'CUPO_EMPLEADOS_EXCEDIDO';
    end if;
  end if;

  insert into public.empleados (nombre, email, sucursal_id, organization_id, is_active)
  values (v_nombre, v_email, v_codigo.sucursal_id, v_org_id, true)
  returning * into v_empleado;

  update public.codigos_alta_sucursal c
  set usos = c.usos + 1
  where c.id = v_codigo.id;

  return query select v_empleado.id, v_empleado.nombre, v_empleado.sucursal_id;
end;
$function$;
