"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { PantallaQrKiosco } from "@/components/kiosco/PantallaQrKiosco";
import { useErroresGlobales } from "@/hooks/useErroresGlobales";
import { useHeartbeatKiosco } from "@/hooks/useHeartbeatKiosco";
import {
  guardarPoolOffline,
  leerPoolOffline,
  tomarQrVigente,
  type QrOfflineItem,
} from "@/lib/kiosco/poolOffline";
import { normalizarErrorApp } from "@/lib/errores";
import { obtenerIdentidadKioscoPorClave } from "../actions/kiosco-brand";
import { registrarHeartbeatKiosco } from "../actions/kiosk-heartbeat-telemetry";

const ROTACION_SEGUNDOS = 30;
const STORAGE_KIOSK_KEY = "totesh_kiosk_key_v1";

function extraerTokenQr(data: Record<string, unknown> | null): string {
  if (!data) return "";
  const candidatos = [
    data.token,
    data.qr_token,
    data.qr_id,
    data.qrId,
    data.code,
  ];
  for (const c of candidatos) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return "";
}

export default function KioscoPage() {
  const [kioskKey, setKioskKey] = useState("");
  const [inputKey, setInputKey] = useState("");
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

  const generandoRef = useRef(false);
  const sucursalRef = useRef(sucursalNombre);
  sucursalRef.current = sucursalNombre;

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

  const renderizarQr = useCallback(async (token: string, esOffline: boolean, sucursalLabel?: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const payload = `${origin}/?qr=${encodeURIComponent(token)}`;
    const url = await QRCode.toDataURL(payload, {
      width: 380,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    });
    if (sucursalLabel) setSucursalNombre(sucursalLabel);
    setQrId(token);
    setQrDataUrl(url);
    setQrEsOffline(esOffline);
    setSegundosRestantes(ROTACION_SEGUNDOS);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const keyParam = (params.get("key") || params.get("kiosk") || "").trim();
    const keyGuardada = (window.localStorage.getItem(STORAGE_KIOSK_KEY) || "").trim();
    const key = keyParam || keyGuardada;
    if (keyParam) {
      window.localStorage.setItem(STORAGE_KIOSK_KEY, keyParam);
    }
    setKioskKey(key);
    setInputKey(key);
    if (!key) return;

    obtenerIdentidadKioscoPorClave(key)
      .then((id) => {
        if (!id) return;
        setNombreEmpresa(id.branding?.nombre_fantasia || id.empresa_nombre || "Tote's · totesh.com");
        if (id.sucursal_nombre) setSucursalNombre(id.sucursal_nombre);
        if (id.branding?.color_primario) setColorPrimario(id.branding.color_primario);

        const record = id as unknown as Record<string, unknown>;
        const tokenInicial = extraerTokenQr(record);
        if (tokenInicial) {
          const item: QrOfflineItem = {
            token: tokenInicial,
            sucursal_nombre: id.sucursal_nombre || sucursalRef.current,
            expira_en: Date.now() + 10 * 60_000,
          };
          const poolActual = leerPoolOffline(key).filter((x) => x.token !== tokenInicial);
          guardarPoolOffline(key, [item, ...poolActual].slice(0, 15));
          renderizarQr(tokenInicial, false, id.sucursal_nombre).catch(() => {});
        }
      })
      .catch(() => {
        // mantener identidad por defecto en contingencia
      });
  }, [renderizarQr]);

  const rotarQr = useCallback(async () => {
    if (!kioskKey || generandoRef.current) return;
    generandoRef.current = true;
    setGenerando(true);
    try {
      setError("");
      const online = typeof navigator === "undefined" ? true : navigator.onLine;

      if (online) {
        const res = await fetch(`/api/qr/rotar?key=${encodeURIComponent(kioskKey)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = (await res.json()) as Record<string, unknown>;
        const token = extraerTokenQr(data);
        if (!token) throw new Error("QR_VACIO");

        const expiraEn =
          typeof data.expira_en === "number"
            ? data.expira_en
            : Date.now() + 5 * 60_000;
        const item: QrOfflineItem = {
          token,
          sucursal_nombre:
            typeof data.sucursal_nombre === "string" ? data.sucursal_nombre : sucursalRef.current,
          expira_en: expiraEn,
        };
        const poolActual = leerPoolOffline(kioskKey).filter((x) => x.token !== token);
        guardarPoolOffline(kioskKey, [item, ...poolActual].slice(0, 15));

        await renderizarQr(token, false, item.sucursal_nombre);
        setRedOnline(true);
      } else {
        const elegido = tomarQrVigente(kioskKey);
        if (!elegido) throw new Error("SIN_POOL_OFFLINE");
        await renderizarQr(elegido.token, true, elegido.sucursal_nombre || sucursalRef.current);
        setRedOnline(false);
      }
    } catch (err) {
      // Contingencia: si el endpoint falló pero hay QR vigente en pool o previo, no dejar el tótem vacío
      const respaldo = tomarQrVigente(kioskKey);
      if (respaldo) {
        await renderizarQr(respaldo.token, true, respaldo.sucursal_nombre || sucursalRef.current).catch(
          () => {}
        );
        setRedOnline(false);
      } else {
        const info = normalizarErrorApp(err, "kiosco_totem");
        setError(`${info.titulo}: ${info.mensaje}`);
      }
    } finally {
      generandoRef.current = false;
      setGenerando(false);
    }
  }, [kioskKey, renderizarQr]);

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
      } as never);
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
    let cancelado = false;
    let restante = ROTACION_SEGUNDOS;
    setSegundosRestantes(restante);

    rotarQr();

    const intervalo = setInterval(() => {
      if (cancelado) return;
      restante -= 1;
      if (restante <= 0) {
        restante = ROTACION_SEGUNDOS;
        setSegundosRestantes(restante);
        rotarQr();
      } else {
        setSegundosRestantes(restante);
      }
    }, 1000);

    return () => {
      cancelado = true;
      clearInterval(intervalo);
    };
  }, [kioskKey, rotarQr]);

  const guardarClaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    const limpia = inputKey.trim();
    if (!limpia) return;
    window.localStorage.setItem(STORAGE_KIOSK_KEY, limpia);
    const url = new URL(window.location.href);
    url.searchParams.set("key", limpia);
    window.history.replaceState({}, "", url.toString());
    setError("");
    setKioskKey(limpia);
  };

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

      {!kioskKey ? (
        <form
          onSubmit={guardarClaveManual}
          className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-teal-700">Configuración de Tótem</p>
            <h1 className="text-lg font-bold text-slate-900">Vincular clave de kiosco</h1>
            <p className="mt-1 text-xs text-slate-500">
              Ingresá la <code className="font-mono">kiosk_key</code> de la sucursal para iniciar la rotación QR.
            </p>
          </div>
          <input
            type="text"
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            placeholder="Ej: kiosk_sucursal_centro"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600"
          />
          <button
            type="submit"
            style={{ backgroundColor: colorPrimario }}
            className="w-full rounded-2xl py-3 text-sm font-bold text-white shadow-sm hover:opacity-95"
          >
            Activar QR Dinámico
          </button>
        </form>
      ) : (
        <div className="flex w-full max-w-md flex-col items-center gap-3">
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
          <button
            type="button"
            onClick={() => rotarQr()}
            disabled={generando}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {generando ? "Rotando QR..." : "Forzar rotación ahora"}
          </button>
        </div>
      )}

      <footer className="text-[11px] text-slate-400">
        Tote&apos;s · totesh.com · Tótem QR Dinámico (30s)
      </footer>
    </main>
  );
}
