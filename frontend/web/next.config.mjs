/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Desactiva el type-checking de TypeScript durante el build (next build).
  // El proyecto está en desarrollo activo; los errores de TS no deben bloquear
  // el deploy en Vercel. El type-checking se sigue corriendo manualmente con
  // `npm run typecheck` y en CI por separado.
  typescript: {
    ignoreBuildErrors: true,
  },

  // Desactiva el lint durante el build por la misma razón.
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Asegura que el worker de pdfjs-dist (usado para extraer texto de PDF en
  // Documentos > Busqueda de texto completo, Seccion 37 del Prompt Maestro
  // Medicina Nuclear) se incluya en el bundle de la funcion serverless. Sin
  // esto, pdfjs-dist falla en tiempo de ejecucion al no encontrar su propio
  // modulo de worker dentro del bundle de Next.js.
  experimental: {
    outputFileTracingIncludes: {
      "/api/documents/fulltext-search": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    },
  },
  // Ordenamiento Nuclear y Radiológico: los PDF y el texto de la importación
  // inicial (seed/ordenamiento) solo se incluyen en la función que los copia a Blob.
  outputFileTracingIncludes: {
    "/api/documents/fulltext-search": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    "/api/ordenamiento/importar": ["./seed/ordenamiento/**/*"],
  },
  // Los antiguos submódulos de residuos se reemplazaron por /residuos (dic. 2026).
  // Las tablas y APIs anteriores se conservan; solo se redirigen las pantallas.
  async redirects() {
    return [
      "/waste-management", "/waste-storage", "/waste-labels", "/waste-items", "/waste-records",
      "/waste-expert", "/waste-release-criteria", "/waste-contamination-criteria", "/radioactive-waste", "/waste",
    ].flatMap((source) => [
      { source, destination: "/residuos", permanent: false },
      { source: `${source}/:path*`, destination: "/residuos", permanent: false },
    ]).concat(
      // Medicina Nuclear (dic. 2026): el "Dashboard MN" y "Alertas MN" se
      // unificaron en el Panel de Medicina Nuclear.
      ["/nuclear-medicine/dashboard", "/nuclear-medicine/alerts"].map((source) => ({ source, destination: "/nuclear-medicine", permanent: false })),
      // Activímetro: las 14 sub‑pantallas anteriores se reemplazaron por el
      // control TECDOC‑602 (Anexo QA 08). Tablas y APIs anteriores se conservan.
      [
        "dashboard", "alerts", "compliance", "trend", "report", "baseline", "constancy", "purity",
        "radionuclide-accuracy", "equipment", "inspection", "audit", "evidence", "service-events",
      ].map((v) => ({ source: `/quality-control/activimetro/${v}`, destination: "/quality-control/activimetro", permanent: false })),
      // Control de calidad (dic. 2026): gammacámara, SPECT y PET/CT (27 pantallas
      // sin datos) se reemplazaron por el programa único TECDOC‑602.
      // Tablas qc_gammacamara_*, qc_spect_*, qc_petct_* y sus APIs se conservan.
      ["gammacamara", "spect", "petct"].flatMap((m) => [
        { source: `/quality-control/${m}`, destination: "/quality-control", permanent: false },
        { source: `/quality-control/${m}/:path*`, destination: "/quality-control/historial", permanent: false },
      ]),
      // Terapia I‑131: se eliminó el aislamiento; estadísticas y exportación
      // quedaron dentro del Panel y de Registros.
      [
        { source: "/i131/isolation", destination: "/i131", permanent: false },
        { source: "/i131/stats", destination: "/i131", permanent: false },
        { source: "/i131/export", destination: "/i131/registros", permanent: false },
      ],
      // EPP: el inventario general (tabla antigua ppe_items) se unificó en /ppe-radiation.
      [{ source: "/ppe", destination: "/ppe-radiation/inventario", permanent: false }],
      // Radioterapia (dic. 2026): un solo panel y una sola lista de incidentes.
      // Tablas y APIs anteriores (linac_incidents, linac_records…) se conservan.
      [
        { source: "/linac/dashboard", destination: "/radioterapia", permanent: false },
        { source: "/radioterapia/seguridad", destination: "/radioterapia/proteccion/verificacion", permanent: false },
        { source: "/radioterapia/levantamientos", destination: "/radioterapia/proteccion/levantamiento", permanent: false },
        { source: "/linac/radiation", destination: "/radioterapia/proteccion", permanent: false },
        { source: "/linac/incidents", destination: "/radioterapia/incidentes", permanent: false },
        { source: "/linac/records", destination: "/linac/uso-clinico", permanent: false },
      ],
    );
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://api.rpms.app https://vercel.com https://*.blob.vercel-storage.com; frame-src 'self' blob:; frame-ancestors 'none';",
          },
        ],
      },
      // Descargas de documentos: se permiten dentro de un iframe del mismo
      // sitio para la vista previa de PDF (el resto del sitio sigue con DENY).
      ...[
        "/api/documents/:id/download",
        "/api/module-pdfs/:id/download",
        "/api/instruments/documents/:id/download",
        "/api/equipment/documents/:id/download",
        "/api/ordenamiento/documentos/:id/archivo",
        "/api/correo/adjunto",
        "/api/transport/authorization/:id/download",
        "/api/transport/dispatch-documents/:id/download",
      ].map((source) => ({
        source,
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self';" },
        ],
      })),
    ];
  },
};

export default nextConfig;
