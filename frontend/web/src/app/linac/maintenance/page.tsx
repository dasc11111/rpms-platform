"use client";

import { PaginaLinac } from "@/components/radioterapia/rt-contexto";
import { MaintenanceTab } from "@/components/linac/maintenance";

export default function Page() {
  return (
    <PaginaLinac titulo="Mantenimiento" guia={{
      que: "Registro de mantenciones preventivas y correctivas del acelerador, con tiempos de detención y repuestos.",
      cuando: "Preventivas según el plan del fabricante; correctivas ante falla o alerta de CC.",
      pasos: ["Registre la intervención y el ingeniero responsable.", "Indique si afectó al haz o a la geometría.", "Antes de volver a tratar, el físico verifica con los controles de CC correspondientes."],
      normas: ["OIEA SSG‑46 §5", "AAPM TG‑142 (CC tras reparación)", "DS 3/1985 (registro de mantenciones)"],
    }}>
      {({ unitId, actorEmail }) => <MaintenanceTab unitId={unitId} actorEmail={actorEmail} />}
    </PaginaLinac>
  );
}
