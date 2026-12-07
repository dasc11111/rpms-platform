/**
 * Cliente SQL compartido.
 *
 * El código de las rutas API se escribió mezclando dos estilos de cliente:
 *
 *   1. Estilo @vercel/postgres:  const { rows } = await sql`...`
 *   2. Estilo postgres.js/neon:  const rows = await sql`...`; rows[0].count
 *                                 sql`AND x = ${y}` como fragmento anidado
 *                                 await sql.unsafe("SELECT ... $1", [v])
 *
 * @vercel/postgres solo soporta el estilo 1, así que el estilo 2 fallaba en
 * producción ("Cannot read properties of undefined (reading 'count')",
 * "sql.unsafe is not a function", fragmentos enviados como parámetros, y
 * ALTER TABLE silenciados por try/catch que nunca se ejecutaban).
 *
 * Este envoltorio acepta ambos estilos:
 *   - El resultado es un arreglo de filas que además expone .rows, .rowCount
 *     y .fields.
 *   - sql`...` es perezoso: solo se ejecuta al hacer await/then, por lo que
 *     puede anidarse dentro de otro sql`...` como fragmento.
 *   - sql.unsafe(texto, params?) y sql.query(texto, params?) ejecutan SQL
 *     con parámetros posicionales ($1, $2, ...).
 */
import { sql as vercelSql } from "@vercel/postgres";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export type SqlResult<R extends Row = Row> = R[] & {
  rows: R[];
  rowCount: number;
  fields: unknown[];
  command: string;
};

type QueryOutput = {
  rows: Row[];
  rowCount: number | null;
  fields?: unknown[];
  command?: string;
};

function toResult<R extends Row>(res: QueryOutput): SqlResult<R> {
  const rows = (res.rows ?? []) as R[];
  const out = [...rows] as SqlResult<R>;
  Object.defineProperties(out, {
    rows: { value: rows, enumerable: false },
    rowCount: { value: res.rowCount ?? rows.length, enumerable: false },
    fields: { value: res.fields ?? [], enumerable: false },
    command: { value: res.command ?? "", enumerable: false },
  });
  return out;
}

async function run<R extends Row>(text: string, params: unknown[] = []): Promise<SqlResult<R>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await vercelSql.query(text, params as any[])) as unknown as QueryOutput;
  return toResult<R>(res);
}

/** Consulta perezosa: se ejecuta al hacer await y se puede anidar como fragmento. */
export class SqlQuery<R extends Row = Row> implements PromiseLike<SqlResult<R>> {
  private promise?: Promise<SqlResult<R>>;

  constructor(
    readonly strings: readonly string[],
    readonly values: readonly unknown[],
  ) {}

  /** Construye el texto con $n a partir de esta consulta y sus fragmentos. */
  build(params: unknown[] = []): string {
    let text = this.strings[0] ?? "";
    for (let i = 0; i < this.values.length; i++) {
      const v = this.values[i];
      if (v instanceof SqlQuery) {
        text += v.build(params);
      } else {
        params.push(v);
        text += `$${params.length}`;
      }
      text += this.strings[i + 1] ?? "";
    }
    return text;
  }

  private execute(): Promise<SqlResult<R>> {
    if (!this.promise) {
      const params: unknown[] = [];
      const text = this.build(params);
      this.promise = run<R>(text, params);
    }
    return this.promise;
  }

  then<T1 = SqlResult<R>, T2 = never>(
    onfulfilled?: ((value: SqlResult<R>) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): Promise<T1 | T2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  catch<T = never>(onrejected?: ((reason: unknown) => T | PromiseLike<T>) | null): Promise<SqlResult<R> | T> {
    return this.execute().catch(onrejected);
  }

  finally(onfinally?: (() => void) | null): Promise<SqlResult<R>> {
    return this.execute().finally(onfinally);
  }
}

type SqlTag = {
  <R extends Row = Row>(strings: TemplateStringsArray, ...values: unknown[]): SqlQuery<R>;
  /** Ejecuta SQL crudo con parámetros posicionales ($1, $2, ...). */
  unsafe<R extends Row = Row>(text: string, params?: unknown[]): Promise<SqlResult<R>>;
  /** Igual que unsafe(); mantiene la firma de @vercel/postgres. */
  query<R extends Row = Row>(text: string, params?: unknown[]): Promise<SqlResult<R>>;
};

const tag = (<R extends Row = Row>(strings: TemplateStringsArray, ...values: unknown[]) =>
  new SqlQuery<R>(strings, values)) as SqlTag;

tag.unsafe = (text, params) => run(text, params);
tag.query = (text, params) => run(text, params);

export const sql = tag;

/**
 * Datos de ejemplo: varias rutas insertan registros ficticios cuando una tabla
 * está vacía. En producción eso mezcla datos inventados con los reales, así que
 * solo se cargan si la variable de entorno RPMS_SEED_DEMO vale "1".
 */
export const SEED_DEMO = process.env.RPMS_SEED_DEMO === "1";

/** Atajo usado por las rutas de documentos de equipos. */
export const query = <R extends Row = Row>(text: string, params?: unknown[]) => run<R>(text, params);
