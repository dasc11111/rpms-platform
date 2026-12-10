export const metadata = { title: "Privacidad · RPMS" };

/** Política de privacidad del acceso a Gmail (exigida por Google para la conexión OAuth). */
export default function PrivacidadPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-sm leading-relaxed text-foreground">
      <h1 className="text-2xl font-semibold">Política de privacidad de RPMS</h1>
      <p className="mt-2 text-muted-foreground">Unidad de Protección Radiológica · Hospital Dr. Hernán Henríquez Aravena, Temuco</p>
      <h2 className="mt-8 text-base font-semibold">Uso de la cuenta de Gmail</h2>
      <p className="mt-2">
        RPMS se conecta únicamente a la cuenta institucional proteccionradiologica.hhha@gmail.com para enviar avisos de
        protección radiológica y para que el Oficial de Protección Radiológica lea y responda sus correos dentro del sistema.
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5">
        <li>Los correos se leen directamente desde Gmail cada vez que se abren; RPMS no guarda copias de su contenido.</li>
        <li>Solo los usuarios administradores de RPMS pueden ver la bandeja.</li>
        <li>El permiso de Google se guarda cifrado y se puede revocar en cualquier momento desde myaccount.google.com/permissions.</li>
        <li>Los datos no se comparten con terceros ni se usan con fines publicitarios.</li>
      </ul>
      <h2 className="mt-8 text-base font-semibold">Contacto</h2>
      <p className="mt-2">proteccionradiologica.hhha@gmail.com</p>
    </main>
  );
}
