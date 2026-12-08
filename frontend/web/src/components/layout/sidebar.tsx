"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Tag, Activity, AlertTriangle, Atom, Award, BarChart3, Beaker, Bell, Biohazard, Building2, CalendarClock, ClipboardCheck, ClipboardList, Search,
  FileText, Flame, FlaskConical, GitBranch, GraduationCap, Hammer, Home, Radiation, Radio, Recycle,
  ScanLine, Settings, ShieldAlert, ShieldCheck, Stethoscope, Syringe,
  Trash2, Truck, UserCog, Users, Warehouse, Wrench, CheckSquare, Zap, MapPin, Gauge, ArrowRightLeft, LogIn, BookOpen, TrendingDown, TrendingUp, Send, Shield, FileCheck, Mail, Clock, Package,
  PlusCircle, FileSpreadsheet, Download, Baby,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";

const NAV = [
  // ── Core ──────────────────────────────────────────────
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/dashboard", label: "Resumen Ejecutivo", icon: Gauge },
  { href: "/alerts", label: "Alertas del Sistema", icon: Bell },
  { href: "/notifications", label: "Notificaciones", icon: Bell },
  { href: "/expiries", label: "Vencimientos", icon: CalendarClock },
  { href: "/search", label: "Búsqueda Global", icon: Search },

  // ── Módulos (orden alfabético) ─────────────────────────
  { href: "/i131", label: "Administración I-131", icon: Syringe },
  { href: "/alara", label: "Programa ALARA", icon: TrendingDown },
  { href: "/waste-storage", label: "Almacenamiento Temporal", icon: Warehouse },
  { href: "/waste-storage/dashboard", label: "Almacenamiento: Dashboard", icon: BarChart3 },
  { href: "/waste-storage/export", label: "Almacenamiento: Exportar", icon: Download },
  { href: "/waste-storage/inventory", label: "Almacenamiento: Inventario", icon: Warehouse },
  { href: "/waste-storage/locations", label: "Almacenamiento: Ubicaciones", icon: MapPin },
  { href: "/waste-storage/movements", label: "Almacenamiento: Movimientos", icon: ArrowRightLeft },
  { href: "/area-monitoring", label: "Monitoreo de Área", icon: Gauge },
  { href: "/audits", label: "Auditorías Internas PR", icon: ClipboardCheck },
  { href: "/transport/authorization", label: "Autorización CCHEN Transporte", icon: FileCheck },
  { href: "/licenses", label: "Autorizaciones CCHEN", icon: FileText },
  { href: "/linac/authorizations", label: "Autorizaciones LINAC", icon: Shield },
  { href: "/blindaje", label: "Blindaje y Diseño", icon: ShieldCheck },
  { href: "/waste-calibration", label: "Calibración Detectores", icon: FlaskConical },
  { href: "/equipment-calibration", label: "Calibración y Control Calidad", icon: Gauge },
  { href: "/instruments/calibrations", label: "Calibraciones: Estado", icon: Award },
  { href: "/instruments-maintenance", label: "Calibraciones y Mantenciones", icon: Wrench },
  { href: "/capa", label: "CAPA — No Conformidades", icon: ClipboardCheck },
  { href: "/transport/radionuclides", label: "Catálogo Radionúclidos Transporte", icon: Atom },
  { href: "/radionuclides", label: "Catálogo de Radionúclidos", icon: Atom },
  { href: "/cchen-declarations", label: "Declaración Anual Dosis CCHEN", icon: Send },
  { href: "/waste-contamination-criteria", label: "Criterios Contaminación", icon: ShieldAlert },
  { href: "/waste-release-criteria", label: "Criterios Liberación", icon: Recycle },
  { href: "/linac/criteria", label: "Criterios Técnicos LINAC", icon: ShieldCheck },
  { href: "/classified-zones", label: "Zonas Clasificadas", icon: MapPin },
  { href: "/committee", label: "Comité PR — Sesiones", icon: Users },
  { href: "/compliance", label: "Cumplimiento NS-06.0", icon: ShieldAlert },
  { href: "/linac/commissioning", label: "Comisionamiento LINAC", icon: BookOpen },
  { href: "/cchen-communications", label: "Comunicaciones CCHEN", icon: Mail },
  { href: "/quality-control", label: "Control de Calidad", icon: CheckSquare },
  { href: "/zone-access", label: "Control de Acceso", icon: LogIn },
  { href: "/contractors", label: "Contratistas POE Externos", icon: Truck },
  { href: "/transport/drivers", label: "Conductores Autorizados", icon: Truck },
  { href: "/linac/baseline", label: "Datos Baseline LINAC", icon: GitBranch },
  { href: "/linac/beamdata", label: "Datos de Haz LINAC", icon: Zap },
  { href: "/dosimetry/late-returns", label: "Devueltos Fuera de Plazo", icon: Clock },
  { href: "/documents", label: "Documentos", icon: FileText },
  { href: "/dosimetry/documents", label: "Documentos Dosimetría", icon: FileText },
  { href: "/transport/dispatch-documents", label: "Documentos de Despacho", icon: FileText },
  { href: "/linac/documents", label: "Documentos LINAC", icon: FileText },
  { href: "/dosimetria", label: "Dosimetría POE", icon: Radiation },
  { href: "/dosimetry/worker-history", label: "Dosis Individual", icon: Activity },
  { href: "/public-dose", label: "Dosis a Miembros Público", icon: Users },
  { href: "/dosimeters", label: "Dosímetros", icon: Tag },
  { href: "/dosimetry/not-returned", label: "Dosímetros No Devueltos", icon: AlertTriangle },
  { href: "/personal-dosimetry", label: "Dosimetría Personal", icon: Activity },
  { href: "/internal-dosimetry", label: "Dosimetría Interna", icon: Atom },
  { href: "/encargado-pr", label: "Portal Encargado PR", icon: Shield },
  { href: "/environmental-monitoring", label: "Monitoreo Ambiental", icon: MapPin },
  { href: "/equipment", label: "Equipos Radiológicos", icon: Radio },
  { href: "/medical-exams", label: "Exámenes Médicos POE", icon: Stethoscope },
  { href: "/i131/export", label: "Exportar Registros I-131", icon: Download },
  { href: "/dosimetry/export", label: "Exportar Informe Dosis", icon: Download },
  { href: "/linac/export", label: "Exportar Datos LINAC", icon: Download },
  { href: "/contamination/export", label: "Exportar Contaminación", icon: Download },
  { href: "/waste-items", label: "Fichas de Residuos", icon: Trash2 },
  { href: "/f01-cchen", label: "Formulario F-01 CCHEN", icon: FileText },
  { href: "/sources", label: "Fuentes Radiactivas", icon: Zap },
  { href: "/radioactive-sources", label: "Fuentes Radiactivas (Normativa)", icon: Atom },
  { href: "/sealed-sources", label: "Fuentes Selladas", icon: Atom },
  { href: "/waste-management", label: "Gestión de Residuos", icon: Recycle },
  { href: "/changes", label: "Gestión de Cambios", icon: GitBranch },
  { href: "/linac/history", label: "Historial de Cambios LINAC", icon: ClipboardList },
  { href: "/indicators", label: "Indicadores Desempeño PR", icon: BarChart3 },
  { href: "/incidents", label: "Incidentes", icon: AlertTriangle },
  { href: "/linac/incidents", label: "Incidentes LINAC", icon: AlertTriangle },
  { href: "/annual-report", label: "Informe Anual Integrado", icon: FileText },
  { href: "/management-report", label: "Informe de Gestión", icon: BarChart3 },
  { href: "/dosimetry/import-quarterly", label: "Importar Planilla CCHEN", icon: FileSpreadsheet },
  { href: "/dosimetry/import-pdf", label: "Importar PDF Dosis", icon: FileText },
  { href: "/inspections", label: "Inspecciones CCHEN", icon: ShieldCheck },
  { href: "/cchen-inspections", label: "Inspecciones CCHEN (Oficial)", icon: Shield },
  { href: "/instruments", label: "Instrumentos", icon: Wrench },
  { href: "/instruments/operational-check", label: "Instrumentos: Verificación Operacional", icon: CheckSquare },
  { href: "/linac/instrument-validation", label: "Instrumentos: Validación LINAC", icon: Wrench },
  { href: "/internal-audits", label: "Auditorías Internas PR (Gestión)", icon: ClipboardCheck },
  { href: "/dosimetry/manual", label: "Ingreso Manual Dosis", icon: PlusCircle },
  { href: "/leak-tests", label: "Pruebas de Estanqueidad", icon: Beaker },
  { href: "/linac", label: "Linac / CML", icon: Zap },
  { href: "/linac/dashboard", label: "LINAC: Dashboard", icon: BarChart3 },
  { href: "/cchen-licenses", label: "Licencias CCHEN", icon: FileCheck },
  { href: "/operating-licenses", label: "Licencias de Operación CCHEN", icon: FileCheck },
  { href: "/dosimetry/returns", label: "Lista de Devolución", icon: Package },
  { href: "/logbook", label: "Libro de Novedades", icon: BookOpen },
  { href: "/linac/maintenance", label: "Mantenimiento LINAC", icon: Wrench },
  { href: "/maintenances-overview", label: "Mantenimientos: Resumen", icon: Wrench },
  { href: "/instruments/maintenances", label: "Mantenimientos: Estado", icon: Hammer },
  { href: "/nuclear-medicine", label: "Medicina Nuclear", icon: Stethoscope },
  { href: "/transport/oprs", label: "OPRs de Transporte", icon: Shield },
  { href: "/objectives", label: "Objetivos PR y Plan Anual", icon: CheckSquare },
  { href: "/improvement-plans", label: "Planes de Mejora PR", icon: TrendingUp },
  { href: "/emergency", label: "Plan de Contingencia", icon: Flame },
  { href: "/emergency-drills", label: "Simulacros de Emergencia", icon: Flame },
  { href: "/ppe-radiation", label: "EPP Radiológico", icon: ShieldAlert },
  { href: "/ppe", label: "EPP Radiológico (General)", icon: ShieldAlert },
  { href: "/petct", label: "PET/CT Exámenes", icon: ScanLine },
  { href: "/petct/alerts", label: "PET/CT: Alertas", icon: AlertTriangle },
  { href: "/personal-contamination", label: "Contaminación Personal", icon: Biohazard },
  { href: "/procedures", label: "Procedimientos", icon: ClipboardList },
  { href: "/radiation-program", label: "Programa PR (PPR)", icon: BookOpen },
  { href: "/linac/radiation", label: "Protección Radiológica LINAC", icon: Radiation },
  { href: "/service-providers", label: "Proveedores de Servicio PR", icon: Building2 },
  { href: "/vendors", label: "Proveedores", icon: Building2 },
  { href: "/linac/acceptance", label: "Pruebas de Aceptación LINAC", icon: CheckSquare },
  { href: "/linac/qc", label: "Control de Calidad LINAC", icon: CheckSquare },
  { href: "/radiopharmacy", label: "Radiofarmacia", icon: FlaskConical },
  { href: "/radioactive-waste", label: "Residuos Radiactivos", icon: Recycle },
  { href: "/waste", label: "Residuos IAEA GSG-1", icon: Trash2 },
  { href: "/waste-expert", label: "Residuos (Sistema Experto)", icon: FlaskConical },
  { href: "/waste-records", label: "Registros de Residuos", icon: Trash2 },
  { href: "/waste-labels", label: "Rótulos de Residuos", icon: Tag },
  { href: "/waste-labels/stats", label: "Rótulos: Estadísticas", icon: BarChart3 },
  { href: "/linac/records", label: "Registros LINAC", icon: ClipboardList },
  { href: "/regulatory-reports", label: "Reportes CCHEN", icon: Send },
  { href: "/reports", label: "Reportes", icon: BarChart3 },
  { href: "/reports/annual-cchen", label: "Reporte Anual CCHEN", icon: FileText },
  { href: "/dosimetry/annual-summary", label: "Resumen Anual Dosis", icon: BarChart3 },
  { href: "/calibrations-overview", label: "Resumen Calibraciones", icon: Award },
  { href: "/risks", label: "Riesgos Radiológicos", icon: ShieldAlert },
  { href: "/room-release", label: "Liberación de Sala", icon: Radiation },
  { href: "/room-clearance", label: "Liberación de Salas MN", icon: ScanLine },
  { href: "/room-clearance/stats", label: "Liberación Salas: Estadísticas", icon: BarChart3 },
  { href: "/sources/movements", label: "Fuentes: Movimientos IMAR", icon: ArrowRightLeft },
  { href: "/special-surveillance", label: "Vigilancia Especial POE", icon: Baby },
  { href: "/spills", label: "Derrames Radiactivos", icon: Biohazard },
  { href: "/i131/stats", label: "Estadísticas I-131", icon: BarChart3 },
  { href: "/dosimetry/stats", label: "Estadísticas Dosis", icon: BarChart3 },
  { href: "/contamination/stats", label: "Estadísticas Contaminación", icon: BarChart3 },
  { href: "/dosimetry/quarterly", label: "Registros Trimestrales Dosis", icon: BarChart3 },
  { href: "/transport", label: "Transporte Radiactivo", icon: Truck },
  { href: "/transport/dashboard", label: "Transporte: Dashboard", icon: BarChart3 },
  { href: "/training", label: "Capacitación", icon: GraduationCap },
  { href: "/linac/trends", label: "Tendencias CC LINAC", icon: TrendingUp },
  { href: "/workers", label: "Trabajadores", icon: Users },
  { href: "/contamination", label: "Contaminación", icon: Biohazard },
  { href: "/contamination/measurement-points", label: "Contaminación: Puntos de Medición", icon: MapPin },
  { href: "/contamination/limits", label: "Contaminación: Límites", icon: ShieldAlert },
  { href: "/i131/isolation", label: "I-131: Aislamiento", icon: Shield },
  { href: "/i131/suggestions", label: "I-131: Sugerencias", icon: Search },
  { href: "/radioterapia", label: "Radioterapia (SIGR)", icon: Radiation },
  { href: "/linac/alerts", label: "LINAC: Alertas", icon: Bell },
  { href: "/settings", label: "Ajustes", icon: Settings },
];

const SUPER_ADMIN_NAV = [
  { href: "/admin/users", label: "Administración de Usuarios", icon: UserCog },
  { href: "/admin/audit", label: "Auditoría del Sistema", icon: ClipboardList },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = user?.role === "super_admin" ? [...NAV, ...SUPER_ADMIN_NAV] : NAV;

  return (
    <aside className="hidden w-[220px] shrink-0 border-r border-sidebar bg-sidebar lg:flex lg:flex-col">
      <div className="flex h-14 items-center border-b border-white/10 px-2">
        <Image
          src="/assets/logo-proteccion-radiologica.png"
          alt="Protección Radiológica - Hospital Dr. Hernán Henríquez Aravena"
          width={200}
          height={48}
          className="h-10 w-auto object-contain"
          priority
        />
      </div>
      <nav className="flex-1 overflow-y-auto space-y-0.5 px-2 py-4 scrollbar-thin">
        {items.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-sidebar-muted hover:bg-white/10 hover:text-sidebar-foreground transition-colors",
                active && "bg-sidebar-active text-sidebar-active-foreground font-medium",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer con usuario */}
      {user && (
        <div className="border-t border-white/10 px-3 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sidebar-active text-[10px] font-semibold text-sidebar-active-foreground">
              {user.name?.charAt(0).toUpperCase() ?? "U"}
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="truncate text-[11px] font-medium text-sidebar-foreground">{user.name}</span>
              <span className="truncate text-[10px] text-sidebar-muted capitalize">{user.role?.replace("_", " ")}</span>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
