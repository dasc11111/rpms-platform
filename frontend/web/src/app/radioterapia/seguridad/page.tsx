"use client";

import { PaginaInstalacion } from "@/components/radioterapia/rt-contexto";
import { SafetyTab } from "@/components/radioterapia/radioterapia-app";

export default function Page() {
  return (
    <PaginaInstalacion titulo="Dispositivos de seguridad" guia={{
      que: "Interlocks de puerta, paradas de emergencia, alarmas, señalización y monitores de área de cada búnker, con su historial de verificación.",
      cuando: "Verificación funcional diaria (puerta, luz de haz) y completa mensual o tras mantención.",
      pasos: ["Registre cada dispositivo una vez.", "Anote cada verificación con resultado conforme / no conforme.", "Un dispositivo no conforme bloquea el uso clínico hasta repararlo."],
      normas: ["AAPM TG‑142 (seguridad diaria)", "IEC 60601‑2‑1 · DS 3/1985"],
    }}>
      {({ facilityId, actorEmail }) => <SafetyTab facilityId={facilityId} actorEmail={actorEmail} />}
    </PaginaInstalacion>
  );
}
