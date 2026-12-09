"use client";

import { useRef, useState } from "react";
import { FileText, Headphones, ImageIcon, Mic, Paperclip, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type TipoAdjunto = "foto" | "documento" | "audio";

const ADJUNTOS: { tipo: TipoAdjunto; label: string; accept: string; Icono: typeof ImageIcon; tono: string }[] = [
  { tipo: "foto", label: "Fotos", accept: "image/*,video/*", Icono: ImageIcon, tono: "text-sky-700" },
  { tipo: "documento", label: "Documento", accept: "application/pdf", Icono: FileText, tono: "text-violet-700" },
  { tipo: "audio", label: "Audio", accept: "audio/*", Icono: Headphones, tono: "text-orange-700" },
];

/**
 * Barra para escribirle al lead, como la de WhatsApp: adjuntar (fotos,
 * documento, audio), el campo de texto y a la derecha el micrófono, que pasa
 * a ser "Enviar" en cuanto hay algo escrito.
 *
 * **Todavía no envía:** el envío desde el panel no está implementado en la API,
 * así que se muestra deshabilitada (`habilitado` en false). La lógica de la
 * barra ya está: cuando exista el envío alcanza con pasar `habilitado` y los
 * callbacks.
 */
export function ChatComposer({
  habilitado = false,
  motivoDeshabilitado = "Responder desde el panel va a estar disponible pronto.",
  onEnviarTexto,
  onAdjuntar,
  onGrabarAudio,
}: {
  habilitado?: boolean;
  motivoDeshabilitado?: string;
  onEnviarTexto?: (texto: string) => Promise<boolean> | boolean;
  onAdjuntar?: (tipo: TipoAdjunto, archivos: File[]) => void;
  onGrabarAudio?: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const archivos = useRef<Partial<Record<TipoAdjunto, HTMLInputElement | null>>>({});

  const apagado = !habilitado || enviando;
  const hayTexto = texto.trim().length > 0;

  function ajustarAlto() {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }

  async function enviar() {
    const limpio = texto.trim();
    if (!limpio || apagado || !onEnviarTexto) return;
    setEnviando(true);
    try {
      const ok = await onEnviarTexto(limpio);
      if (ok) {
        setTexto("");
        requestAnimationFrame(ajustarAlto);
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="border-t bg-muted/40 px-3 py-2">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={apagado}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full text-muted-foreground"
              aria-label="Adjuntar"
            >
              <Paperclip />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start">
            {ADJUNTOS.map(({ tipo, label, Icono, tono }) => (
              <DropdownMenuItem key={tipo} onSelect={() => archivos.current[tipo]?.click()}>
                <Icono className={tono} /> {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {ADJUNTOS.map(({ tipo, accept }) => (
          <input
            key={tipo}
            ref={(el) => {
              archivos.current[tipo] = el;
            }}
            type="file"
            accept={accept}
            multiple={tipo === "foto"}
            hidden
            disabled={apagado}
            onChange={(e) => {
              const lista = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (lista.length) onAdjuntar?.(tipo, lista);
            }}
          />
        ))}

        <textarea
          ref={area}
          rows={1}
          value={texto}
          disabled={apagado}
          placeholder={habilitado ? "Escribí un mensaje" : "Escribí un mensaje (próximamente)"}
          aria-label="Mensaje para el lead"
          onChange={(e) => {
            setTexto(e.target.value);
            ajustarAlto();
          }}
          onKeyDown={(e) => {
            // Enter envía; Shift+Enter hace un salto de línea (como en WhatsApp Web).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void enviar();
            }
          }}
          className={cn(
            "max-h-32 min-h-10 flex-1 resize-none rounded-2xl border bg-background px-4 py-2 text-sm outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
          )}
        />

        {hayTexto ? (
          <Button
            type="submit"
            size="icon"
            className="shrink-0 rounded-full"
            disabled={apagado}
            aria-label="Enviar"
          >
            <SendHorizontal />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            className="shrink-0 rounded-full"
            disabled={apagado}
            aria-label="Grabar audio"
            onClick={onGrabarAudio}
          >
            <Mic />
          </Button>
        )}
      </form>
      {!habilitado && <p className="mt-1 px-1 text-[11px] text-muted-foreground">{motivoDeshabilitado}</p>}
    </div>
  );
}
