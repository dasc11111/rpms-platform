import { Suspense } from "react";
import { CorreoApp } from "@/components/correo/correo-app";

export const dynamic = "force-dynamic";
export const metadata = { title: "Correo · RPMS" };

export default function CorreoPage() {
  return (
    <Suspense fallback={null}>
      <CorreoApp />
    </Suspense>
  );
}
