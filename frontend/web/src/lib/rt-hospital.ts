/**
 * Contexto real del hospital para el módulo Radioterapia.
 * Fuente: MINSAL / Superintendencia de Salud (2024): el HHHA no tiene servicio de
 * radioterapia propio; los pacientes se derivan. El Centro Oncológico Regional de
 * La Araucanía está en proceso de licitación. Actualizar cuando cambie.
 */
export const HOSPITAL_RT = {
  nombre: "Hospital Dr. Hernán Henríquez Aravena",
  direccion: "Manuel Montt 115, Temuco, La Araucanía",
  situacion:
    "Hoy los pacientes que requieren radioterapia se derivan a otros centros. El módulo queda listo para el futuro Centro Oncológico Regional: blindaje, autorización CCHEN, equipo, puesta en servicio y control de calidad.",
} as const;
