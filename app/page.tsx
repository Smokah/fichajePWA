"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { TarjetaAccesoBiometrico } from "@/components/colaborador/TarjetaAccesoBiometrico";
import { TarjetaFichajeQr } from "@/components/colaborador/TarjetaFichajeQr";
import { useErroresGlobales } from "@/hooks/useErroresGlobales";
import { useBiometriaWebAuthn } from "@/hooks/useBiometriaWebAuthn";
import {
  deduplicarCola,
  guardarColaUniversal,
  guardarIdentidadCache,
  leerColaLegacy,
  leerColaUniversal,
  leerIdentidadCache,
  limpiarColaLegacy,
  type MarcaPendienteUniversal,
} from "@/lib/colaborador/colaOffline";
import { normalizarErrorApp } from "@/lib/errores";

interface PerfilColaborador {
  empleadoId: string;
  nombre: string;
  email: string;
  empresaNombre?: string;
  colorPrimario?: string;
}

const STORAGE_PERFIL_KEY = "totesh_colaborador_perfil_v1";

export default function ColaboradorPage() {
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [perfil, setPerfil] = useState<PerfilColaborador | null>(null);
  const [sugerenciaTipo, setSugerenciaTipo] = useState<"entrada" | "salida">("entrada");
  const [cola, setCola] = useState<MarcaPendienteUniversal[]>([]);
  const [estado, setEstado] = useState("");
  const [tipoEstado, setTipoEstado] = useState<"ok" | "err" | "info">("info");
  const [ocupado, setOcupado] = useState(false);

  const reportarError = useCallback((msg: string) => {
    setTipoEstado("err");
    setEstado(msg);
  }, []);

  useErroresGlobales("colaborador", reportarError);
  const { verificarHuella, soportaWebAuthn, validando: validandoHuella } = useBiometriaWebAuthn();
  const [modoAcceso, setModoAcceso] = useState<"huella" | "pin">("huella");

  const sincronizarCola = useCallback(async () => {
    const unificada = deduplicarCola([...leerColaUniversal(), ...leerColaLegacy()]);
    guardarColaUniversal(unificada);
    limpiarColaLegacy();
    setCola(unificada);
    if (unificada.length === 0) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setTipoEstado("info");
      setEstado("Sin conexión a internet. Reconectá el móvil para sincronizar.");
      return;
    }
    setOcupado(true);
    try {
      const res = await fetch("/api/fichajes/sincronizar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marcas: unificada }),
      });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      guardarColaUniversal([]);
      setCola([]);
      setTipoEstado("ok");
      setEstado("Marcas pendientes sincronizadas correctamente.");
    } catch (err) {
      const info = normalizarErrorApp(err, "sincronizar_offline");
      reportarError(`${info.titulo}: ${info.mensaje}`);
    } finally {
      setOcupado(false);
    }
  }, [reportarError]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_PERFIL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PerfilColaborador;
        setPerfil(parsed);
        setEmail(parsed.email || "");
      }
    } catch {
      // ignorar
    }
    const cache = leerIdentidadCache<{ nombre?: string; color_primario?: string }>();
    if (cache?.nombre || cache?.color_primario) {
      setPerfil((prev) =>
        prev
          ? {
              ...prev,
              empresaNombre: prev.empresaNombre || cache.nombre,
              colorPrimario: prev.colorPrimario || cache.color_primario,
            }
          : prev
      );
    }
    setCola(deduplicarCola([...leerColaUniversal(), ...leerColaLegacy()]));
  }, []);

  useEffect(() => {
    const onOnline = () => {
      sincronizarCola();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [sincronizarCola]);

  const completarSesion = (data: Record<string, unknown>, idTexto: string) => {
    const nuevoPerfil: PerfilColaborador = {
      empleadoId: String(data.empleadoId),
      nombre: String(data.nombre || idTexto),
      email: idTexto,
      empresaNombre: String(data.empresaNombre || "Tote's · totesh.com"),
      colorPrimario: String(data.colorPrimario || "#0f766e"),
    };
    setPerfil(nuevoPerfil);
    window.localStorage.setItem(STORAGE_PERFIL_KEY, JSON.stringify(nuevoPerfil));
    guardarIdentidadCache({
      nombre: nuevoPerfil.empresaNombre,
      color_primario: nuevoPerfil.colorPrimario,
    });
    setEstado("");
  };

  const iniciarSesionHuella = async () => {
    const idTexto = email.trim();
    if (!idTexto) {
      reportarError("Ingresá tu correo o legajo registrado.");
      return;
    }
    setOcupado(true);
    try {
      setEstado("Verificando huella del dispositivo...");
      setTipoEstado("info");
      const bio = await verificarHuella("", idTexto);
      if (!bio.ok) {
        reportarError(bio.mensaje || "No se pudo validar la huella.");
        return;
      }
      const res = await fetch("/api/colaborador/sesion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: idTexto,
          metodo: "webauthn",
          credentialId: bio.credentialId,
          assertion: bio.assertion,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.empleadoId) {
        throw new Error(data?.error || "No se pudo iniciar sesión con huella.");
      }
      completarSesion(data, idTexto);
    } catch (err) {
      const info = normalizarErrorApp(err, "login_huella");
      reportarError(`${info.titulo}: ${info.mensaje}`);
    } finally {
      setOcupado(false);
    }
  };

  const iniciarSesionPin = async () => {
    const idTexto = email.trim();
    if (!idTexto) {
      reportarError("Ingresá tu correo o legajo registrado.");
      return;
    }
    setOcupado(true);
    try {
      setEstado("Verificando PIN de contingencia...");
      setTipoEstado("info");
      const res = await fetch("/api/colaborador/sesion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: idTexto, pin: pin.trim(), metodo: "pin" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.empleadoId) {
        throw new Error(data?.error || "No se pudo iniciar sesión.");
      }
      completarSesion(data, idTexto);
    } catch (err) {
      const info = normalizarErrorApp(err, "login_colaborador");
      reportarError(`${info.titulo}: ${info.mensaje}`);
    } finally {
      setOcupado(false);
    }
  };

  const registrarMarca = async () => {
    if (!perfil) return;
    setOcupado(true);
    const qrToken = new URLSearchParams(window.location.search).get("qr") || "";
    let biometria: { ok: boolean; credentialId?: string; assertion?: Record<string, unknown>; mensaje?: string } = {
      ok: false,
    };
    try {
      setTipoEstado("info");
      setEstado("Solicitando huella / biometría del dispositivo...");
      biometria = await verificarHuella(perfil.empleadoId, perfil.email);
      if (!biometria.ok) {
        reportarError(biometria.mensaje || "No se pudo validar la huella.");
        return;
      }

      const res = await fetch("/api/fichajes/registrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          empleadoId: perfil.empleadoId,
          tipo: sugerenciaTipo,
          qrToken,
          biometria: {
            verificada: true,
            credentialId: biometria.credentialId,
            assertion: biometria.assertion,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Fallo al registrar marca.");
      setTipoEstado("ok");
      setEstado(`Huella verificada · Marca de ${sugerenciaTipo} registrada.`);
      setSugerenciaTipo((prev) => (prev === "entrada" ? "salida" : "entrada"));
    } catch (err) {
      const info = normalizarErrorApp(err, "fichaje_webauthn");
      const pendiente: MarcaPendienteUniversal = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        empleadoId: perfil.empleadoId,
        tipo: sugerenciaTipo,
        origen: qrToken ? "qr_kiosco" : "contingencia",
        qrToken: qrToken || undefined,
        biometriaVerificada: biometria.ok,
        credentialId: biometria.credentialId,
        assertion: biometria.assertion,
        creadoAt: new Date().toISOString(),
      };
      const actualizada = deduplicarCola([...leerColaUniversal(), pendiente]);
      guardarColaUniversal(actualizada);
      setCola(actualizada);
      setTipoEstado("info");
      setEstado(`${info.titulo}: guardada en cola offline para sincronizar.`);
    } finally {
      setOcupado(false);
    }
  };

  const cerrarSesion = () => {
    window.localStorage.removeItem(STORAGE_PERFIL_KEY);
    setPerfil(null);
    setPin("");
    setEstado("");
  };

  if (!perfil) {
    return (
      <TarjetaAccesoBiometrico
        empresaNombre="Tote's · totesh.com"
        colorPrimario="#0f766e"
        identificador={email}
        pin={pin}
        modoAcceso={modoAcceso}
        soportaHuella={soportaWebAuthn()}
        cargando={ocupado || validandoHuella}
        error={tipoEstado === "err" ? estado : ""}
        enlaceVolverHref="/panel"
        enlaceVolverTexto="Panel Admin"
        onCambiarIdentificador={setEmail}
        onCambiarPin={setPin}
        onCambiarModo={setModoAcceso}
        onIngresarHuella={iniciarSesionHuella}
        onIngresarPin={iniciarSesionPin}
      />
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-between bg-slate-50 px-4 py-6">
      <header className="flex w-full max-w-md items-center justify-between border-b border-slate-200 pb-3">
        <Link href="/kiosco" className="text-xs font-semibold text-teal-700 hover:text-teal-900">
          Ver Tótem QR
        </Link>
        <span className="text-xs font-medium text-slate-400">totesh.com</span>
      </header>

      <TarjetaFichajeQr
        empleadoNombre={perfil.nombre}
        empresaNombre={perfil.empresaNombre || "Tote's · totesh.com"}
        sugerenciaTipo={sugerenciaTipo}
        pendientesOffline={cola.length}
        estadoMensaje={estado}
        tipoEstado={tipoEstado}
        ocupado={ocupado || validandoHuella}
        colorPrimario={perfil.colorPrimario || "#0f766e"}
        onFichar={registrarMarca}
        onSincronizar={sincronizarCola}
        onSalir={cerrarSesion}
      />

      <footer className="text-[11px] text-slate-400">
        Tote&apos;s · totesh.com · Asistencia Multi-Tenant
      </footer>
    </main>
  );
}
