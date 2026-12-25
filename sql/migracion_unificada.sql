-- Migración unificada TOTESH / AccesoMóvil (Multi-tenant, Telemetría y QR Offline)

-- 1) Ampliación de kiosk_heartbeats para telemetría multi-instancia y contexto de organización
alter table public.kiosk_heartbeats
  add column if not exists instance_id text not null default 'default',
  add column if not exists organization_id uuid null,
  add column if not exists sucursal_id integer null,
  add column if not exists sucursal_nombre text null,
  add column if not exists empresa_nombre text null,
  add column if not exists hostname text null,
  add column if not exists tailscale_ip text null,
  add column if not exists local_ip text null,
  add column if not exists public_ip text null,
  add column if not exists os_info text null,
  add column if not exists user_agent text null,
  add column if not exists location_label text null,
  add column if not exists active_instances_count integer not null default 1,
  add column if not exists last_seen_at timestamptz not null default now();

-- Rellenar valores nulos existentes y habilitar índice único compuesto por (kiosk_key, instance_id)
update public.kiosk_heartbeats set instance_id = 'default' where instance_id is null;
alter table public.kiosk_heartbeats alter column instance_id set not null;
alter table public.kiosk_heartbeats drop constraint if exists kiosk_heartbeats_kiosk_key_key;

create unique index if not exists idx_kiosk_heartbeats_key_instance
  on public.kiosk_heartbeats (kiosk_key, instance_id);

create index if not exists idx_kiosk_heartbeats_last_seen
  on public.kiosk_heartbeats (kiosk_key, last_seen_at desc);

-- 2) Tabla para revisar QR offline emitidos desde el panel y ordenar su eliminación del kiosco
create table if not exists public.kiosk_offline_qrs (
  id uuid primary key default gen_random_uuid(),
  kiosk_key text not null,
  organization_id uuid null,
  sucursal_id integer null,
  qr_token text not null,
  emitido_at timestamptz not null default now(),
  revisado boolean not null default false,
  revisado_at timestamptz null,
  revisado_por text null,
  eliminado_en_kiosco boolean not null default false,
  unique (kiosk_key, qr_token)
);

alter table public.kiosk_offline_qrs
  add column if not exists organization_id uuid null;

create index if not exists idx_kiosk_offline_qrs_kiosk
  on public.kiosk_offline_qrs (kiosk_key, eliminado_en_kiosco);

create index if not exists idx_kiosk_offline_qrs_org
  on public.kiosk_offline_qrs (organization_id, eliminado_en_kiosco);

-- Nota: si tu tabla organizaciones no tiene color_primario, omití el ALTER de abajo.
-- alter table public.organizaciones alter column color_primario set default '#0f766e';
