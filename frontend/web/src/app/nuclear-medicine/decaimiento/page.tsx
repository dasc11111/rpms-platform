import { CalculadoraDecaimiento } from "@/components/nuclear-medicine/decaimiento/calculadora";

export const metadata = { title: "Calculadora de decaimiento · Medicina Nuclear" };

export default function Page() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 md:px-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Calculadora de decaimiento</h1>
        <p className="text-sm text-muted-foreground">Actividad final, tiempo o actividad inicial de un radioisótopo, con conversor de unidades.</p>
      </header>
      <CalculadoraDecaimiento />
    </div>
  );
}
