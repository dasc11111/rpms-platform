"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { InstalacionNs06 } from "@/components/nuclear-medicine/ns06/instalacion";

export default function Page() {
  return (
    <SeccionRt titulo="Instalación y verificación" guia={{
      que: "El plano del laboratorio con su zona controlada y los recintos que exige la norma, y la verificación diaria, mensual y anual que confirma que la instalación está apta para operar.",
      cuando: "Diaria antes de iniciar operaciones; mensual con el levantamiento a 30 cm; anual o después de cualquier modificación del diseño.",
      pasos: ["Elija la frecuencia y marque cada ítem. Toque un recinto del plano para ver solo sus ítems.", "Una falla marcada con candado impide iniciar la manipulación.", "En la mensual, mida a 30 cm de muros y puertas: el sistema estima la dosis anual contra el límite de diseño."],
      normas: ["NS‑06.0 §1.3.5, §1.3.6, §2.1, §2.3.2 c‑ii, §2.3.4 f‑ii"],
    }}>
      <InstalacionNs06 />
    </SeccionRt>
  );
}
