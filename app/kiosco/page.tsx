"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { PantallaQrKiosco } from "@/components/kiosco/PantallaQrKiosco";
import { useErroresGlobales } from "@/hooks/useErroresGlobales";
import { useHeartbeatKiosco } from "@/hooks/useHeartbeatKiosco";
import { leerPoolOffline, tomarQrVigente } from "@/lib/kiosco/poolOffline";
import { normalizarErrorApp } from "@/lib/errores";
import { obtenerIdentidadKioscoPorClave } from "../actions/kiosco-brand";
import { registrarHeartbeatKiosco } from "../actions/kiosk-heartbeat-telemetry";

const ROTACION_SEGUNDOS = 30;

export default function KioscoPage() {
  const [kioskKey, setKioskKey] = useState("");
  const [nombreEmpresa, setNombreEmpresa] = useState("Tote's · totesh.com");
  const [sucursalNombre, setSucursalNombre] = useState("Sucursal");
  const [colorPrimario, setColorPrimario] = useState("#0f766e");
  const [qrId, setQrId] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrEsOffline, setQrEsOffline] = useState(false);
  const [segundosRestantes, setSegundosRestantes] = useState(ROTACION_SEGUNDOS);
  const [redOnline, setRedOnline] = useState(true);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState("");

  const instanceId = useMemo(() => {
    if (typeof window === "undefined") return "ssr";
    const clave = "totesh_kiosk_instance_id";
    const prev = window.sessionStorage.getItem(clave);
    if (prev) return prev;
    const nuevo = `inst_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(clave, nuevo);
    return nuevo;
  }, []);

  useErroresGlobales("kiosco", setError);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const key = (params.get("key") || params.get("kiosk") || "").trim();
    setKioskKey(key);
    if (!key) return;
    obtenerIdentidadKioscoPorClave(key)
      .then((id) => {
        if (!id) return;
        setNombreEmpresa(id.branding?.nombre_fantasia || id.empresa_nombre || "Tote's · totesh.com");
        setSucursalNombre(id.sucursal_nombre || "Sucursal");
        if (id.branding?.color_primario) setColorPrimario(id.branding.color_primario);
      })
      .catch(() => {
        // mantener identidad por defecto en contingencia
      });
  }, []);

  const rotarQr = useCallback(async () => {
    if (!kioskKey || generando) return;
    setGenerando(true);
    try {
      setError("");
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const online = typeof navigator === "undefined" ? true : navigator.onLine;

      if (online) {
        const res = await fetch(`/api/qr/rotar?key=${encodeURIComponent(kioskKey)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = await res.json();
        const token = String(data?.token || data?.qr_id || "");
        if (!token) throw new Error("QR_VACIO");
        const url = await QRCode.toDataURL(`${origin}/?qr=${encodeURIComponent(token)}`, {
          width: 380,
          margin: 2,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        setQrId(token);
        setQrDataUrl(url);
        setQrEsOffline(false);
        setRedOnline(true);
      } else {
        const elegido = tomarQrVigente(kioskKey);
        if (!elegido) throw new Error("SIN_POOL_OFFLINE");
        const url = await QRCode.toDataURL(`${origin}/?qr=${encodeURIComponent(elegido.token)}`, {
          width: 380,
          margin: 2,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        setSucursalNombre(elegido.sucursal_nombre || sucursalNombre);
        setQrId(elegido.token);
        setQrDataUrl(url);
        setQrEsOffline(true);
        setRedOnline(false);
      }
      setSegundosRestantes(ROTACION_SEGUNDOS);
    } catch (err) {
      const info = normalizarErrorApp(err, "kiosco_totem");
      setError(`${info.titulo}: ${info.mensaje}`);
    } finally {
      setGenerando(false);
    }
  }, [kioskKey, generando, sucursalNombre]);

  const enviarHeartbeat = useCallback(
    async (payload: {
      kioskKey: string;
      instanceId: string;
      qrToken: string;
      esOffline: boolean;
      pendientesOffline: number;
    }) => {
      await registrarHeartbeatKiosco({
        kiosk_key: payload.kioskKey,
        instance_id: payload.instanceId,
        qr_token: payload.qrToken,
        is_offline_qr: payload.esOffline,
        pending_offline_qrs: payload.pendientesOffline,
      } as any);
    },
    []
  );

  const pendientesOffline = kioskKey ? leerPoolOffline(kioskKey).length : 0;

  useHeartbeatKiosco({
    kioskKey,
    instanceId,
    qrId,
    qrEsOffline,
    pendientesOffline,
    enviarHeartbeat,
    onEstadoRed: setRedOnline,
  });

  useEffect(() => {
    if (!kioskKey) return;
    rotarQr();
    const intervalo = setInterval(() => {
      setSegundosRestantes((prev) => {
        if (prev <= 1) {
          rotarQr();
          return ROTACION_SEGUNDOS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(intervalo);
  }, [kioskKey, rotarQr]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-slate-50 px-4 py-6">
      <header className="flex w-full max-w-md items-center justify-between border-b border-slate-200 pb-3">
        <Link href="/panel" className="text-xs font-semibold text-teal-700 hover:text-teal-900">
          ← Panel
        </Link>
        <span className="font-mono text-[11px] text-slate-400">
          {kioskKey ? `Kiosco ${kioskKey.slice(0, 8)}` : "Sin clave de kiosco"}
        </span>
      </header>

      <PantallaQrKiosco
        nombreEmpresa={nombreEmpresa}
        sucursalNombre={sucursalNombre}
        qrDataUrl={qrDataUrl}
        segundosRestantes={segundosRestantes}
        qrEsOffline={qrEsOffline}
        redOnline={redOnline}
        generando={generando}
        colorPrimario={colorPrimario}
        error={error}
      />

      <footer className="text-[11px] text-slate-400">
        Tote&apos;s · totesh.com · Tótem QR Dinámico (30s)
      </footer>
    </main>
  );
}
