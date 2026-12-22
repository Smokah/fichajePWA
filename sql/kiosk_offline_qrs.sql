-- Tabla para revisar QR offline emitidos desde el panel y ordenar su eliminación del kiosco
create table if not exists public.kiosk_offline_qrs (
  id uuid primary key default gen_random_uuid(),
  kiosk_key text not null,
  sucursal_id integer null,
  qr_token text not null,
  emitido_at timestamptz not null default now(),
  revisado boolean not null default false,
  revisado_at timestamptz null,
  revisado_por text null,
  eliminado_en_kiosco boolean not null default false,
  unique (kiosk_key, qr_token)
);

create index if not exists idx_kiosk_offline_qrs_kiosk
  on public.kiosk_offline_qrs (kiosk_key, eliminado_en_kiosco);
