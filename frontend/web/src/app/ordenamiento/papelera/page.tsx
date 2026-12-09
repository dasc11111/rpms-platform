import { Suspense } from "react";
import { OrdenamientoApp } from "@/components/ordenamiento/ordenamiento-app";

export const dynamic = "force-dynamic";

export default function OrdenamientoPapeleraPage() {
  return (
    <Suspense fallback={null}>
      <OrdenamientoApp vista="papelera" />
    </Suspense>
  );
}
