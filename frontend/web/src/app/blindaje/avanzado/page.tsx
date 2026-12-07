import Link from "next/link";
import { BlindajeApp } from "@/components/blindaje/blindaje-app";

export const dynamic = "force-dynamic";

// Modulo de blindaje anterior (diagnostico NCRP 147, medicina nuclear,
// braquiterapia SRS 47 y radioterapia detallada). Se mantiene accesible para
// no perder proyectos ni modalidades; el diseno de bunker LINAC guiado vive en /blindaje.
export default function BlindajeAvanzadoPage() {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        <Link className="underline" href="/blindaje">‹ Volver al asistente de búnker LINAC</Link>
      </p>
      <BlindajeApp />
    </div>
  );
}
