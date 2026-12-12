"use client";

import { SeccionRt } from "@/components/radioterapia/rt-contexto";
import { RecepcionNs06 } from "@/components/nuclear-medicine/ns06/recepcion";

export default function Page() {
  return (
    <SeccionRt titulo="Recepción de material radiactivo e inventario" guia={{
      que: "Registro de cada bulto que llega al servicio, con el control de actividad, integridad y contaminación, y el inventario de lo que queda en uso corregido por decaimiento.",
      cuando: "Cada vez que llega un generador, vial, cápsula o fuente.",
      pasos: ["Reciba fuera de la zona controlada y anote los datos de la guía.", "Mida contacto, 1 m y frotis antes de abrir; luego la actividad en el activímetro.", "Si el sistema indica «No aceptar», aplique el procedimiento de bulto dañado y avise al proveedor."],
      normas: ["NS‑06.0 §2.3.2 a–b, §2.3.6 a‑xi", "OIEA SSR‑6 (DS 12/1985)"],
    }}>
      <RecepcionNs06 />
    </SeccionRt>
  );
}
