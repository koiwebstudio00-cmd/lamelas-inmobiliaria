import {
  Bot,
  CalendarCheck,
  Flame,
  Snowflake,
  Thermometer,
  CircleX,
  Handshake,
  MessagesSquare,
  Moon,
  PhoneCall,
  RotateCcw,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ETAPA_LABELS,
  MOTIVO_PERDIDA_LABELS,
  TEMPERATURAS,
  type EtapaLead,
  type MotivoPerdida,
  type TemperaturaFicha,
} from "@/lib/types";

/**
 * Tono de cada etapa del pipeline (PIPELINE-KANBAN-01). Solo tonos que
 * globals.css redefine en oscuro (o el gris neutro), así no hace falta `dark:`.
 */
export const ETAPA_TONOS: Record<EtapaLead, string> = {
  con_agente: "border-violet-200 bg-violet-50 text-violet-700",
  para_contactar: "border-amber-200 bg-amber-50 text-amber-800",
  en_seguimiento: "border-sky-200 bg-sky-50 text-sky-700",
  visita: "border-blue-200 bg-blue-50 text-blue-700",
  negociacion: "border-orange-200 bg-orange-50 text-orange-700",
  ganada: "border-emerald-200 bg-emerald-50 text-emerald-700",
  dormida: "border-zinc-200 bg-zinc-100 text-zinc-600",
  recontacto: "border-yellow-200 bg-yellow-50 text-yellow-800",
  perdida: "border-rose-200 bg-rose-50 text-rose-700",
};

/** Ícono de cada etapa, para los encabezados del pipeline. */
export const ETAPA_ICONOS: Record<EtapaLead, LucideIcon> = {
  con_agente: Bot,
  para_contactar: PhoneCall,
  en_seguimiento: MessagesSquare,
  visita: CalendarCheck,
  negociacion: Handshake,
  ganada: Trophy,
  dormida: Moon,
  recontacto: RotateCcw,
  perdida: CircleX,
};

/** Ícono de la etapa dentro de un cuadradito con el tono de la etapa. */
export function EtapaIcono({ etapa, className }: { etapa: EtapaLead; className?: string }) {
  const Icono = ETAPA_ICONOS[etapa];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-md border",
        ETAPA_TONOS[etapa],
        className
      )}
    >
      <Icono className="size-3.5" />
    </span>
  );
}

/**
 * Temperatura del lead (de la ficha): escala térmica de frío a caliente, con
 * ícono propio para que se distinga sin depender solo del color.
 */
const TEMPERATURA: Record<TemperaturaFicha, { tono: string; Icono: LucideIcon; label: string }> = {
  fria: { tono: "border-sky-200 bg-sky-50 text-sky-700", Icono: Snowflake, label: "Fría" },
  tibia: { tono: "border-orange-200 bg-orange-50 text-orange-700", Icono: Thermometer, label: "Tibia" },
  caliente: { tono: "border-red-200 bg-red-50 text-red-700", Icono: Flame, label: "Caliente" },
};

export function TemperaturaBadge({
  temperatura,
  className,
}: {
  /** La tarjeta del pipeline la trae como texto: un valor desconocido no se muestra. */
  temperatura: TemperaturaFicha | string;
  className?: string;
}) {
  const t = TEMPERATURA[temperatura as TemperaturaFicha];
  if (!t) return null;
  const label = TEMPERATURAS.find((x) => x.value === temperatura)?.label ?? t.label;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium",
        t.tono,
        className
      )}
    >
      <t.Icono className="size-3" /> {label}
    </span>
  );
}

export function EtapaBadge({
  etapa,
  motivoPerdida,
  className,
}: {
  etapa: EtapaLead;
  /** En perdidas: "Perdida · No responde". */
  motivoPerdida?: MotivoPerdida | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center border px-2 py-0.5 text-xs font-medium",
        ETAPA_TONOS[etapa],
        className
      )}
    >
      {ETAPA_LABELS[etapa]}
      {etapa === "perdida" && motivoPerdida ? ` · ${MOTIVO_PERDIDA_LABELS[motivoPerdida]}` : ""}
    </span>
  );
}

const DIA = 24 * 3600 * 1000;

/** "Hoy", "1 día", "5 días": cuánto lleva en la etapa. */
export function tiempoEnEtapa(desde: string, now: Date = new Date()): string {
  const dias = Math.floor((now.getTime() - new Date(desde).getTime()) / DIA);
  if (dias <= 0) return "Hoy";
  return dias === 1 ? "1 día" : `${dias} días`;
}

/**
 * Cuánto falta para que un recontacto pase solo a perdida. El vencimiento ya
 * viene calculado en horas hábiles por la API; acá solo se muestra.
 */
export function venceRecontacto(iso: string, now: Date = new Date()): string {
  const ms = new Date(iso).getTime() - now.getTime();
  if (ms <= 0) return "Vencido";
  const horas = Math.ceil(ms / 3_600_000);
  if (horas < 48) return `Vence en ${horas} h`;
  const fecha = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Tucuman",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
  return `Vence el ${fecha}`;
}
