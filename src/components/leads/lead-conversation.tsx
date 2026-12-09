"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw, Undo2, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { ChatComposer } from "@/components/leads/chat-composer";
import { ChatHeader } from "@/components/leads/chat-header";
import { releaseConversacion, takeConversacion } from "@/actions/conversations";
import { ChatThread } from "@/components/leads/chat-thread";
import { cn } from "@/lib/utils";
import type { Conversacion, ConversacionMensaje } from "@/lib/types";

export function LeadConversation({
  conversacion,
  mensajes,
  leadNombre,
  telefono,
  waUrl,
  atencionExterna = false,
}: {
  conversacion: Conversacion;
  mensajes: ConversacionMensaje[];
  leadNombre: string;
  telefono: string | null;
  /** Link wa.me del lead (null si no se pudo armar). */
  waUrl: string | null;
  atencionExterna?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const { estado } = conversacion;

  function correr(fn: () => Promise<string | null>) {
    setError(null);
    startTransition(async () => {
      const err = await fn();
      if (err) setError(err);
      else router.refresh();
    });
  }

  const tomar = () => correr(() => takeConversacion(conversacion.id, conversacion.lead_id));
  const soltar = () => correr(() => releaseConversacion(conversacion.id, conversacion.lead_id));

  // Quién atiende, en la línea de estado del encabezado (como "Respondés
  // desde…" en WhatsApp).
  const linea =
    estado === "bot"
      ? { texto: "Atiende Martina", tono: "primary" as const }
      : estado === "esperando_humano"
        ? { texto: "Esperando a un vendedor", tono: "amber" as const }
        : estado === "humano"
          ? {
              texto: atencionExterna ? "Atendida desde WhatsApp Business" : "La estás atendiendo vos",
              tono: "primary" as const,
            }
          : { texto: "Conversación cerrada", tono: "muted" as const };

  return (
    <div className="space-y-4 lg:flex lg:h-full lg:min-h-0 lg:flex-col">
      {estado === "esperando_humano" && (
        <div className="rounded-xl flex flex-wrap items-center justify-between gap-3 border border-amber-200 bg-amber-50 p-4 lg:shrink-0">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-medium text-amber-900">Requiere intervención humana</p>
              <p className="text-sm text-amber-800">
                El bot pausó la automatización para este lead. Al tomar el chat, deja de responder.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={tomar} disabled={pending}>
            <UserCheck /> Tomar el chat
          </Button>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Card className="overflow-hidden lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <ChatHeader
          nombre={leadNombre}
          telefono={telefono}
          estado={linea.texto}
          estadoTono={linea.tono}
          className="lg:shrink-0"
          acciones={
            <>
              {estado === "bot" && (
                <Button size="sm" onClick={tomar} disabled={pending}>
                  <UserCheck /> <span className="hidden sm:inline">Tomar el chat</span>
                </Button>
              )}
              {estado === "humano" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={soltar}
                  disabled={pending}
                  title={
                    atencionExterna
                      ? "El bot quedó pausado al detectar una respuesta enviada desde el teléfono."
                      : "El bot no responde mientras tengas el chat tomado."
                  }
                >
                  <Undo2 /> <span className="hidden sm:inline">Devolver al bot</span>
                </Button>
              )}
              {waUrl && (
                <Button asChild variant="ghost" size="icon" aria-label="Abrir en WhatsApp" title="Abrir en WhatsApp">
                  <a href={waUrl} target="_blank" rel="noopener noreferrer">
                    <WhatsappIcon className="text-emerald-600" />
                  </a>
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => router.refresh()}
                disabled={pending}
                aria-label="Refrescar"
                title="Refrescar"
              >
                <RefreshCw className={cn(pending && "animate-spin")} />
              </Button>
            </>
          }
        />
        <ChatThread
          conversacionId={conversacion.id}
          mensajes={mensajes}
          leadNombre={leadNombre}
          className="h-[60vh] lg:h-auto lg:min-h-0 lg:flex-1"
        />
        <div className="lg:shrink-0">
          <ChatComposer />
        </div>
      </Card>
    </div>
  );
}
