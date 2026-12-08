"use client";

import { useEffect, useState } from "react";
import { CLINICAL_SERVICES, matchClinicalService, splitServices, joinServices } from "@/lib/clinical-services";

const OTHER = "__otro__";

interface Props {
  value: string | null | undefined;
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
  id?: string;
  /** Texto de la opción vacía. */
  placeholder?: string;
  /** Permite escribir un servicio fuera del catálogo (por defecto sí). */
  allowOther?: boolean;
}

/**
 * Selector del catálogo de servicios clínicos. Si el registro ya tenía un
 * servicio escrito a mano que no está en el catálogo, se conserva y se
 * muestra como "Otro".
 */
export function ClinicalServiceSelect({
  value,
  onChange,
  className,
  required,
  id,
  placeholder = "Seleccione servicio…",
  allowOther = true,
}: Props) {
  const current = value ?? "";
  const matched = matchClinicalService(current);
  const isOther = current !== "" && !matched;
  const [otherMode, setOtherMode] = useState(isOther);

  useEffect(() => {
    if (isOther) setOtherMode(true);
  }, [isOther]);

  const selectValue = otherMode ? OTHER : matched ?? "";

  return (
    <div className="flex flex-col gap-1.5">
      <select
        id={id}
        className={className}
        required={required && !otherMode}
        value={selectValue}
        onChange={(e) => {
          const v = e.target.value;
          if (v === OTHER) {
            setOtherMode(true);
            if (matched) onChange("");
          } else {
            setOtherMode(false);
            onChange(v);
          }
        }}
      >
        <option value="">{placeholder}</option>
        {CLINICAL_SERVICES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
        {allowOther && <option value={OTHER}>Otro servicio…</option>}
      </select>
      {otherMode && (
        <input
          className={className}
          required={required}
          placeholder="Escriba el servicio"
          value={isOther ? current : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

/**
 * Selección múltiple de servicios clínicos (casillas). El valor se guarda como
 * texto separado por "; " para no requerir cambios de tipo en la base.
 */
export function ClinicalServicesMulti({
  value,
  onChange,
}: {
  value: string | null | undefined;
  onChange: (value: string) => void;
}) {
  const selected = splitServices(value);
  const extra = selected.filter((s) => !matchClinicalService(s));
  const toggle = (s: string) => {
    const has = selected.some((x) => matchClinicalService(x) === s);
    const next = has ? selected.filter((x) => matchClinicalService(x) !== s) : [...selected, s];
    onChange(joinServices(next));
  };
  const all = CLINICAL_SERVICES.every((s) => selected.some((x) => matchClinicalService(x) === s));
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onChange(all ? joinServices(extra) : joinServices([...CLINICAL_SERVICES, ...extra]))}
        className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted"
      >
        {all ? "Quitar todos" : "Todos los servicios"}
      </button>
      {CLINICAL_SERVICES.map((s) => {
        const on = selected.some((x) => matchClinicalService(x) === s);
        return (
          <button
            key={s}
            type="button"
            onClick={() => toggle(s)}
            aria-pressed={on}
            className={
              "rounded-full border px-2.5 py-1 text-xs transition-colors " +
              (on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:bg-muted")
            }
          >
            {s}
          </button>
        );
      })}
      {extra.map((s) => (
        <span key={s} className="rounded-full border border-border bg-muted px-2.5 py-1 text-xs text-muted-foreground">
          {s}
        </span>
      ))}
    </div>
  );
}
