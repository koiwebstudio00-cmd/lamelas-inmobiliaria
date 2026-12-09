import { cn } from "@/lib/utils";
import { ETAPA_LABELS, MOTIVO_PERDIDA_LABELS, type EtapaLead, type MotivoPerdida } from "@/lib/types";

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
