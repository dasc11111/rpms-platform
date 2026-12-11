"use client";

import Link from "next/link";
import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { AuthTab } from "@/components/linac/linac-app";

export default function Page() {
  return (
    <PaginaLinac titulo="Autorizaciones" guia={{
      que: "Autorización de operación de la instalación, licencias del personal e informes de seguridad, con su vigencia y versión.",
      cuando: "Al iniciar la operación y antes de cada vencimiento (el panel avisa 90 días antes).",
      pasos: ["Suba el documento con su número y fechas.", "Una nueva versión reemplaza a la anterior y la deja en el historial."],
      normas: ["DS 133/1984 (autorizaciones) · DS 3/1985", "Acelerador = instalación radiactiva de 1ª categoría: autoriza CCHEN"],
    }}>
      {({ unitId, actorEmail }) => (
        <div className="space-y-3">
          <p className="rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
            Las autorizaciones de instalación CCHEN del hospital se administran en{" "}
            <Link href="/equipment" className="font-medium text-accent hover:underline">Equipos y autorizaciones</Link>; aquí se guardan las específicas del acelerador.
          </p>
          <AuthTab unitId={unitId} actorEmail={actorEmail} />
        </div>
      )}
    </PaginaLinac>
  );
}
