"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MOTIVOS_PERDIDA, type MotivoPerdida } from "@/lib/types";

/**
 * Perder una consulta pide el motivo (PIPELINE-KANBAN-01). Un toque en el
 * motivo confirma; el comentario es opcional y va antes.
 */
export function LeadPerdidaDialog({
  open,
  onOpenChange,
  nombre,
  pending,
  onConfirmar,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nombre: string;
  pending?: boolean;
  onConfirmar: (motivo: MotivoPerdida, comentario: string) => void;
}) {
  const [comentario, setComentario] = useState("");

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>¿Por qué se perdió?</DialogTitle>
          <DialogDescription>
            {nombre} pasa a Perdida. El motivo queda en el historial y en las métricas.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="perdida-comentario">Comentario (opcional)</Label>
          <Textarea
            id="perdida-comentario"
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            maxLength={2000}
            rows={2}
            placeholder="Ej.: compró con otra inmobiliaria"
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {MOTIVOS_PERDIDA.map((m) => (
            <button
              key={m.value}
              type="button"
              disabled={pending}
              onClick={() => onConfirmar(m.value, comentario.trim())}
              className="h-11 border bg-background px-3 text-left text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              {m.label}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
