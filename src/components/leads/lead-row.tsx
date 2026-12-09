import Link from "next/link";
import { ClipboardCheck, Mail, Phone, Home } from "lucide-react";
import {
  CanalBadge,
  LeadAtencionBadge,
  LeadAvancePendienteBadge,
  LeadSinTomarBadge,
} from "@/components/leads/estado-badge";
import { EtapaBadge } from "@/components/leads/etapa-badge";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { AVANCE_LABELS, type Lead } from "@/lib/types";

/**
 * Una fila de la bandeja. Toda la fila es un link al detalle: en el celular
 * es lo único cómodo de tocar (design-system.md, targets de 44px).
 */
export function LeadRow({ lead }: { lead: Lead }) {
  // Necesita atención = Martina derivó y el handoff sigue pendiente. Cuando está,
  // reemplaza a "Sin tomar": dice lo mismo pero con el motivo.
  const necesitaAtencion = lead.derivacion?.pendiente === true;
  // Dormida = no respondió (antes "fantasma", D1): se ve más apagada.
  const dormida = lead.etapa === "dormida";
  return (
    <li className="rounded-xl border bg-background">
      <Link
        href={`/consultas/${lead.id}`}
        prefetch={false}
        className={cn(
          "block p-4 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          // Barra roja al costado: se distingue de un scroll rápido sin leer.
          necesitaAtencion && "border-l-2 border-l-red-500",
          dormida && !necesitaAtencion && "opacity-70"
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{lead.nombre}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {lead.telefono && (
                <span className="flex items-center gap-1">
                  <Phone className="size-3.5" /> {lead.telefono}
                </span>
              )}
              {lead.email && (
                <span className="flex min-w-0 items-center gap-1">
                  <Mail className="size-3.5 shrink-0" />
                  <span className="truncate">{lead.email}</span>
                </span>
              )}
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:shrink-0 sm:justify-end sm:gap-2">
            {/* Orden deliberado: primero lo que pide acción, después el contexto. */}
            {necesitaAtencion && <LeadAtencionBadge motivo={lead.derivacion!.motivo} />}
            <CanalBadge canal={lead.canal} />
            {!lead.tomado_at && !necesitaAtencion && <LeadSinTomarBadge />}
            {lead.avance_pendiente && <LeadAvancePendienteBadge />}
            <EtapaBadge etapa={lead.etapa} motivoPerdida={lead.motivo_perdida} />
          </div>
        </div>

        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{lead.mensaje}</p>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {lead.propiedad && (
            <span className="flex min-w-0 items-center gap-1">
              <Home className="size-3.5 shrink-0" />
              <span className="truncate">{lead.propiedad.titulo}</span>
            </span>
          )}
          {lead.ultimo_avance && (
            <span className="flex min-w-0 items-center gap-1">
              <ClipboardCheck className="size-3.5 shrink-0" />
              <span className="truncate">
                {AVANCE_LABELS[lead.ultimo_avance.resultado]} ·{" "}
                {formatDate(lead.ultimo_avance.created_at)}
              </span>
            </span>
          )}
          <span className="ml-auto tabular-nums">{formatDateTime(lead.created_at)}</span>
        </div>
      </Link>
    </li>
  );
}
