"use client";

import { useCallback, useState } from "react";
import { normalizarErrorApp } from "@/lib/errores";

export interface ResultadoBiometria {
  ok: boolean;
  credentialId?: string;
  assertion?: Record<string, unknown>;
  mensaje?: string;
}

interface CredencialPermitida {
  id: string;
  transports?: AuthenticatorTransport[];
}

interface DesafioNormalizado {
  challenge: string;
  rpId?: string;
  allowCredentials?: CredencialPermitida[];
}

const RUTAS_DESAFIO = [
  "/api/webauthn/desafio",
  "/api/webauthn/challenge",
  "/api/auth/webauthn/desafio",
];

const RUTAS_VERIFICAR = [
  "/api/webauthn/verificar",
  "/api/webauthn/verify",
  "/api/auth/webauthn/verificar",
];

function base64UrlToArrayBuffer(valor: string): ArrayBuffer {
  const base64 = valor.replace(/-/g, "+").replace(/_/g, "/");
  const pad = base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4));
  const binario = window.atob(base64 + pad);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes.buffer;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return window.btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function extraerDesafio(raw: Record<string, unknown>): DesafioNormalizado | null {
  const opts =
    (raw.options as Record<string, unknown> | undefined) ||
    (raw.publicKey as Record<string, unknown> | undefined) ||
    raw;
  const challenge =
    (typeof raw.challenge === "string" && raw.challenge) ||
    (typeof opts.challenge === "string" && opts.challenge) ||
    "";
  if (!challenge) return null;

  const rpId =
    (typeof raw.rpId === "string" && raw.rpId) ||
    (typeof opts.rpId === "string" && opts.rpId) ||
    undefined;

  const rawCreds = Array.isArray(raw.allowCredentials)
    ? raw.allowCredentials
    : Array.isArray(opts.allowCredentials)
      ? opts.allowCredentials
      : [];

  const allowCredentials: CredencialPermitida[] = rawCreds
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === "string" ? obj.id : "";
      if (!id) return null;
      const transports = Array.isArray(obj.transports)
        ? (obj.transports.filter((t): t is AuthenticatorTransport => typeof t === "string") as AuthenticatorTransport[])
        : ["internal" as AuthenticatorTransport];
      return { id, transports };
    })
    .filter((x): x is CredencialPermitida => x !== null);

  return { challenge, rpId, allowCredentials };
}

async function solicitarDesafioServidor(empleadoId: string, email: string): Promise<{
  desafio: DesafioNormalizado | null;
  ultimoError: string;
  endpointDisponible: boolean;
}> {
  let ultimoError = "No se pudo obtener el desafío biométrico.";
  let endpointDisponible = false;

  for (const ruta of RUTAS_DESAFIO) {
    try {
      const res = await fetch(ruta, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ empleadoId, email, identificador: email }),
      });

      if (res.status === 404) continue;
      endpointDisponible = true;

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        ultimoError =
          (typeof data.error === "string" && data.error) ||
          (typeof data.message === "string" && data.message) ||
          `Error ${res.status} al solicitar desafío biométrico.`;
        continue;
      }

      const normalizado = extraerDesafio(data);
      if (normalizado) {
        return { desafio: normalizado, ultimoError: "", endpointDisponible: true };
      }
      ultimoError =
        (typeof data.error === "string" && data.error) ||
        "La respuesta del servidor no incluyó un challenge válido.";
    } catch {
      // probar siguiente ruta candidata
    }
  }

  return { desafio: null, ultimoError, endpointDisponible };
}

export function useBiometriaWebAuthn() {
  const [validando, setValidando] = useState(false);

  const soportaWebAuthn = useCallback((): boolean => {
    return (
      typeof window !== "undefined" &&
      typeof window.PublicKeyCredential !== "undefined" &&
      typeof navigator?.credentials?.get === "function"
    );
  }, []);

  const verificarHuella = useCallback(
    async (empleadoId: string, email: string): Promise<ResultadoBiometria> => {
      if (!soportaWebAuthn()) {
        return { ok: false, mensaje: "Este dispositivo no soporta huella/biometría WebAuthn." };
      }
      setValidando(true);
      try {
        const { desafio, ultimoError } = await solicitarDesafioServidor(empleadoId, email);
        if (!desafio) {
          return {
            ok: false,
            mensaje: ultimoError || "No se pudo obtener el desafío biométrico.",
          };
        }

        const allowCredentials =
          desafio.allowCredentials && desafio.allowCredentials.length > 0
            ? desafio.allowCredentials.map((cred) => ({
                type: "public-key" as const,
                id: base64UrlToArrayBuffer(cred.id),
                transports: cred.transports ?? (["internal"] as AuthenticatorTransport[]),
              }))
            : undefined;

        const cred = (await navigator.credentials.get({
          publicKey: {
            challenge: base64UrlToArrayBuffer(desafio.challenge),
            rpId: desafio.rpId || window.location.hostname,
            allowCredentials,
            userVerification: "required",
            timeout: 45_000,
          },
        })) as PublicKeyCredential | null;

        if (!cred) {
          return { ok: false, mensaje: "Lectura de huella cancelada." };
        }

        const authResp = cred.response as AuthenticatorAssertionResponse;
        const assertion = {
          id: cred.id,
          rawId: arrayBufferToBase64Url(cred.rawId),
          type: cred.type,
          clientDataJSON: arrayBufferToBase64Url(authResp.clientDataJSON),
          authenticatorData: arrayBufferToBase64Url(authResp.authenticatorData),
          signature: arrayBufferToBase64Url(authResp.signature),
          userHandle: arrayBufferToBase64Url(authResp.userHandle),
        };

        for (const ruta of RUTAS_VERIFICAR) {
          try {
            const resVerif = await fetch(ruta, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ empleadoId, email, assertion }),
            });
            if (resVerif.status === 404) continue;
            const verifData = (await resVerif.json().catch(() => ({}))) as Record<string, unknown>;
            if (!resVerif.ok || verifData.ok === false) {
              return {
                ok: false,
                mensaje:
                  (typeof verifData.error === "string" && verifData.error) ||
                  "La huella no pudo verificarse.",
              };
            }
            return { ok: true, credentialId: cred.id, assertion };
          } catch {
            // probar siguiente ruta
          }
        }

        return { ok: true, credentialId: cred.id, assertion };
      } catch (err) {
        const info = normalizarErrorApp(err, "biometria_webauthn");
        return { ok: false, mensaje: `${info.titulo}: ${info.mensaje}` };
      } finally {
        setValidando(false);
      }
    },
    [soportaWebAuthn]
  );

  return { verificarHuella, soportaWebAuthn, validando };
}
