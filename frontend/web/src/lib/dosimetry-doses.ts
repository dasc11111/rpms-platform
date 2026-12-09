/**
 * Dosis trimestrales normalizadas por trabajador, desde dosimetry_quarterly
 * (la tabla que realmente contiene las lecturas del laboratorio).
 *
 * dosimetry_quarterly puede tener varias filas por trabajador y trimestre
 * (tipo C.E., I1 e I5 de distintas importaciones, a veces con el mismo
 * dosímetro). Para no contar dos veces la misma dosis se toma, por
 * trabajador y trimestre, el MÁXIMO de cuerpo entero (Hp10), igual que el
 * Panel de Desempeño PR (lib/pr-kpis.ts). Las filas I5 (extremidad) tienen
 * dose_body = 0, así que no alteran el resultado.
 *
 * Este fragmento SQL se usa como CTE: `WITH wq AS (<WORKER_QUARTER_SQL>)`.
 * Columnas: worker_rut, year, quarter, dose, worker_name, departamento.
 */
export const WORKER_QUARTER_CTE = `
  SELECT
    q.worker_rut,
    q.year,
    q.quarter,
    MAX(COALESCE(q.dose_body, 0)) AS dose,
    MAX(q.worker_name) AS worker_name,
    MAX(NULLIF(TRIM(q.departamento), '')) AS departamento
  FROM dosimetry_quarterly q
  WHERE q.worker_rut IS NOT NULL AND q.worker_rut <> ''
    AND q.year IS NOT NULL AND q.quarter IS NOT NULL
  GROUP BY q.worker_rut, q.year, q.quarter
`;
