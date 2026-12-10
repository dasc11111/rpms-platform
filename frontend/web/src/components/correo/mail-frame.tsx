"use client";

/**
 * Muestra el HTML de un correo aislado en un iframe sin scripts (sandbox).
 * Los enlaces se abren en una pestaña nueva y la altura se ajusta al contenido.
 */
import { useEffect, useRef, useState } from "react";

const RESET = `<style>
  html,body{margin:0;padding:0;background:#fff;color:#10232b;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;overflow-wrap:anywhere}
  body{padding:2px 2px 8px}
  img{max-width:100%;height:auto}
  table{max-width:100%}
  pre{white-space:pre-wrap}
  a{color:#007481}
  blockquote{margin:6px 0 0 0;padding-left:12px;border-left:3px solid #c9d6dc;color:#34505d}
</style><base target="_blank">`;

function escapeText(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function textToHtml(text: string) {
  const linked = escapeText(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  // Las líneas citadas ("> ...") se muestran atenuadas, como en Gmail.
  const lines = linked.split("\n").map((l) => (/^&gt;/.test(l) ? `<span style="color:#5b6f78">${l}</span>` : l));
  return `<div style="white-space:pre-wrap">${lines.join("\n")}</div>`;
}

export function MailFrame({ html, text, title }: { html: string; text: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(120);
  const doc = `<!doctype html><html><head><meta charset="utf-8">${RESET}</head><body>${html || textToHtml(text || "")}</body></html>`;

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let ro: ResizeObserver | null = null;
    const measure = () => {
      const d = frame.contentDocument;
      if (!d?.body) return;
      setHeight(Math.min(Math.max(d.documentElement.scrollHeight, d.body.scrollHeight, 60) + 4, 20000));
    };
    const onLoad = () => {
      measure();
      const d = frame.contentDocument;
      if (d?.body && "ResizeObserver" in window) {
        ro = new ResizeObserver(measure);
        ro.observe(d.body);
      }
      // Las imágenes remotas cambian la altura cuando terminan de cargar.
      d?.querySelectorAll("img").forEach((img) => img.addEventListener("load", measure));
    };
    frame.addEventListener("load", onLoad);
    return () => {
      frame.removeEventListener("load", onLoad);
      ro?.disconnect();
    };
  }, [doc]);

  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={doc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      className="block w-full border-0"
      style={{ height }}
    />
  );
}
