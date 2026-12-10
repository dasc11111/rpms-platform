"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Download, FileSpreadsheet, FileText, Eye } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { downloadCsv } from "@/lib/csv";
import { DispatchDocButton } from "@/components/transport/dispatch-doc-button";
import { ShipmentModal, type RadionuclideDef, type ShipmentRecord } from "@/components/transport/shipment-modal";

const MATERIAL_LABELS: Record<string, string> = {
  MO_TC99: "Generador Mo-99/Tc-99m",
  I131: "I-131",
};

const ALERT_LABELS: Record<string, string> = {
  dose_1m_exceeded: "Supera limite 1m",
  dose_vehicle_exceeded: "Supera limite vehiculo",
  missing_dosimeter: "Sin dosimetro",
  missing_radiactivo7: "Sin senal Radiactivo 7",
  missing_nu2915: "Sin panel NU 2915",
  missing_driver: "Sin conductor",
  missing_opr: "Sin OPR",
};

type NormalizedShipment = ShipmentRecord & { alerts: string[] };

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Registro de envíos</h2>
          <p className="text-sm text-muted-foreground">Registro diario por envío: mediciones (IT, contacto, 1 m, vehículo), material, señalización, OPR y conductor.</p>
        </div>
        <button
          onClick={() => openNew()}
          className="flex items-center gap-2 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent/90"
        >
          <Plus size={16} /> Nuevo envío
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por fecha, N, IT, conductor, OPR..."
            className="w-full rounded border border-border bg-background py-1.5 pl-7 pr-2 text-sm text-foreground"
          />
        </div>
        <select
          value={material}
          onChange={(e) => setMaterial(e.target.value)}
          className="rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        >
          <option value="">Todos los materiales</option>
          {radionuclides.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
        <input
          value={opr}
          onChange={(e) => setOpr(e.target.value)}
          placeholder="OPR"
          className="w-28 rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        />
        <input
          type="number"
          min={1}
          max={31}
          value={day}
          onChange={(e) => setDay(e.target.value)}
          placeholder="Día"
          className="w-16 rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        />
        <input
          type="number"
          min={1}
          max={12}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          placeholder="Mes"
          className="w-16 rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        />
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          placeholder="Año"
          className="w-20 rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        />
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded border border-border bg-background px-2 py-1.5 text-sm text-foreground"
        />
        <button
          onClick={exportCsv}
          className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-xs text-foreground hover:bg-background"
        >
          <Download size={12} /> CSV
        </button>
        <button
          onClick={exportExcel}
          className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-xs text-foreground hover:bg-background"
        >
          <FileSpreadsheet size={12} /> Excel
        </button>
        <button
          onClick={exportPdf}
          className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-xs text-foreground hover:bg-background"
        >
          <FileText size={12} /> PDF
        </button>
      </div>

      <div className="space-y-4">
        {loading && <p className="text-sm text-muted-foreground">Cargando...</p>}
        {!loading && grouped.length === 0 && (
          <p className="rounded border border-border bg-surface p-4 text-sm text-muted-foreground">
            No hay transportes registrados con los filtros seleccionados.
          </p>
        )}
        {grouped.map(([date, records]) => (
          <div key={date} className="rounded-lg border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">{date}</h3>
                <span className="rounded bg-background px-2 py-0.5 text-xs text-muted-foreground">
                  {records.length} transporte{records.length !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <DispatchDocButton
                  key={date}
                  date={date}
                  actorEmail={actorEmail}
                  adjunta={fechasConGuia.has(date)}
                  onAdjunta={(f) => setFechasConGuia((prev) => new Set(prev).add(f))}
                />
                <button
                  onClick={() => openNew(date)}
                  className="flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-foreground hover:bg-background"
                >
                  <Plus size={12} /> Agregar transporte
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="p-2">N</th>
                    <th className="p-2">IT</th>
                    <th className="p-2">Contacto</th>
                    <th className="p-2">1m</th>
                    <th className="p-2">Vehiculo</th>
                    <th className="p-2">Material</th>
                    <th className="p-2">Actividad (mCi)</th>
                    <th className="p-2">Conductor</th>
                    <th className="p-2">OPR</th>
                    <th className="p-2">Alertas</th>
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    const activity = activityOf(r);
                    return (
                      <tr key={r.id} className="border-b border-border/50">
                        <td className="p-2 text-foreground">{r.correlativeNumber}</td>
                        <td className="p-2 text-foreground">{r.itValue ?? "-"}</td>
                        <td className="p-2 text-foreground">{r.doseContact ?? "-"}</td>
                        <td className={"p-2 " + (r.dose1m !== null && r.dose1m > 100 ? "font-bold text-danger" : "text-foreground")}>
                          {r.dose1m ?? "-"}
                        </td>
                        <td
                          className={
                            "p-2 " + (r.doseVehicle !== null && r.doseVehicle > 2000 ? "font-bold text-danger" : "text-foreground")
                          }
                        >
                          {r.doseVehicle ?? "-"}
                        </td>
                        <td className="p-2">
                          <span className="rounded bg-background px-2 py-0.5 text-foreground">
                            {MATERIAL_LABELS[r.materialCode] || r.materialCode}
                          </span>
                        </td>
                        <td className="p-2 text-foreground">
                          {activity !== null && activity !== undefined ? Number(activity).toFixed(2) : "-"}
                        </td>
                        <td className="p-2 text-foreground">
                          {r.driverName ? (
                            <Link
                              href={"/transport/drivers/" + encodeURIComponent(r.driverName)}
                              className="underline decoration-dotted hover:text-accent"
                            >
                              {r.driverName}
                            </Link>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="p-2 text-foreground">{r.oprName || "-"}</td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-1">
                            {r.alerts.map((a) => (
                              <span key={a} className="rounded bg-danger/10 px-1.5 py-0.5 text-[10px] text-danger">
                                {ALERT_LABELS[a] || a}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-2">
                          <div className="flex gap-1">
                            <button
                              onClick={() => openEdit(r)}
                              className="rounded border border-border px-2 py-1 text-foreground hover:bg-background"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => generateShipmentPdf(r, "preview")}
                              className="rounded border border-border px-2 py-1 text-foreground hover:bg-background"
                              title="Vista previa"
                            >
                              <Eye size={12} />
                            </button>
                            <button
                              onClick={() => generateShipmentPdf(r, "download")}
                              className="rounded border border-border px-2 py-1 text-foreground hover:bg-background"
                              title="Descargar guia"
                            >
                              <Download size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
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
