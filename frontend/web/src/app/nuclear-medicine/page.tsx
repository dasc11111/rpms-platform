import Link from "next/link";
import { clsx } from "clsx";
import { Syringe, ScanLine, FlaskConical, DoorOpen, BedDouble, Recycle, ShieldAlert, Gauge, AlertTriangle, Info, ArrowRight } from "lucide-react";
import { panelMedicinaNuclear, type AlertaMN } from "@/lib/mn-panel";
import { GraficoI131 } from "@/components/nuclear-medicine/mn-grafico-i131";

export const dynamic = "force-dynamic";

const f = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("-") : "—");
const num = (x: number, d = 0) => x.toLocaleString("es-CL", { maximumFractionDigits: d });

function Kpi({ icon: Icon, titulo, valor, detalle, href, tono }: { icon: React.ElementType; titulo: string; valor: string; detalle: string; href: string; tono?: "warning" | "danger" }) {
  return (
    <Link href={href} className="group flex flex-col rounded-lg border border-border bg-surface p-4 transition-colors hover:border-accent">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">{titulo}</span>
        <Icon className={clsx("h-5 w-5", tono === "danger" ? "text-danger" : tono === "warning" ? "text-warning" : "text-accent")} />
      </div>
      <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight">{valor}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detalle}</p>
    </Link>
  );
}

const NIVEL: Record<AlertaMN["nivel"], { cls: string; Icon: React.ElementType; label: string }> = {
  critica: { cls: "border-danger/30 bg-danger-subtle text-danger", Icon: ShieldAlert, label: "Crítica" },
  media: { cls: "border-warning/30 bg-warning-subtle text-warning", Icon: AlertTriangle, label: "Atención" },
  info: { cls: "border-info/30 bg-info-subtle text-info", Icon: Info, label: "Info" },
};

const CHIP: Record<string, string> = {
  PASO: "bg-success-subtle text-success", DENTRO: "bg-success-subtle text-success", "NO PASO": "bg-danger-subtle text-danger",
  INVESTIGAR: "bg-warning-subtle text-warning", PENDIENTE: "bg-muted text-muted-foreground",
};
const VENC: Record<string, string> = { al_dia: "Al día", por_vencer: "Por vencer", vencido: "Vencido", sin_registro: "Sin registro" };

export default async function MedicinaNuclearPanel() {
  const p = await panelMedicinaNuclear();
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Panel de Medicina Nuclear</h1>
        <p className="text-sm text-muted-foreground">Resumen de terapias, salas, residuos y control de calidad del servicio. Cada indicador abre su registro de origen.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Syringe} titulo="Terapias I‑131 (12 meses)" valor={p.i131 ? num(p.i131.doce) : "—"} href="/i131"
          detalle={p.i131 ? `${num(p.i131.mes)} este mes · ${num(p.i131.pacientes12)} pacientes · ${num(p.i131.mci12, 0)} mCi` : "Sin datos"} />
        <Kpi icon={DoorOpen} titulo="Liberación de salas (30 días)" valor={p.salas ? num(p.salas.evaluaciones30) : "—"} href="/room-clearance"
          tono={p.salas?.noLiberadas90 ? "warning" : undefined}
          detalle={p.salas ? `Última ${f(p.salas.ultima)} · ${p.salas.noLiberadas90} no liberadas (90 d)` : "Sin datos"} />
        <Kpi icon={Recycle} titulo="Residuos en bodega" valor={p.residuos ? num(p.residuos.bodega) : "—"} href="/residuos/bodega"
          tono={p.residuos?.listos ? "warning" : undefined}
          detalle={p.residuos ? `${p.residuos.listos} listos para eliminar · próximo ${f(p.residuos.proxima)}` : "Sin datos"} />
        <Kpi icon={ShieldAlert} titulo="Incidentes abiertos" valor={p.incidentes ? num(p.incidentes.abiertos) : "—"} href="/nuclear-medicine/incidents"
          tono={p.incidentes?.abiertos ? "danger" : undefined}
          detalle={p.incidentes ? `${p.incidentes.doce} registrados en 12 meses` : "Sin datos"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <section className="rounded-lg border border-border bg-surface">
          <header className="flex items-end justify-between border-b border-border px-5 py-3.5">
            <div>
              <h2 className="text-[15px] font-semibold">Terapias con I‑131 por mes</h2>
              <p className="text-xs text-muted-foreground">Últimos 12 meses · última administración {f(p.i131?.ultima)}</p>
            </div>
            <Link href="/i131/stats" className="text-sm font-medium text-accent hover:underline">Estadísticas</Link>
          </header>
          <div className="p-5">{p.i131 ? <GraficoI131 serie={p.i131.serie} /> : <p className="py-10 text-center text-sm text-muted-foreground">Sin datos de I‑131.</p>}</div>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <header className="border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">Alertas</h2>
            <p className="text-xs text-muted-foreground">Calculadas desde los registros del servicio</p>
          </header>
          <div className="space-y-2 p-4">
            {p.alertas.length ? p.alertas.map((a, i) => {
              const N = NIVEL[a.nivel];
              return (
                <Link key={i} href={a.href} className={clsx("flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm hover:opacity-90", N.cls)}>
                  <N.Icon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span><span className="font-semibold">{a.modulo}:</span> {a.texto}</span>
                </Link>
              );
            }) : <p className="py-8 text-center text-sm text-muted-foreground">Sin alertas.</p>}
          </div>
        </section>
      </div>

      <section className="rounded-lg border border-border bg-surface">
        <header className="flex items-end justify-between border-b border-border px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold">Control de calidad del activímetro</h2>
            <p className="text-xs text-muted-foreground">OIEA TECDOC‑602 · Anexo QA 08</p>
          </div>
          <Link href="/quality-control/activimetro" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">Abrir <ArrowRight className="h-3.5 w-3.5" /></Link>
        </header>
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          {(p.activimetro ?? []).map((a) => (
            <Link key={a.tipo} href={`/quality-control/activimetro/${a.tipo}`} className="rounded-md border border-border p-3 hover:border-accent">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-medium"><Gauge className="h-4 w-4 text-accent" />{a.nombre}</span>
                <span className={clsx("rounded-full px-2 py-0.5 text-xs font-semibold", CHIP[a.estado] ?? CHIP.PENDIENTE)}>{a.estado}</span>
              </div>
              <p className={clsx("mt-1.5 text-xs", a.venc === "vencido" ? "text-danger" : a.venc === "por_vencer" ? "text-warning" : "text-muted-foreground")}>
                Último {f(a.fecha)} · {VENC[a.venc]}{a.proxima ? ` · próximo ${f(a.proxima)}` : ""}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi icon={ScanLine} titulo="Exámenes PET/CT (12 meses)" valor={p.petct ? num(p.petct.doce) : "—"} href="/petct" detalle={`Último ${f(p.petct?.ultima)}`} />
        <Kpi icon={FlaskConical} titulo="Preparaciones radiofarmacia (12 meses)" valor={p.radiofarmacia ? num(p.radiofarmacia.doce) : "—"} href="/radiopharmacy" detalle={`Última ${f(p.radiofarmacia?.ultima)}`} />
        <Kpi icon={BedDouble} titulo="Altas de habitación I‑131" valor={p.altas ? num(p.altas.total) : "—"} href="/room-release" detalle={`Última ${f(p.altas?.ultima)}`} />
      </div>
    </div>
  );
}
