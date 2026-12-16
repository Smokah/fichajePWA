-- Migración para soporte de planes adquiridos, branding por empresa y mensajes de licencia personalizables
-- Ejecutar en el SQL Editor de Supabase

ALTER TABLE public.organizaciones
  ADD COLUMN IF NOT EXISTS plan_id text NOT NULL DEFAULT 'inicial',
  ADD COLUMN IF NOT EXISTS billing_cycle_days integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS branding jsonb NOT NULL DEFAULT '{
    "logo_url": "",
    "nombre_fantasia": "",
    "cuit": "",
    "direccion": "",
    "telefono_soporte": "",
    "email_soporte": "",
    "color_primario": "#0f172a"
  }'::jsonb,
  ADD COLUMN IF NOT EXISTS license_messages jsonb NOT NULL DEFAULT '{
    "aviso_vencimiento": "Tu licencia vence el {fecha} ({dias} día(s)). Coordiná la renovación para evitar la pausa del panel de gestión.",
    "gracia_titulo": "Panel administrativo pausado",
    "gracia_cuerpo": "Tu licencia venció el {fecha}. Mientras regularizás el pago, el acceso a informes, altas y configuración permanece bloqueado.",
    "gracia_pie": "Operación garantizada: tus colaboradores siguen pudiendo registrar sus fichajes con normalidad.",
    "suspendida_titulo": "Servicio pausado por falta de pago",
    "suspendida_cuerpo": "El acceso al panel administrativo y el registro de nuevos fichajes se encuentran suspendidos hasta regularizar el abono vigente (vencimiento: {fecha}).",
    "suspendida_pie": "Contactá a soporte comercial para rehabilitar la licencia de inmediato."
  }'::jsonb;

-- Actualizar registros existentes con valores coherentes según sus cupos actuales
UPDATE public.organizaciones
SET
  plan_id = CASE
    WHEN max_sucursales = 1 AND max_empleados = 15 THEN 'inicial'
    WHEN max_sucursales = 3 AND max_empleados = 45 THEN 'crecimiento'
    WHEN max_sucursales = 8 AND max_empleados = 120 THEN 'empresa'
    ELSE 'custom'
  END,
  billing_cycle_days = COALESCE(NULLIF(billing_cycle_days, 0), 30);
