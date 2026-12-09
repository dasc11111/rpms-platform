"use client";

/**
 * QR de los EPP: lector con la cámara (BarcodeDetector o jsQR), ingreso
 * manual o con lector USB, y etiquetas QR propias para imprimir.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { Camera, CameraOff, Printer, QrCode, ScanLine } from "lucide-react";
import { Dialogo, BotonPrimario, BotonSecundario, inputCls } from "@/components/residuos/residuos-formularios";
import { tipoEpp, urlQr, num, type ItemEpp } from "@/lib/epp-radiologico";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/** Lee un QR con la cámara trasera. Devuelve el texto leído una sola vez. */
function LectorCamara({ onLeido }: { onLeido: (texto: string) => void }) {
  const video = React.useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = React.useState<"iniciando" | "leyendo" | "error">("iniciando");
  const [mensaje, setMensaje] = React.useState("");
  const leido = React.useRef(false);
  const cb = React.useRef(onLeido);
  cb.current = onLeido;

  React.useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let vivo = true;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const detector: Detector | null = BD ? new BD({ formats: ["qr_code"] }) : null;

    async function ciclo() {
      if (!vivo || leido.current) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        let texto: string | null = null;
        try {
          if (detector) {
            const r = await detector.detect(v);
            texto = r[0]?.rawValue ?? null;
          } else if (ctx) {
            const w = Math.min(640, v.videoWidth);
            const h = Math.round((v.videoHeight / v.videoWidth) * w);
            canvas.width = w; canvas.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            texto = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
          }
        } catch { /* cuadro ilegible */ }
        if (texto && !leido.current) {
          leido.current = true;
          if (navigator.vibrate) navigator.vibrate(80);
          cb.current(texto);
          return;
        }
      }
      raf = window.setTimeout(() => requestAnimationFrame(ciclo), detector ? 120 : 200) as unknown as number;
    }

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite usar la cámara.");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (!vivo) { stream.getTracks().forEach((t) => t.stop()); return; }
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play().catch(() => undefined);
        }
        setEstado("leyendo");
        ciclo();
      } catch (e) {
        setEstado("error");
        const m = (e as Error).name === "NotAllowedError" ? "Se negó el permiso para usar la cámara. Puede escribir el código o usar un lector USB." : (e as Error).message || "No se pudo abrir la cámara.";
        setMensaje(m);
      }
    })();
    return () => {
      vivo = false;
      clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-lg bg-[#0b2b33]">
      <video ref={video} playsInline muted className="aspect-[4/3] w-full object-cover" />
      {estado === "leyendo" ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative h-[58%] aspect-square rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
            <ScanLine className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 animate-pulse text-white/80" />
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white/90">
          {estado === "error" ? <CameraOff className="h-8 w-8" /> : <Camera className="h-8 w-8 animate-pulse" />}
          <p>{estado === "error" ? mensaje : "Abriendo la cámara…"}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Diálogo de lectura: cámara + campo de texto (sirve para lector USB, que
 * "escribe" el código y presiona Enter).
 */
export function EscanerQr({ titulo = "Escanear QR del EPP", ayuda, onLeido, onClose }: {
  titulo?: string; ayuda?: string; onLeido: (texto: string) => void; onClose: () => void;
}) {
  const [camara, setCamara] = React.useState(true);
  const [texto, setTexto] = React.useState("");
  return (
    <Dialogo titulo={titulo} subtitulo={ayuda ?? "Apunte la cámara al código o escríbalo. También funciona con un lector USB."} onClose={onClose} ancho="max-w-md">
      <div className="space-y-4">
        {camara ? <LectorCamara onLeido={onLeido} /> : null}
        <button type="button" onClick={() => setCamara((c) => !c)} className="text-xs font-medium text-accent hover:underline">
          {camara ? "Apagar cámara" : "Usar la cámara"}
        </button>
        <form onSubmit={(e) => { e.preventDefault(); if (texto.trim()) onLeido(texto.trim()); }} className="flex gap-2">
          <input autoFocus={!camara} value={texto} onChange={(e) => setTexto(e.target.value)} className={inputCls} placeholder="Código QR, código del EPP o N° de serie" aria-label="Código leído" />
          <BotonPrimario type="submit" disabled={!texto.trim()}>Buscar</BotonPrimario>
        </form>
      </div>
    </Dialogo>
  );
}

/* ───────────── Etiquetas QR ───────────── */

function useQr(texto: string) {
  const [src, setSrc] = React.useState<string | null>(null);
  React.useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(texto, { margin: 0, errorCorrectionLevel: "M", width: 300 }).then((u) => vivo && setSrc(u)).catch(() => setSrc(null));
    return () => { vivo = false; };
  }, [texto]);
  return src;
}

/** Etiqueta 50 × 30 mm para coser o pegar en el colgador del EPP. */
function EtiquetaEpp({ it, origen }: { it: ItemEpp; origen: string }) {
  const src = useQr(urlQr(origen, it.qr_code || it.ppe_code));
  const pb = num(it.lead_equivalent);
  return (
    <div style={{ width: "50mm", height: "30mm", boxSizing: "border-box", border: "0.3mm solid #0b2b33", borderRadius: "1.5mm", padding: "2mm", display: "flex", gap: "2mm", fontFamily: "Arial, sans-serif", color: "#0b2b33", background: "#fff", overflow: "hidden" }}>
      <div style={{ width: "24mm", height: "24mm", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {src ? <img src={src} alt="" style={{ width: "24mm", height: "24mm" }} /> : null}
      </div>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ fontSize: "5.5pt", fontWeight: 700, letterSpacing: "0.04em", color: "#007481" }}>EPP RADIOLÓGICO</div>
        <div style={{ fontSize: "12pt", fontWeight: 800, lineHeight: 1.05 }}>{it.ppe_code}</div>
        <div style={{ fontSize: "6pt", lineHeight: 1.2 }}>{tipoEpp(it.ppe_type).nombre}{pb ? ` · ${String(pb).replace(".", ",")} mm Pb` : ""}</div>
        <div style={{ fontSize: "5.5pt", lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.service || it.location || ""}</div>
        <div style={{ fontSize: "5pt", color: "#475569" }}>{it.size_category ? `Talla ${it.size_category} · ` : ""}{it.serial_number ? `S/N ${it.serial_number}` : ""}</div>
      </div>
    </div>
  );
}

export function ModalEtiquetasEpp({ items, onClose }: { items: ItemEpp[]; onClose: () => void }) {
  const [origen, setOrigen] = React.useState("");
  const [montado, setMontado] = React.useState(false);
  React.useEffect(() => { setOrigen(window.location.origin); setMontado(true); }, []);
  const css = `
    @media screen { .rpms-print-root { display: none !important; } }
    @media print {
      @page { size: A4; margin: 10mm; }
      html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
      body > *:not(.rpms-print-root) { display: none !important; }
      .rpms-print-root { display: grid !important; grid-template-columns: repeat(3, 50mm); grid-auto-rows: 30mm; gap: 6mm 8mm; justify-content: center; }
      .rpms-print-root > div { break-inside: avoid; }
    }`;
  return (
    <>
      <Dialogo titulo="Etiquetas QR" subtitulo={`${items.length} etiqueta(s) de 50 × 30 mm · hoja A4, 3 columnas`} onClose={onClose} ancho="max-w-3xl"
        pie={<>
          <BotonSecundario onClick={onClose}>Cerrar</BotonSecundario>
          <BotonPrimario onClick={() => setTimeout(() => window.print(), 300)}><Printer className="h-4 w-4" />Imprimir</BotonPrimario>
        </>}>
        <p className="mb-4 text-sm text-muted-foreground">
          Al escanear la etiqueta con la cámara del teléfono se abre la ficha del EPP en el sistema (requiere sesión iniciada).
          Si el EPP ya trae un QR del fabricante vinculado, la etiqueta codifica ese mismo valor.
        </p>
        <div className="flex flex-wrap gap-3">
          {origen ? items.map((it) => <EtiquetaEpp key={it.id} it={it} origen={origen} />) : null}
        </div>
      </Dialogo>
      {montado && origen ? createPortal(
        <div className="rpms-print-root">
          <style>{css}</style>
          {items.map((it) => <EtiquetaEpp key={it.id} it={it} origen={origen} />)}
        </div>,
        document.body,
      ) : null}
    </>
  );
}

/** Ícono pequeño que indica si el EPP tiene QR vinculado. */
export function IconoQr({ it }: { it: ItemEpp }) {
  return it.qr_code ? (
    <span title={`QR vinculado: ${it.qr_code}`} className="inline-flex items-center text-accent"><QrCode className="h-3.5 w-3.5" /></span>
  ) : null;
}
