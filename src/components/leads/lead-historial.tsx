import { ArrowRight, Bot, ClipboardCheck, MessageSquareText, Settings2, User } from "lucide-react";
import { EtapaBadge } from "@/components/leads/etapa-badge";
import { formatDateTime } from "@/lib/utils";
import { AVANCE_LABELS, type HistorialItem } from "@/lib/types";

const ORIGEN: Record<"humano" | "agente" | "sistema", string> = {
  humano: "",
  agente: "Martina",
  sistema: "Automático",
};

/**
 * Línea de tiempo de la consulta: cambios de etapa, avances viejos y notas en
 * una sola lista, del más nuevo al más viejo (PIPELINE-KANBAN-01). Los avances
 * ya no se cargan; quedan acá como historia.
 */
export function LeadHistorial({ items }: { items: HistorialItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no hay movimientos.</p>;
  }
  return (
    <ol className="space-y-3">
      {items.map((h) => (
        <li key={`${h.tipo}-${h.id}`} className="flex gap-2.5">
          <Icono item={h} />
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            {h.tipo === "etapa" && (
              <div className="flex flex-wrap items-center gap-1.5">
                {h.de && <EtapaBadge etapa={h.de} />}
                {h.de && <ArrowRight className="size-3.5 text-muted-foreground" />}
                <EtapaBadge etapa={h.a} motivoPerdida={h.motivo_perdida} />
              </div>
            )}
            {h.tipo === "avance" && (
              <p className="font-medium">Avance: {AVANCE_LABELS[h.resultado] ?? h.resultado}</p>
            )}
            {h.tipo === "nota" && <p className="whitespace-pre-wrap">{h.nota}</p>}
            {h.tipo !== "nota" && h.comentario && (
              <p className="whitespace-pre-wrap text-muted-foreground">{h.comentario}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {formatDateTime(h.fecha)}
              {autor(h) ? ` · ${autor(h)}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function autor(h: HistorialItem): string | null {
  if (h.tipo === "etapa") return h.autor ?? (ORIGEN[h.origen] || null);
  if (h.tipo === "nota" && h.origen !== "humano") return h.autor ?? ORIGEN[h.origen];
  return h.autor;
}

function Icono({ item }: { item: HistorialItem }) {
  const clase = "mt-0.5 size-4 shrink-0 text-muted-foreground";
  if (item.tipo === "avance") return <ClipboardCheck className={clase} />;
  if (item.tipo === "nota") return <MessageSquareText className={clase} />;
  if (item.origen === "agente") return <Bot className={clase} />;
  if (item.origen === "sistema") return <Settings2 className={clase} />;
  return <User className={clase} />;
}
