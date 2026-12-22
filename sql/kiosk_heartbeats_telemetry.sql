-- Ampliación de kiosk_heartbeats para telemetría de instancias, IP (LAN/Tailscale) y ubicación física
alter table public.kiosk_heartbeats
  add column if not exists instance_id text null,
  add column if not exists hostname text null,
  add column if not exists tailscale_ip text null,
  add column if not exists local_ip text null,
  add column if not exists public_ip text null,
  add column if not exists os_info text null,
  add column if not exists user_agent text null,
  add column if not exists location_label text null,
  add column if not exists active_instances_count integer not null default 1,
  add column if not exists last_seen_at timestamptz not null default now();

create index if not exists idx_kiosk_heartbeats_last_seen
  on public.kiosk_heartbeats (kiosk_key, last_seen_at desc);
