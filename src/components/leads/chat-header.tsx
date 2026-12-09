import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/** "Juan Cruz Rodriguez" → "JR"; "osamaru751" → "OS"; sin letras → "?". */
export function iniciales(nombre: string) {
  const palabras = nombre
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (palabras.length === 0) return "?";
  if (palabras.length === 1) return palabras[0].slice(0, 2).toUpperCase();
  return (palabras[0][0] + palabras[palabras.length - 1][0]).toUpperCase();
}

/**
 * Encabezado del chat con el lead, como en WhatsApp: avatar con iniciales,
 * nombre, número y una línea de estado (quién atiende). A la derecha, las
 * acciones que correspondan (tomar el chat, refrescar, abrir en WhatsApp).
 */
export function ChatHeader({
  nombre,
  telefono,
  estado,
  estadoTono = "muted",
  acciones,
  className,
}: {
  nombre: string;
  telefono: string | null;
  /** Línea chica bajo el nombre, ej. "Atiende Martina". */
  estado?: React.ReactNode;
  estadoTono?: "primary" | "amber" | "muted";
  acciones?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3 border-b bg-muted/40 px-4 py-2.5", className)}>
      <Avatar size="lg">
        <AvatarFallback className="bg-primary/15 font-semibold text-primary">
          {iniciales(nombre)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base font-semibold leading-tight">{nombre}</h2>
        <p className="truncate text-xs text-muted-foreground">
          {telefono ?? "Sin teléfono"}
          {estado && (
            <>
              {" · "}
              <span
                className={cn(
                  "font-medium",
                  estadoTono === "primary" && "text-primary",
                  estadoTono === "amber" && "text-amber-700"
                )}
              >
                {estado}
              </span>
            </>
          )}
        </p>
      </div>
      {acciones && <div className="flex shrink-0 items-center gap-1">{acciones}</div>}
    </div>
  );
}
