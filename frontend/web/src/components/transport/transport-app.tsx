"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search, Download, FileSpreadsheet, FileText, Eye, SlidersHorizontal, ChevronDown, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { materialInfo } from "@/lib/transport-panel";
import { useAuth } from "@/components/auth/auth-provider";
import { downloadCsv } from "@/lib/csv";
import { DispatchDocButton } from "@/components/transport/dispatch-doc-button";
import { ShipmentModal, type RadionuclideDef, type ShipmentRecord } from "@/components/transport/shipment-modal";

const MATERIAL_LABELS: Record<string, string> = {
  MO_TC99: "Generador Mo-99/Tc-99m",
  I131: "I-131",
};

const ALERT_LABELS: Record<string, string> = {
  dose_1m_exceeded: "Supera límite a 1 m",
  dose_vehicle_exceeded: "Supera límite vehículo",
  missing_dosimeter: "Sin dosímetro",
  missing_radiactivo7: "Sin señal Radiactivo 7",
  missing_nu2915: "Sin panel NU 2915",
  missing_driver: "Sin conductor",
  missing_opr: "Sin OPR",
};

type NormalizedShipment = ShipmentRecord & { alerts: string[] };

const MESES_LARGOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "jueves 30 oct 2026" a partir de YYYY-MM-DD (sin desfase de zona horaria). */
function fechaLarga(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dia = new Date(y, m - 1, d).getDay();
  const t = `${DIAS[dia]} ${d} ${MESES_LARGOS[m - 1]} ${y}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function fechaCorta(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MESES_LARGOS[m - 1]} ${y}`;
}
function num(v: number | null | undefined) {
  if (v == null || !Number.isFinite(Number(v))) return "–";
  return Number(v).toLocaleString("es-CL", { maximumFractionDigits: 2 });
}

function computeAlertsClient(row: any): string[] {
  const alerts: string[] = [];
  const dose1m = row.dose1m ?? row.dose_1m;
  const doseVehicle = row.doseVehicle ?? row.dose_vehicle;
  const signageDosimeter = row.signageDosimeter ?? row.signage_dosimeter;
  const signageRadiactivo7 = row.signageRadiactivo7 ?? row.signage_radiactivo7;
  const signageNu2915 = row.signageNu2915 ?? row.signage_nu2915;
  const driverName = row.driverName ?? row.driver_name;
  const oprName = row.oprName ?? row.opr_name;
  if (dose1m !== null && dose1m !== undefined && Number(dose1m) > 100) alerts.push("dose_1m_exceeded");
  if (doseVehicle !== null && doseVehicle !== undefined && Number(doseVehicle) > 2000) alerts.push("dose_vehicle_exceeded");
  if (!signageDosimeter) alerts.push("missing_dosimeter");
  if (!signageRadiactivo7) alerts.push("missing_radiactivo7");
  if (!signageNu2915) alerts.push("missing_nu2915");
  if (!driverName) alerts.push("missing_driver");
  if (!oprName) alerts.push("missing_opr");
  return alerts;
}

function normalizeShipment(raw: any): NormalizedShipment {
  if (raw.transportDate !== undefined) {
    return raw as NormalizedShipment;
  }
  return {
    id: raw.id,
    transportDate: raw.transport_date,
    correlativeNumber: raw.correlative_number,
    itValue: raw.it_value !== null && raw.it_value !== undefined ? Number(raw.it_value) : null,
    doseContact: raw.dose_contact !== null && raw.dose_contact !== undefined ? Number(raw.dose_contact) : null,
    dose1m: raw.dose_1m !== null && raw.dose_1m !== undefined ? Number(raw.dose_1m) : null,
    doseVehicle: raw.dose_vehicle !== null && raw.dose_vehicle !== undefined ? Number(raw.dose_vehicle) : null,
    materialCode: raw.material_code,
    requestedActivityMci:
      raw.requested_activity_mci !== null && raw.requested_activity_mci !== undefined
        ? Number(raw.requested_activity_mci)
        : null,
    i131Activities: (raw.i131_activities || []).map((a: any) => ({
      id: a.id,
      label: a.label,
      activityMci: a.activityMci !== null && a.activityMci !== undefined ? Number(a.activityMci) : null,
    })),
    driverName: raw.driver_name,
    oprName: raw.opr_name,
    signageDosimeter: raw.signage_dosimeter,
    signageRadiactivo7: raw.signage_radiactivo7,
    signageNu2915: raw.signage_nu2915,
    notes: raw.notes,
    alerts: computeAlertsClient(raw),
  };
}

export function TransportApp({
  initialShipments,
  radionuclides,
  initialAuthorization,
}: {
  initialShipments: any[];
  radionuclides: RadionuclideDef[];
  initialAuthorization: any | null;
}) {
  const { user } = useAuth();
  const actorEmail = user?.email || "sistema";
  void initialAuthorization;

  const [shipments, setShipments] = useState<NormalizedShipment[]>(() => initialShipments.map(normalizeShipment));
  const [search, setSearch] = useState("");
  const [material, setMaterial] = useState("");
  const [opr, setOpr] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ShipmentRecord | null>(null);
  const [defaultDate, setDefaultDate] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [fechasConGuia, setFechasConGuia] = useState<Set<string>>(new Set());
  const [verFiltros, setVerFiltros] = useState(false);
  const exportRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    fetch("/api/transport/dispatch-documents?resumen=1")
      .then((r) => r.json())
      .then((d) => setFechasConGuia(new Set<string>(d.fechas || [])))
      .catch(() => {});
  }, []);

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (material) params.set("material", material);
      if (opr) params.set("opr", opr);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (day) params.set("day", day);
      if (month) params.set("month", month);
      if (year) params.set("year", year);
      const res = await fetch("/api/transport?" + params.toString());
      const data = await res.json().catch(() => ({}));
      setShipments((data.shipments || []).map(normalizeShipment));
    } finally {
      setLoading(false);
    }
  }, [search, material, opr, dateFrom, dateTo, day, month, year]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadShipments();
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, material, opr, dateFrom, dateTo, day, month, year]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("nuevo") === "1") {
      openNew();
      return;
    }
    const shipmentId = sp.get("shipment");
    if (!shipmentId) return;
    const existing = shipments.find((s) => String(s.id) === shipmentId);
    if (existing) {
      setEditing(existing);
      setDefaultDate("");
      setModalOpen(true);
      return;
    }
    fetch("/api/transport/" + shipmentId)
      .then((r) => r.json())
      .then((data) => {
        if (data.shipment) {
          const normalized = normalizeShipment(data.shipment);
          setEditing(normalized);
          setDefaultDate("");
          setModalOpen(true);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, NormalizedShipment[]>();
    for (const s of shipments) {
      const key = String(s.transportDate).slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [shipments]);

  function openNew(date?: string) {
    setEditing(null);
    const hoy = new Date();
    const local = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    setDefaultDate(date || local);
    setModalOpen(true);
  }

  function openEdit(record: ShipmentRecord) {
    setEditing(record);
    setDefaultDate("");
    setModalOpen(true);
  }

  async function handleSaved() {
    await loadShipments();
  }

  function activityOf(s: NormalizedShipment): number | null {
    if (s.materialCode === "I131") {
      return s.i131Activities.reduce((acc, a) => acc + (a.activityMci || 0), 0);
    }
    return s.requestedActivityMci;
  }

  function exportCsv() {
    downloadCsv(
      "transporte-material-radiactivo-" + new Date().toISOString().slice(0, 10) + ".csv",
      shipments.map((s) => ({
        fecha: String(s.transportDate).slice(0, 10),
        numero: s.correlativeNumber,
        it: s.itValue ?? "",
        contacto: s.doseContact ?? "",
        dosis1m: s.dose1m ?? "",
        dosisVehiculo: s.doseVehicle ?? "",
        material: MATERIAL_LABELS[s.materialCode] || s.materialCode,
        actividad: activityOf(s) ?? "",
        opr: s.oprName ?? "",
        conductor: s.driverName ?? "",
        alertas: s.alerts.map((a) => ALERT_LABELS[a] || a).join(" | "),
      })),
      [
        { key: "fecha", label: "Fecha" },
        { key: "numero", label: "N Transporte" },
        { key: "it", label: "IT" },
        { key: "contacto", label: "Contacto (uSv/h)" },
        { key: "dosis1m", label: "1m (uSv/h)" },
        { key: "dosisVehiculo", label: "Vehiculo (uSv/h)" },
        { key: "material", label: "Material" },
        { key: "actividad", label: "Actividad (mCi)" },
        { key: "opr", label: "OPR" },
        { key: "conductor", label: "Conductor" },
        { key: "alertas", label: "Alertas" },
      ]
    );
  }

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows = shipments.map((s) => ({
      Fecha: String(s.transportDate).slice(0, 10),
      NTransporte: s.correlativeNumber,
      IT: s.itValue ?? "",
      ContactoUSvH: s.doseContact ?? "",
      Dosis1mUSvH: s.dose1m ?? "",
      DosisVehiculoUSvH: s.doseVehicle ?? "",
      Material: MATERIAL_LABELS[s.materialCode] || s.materialCode,
      ActividadMci: activityOf(s) ?? "",
      Conductor: s.driverName ?? "",
      OPR: s.oprName ?? "",
      Alertas: s.alerts.map((a) => ALERT_LABELS[a] || a).join(" | "),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Transporte");
    XLSX.writeFile(wb, "transporte-material-radiactivo-" + new Date().toISOString().slice(0, 10) + ".xlsx");
  }

  async function exportPdf() {
    const { jsPDF } = await import("jspdf");
    await import("jspdf-autotable");
    const doc = new jsPDF({ orientation: "landscape", unit: "pt" }) as unknown as {
      text: (t: string, x: number, y: number) => void;
      autoTable: (opts: Record<string, unknown>) => void;
      save: (filename: string) => void;
    };
    doc.text("Transporte de Material Radiactivo - Reporte", 40, 30);
    const head = [["Fecha", "N", "IT", "Contacto", "1m", "Vehiculo", "Material", "Actividad (mCi)", "OPR", "Alertas"]];
    const body = shipments.map((s) => {
      const act = activityOf(s);
      return [
        String(s.transportDate).slice(0, 10),
        String(s.correlativeNumber),
        s.itValue !== null ? String(s.itValue) : "",
        s.doseContact !== null ? String(s.doseContact) : "",
        s.dose1m !== null ? String(s.dose1m) : "",
        s.doseVehicle !== null ? String(s.doseVehicle) : "",
        MATERIAL_LABELS[s.materialCode] || s.materialCode,
        act !== null && act !== undefined ? Number(act).toFixed(2) : "",
        s.oprName || "",
        s.alerts.map((a) => ALERT_LABELS[a] || a).join(", "),
      ];
    });
    doc.autoTable({ head, body, startY: 45, styles: { fontSize: 7 }, headStyles: { fillColor: [0, 116, 129] } });
    doc.save("transporte-material-radiactivo-" + new Date().toISOString().slice(0, 10) + ".pdf");
  }

  async function generateShipmentPdf(r: NormalizedShipment, mode: "preview" | "download" = "download") {
    const { jsPDF } = await import("jspdf");
    const QRCode = (await import("qrcode")).default;
    const url = window.location.origin + "/transport/envios?shipment=" + r.id;
    const qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 220 });
    const doc = new jsPDF({ unit: "pt" }) as unknown as {
      setFontSize: (n: number) => void;
      text: (t: string, x: number, y: number) => void;
      addImage: (data: string, format: string, x: number, y: number, w: number, h: number) => void;
      line: (x1: number, y1: number, x2: number, y2: number) => void;
      save: (filename: string) => void;
      output: (type: string) => string;
    };
    doc.setFontSize(14);
    doc.text("Formulario de Transporte de Material Radiactivo", 40, 40);
    doc.setFontSize(10);
    let y = 75;
    const line = (label: string, value: string) => {
      doc.text(label + ":", 40, y);
      doc.text(value, 230, y);
      y += 18;
    };
    line("N de Transporte", String(r.correlativeNumber));
    line("Fecha", String(r.transportDate).slice(0, 10));
    line("Indice de Transporte (IT)", r.itValue !== null ? String(r.itValue) : "-");
    line("Contacto con el bulto (uSv/h)", r.doseContact !== null ? String(r.doseContact) : "-");
    line("A 1 metro del bulto (uSv/h)", r.dose1m !== null ? String(r.dose1m) : "-");
    line("Contacto con el vehiculo (uSv/h)", r.doseVehicle !== null ? String(r.doseVehicle) : "-");
    line("Material transportado", MATERIAL_LABELS[r.materialCode] || r.materialCode);
    const activity = activityOf(r);
    line("Actividad (mCi)", activity !== null && activity !== undefined ? Number(activity).toFixed(2) : "-");
    line("Uso de Dosimetro", r.signageDosimeter ? "Si" : "No");
    line("Senal RADIACTIVO 7", r.signageRadiactivo7 ? "Si" : "No");
    line("Panel NU 2915", r.signageNu2915 ? "Si" : "No");
    line("Conductor", r.driverName || "-");
    line("OPR responsable", r.oprName || "-");

    doc.addImage(qrDataUrl, "PNG", 430, 60, 100, 100);
    doc.setFontSize(8);
    doc.text("Escanee para verificar en la plataforma", 415, 172);

    y += 30;
    doc.line(40, y + 40, 220, y + 40);
    doc.text("Firma Conductor", 40, y + 55);
    doc.line(300, y + 40, 480, y + 40);
    doc.text("Firma OPR", 300, y + 55);

    if (mode === "preview") {
    window.open(doc.output("bloburl") as unknown as string, "_blank");
  } else {
    doc.save("transporte-" + r.correlativeNumber + "-" + String(r.transportDate).slice(0, 10) + ".pdf");
  }
  }

  const filtrosActivos: { key: string; label: string; quitar: () => void }[] = [
    material ? { key: "material", label: materialInfo(material).corto, quitar: () => setMaterial("") } : null,
    opr ? { key: "opr", label: `OPR: ${opr}`, quitar: () => setOpr("") } : null,
    day ? { key: "day", label: `Día ${day}`, quitar: () => setDay("") } : null,
    month ? { key: "month", label: `Mes ${month}`, quitar: () => setMonth("") } : null,
    year ? { key: "year", label: `Año ${year}`, quitar: () => setYear("") } : null,
    dateFrom ? { key: "from", label: `Desde ${fechaCorta(dateFrom)}`, quitar: () => setDateFrom("") } : null,
    dateTo ? { key: "to", label: `Hasta ${fechaCorta(dateTo)}`, quitar: () => setDateTo("") } : null,
  ].filter(Boolean) as { key: string; label: string; quitar: () => void }[];
  const hayFiltros = filtrosActivos.length > 0 || search.trim() !== "";
  const nFiltrosPanel = filtrosActivos.filter((f) => f.key !== "material").length;

  function limpiarFiltros() {
    setSearch("");
    setMaterial("");
    setOpr("");
    setDay("");
    setMonth("");
    setYear("");
    setDateFrom("");
    setDateTo("");
  }

  const campo = "w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Registro de envíos</h2>
          <p className="text-sm text-muted-foreground">Mediciones, material, señalización y personal de cada envío, agrupados por día.</p>
        </div>
        <button
          onClick={() => openNew()}
          className="flex items-center gap-2 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent/90"
        >
          <Plus size={16} /> Nuevo envío
        </button>
      </div>

      {/* Barra de herramientas: búsqueda, material, filtros y exportar */}
      <div className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-2 p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por N°, fecha, IT, conductor u OPR"
              aria-label="Buscar envíos"
              className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-2 text-sm text-foreground"
            />
          </div>
          <select
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            aria-label="Material"
            className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
          >
            <option value="">Todos los materiales</option>
            {radionuclides.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setVerFiltros((v) => !v)}
            aria-expanded={verFiltros}
            className={
              "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm " +
              (verFiltros || nFiltrosPanel ? "border-accent text-accent" : "border-border text-foreground hover:bg-background")
            }
          >
            <SlidersHorizontal size={14} /> Filtros
            {nFiltrosPanel > 0 && (
              <span className="rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-foreground">{nFiltrosPanel}</span>
            )}
          </button>
          <details className="relative" ref={exportRef}>
            <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm text-foreground hover:bg-background [&::-webkit-details-marker]:hidden">
              <Download size={14} /> Exportar <ChevronDown size={13} />
            </summary>
            <div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-md border border-border bg-surface shadow-lg">
              {([
                ["Excel (.xlsx)", FileSpreadsheet, exportExcel],
                ["CSV", Download, exportCsv],
                ["PDF", FileText, exportPdf],
              ] as [string, typeof Download, () => void][]).map(([label, Icono, fn]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    fn();
                    exportRef.current?.removeAttribute("open");
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-background"
                >
                  <Icono size={14} className="text-muted-foreground" /> {label}
                </button>
              ))}
            </div>
          </details>
        </div>

        {verFiltros && (
          <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-3 lg:grid-cols-6">
            <label className="text-xs text-muted-foreground">
              OPR
              <input value={opr} onChange={(e) => setOpr(e.target.value)} placeholder="Nombre" className={campo + " mt-1"} />
            </label>
            <label className="text-xs text-muted-foreground">
              Desde
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={campo + " mt-1"} />
            </label>
            <label className="text-xs text-muted-foreground">
              Hasta
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={campo + " mt-1"} />
            </label>
            <label className="text-xs text-muted-foreground">
              Día
              <input type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} className={campo + " mt-1"} />
            </label>
            <label className="text-xs text-muted-foreground">
              Mes
              <input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(e.target.value)} className={campo + " mt-1"} />
            </label>
            <label className="text-xs text-muted-foreground">
              Año
              <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className={campo + " mt-1"} />
            </label>
          </div>
        )}

        {filtrosActivos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-3 py-2">
            {filtrosActivos.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={f.quitar}
                className="flex items-center gap-1 rounded-full border border-accent/30 bg-accent-subtle px-2.5 py-0.5 text-xs text-accent hover:border-accent"
                aria-label={`Quitar filtro ${f.label}`}
              >
                {f.label} <X size={12} />
              </button>
            ))}
            <button type="button" onClick={limpiarFiltros} className="ml-1 text-xs text-muted-foreground underline hover:text-foreground">
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {loading
          ? "Cargando envíos…"
          : `${shipments.length} envío${shipments.length !== 1 ? "s" : ""} en ${grouped.length} día${grouped.length !== 1 ? "s" : ""}`}
      </p>

      {/* Teléfono: una tarjeta por envío, agrupadas por día */}
      <div className="space-y-3 md:hidden">
        {loading && shipments.length === 0 && <div className="h-24 animate-pulse rounded-lg bg-muted" />}
        {!loading && grouped.length === 0 && (
          <div className="rounded-lg border border-border bg-surface p-6 text-center text-sm">
            {hayFiltros ? (
              <>
                <p className="font-medium">Ningún envío coincide con la búsqueda o los filtros.</p>
                <button type="button" onClick={limpiarFiltros} className="mt-3 rounded-md border border-border px-3 py-1.5">Limpiar filtros</button>
              </>
            ) : (
              <p className="font-medium">Aún no hay envíos registrados.</p>
            )}
          </div>
        )}
        {grouped.map(([date, records]) => (
          <section key={date} className="overflow-hidden rounded-lg border border-border bg-surface">
            <header className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/50 px-3 py-2">
              <span className="text-sm font-semibold">{fechaLarga(date)}</span>
              <span className="text-xs text-muted-foreground">{records.length} envío{records.length !== 1 ? "s" : ""}</span>
              <span className="ml-auto flex items-center gap-1.5">
                <DispatchDocButton
                  date={date}
                  actorEmail={actorEmail}
                  adjunta={fechasConGuia.has(date)}
                  onAdjunta={(f) => setFechasConGuia((prev) => new Set(prev).add(f))}
                />
                <button onClick={() => openNew(date)} className="rounded border border-border bg-surface p-1.5" aria-label={`Agregar envío el ${fechaLarga(date)}`}>
                  <Plus size={13} />
                </button>
              </span>
            </header>
            <ul className="divide-y divide-border/60">
              {records.map((r) => {
                const info = materialInfo(r.materialCode);
                const activity = activityOf(r);
                return (
                  <li key={r.id} className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">N° {r.correlativeNumber}</span>
                      <span className="h-2 w-2 rounded-full" style={{ background: info.color }} aria-hidden />
                      <span className="text-sm">{info.corto}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{activity != null ? `${num(activity)} mCi` : ""}</span>
                      <button onClick={() => openEdit(r)} className="ml-auto rounded border border-border px-2 py-0.5 text-xs">Editar</button>
                    </div>
                    <dl className="mt-2 grid grid-cols-4 gap-1 text-center text-xs">
                      {([
                        ["IT", r.itValue, false],
                        ["Contacto", r.doseContact, false],
                        ["1 m", r.dose1m, r.dose1m !== null && r.dose1m > 100],
                        ["Vehículo", r.doseVehicle, r.doseVehicle !== null && r.doseVehicle > 2000],
                      ] as [string, number | null, boolean][]).map(([k, v, mal]) => (
                        <div key={k} className="rounded bg-background py-1">
                          <dt className="text-[10px] text-muted-foreground">{k}</dt>
                          <dd className={"tabular-nums " + (mal ? "font-semibold text-danger" : "text-foreground")}>{num(v)}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-1.5 text-xs">
                      {r.alerts.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 size={13} /> Conforme</span>
                      ) : (
                        <span className="text-danger">{r.alerts.map((a) => ALERT_LABELS[a] || a).join(", ")}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block">
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-14" />
            <col />
            <col className="w-16" />
            <col className="w-[4.75rem]" />
            <col className="w-[4.75rem]" />
            <col className="w-[4.75rem]" />
            <col className="hidden w-48 lg:table-column" />
            <col className="w-44" />
            <col className="w-[7.5rem]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-surface-elevated text-xs text-muted-foreground">
            <tr>
              <th scope="col" rowSpan={2} className="border-b border-border px-3 py-2 font-medium">N°</th>
              <th scope="col" rowSpan={2} className="border-b border-border px-3 py-2 font-medium">Material y actividad</th>
              <th scope="col" rowSpan={2} className="border-b border-border px-3 py-2 text-right font-medium">IT</th>
              <th scope="colgroup" colSpan={3} className="border-b border-l border-border px-3 pb-1 pt-2 text-center font-medium">
                Tasa de dosis (µSv/h)
              </th>
              <th scope="col" rowSpan={2} className="hidden border-b border-l border-border px-3 py-2 font-medium lg:table-cell">Personal</th>
              <th scope="col" rowSpan={2} className="border-b border-border px-3 py-2 font-medium">Estado</th>
              <th scope="col" rowSpan={2} className="border-b border-border px-3 py-2 text-right font-medium">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
            <tr>
              <th scope="col" className="border-b border-l border-border px-3 pb-2 text-right font-normal">Contacto</th>
              <th scope="col" className="border-b border-border px-3 pb-2 text-right font-normal">1 m</th>
              <th scope="col" className="border-b border-border px-3 pb-2 text-right font-normal">Vehículo</th>
            </tr>
          </thead>

          {loading && shipments.length === 0 && (
            <tbody>
              {Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-border/60">
                  {Array.from({ length: 9 }).map((__, j) => (
                    <td key={j} className={"px-3 py-3 " + (j === 6 ? "hidden lg:table-cell" : "")}>
                      <div className="h-3 animate-pulse rounded bg-muted" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}

          {!loading && grouped.length === 0 && (
            <tbody>
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center">
                  {hayFiltros ? (
                    <>
                      <p className="font-medium text-foreground">Ningún envío coincide con la búsqueda o los filtros.</p>
                      <button type="button" onClick={limpiarFiltros} className="mt-3 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-background">
                        Limpiar filtros
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-foreground">Aún no hay envíos registrados.</p>
                      <p className="mt-1 text-sm text-muted-foreground">Cada envío aparece aquí con sus mediciones, agrupado por día.</p>
                      <button type="button" onClick={() => openNew()} className="mt-3 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground">
                        Registrar el primer envío
                      </button>
                    </>
                  )}
                </td>
              </tr>
            </tbody>
          )}

          {grouped.map(([date, records]) => {
            const sinObs = records.filter((r) => r.alerts.length === 0).length;
            return (
              <tbody key={date} className={loading ? "opacity-60" : undefined}>
                <tr className="border-b border-border bg-muted/50">
                  <th scope="rowgroup" colSpan={9} className="px-3 py-2 text-left font-normal">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="font-semibold text-foreground">{fechaLarga(date)}</span>
                      <span className="text-xs text-muted-foreground">
                        {records.length} envío{records.length !== 1 ? "s" : ""}
                        {sinObs < records.length ? `, ${records.length - sinObs} con observaciones` : ""}
                      </span>
                      <span className="ml-auto flex items-center gap-1.5">
                        <DispatchDocButton
                          key={date}
                          date={date}
                          actorEmail={actorEmail}
                          adjunta={fechasConGuia.has(date)}
                          onAdjunta={(f) => setFechasConGuia((prev) => new Set(prev).add(f))}
                        />
                        <button
                          onClick={() => openNew(date)}
                          className="flex items-center gap-1 rounded border border-border bg-surface px-2 py-1 text-xs text-foreground hover:border-accent"
                        >
                          <Plus size={12} /> Agregar envío
                        </button>
                      </span>
                    </div>
                  </th>
                </tr>
                {records.map((r) => {
                  const info = materialInfo(r.materialCode);
                  const activity = activityOf(r);
                  const capsulas = r.materialCode === "I131" ? r.i131Activities.filter((a) => a.activityMci != null) : [];
                  const sobre1m = r.dose1m !== null && r.dose1m > 100;
                  const sobreVeh = r.doseVehicle !== null && r.doseVehicle > 2000;
                  return (
                    <tr key={r.id} className="border-b border-border/60 last:border-b-0 hover:bg-background/60">
                      <td className="px-3 py-2.5 font-semibold tabular-nums text-foreground">{r.correlativeNumber}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: info.color }} aria-hidden />
                          <span className="truncate font-medium text-foreground">{info.corto}</span>
                        </div>
                        <div className="mt-0.5 truncate pl-[18px] text-xs text-muted-foreground tabular-nums">
                          {activity != null ? `${num(activity)} mCi` : "Sin actividad"}
                          {capsulas.length > 1 ? `, ${capsulas.length} cápsulas (${capsulas.map((c) => num(c.activityMci)).join(" + ")})` : capsulas.length === 1 ? ", 1 cápsula" : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-foreground">{num(r.itValue)}</td>
                      <td className="border-l border-border/60 px-3 py-2.5 text-right tabular-nums text-foreground">{num(r.doseContact)}</td>
                      <td className={"px-3 py-2.5 text-right tabular-nums " + (sobre1m ? "font-semibold text-danger" : "text-foreground")}>{num(r.dose1m)}</td>
                      <td className={"px-3 py-2.5 text-right tabular-nums " + (sobreVeh ? "font-semibold text-danger" : "text-foreground")}>{num(r.doseVehicle)}</td>
                      <td className="hidden border-l border-border/60 px-3 py-2.5 text-xs lg:table-cell">
                        <div className="truncate" title={r.oprName || undefined}>
                          <span className="text-muted-foreground">OPR </span>
                          <span className={r.oprName ? "text-foreground" : "text-danger"}>{r.oprName || "sin registrar"}</span>
                        </div>
                        <div className="truncate" title={r.driverName || undefined}>
                          <span className="text-muted-foreground">Conductor </span>
                          {r.driverName ? (
                            <Link href={"/transport/drivers/" + encodeURIComponent(r.driverName)} className="text-foreground hover:text-accent hover:underline">
                              {r.driverName}
                            </Link>
                          ) : (
                            <span className="text-danger">sin registrar</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {r.alerts.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                            <CheckCircle2 size={14} /> Conforme
                          </span>
                        ) : (
                          <ul className="space-y-0.5">
                            {r.alerts.map((a) => (
                              <li key={a} className="flex items-start gap-1 text-xs text-danger">
                                <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {ALERT_LABELS[a] || a}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openEdit(r)}
                            className="rounded border border-border px-2 py-1 text-xs text-foreground hover:border-accent"
                            aria-label={`Editar envío ${r.correlativeNumber}`}
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => generateShipmentPdf(r, "preview")}
                            className="rounded border border-border p-1.5 text-foreground hover:border-accent"
                            title="Ver formulario PDF"
                            aria-label={`Ver formulario PDF del envío ${r.correlativeNumber}`}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={() => generateShipmentPdf(r, "download")}
                            className="rounded border border-border p-1.5 text-foreground hover:border-accent"
                            title="Descargar formulario PDF"
                            aria-label={`Descargar formulario PDF del envío ${r.correlativeNumber}`}
                          >
                            <Download size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>

      <ShipmentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
        radionuclides={radionuclides}
        editing={editing}
        defaultDate={defaultDate}
        actorEmail={actorEmail}
      />
    </div>
  );
}
