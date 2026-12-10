import { CurvaMedida } from "@/components/nuclear-medicine/decaimiento/curva-medida";

export const metadata = { title: "Curva de decaimiento medida · Medicina Nuclear" };

export default function Page() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Curva de decaimiento medida</h1>
        <p className="text-sm text-muted-foreground">Registre cada día la actividad de su generador o fuente y compare su curva con la teórica.</p>
      </header>
      <CurvaMedida />
    </div>
  );
}
