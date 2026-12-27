"use client";
import { VistaErrorRuta } from "@/components/ui/VistaErrorRuta";

export default function ErrorBoundary(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <VistaErrorRuta {...props} contexto="kiosco" />;
}
