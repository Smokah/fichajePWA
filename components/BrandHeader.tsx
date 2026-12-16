"use client";

import React from "react";
import { mergeBranding, type TenantBranding } from "@/lib/tenant-config";

interface BrandHeaderProps {
  orgNombre?: string | null;
  branding?: Partial<TenantBranding> | null;
  subtitulo?: string;
  badgeText?: string;
  compact?: boolean;
}

export function BrandHeader({
  orgNombre,
  branding,
  subtitulo,
  badgeText,
  compact = false,
}: BrandHeaderProps) {
  const b = mergeBranding(branding);
  const titulo = b.nombre_fantasia || orgNombre || "AccesoMóvil";
  const iniciales = titulo
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "AM";

  return (
    <div className="flex items-center gap-3">
      {b.logo_url ? (
        <div className="flex h-10 max-w-[160px] items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-white px-2 py-1 shadow-2xs">
          <img
            src={b.logo_url}
            alt={titulo}
            className="max-h-8 w-auto object-contain"
          />
        </div>
      ) : (
        <div
          style={{ backgroundColor: b.color_primario || "#0f172a" }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold tracking-wider text-white shadow-2xs"
        >
          {iniciales}
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className={`${compact ? "text-sm" : "text-base"} font-semibold text-slate-900`}>
            {titulo}
          </h1>
          {badgeText && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700 ring-1 ring-inset ring-slate-300/60">
              {badgeText}
            </span>
          )}
        </div>
        {(subtitulo || b.cuit) && (
          <p className="text-xs text-slate-500">
            {[subtitulo, b.cuit ? `CUIT ${b.cuit}` : ""].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}
