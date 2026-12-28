"use client";

import { useCallback, useState } from "react";
import { normalizarErrorApp } from "@/lib/errores";

export interface ResultadoBiometria {
  ok: boolean;
  credentialId?: string;
  assertion?: Record<string, unknown>;
  mensaje?: string;
}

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
        const resDesafio = await fetch("/api/webauthn/desafio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ empleadoId, email }),
        });
        const desafioData = await resDesafio.json().catch(() => ({}));
        if (!resDesafio.ok || !desafioData?.challenge) {
          return {
            ok: false,
            mensaje: desafioData?.error || "No se pudo obtener el desafío biométrico.",
          };
        }

        const allowCredentials = Array.isArray(desafioData.allowCredentials)
          ? desafioData.allowCredentials.map((cred: { id: string; transports?: AuthenticatorTransport[] }) => ({
              type: "public-key" as const,
              id: base64UrlToArrayBuffer(cred.id),
              transports: cred.transports ?? ["internal"],
            }))
          : undefined;

        const cred = (await navigator.credentials.get({
          publicKey: {
            challenge: base64UrlToArrayBuffer(String(desafioData.challenge)),
            rpId: desafioData.rpId || window.location.hostname,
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

        const resVerif = await fetch("/api/webauthn/verificar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ empleadoId, assertion }),
        });
        const verifData = await resVerif.json().catch(() => ({}));
        if (!resVerif.ok || verifData?.ok === false) {
          return { ok: false, mensaje: verifData?.error || "La huella no pudo verificarse." };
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
