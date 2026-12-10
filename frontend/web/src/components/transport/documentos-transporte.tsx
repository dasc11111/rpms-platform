"use client";

/**
 * Documentos PDF de Transporte de material radiactivo, con vista previa y descarga:
 *
 * - <DocumentosTransporte>  panel con la autorización CCHEN de transporte, el MPRO
 *                           y el Manual de Transporte.
 * - <AutorizacionDesempenoPdf> la autorización de desempeño de un conductor u OPR,
 *                           compacta para usar en una fila de tabla.
 *
 * El MPRO, el Manual y las autorizaciones de desempeño se guardan en module_pdfs
 * (module "transport"); la autorización CCHEN sigue en su tabla propia
 * (transport_authorization_documents). Los archivos suben directo a Vercel Blob,
 * así que no hay límite de 4,5 MB.
 */

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Download, Eye, FileText, Loader2, ShieldCheck, Upload } from "lucide-react";
import { PdfUrlPreviewModal, isPdfFile, pdfDocUrl, uploadPdfDocs, type PdfDoc } from "@/components/ui/pdf-docs";
import { cn } from "@/lib/utils";

const MODULO = "transport";

function fechaCorta(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-CL", { day: "2-digit", month: "short", year: "numeric" });
}

function tamano(b: number | string | null | undefined) {
  const n = Number(b ?? 0);
  if (!n) return "";
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Último documento de un tipo en module_pdfs, con subida que agrega una versión nueva. */
function useDocumentoVigente(ownerType: string, ownerId: string) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [versiones, setVersiones] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const q = new URLSearchParams({ module: MODULO, ownerType, ownerId });
      const res = await fetch(`/api/module-pdfs?${q}`);
      const json = await res.json();
      const lista = (json.documents ?? []) as PdfDoc[];
      setDoc(lista[0] ?? null);
      setVersiones(lista.length);
    } catch {
      setError("No se pudo cargar el documento.");
    } finally {
      setCargando(false);
    }
  }, [ownerType, ownerId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const subir = useCallback(
    async (file: File, uploadedBy?: string) => {
      if (!isPdfFile(file)) {
        setError("Solo se aceptan archivos PDF.");
        return;
      }
      setError(null);
      setSubiendo(true);
      try {
        await uploadPdfDocs({ module: MODULO, ownerType, ownerId, files: [file], uploadedBy });
        await cargar();
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo subir el archivo.");
      } finally {
        setSubiendo(false);
      }
    },
    [ownerType, ownerId, cargar],
  );

  return { doc, versiones, cargando, subiendo, error, subir };
}

/* ───────────────────────────── Tarjeta de documento ───────────────────────────── */

function TarjetaDocumento({
  icono,
  titulo,
  descripcion,
  archivo,
  detalle,
  verUrl,
  descargarUrl,
  accion,
  cargando,
  error,
  vacio,
}: {
  icono: React.ReactNode;
  titulo: string;
  descripcion: string;
  archivo: string | null;
  detalle?: string;
  verUrl: string | null;
  descargarUrl: string | null;
  accion: React.ReactNode;
  cargando: boolean;
  error?: string | null;
  vacio: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div className="flex flex-col rounded-lg border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-accent">{icono}</span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{titulo}</h3>
          <p className="text-xs text-muted-foreground">{descripcion}</p>
        </div>
      </div>

      <div className="mt-3 flex-1">
        {cargando ? (
          <p className="text-xs text-muted-foreground">Cargando…</p>
        ) : archivo ? (
          <button
            type="button"
            onClick={() => verUrl && setVer(true)}
            className="flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-left hover:border-accent"
            title="Vista previa"
          >
            <FileText className="h-4 w-4 shrink-0 text-danger" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-foreground">{archivo}</span>
              {detalle ? <span className="block truncate text-[11px] text-muted-foreground">{detalle}</span> : null}
            </span>
          </button>
        ) : (
          <p className="rounded-md border border-dashed border-border px-2.5 py-2 text-xs text-muted-foreground">{vacio}</p>
        )}
        {error ? <p className="mt-1.5 text-xs text-danger">{error}</p> : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {verUrl ? (
          <button
            type="button"
            onClick={() => setVer(true)}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"
          >
            <Eye className="h-3.5 w-3.5" /> Vista previa
          </button>
        ) : null}
        {descargarUrl ? (
          <a href={descargarUrl} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted">
            <Download className="h-3.5 w-3.5" /> Descargar
          </a>
        ) : null}
        <span className="ml-auto">{accion}</span>
      </div>

      {ver && verUrl && descargarUrl && archivo ? (
        <PdfUrlPreviewModal title={archivo} src={verUrl} downloadHref={descargarUrl} onClose={() => setVer(false)} />
      ) : null}
    </div>
  );
}

function BotonCargar({
  tiene,
  subiendo,
  onArchivo,
  etiqueta,
}: {
  tiene: boolean;
  subiendo: boolean;
  onArchivo: (f: File) => void;
  etiqueta?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={subiendo}
        onClick={() => ref.current?.click()}
        className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50"
      >
        {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
        {subiendo ? "Subiendo…" : etiqueta ?? (tiene ? "Reemplazar PDF" : "Cargar PDF")}
      </button>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onArchivo(f);
          e.target.value = "";
        }}
      />
    </>
  );
}

/** Documento del programa (MPRO, Manual): siempre se muestra la última versión cargada. */
function DocumentoPrograma({
  ownerType,
  titulo,
  descripcion,
  icono,
  uploadedBy,
}: {
  ownerType: string;
  titulo: string;
  descripcion: string;
  icono: React.ReactNode;
  uploadedBy?: string;
}) {
  const d = useDocumentoVigente(ownerType, "programa");
  const detalle = d.doc
    ? [tamano(d.doc.size_bytes), d.doc.uploaded_at ? `cargado el ${fechaCorta(d.doc.uploaded_at)}` : "", d.versiones > 1 ? `versión ${d.versiones}` : ""]
        .filter(Boolean)
        .join(", ")
    : undefined;
  return (
    <TarjetaDocumento
      icono={icono}
      titulo={titulo}
      descripcion={descripcion}
      archivo={d.doc?.original_name ?? null}
      detalle={detalle}
      verUrl={d.doc ? pdfDocUrl(d.doc.id) : null}
      descargarUrl={d.doc ? pdfDocUrl(d.doc.id, true) : null}
      cargando={d.cargando}
      error={d.error}
      vacio="Aún no se ha cargado el PDF."
      accion={<BotonCargar tiene={!!d.doc} subiendo={d.subiendo} onArchivo={(f) => d.subir(f, uploadedBy)} />}
    />
  );
}

type AutorizacionCchen = {
  id: number;
  number: string | null;
  expiry_date: string | null;
  file_name: string;
  size_bytes: number | null;
};

function AutorizacionTransporteDoc() {
  const [au, setAu] = useState<AutorizacionCchen | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    fetch("/api/transport/authorization")
      .then((r) => r.json())
      .then((d) => setAu(d.current ?? null))
      .catch(() => {})
      .finally(() => setCargando(false));
  }, []);
  const url = (dl: boolean) => (au ? `/api/transport/authorization/${au.id}/download${dl ? "?dl=1" : ""}` : null);
  const detalle = au
    ? [au.number ? `N° ${au.number}` : "", au.expiry_date ? `vence el ${fechaCorta(au.expiry_date)}` : ""].filter(Boolean).join(", ")
    : undefined;
  return (
    <TarjetaDocumento
      icono={<ShieldCheck className="h-5 w-5" />}
      titulo="Autorización de transporte"
      descripcion="Resolución CCHEN vigente de la instalación"
      archivo={au?.file_name ?? null}
      detalle={detalle}
      verUrl={url(false)}
      descargarUrl={url(true)}
      cargando={cargando}
      vacio="Sin autorización registrada."
      accion={
        <Link
          href="/transport/authorization"
          className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:opacity-90"
        >
          <Upload className="h-3.5 w-3.5" /> {au ? "Actualizar" : "Cargar"}
        </Link>
      }
    />
  );
}

export function DocumentosTransporte({ uploadedBy }: { uploadedBy?: string }) {
  return (
    <section className="rounded-lg border border-border bg-surface">
      <header className="border-b border-border px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">Documentos del transporte</h2>
        <p className="text-xs text-muted-foreground">Para consultarlos durante un envío o una fiscalización</p>
      </header>
      <div className="grid gap-4 p-5 md:grid-cols-3">
        <AutorizacionTransporteDoc />
        <DocumentoPrograma
          ownerType="mpro"
          titulo="MPRO"
          descripcion="Documento MPRO vigente de la instalación"
          icono={<BookOpen className="h-5 w-5" />}
          uploadedBy={uploadedBy}
        />
        <DocumentoPrograma
          ownerType="manual_transporte"
          titulo="Manual de Transporte"
          descripcion="Procedimiento de transporte de material radiactivo"
          icono={<FileText className="h-5 w-5" />}
          uploadedBy={uploadedBy}
        />
      </div>
    </section>
  );
}

/* ─────────────────── Autorización de desempeño (conductor / OPR) ─────────────────── */

export function AutorizacionDesempenoPdf({
  tipo,
  id,
  nombre,
  className,
}: {
  tipo: "conductor" | "opr";
  id: number;
  nombre: string;
  className?: string;
}) {
  const d = useDocumentoVigente(tipo === "conductor" ? "driver_authorization" : "opr_authorization", String(id));
  const [ver, setVer] = useState(false);
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {d.cargando ? (
        <span className="text-xs text-muted-foreground">Cargando…</span>
      ) : d.doc ? (
        <>
          <button
            type="button"
            onClick={() => setVer(true)}
            className="inline-flex max-w-[14rem] items-center gap-1 rounded-md border border-success/40 bg-success/10 px-2 py-1 text-xs text-success hover:bg-success/15"
            title={d.doc.original_name}
          >
            <Eye className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Ver autorización</span>
          </button>
          <a href={pdfDocUrl(d.doc.id, true)} className="rounded-md border border-border p-1 hover:bg-muted" title="Descargar">
            <Download className="h-3.5 w-3.5" />
          </a>
        </>
      ) : (
        <span className="text-xs text-muted-foreground">Sin PDF</span>
      )}
      <BotonCargar tiene={!!d.doc} subiendo={d.subiendo} onArchivo={(f) => d.subir(f)} etiqueta={d.doc ? "Reemplazar" : "Cargar PDF"} />
      {d.error ? <span className="w-full text-xs text-danger">{d.error}</span> : null}
      {ver && d.doc ? (
        <PdfUrlPreviewModal
          title={`Autorización de desempeño de ${nombre}`}
          src={pdfDocUrl(d.doc.id)}
          downloadHref={pdfDocUrl(d.doc.id, true)}
          onClose={() => setVer(false)}
        />
      ) : null}
    </div>
  );
}
