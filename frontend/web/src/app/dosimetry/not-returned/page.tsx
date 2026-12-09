import { redirect } from "next/navigation";

// La vista de no devueltos ahora vive en Devolución de dosímetros, con el
// ranking por persona, el seguimiento y el PDF de la entrevista.
export default function Page() {
  redirect("/dosimetry/returns/no-devueltos");
}
