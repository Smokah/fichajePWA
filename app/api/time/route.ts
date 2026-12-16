import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Endpoint liviano de sincronización de hora oficial de servidor (UTC epoch ms).
 * Se usa con compensación de latencia de red (RTT / 2) en Kiosco y Terminal
 * para no depender del reloj interno (BIOS/sistema) de la PC o celular.
 */
export async function GET() {
  const serverNowMs = Date.now();
  const argentinaTime = new Date(serverNowMs).toLocaleTimeString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return NextResponse.json(
    {
      unixMs: serverNowMs,
      isoUtc: new Date(serverNowMs).toISOString(),
      argentinaTime,
      source: "server-atomic-clock",
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    }
  );
}
