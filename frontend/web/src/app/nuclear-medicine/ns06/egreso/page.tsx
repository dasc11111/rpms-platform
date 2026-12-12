"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { EgresoNs06 } from "@/components/nuclear-medicine/ns06/egreso";

export default function Page() {
  return (
    <SeccionRt titulo="Egreso de pacientes con I‑131" guia={{
      que: "Evaluación documentada de la dosis que recibirán el cuidador y el público cuando un paciente tratado con yodo radiactivo deja el hospital, con constancia e instrucciones en PDF.",
      cuando: "Antes de cada alta de un paciente hospitalizado por terapia con I‑131.",
      pasos: ["Elija la terapia registrada para precargar los datos.", "Mida la tasa de dosis al paciente e indique la distancia.", "Si el egreso es autorizable, entregue las instrucciones, guarde y descargue la constancia."],
      normas: ["NS‑06.0 §2.3.2 d iii–v (5 mSv cuidadores, 1 mSv público)", "OIEA SRS 63 Anexo II · ICRP 94"],
    }}>
      <EgresoNs06 />
    </SeccionRt>
  );
}
