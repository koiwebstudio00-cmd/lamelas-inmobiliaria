"use client";

import { useState, useTransition } from "react";
import { Pencil, PhoneCall, Timer } from "lucide-react";
import { toast } from "sonner";
import { moverEtapa } from "@/actions/leads";
import { EtapaBadge, tiempoEnEtapa, venceRecontacto } from "@/components/leads/etapa-badge";
import { LeadCierreDialog, type CierreInicial } from "@/components/leads/lead-cierre-dialog";
import { LeadPerdidaDialog } from "@/components/leads/lead-perdida-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/utils";
import {
  ETAPA_LABELS,
  etapasDestino,
  type EtapaLead,
  type MotivoPerdida,
  type OperacionCierre,
} from "@/lib/types";

const OPERACION_LABEL: Record<OperacionCierre, string> = { venta: "Venta", alquiler: "Alquiler" };

/**
 * Etapa de la consulta en el detalle (PIPELINE-KANBAN-01). Reemplaza al
 * selector de estado y a la carga de avances: mover de etapa es el avance.
 * "Ganada" abre el diálogo de cierre y "Perdida" pide el motivo.
 */
export function LeadEtapaSelect({
  leadId,
  nombre,
  etapa,
  motivoPerdida,
  etapaDesde,
  recontactoVenceAt,
  puedeMover,
  cierre,
  propiedadConsultada,
}: {
  leadId: string;
  nombre: string;
  etapa: EtapaLead;
  motivoPerdida: MotivoPerdida | null;
  etapaDesde: string;
  recontactoVenceAt: string | null;
  /** Responsable o admin. La API lo vuelve a validar. */
  puedeMover: boolean;
  cierre: {
    operacion: OperacionCierre | null;
    propiedad: { id: string; titulo: string } | null;
    cerrado_at: string | null;
  };
  propiedadConsultada: { id: string; titulo: string; operacion?: string } | null;
}) {
  const [pending, startTransition] = useTransition();
  const [comentario, setComentario] = useState("");
  const [cierreAbierto, setCierreAbierto] = useState(false);
  const [perdidaAbierta, setPerdidaAbierta] = useState(false);

  const yaGanada = etapa === "ganada";
  const sugerida =
    propiedadConsultada?.operacion === "venta" || propiedadConsultada?.operacion === "alquiler"
      ? propiedadConsultada.operacion
      : null;
  const inicial: CierreInicial = yaGanada
    ? { operacion: cierre.operacion, propiedad: cierre.propiedad }
    : {
        operacion: sugerida,
        propiedad: propiedadConsultada
          ? { id: propiedadConsultada.id, titulo: propiedadConsultada.titulo }
          : null,
      };

  function mover(a: EtapaLead, motivo?: MotivoPerdida, texto = comentario) {
    startTransition(async () => {
      const error = await moverEtapa(leadId, {
        etapa: a,
        motivoPerdida: motivo,
        comentario: texto.trim() || undefined,
      });
      if (error) toast.error(error);
      else {
        setComentario("");
        toast.success(`Pasó a ${ETAPA_LABELS[a]}`);
      }
    });
  }

  function elegir(a: EtapaLead) {
    if (a === "ganada") setCierreAbierto(true);
    else if (a === "perdida") setPerdidaAbierta(true);
    else mover(a);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <EtapaBadge etapa={etapa} motivoPerdida={motivoPerdida} />
        <span className="text-xs text-muted-foreground" suppressHydrationWarning>
          {tiempoEnEtapa(etapaDesde)} en esta etapa
        </span>
      </div>

      {etapa === "recontacto" && recontactoVenceAt && (
        <p className="flex items-center gap-1 text-xs text-yellow-800">
          <Timer className="size-3.5" />
          <span suppressHydrationWarning>{venceRecontacto(recontactoVenceAt)}</span>: si no contesta,
          pasa sola a Perdida · No responde.
        </p>
      )}

      {yaGanada && (
        <div className="flex items-start justify-between gap-2 border border-[var(--lead-ganada-fg)]/20 bg-[var(--lead-ganada-bg)] px-3 py-2 text-[var(--lead-ganada-fg)]">
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {cierre.operacion ? OPERACION_LABEL[cierre.operacion] : "Falta indicar: ¿venta o alquiler?"}
            </p>
            <p className="truncate text-xs">
              {cierre.propiedad?.titulo ?? "Sin propiedad cargada"}
              {cierre.cerrado_at ? ` · ${formatDate(cierre.cerrado_at)}` : ""}
            </p>
          </div>
          {puedeMover && (
            <button
              type="button"
              onClick={() => setCierreAbierto(true)}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium underline-offset-2 hover:underline"
            >
              <Pencil className="size-3" /> {cierre.operacion ? "Editar" : "Completar"}
            </button>
          )}
        </div>
      )}

      {puedeMover && (
        <div className="space-y-2">
          {etapa === "dormida" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              disabled={pending}
              onClick={() => mover("recontacto", undefined, comentario || "Recontacto en frío")}
            >
              <PhoneCall /> Recontactar
            </Button>
          )}
          <Input
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            maxLength={2000}
            placeholder="Comentario para el historial (opcional)"
            aria-label="Comentario del cambio de etapa"
            className="h-9 text-sm"
          />
          <Select
            value=""
            disabled={pending}
            aria-label="Mover a otra etapa"
            className="h-9 text-sm"
            onChange={(e) => e.target.value && elegir(e.target.value as EtapaLead)}
          >
            <option value="">{pending ? "Guardando..." : "Mover a…"}</option>
            {etapasDestino(etapa).map((e) => (
              <option key={e} value={e}>
                {ETAPA_LABELS[e]}
              </option>
            ))}
          </Select>
        </div>
      )}

      <LeadPerdidaDialog
        key={`${perdidaAbierta}`}
        open={perdidaAbierta}
        onOpenChange={setPerdidaAbierta}
        nombre={nombre}
        pending={pending}
        onConfirmar={(motivo, texto) => {
          setPerdidaAbierta(false);
          mover("perdida", motivo, texto || comentario);
        }}
      />

      <LeadCierreDialog
        key={`${cierreAbierto}-${cierre.operacion}-${cierre.propiedad?.id}`}
        leadId={leadId}
        open={cierreAbierto}
        onOpenChange={setCierreAbierto}
        inicial={inicial}
        yaGanada={yaGanada}
      />
    </div>
  );
}
