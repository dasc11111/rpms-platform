import { HistoricoDecaimiento } from "@/components/nuclear-medicine/decaimiento/historico";

export const metadata = { title: "Comparación histórica · Medicina Nuclear" };

export default function Page() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Comparación histórica</h1>
        <p className="text-sm text-muted-foreground">Curvas medidas comparadas por semana, mes y año.</p>
      </header>
      <HistoricoDecaimiento />
    </div>
  );
}
