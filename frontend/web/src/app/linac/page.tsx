"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { SeccionRt, SelectorLinac, useUnidadLinac, useInstalacionRt, Esqueleto } from "@/components/radioterapia/rt-contexto";
import { InfoTab as FichaLinac } from "@/components/linac/linac-app";
import { InfoTab as FichaInstalacion } from "@/components/radioterapia/radioterapia-app";

export default function LinacFichaPage() {
  const { user } = useAuth();
  const actorEmail = user?.email || null;
  const linac = useUnidadLinac();
  const inst = useInstalacionRt();
  return (
    <SeccionRt titulo="Ficha técnica" derecha={<SelectorLinac ctx={linac} />} guia={{
      que: "Datos del acelerador (marca, modelo, serie, energías, MLC, imagen, TPS) y de la instalación de radioterapia a la que pertenece. Se registran una vez y los usan todas las demás páginas.",
      pasos: ["Registre la instalación (servicio) y el acelerador.", "Mantenga el estado operativo al día: si no está activo, el panel lo destaca."],
      normas: ["OIEA SSG‑46 §5 (inventario de equipos)"],
    }}>
      {linac.cargando ? <Esqueleto /> : (
        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-surface p-4">
            <FichaLinac key={linac.id ?? "nuevo"} unit={linac.unidad} actorEmail={actorEmail} onSaved={linac.recargar} onCreated={linac.recargar} />
          </section>
          <section className="rounded-lg border border-border bg-surface p-4">
            <h2 className="mb-2 text-sm font-semibold text-foreground">Instalación de radioterapia</h2>
            <FichaInstalacion facility={inst.instalacion} actorEmail={actorEmail} onCreated={inst.recargar} />
          </section>
        </div>
      )}
    </SeccionRt>
  );
}
