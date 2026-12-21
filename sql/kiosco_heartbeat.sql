-- Tabla para monitoreo en vivo / offline / energía de tótems de Kiosco
create table if not exists public.kiosk_heartbeats (
  kiosk_key text primary key,
  sucursal_id bigint,
  organization_id uuid,
  sucursal_nombre text,
  empresa_nombre text,
  is_online boolean not null default true,
  power_source text not null default 'unknown', -- 'ac' | 'battery' | 'unknown'
  on_battery boolean not null default false,
  clock_source text,
  pending_offline_qrs integer not null default 0,
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_kiosk_heartbeats_org on public.kiosk_heartbeats(organization_id);
create index if not exists idx_kiosk_heartbeats_last_seen on public.kiosk_heartbeats(last_seen_at desc);
