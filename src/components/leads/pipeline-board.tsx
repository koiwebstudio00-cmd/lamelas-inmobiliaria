"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Home,
  MoveRight,
  Mail,
  PhoneCall,
  PhoneIncoming,
  Timer,
  TriangleAlert,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { cargarColumna, moverEtapa } from "@/actions/leads";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { CanalBadge } from "@/components/leads/estado-badge";
import { EtapaIcono, TemperaturaBadge, tiempoEnEtapa, venceRecontacto } from "@/components/leads/etapa-badge";
import { LeadCierreDialog } from "@/components/leads/lead-cierre-dialog";
import { LeadPerdidaDialog } from "@/components/leads/lead-perdida-dialog";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn, waLink } from "@/lib/utils";
import {
  ETAPAS,
  ETAPA_LABELS,
  ETAPAS_PLEGADAS,
  MOTIVO_PERDIDA_LABELS,
  MOTIVOS_DERIVACION,
  etapasDestino,
  type ColumnaPipeline,
  type EtapaLead,
  type MotivoPerdida,
  type TarjetaPipeline,
} from "@/lib/types";

type Columnas = Record<EtapaLead, ColumnaPipeline>;

/** Etapas que ofrece "Contestó" en un recontacto (flujo D10). */
const AL_CONTESTAR: EtapaLead[] = ["en_seguimiento", "visita", "negociacion", "ganada", "perdida"];


function aMapa(columnas: ColumnaPipeline[]): Columnas {
  return Object.fromEntries(columnas.map((c) => [c.etapa, c])) as Columnas;
}

/**
 * Pipeline de ventas (PIPELINE-KANBAN-01). En escritorio, nueve columnas con
 * arrastre nativo de HTML5 (como `photo-manager.tsx`); en el celular, chips de
 * etapa arriba y la lista de esa etapa abajo, con "Mover a…" en cada tarjeta.
 *
 * Los movimientos son optimistas y vuelven atrás si la API falla. Ganada abre
 * el diálogo de cierre y Perdida pide el motivo: esas dos se mueven recién
 * cuando se confirman. Quién puede mover lo decide la API; acá solo se evita
 * ofrecerlo a quien no es responsable ni admin.
 */
export function PipelineBoard({
  columnas,
  meId,
  esAdmin,
  filtros,
}: {
  columnas: ColumnaPipeline[];
  meId: string | null;
  esAdmin: boolean;
  filtros: { q?: string; canal?: string; asignado?: string };
}) {
  const [cols, setCols] = useState<Columnas>(() => aMapa(columnas));
  // Cuando llegan datos nuevos del servidor (revalidación), mandan ellos.
  const [origen, setOrigen] = useState(columnas);
  if (origen !== columnas) {
    setOrigen(columnas);
    setCols(aMapa(columnas));
  }

  const [plegadas, setPlegadas] = useState<Set<EtapaLead>>(() => new Set(ETAPAS_PLEGADAS));
  const [activa, setActiva] = useState<EtapaLead>("para_contactar");
  const [sobre, setSobre] = useState<EtapaLead | null>(null);
  const arrastrada = useRef<TarjetaPipeline | null>(null);

  const [ganada, setGanada] = useState<TarjetaPipeline | null>(null);
  const [perdida, setPerdida] = useState<TarjetaPipeline | null>(null);
  const [moviendo, setMoviendo] = useState<{ tarjeta: TarjetaPipeline; contesto: boolean } | null>(
    null
  );
  const [cargando, setCargando] = useState<EtapaLead | null>(null);
  const [pending, startTransition] = useTransition();

  const puedeMover = (t: TarjetaPipeline) => esAdmin || (!!meId && t.assigned_to === meId);

  function moverLocal(base: Columnas, t: TarjetaPipeline, a: EtapaLead, motivo?: MotivoPerdida): Columnas {
    const desde = base[t.etapa];
    const hacia = base[a];
    const movida: TarjetaPipeline = {
      ...t,
      etapa: a,
      motivo_perdida: a === "perdida" ? (motivo ?? null) : null,
      etapa_desde: new Date().toISOString(),
      recontacto_vence_at: a === "recontacto" ? t.recontacto_vence_at : null,
      avance_pendiente: false,
    };
    return {
      ...base,
      [t.etapa]: { ...desde, total: Math.max(0, desde.total - 1), tarjetas: desde.tarjetas.filter((x) => x.id !== t.id) },
      [a]: { ...hacia, total: hacia.total + 1, tarjetas: [movida, ...hacia.tarjetas] },
    };
  }

  function mover(t: TarjetaPipeline, a: EtapaLead, extra: { motivo?: MotivoPerdida; comentario?: string } = {}) {
    const antes = cols;
    setCols(moverLocal(cols, t, a, extra.motivo));
    startTransition(async () => {
      const error = await moverEtapa(t.id, {
        etapa: a,
        motivoPerdida: extra.motivo,
        comentario: extra.comentario || undefined,
      });
      if (error) {
        toast.error(error);
        setCols(antes);
      } else {
        toast.success(`${t.nombre} pasó a ${ETAPA_LABELS[a]}`);
      }
    });
  }

  /** Punto único de entrada: arrastre, "Mover a…", "Recontactar" y "Contestó". */
  function intentarMover(t: TarjetaPipeline, a: EtapaLead) {
    setMoviendo(null);
    if (a === t.etapa) return;
    if (!puedeMover(t)) {
      toast.error("Solo el responsable de la consulta o un admin la puede mover.");
      return;
    }
    if (a === "con_agente") {
      toast.error("“Con el agente” es automática: vuelve sola cuando la persona le escribe a Martina.");
      return;
    }
    if (a === "recontacto" && t.etapa !== "dormida") {
      toast.error("A Recontacto solo se pasa desde Dormidas.");
      return;
    }
    if (a === "ganada") {
      setGanada(t);
      return;
    }
    if (a === "perdida") {
      setPerdida(t);
      return;
    }
    mover(t, a);
  }

  async function verMas(etapa: EtapaLead) {
    const col = cols[etapa];
    setCargando(etapa);
    const mas = await cargarColumna({ etapa, pagina: col.page + 1, ...filtros });
    setCargando(null);
    if (!mas) {
      toast.error("No pudimos traer más consultas.");
      return;
    }
    setCols((c) => {
      const ids = new Set(c[etapa].tarjetas.map((t) => t.id));
      return {
        ...c,
        [etapa]: {
          ...c[etapa],
          page: mas.page,
          total: mas.total,
          tarjetas: [...c[etapa].tarjetas, ...mas.tarjetas.filter((t) => !ids.has(t.id))],
        },
      };
    });
  }

  // En escritorio el tablero ocupa lo que queda de la pantalla y cada columna
  // scrollea sola: así todas las columnas (y sus zonas para soltar) quedan a
  // la vista mientras se arrastra, aunque una tenga 200 tarjetas y otra 3.
  const tablero = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState<number | null>(null);
  useEffect(() => {
    const medir = () => {
      const el = tablero.current;
      if (!el || el.offsetParent === null) return; // oculto en el celular
      const top = el.getBoundingClientRect().top + window.scrollY;
      setAlto(Math.max(420, window.innerHeight - top - 16));
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  function alternarPlegada(etapa: EtapaLead) {
    setPlegadas((p) => {
      const n = new Set(p);
      if (n.has(etapa)) n.delete(etapa);
      else n.add(etapa);
      return n;
    });
  }

  const tarjeta = (t: TarjetaPipeline, { arrastrable }: { arrastrable: boolean }) => (
    <Tarjeta
      key={t.id}
      t={t}
      puedeMover={puedeMover(t)}
      arrastrable={arrastrable && puedeMover(t)}
      onDragStart={() => (arrastrada.current = t)}
      onDragEnd={() => {
        arrastrada.current = null;
        setSobre(null);
      }}
      onMoverA={() => setMoviendo({ tarjeta: t, contesto: false })}
      onRecontactar={() => intentarMover(t, "recontacto")}
      onContesto={() => setMoviendo({ tarjeta: t, contesto: true })}
    />
  );

  const verMasBoton = (etapa: EtapaLead) => {
    const col = cols[etapa];
    if (col.tarjetas.length >= col.total) return null;
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full"
        disabled={cargando === etapa}
        onClick={() => verMas(etapa)}
      >
        {cargando === etapa ? "Cargando..." : `Ver más (${col.total - col.tarjetas.length})`}
      </Button>
    );
  };

  const destinos = moviendo
    ? moviendo.contesto
      ? AL_CONTESTAR
      : etapasDestino(moviendo.tarjeta.etapa)
    : [];

  return (
    <>
      {/* ── Escritorio: columnas con arrastre ─────────────────────────────── */}
      <div
        ref={tablero}
        style={alto ? { height: alto } : undefined}
        className={cn(
          "hidden h-[calc(100dvh-14rem)] min-h-[420px] gap-3 overflow-x-auto pb-3 md:flex",
          pending && "cursor-progress"
        )}
      >
        {ETAPAS.map((e) => {
          const col = cols[e.value];
          if (!col) return null;
          const plegada = plegadas.has(e.value);
          const resaltada = sobre === e.value;
          const soltar = {
            onDragOver: (event: React.DragEvent) => {
              const t = arrastrada.current;
              if (t && t.etapa !== e.value) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setSobre(e.value);
              }
            },
            onDragLeave: () => setSobre((s) => (s === e.value ? null : s)),
            onDrop: (event: React.DragEvent) => {
              event.preventDefault();
              const t = arrastrada.current;
              arrastrada.current = null;
              setSobre(null);
              if (t) intentarMover(t, e.value);
            },
          };

          if (plegada) {
            return (
              <button
                key={e.value}
                type="button"
                {...soltar}
                onClick={() => alternarPlegada(e.value)}
                aria-label={`Desplegar ${e.label} (${col.total})`}
                className={cn(
                  "rounded-xl flex w-11 shrink-0 flex-col items-center gap-2 self-stretch border bg-muted/40 py-3 hover:bg-muted",
                  resaltada && "ring-2 ring-primary"
                )}
              >
                <ChevronRight className="size-4 text-muted-foreground" />
                <EtapaIcono etapa={e.value} />
                <span className="text-xs font-semibold tabular-nums">{col.total}</span>
                <span className="text-sm font-medium [writing-mode:vertical-rl]">{e.label}</span>
              </button>
            );
          }

          return (
            <section
              key={e.value}
              {...soltar}
              aria-label={e.label}
              className={cn(
                "rounded-xl flex min-h-0 w-72 shrink-0 flex-col border bg-muted/40",
                resaltada && "ring-2 ring-primary"
              )}
            >
              <header className="flex items-center justify-between gap-2 border-b px-3 py-2">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <EtapaIcono etapa={e.value} />
                    {e.label}
                    <span className="tabular-nums text-muted-foreground">{col.total}</span>
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">{e.descripcion}</p>
                </div>
                <button
                  type="button"
                  onClick={() => alternarPlegada(e.value)}
                  aria-label={`Plegar ${e.label}`}
                  title="Plegar columna"
                  className="shrink-0 p-1 text-muted-foreground hover:text-foreground"
                >
                  <ChevronLeft className="size-4" />
                </button>
              </header>
              {/* El encabezado queda fijo y solo scrollean las tarjetas. */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <ul className="flex flex-col gap-2 p-2">
                  {col.tarjetas.map((t) => tarjeta(t, { arrastrable: true }))}
                  {col.tarjetas.length === 0 && (
                    <li className="px-2 py-6 text-center text-xs text-muted-foreground">Sin consultas</li>
                  )}
                </ul>
                <div className="px-2 pb-2">{verMasBoton(e.value)}</div>
              </div>
            </section>
          );
        })}
      </div>

      {/* ── Celular: chips de etapa y la lista de esa etapa ──────────────── */}
      <div className="space-y-3 md:hidden">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {ETAPAS.map((e) => {
            const col = cols[e.value];
            if (!col) return null;
            const elegida = activa === e.value;
            return (
              <button
                key={e.value}
                type="button"
                aria-pressed={elegida}
                onClick={() => setActiva(e.value)}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-1.5 border px-3 text-sm",
                  elegida ? "border-primary bg-primary text-primary-foreground" : "bg-background"
                )}
              >
                {e.label}
                <span className={cn("tabular-nums", !elegida && "text-muted-foreground")}>{col.total}</span>
              </button>
            );
          })}
        </div>
        {cols[activa] && (
          <>
            <ul className="space-y-2">
              {cols[activa].tarjetas.map((t) => tarjeta(t, { arrastrable: false }))}
              {cols[activa].tarjetas.length === 0 && (
                <li className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                  No hay consultas en {ETAPA_LABELS[activa]}.
                </li>
              )}
            </ul>
            {verMasBoton(activa)}
          </>
        )}
      </div>

      {/* ── Mover a… (celular) y Contestó (recontacto) ───────────────────── */}
      <Sheet open={!!moviendo} onOpenChange={(v) => !v && setMoviendo(null)}>
        <SheetContent side="bottom" className="pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle>{moviendo?.contesto ? "Contestó: ¿en qué quedó?" : "Mover a…"}</SheetTitle>
            <SheetDescription>{moviendo?.tarjeta.nombre}</SheetDescription>
          </SheetHeader>
          <div className="grid gap-2 px-4">
            {destinos.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => moviendo && intentarMover(moviendo.tarjeta, d)}
                className="flex h-12 items-center gap-2 border bg-background px-3 text-left text-sm font-medium hover:bg-muted"
              >
                <EtapaIcono etapa={d} className="size-5 rounded [&_svg]:size-3" />
                {ETAPA_LABELS[d]}
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <LeadPerdidaDialog
        key={perdida?.id ?? "sin-perdida"}
        open={!!perdida}
        onOpenChange={(v) => !v && setPerdida(null)}
        nombre={perdida?.nombre ?? ""}
        onConfirmar={(motivo, comentario) => {
          const t = perdida;
          setPerdida(null);
          if (t) mover(t, "perdida", { motivo, comentario });
        }}
      />

      {ganada && (
        <LeadCierreDialog
          key={ganada.id}
          leadId={ganada.id}
          open
          onOpenChange={(v) => !v && setGanada(null)}
          inicial={{ operacion: null, propiedad: ganada.propiedad }}
          yaGanada={false}
        />
      )}
    </>
  );
}

function Tarjeta({
  t,
  puedeMover,
  arrastrable,
  onDragStart,
  onDragEnd,
  onMoverA,
  onRecontactar,
  onContesto,
}: {
  t: TarjetaPipeline;
  puedeMover: boolean;
  arrastrable: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMoverA: () => void;
  onRecontactar: () => void;
  onContesto: () => void;
}) {
  const atencion = t.derivacion?.pendiente === true;
  return (
    <li
      draggable={arrastrable}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", t.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "rounded-lg border bg-background text-sm shadow-xs",
        arrastrable && "cursor-grab active:cursor-grabbing",
        atencion && "border-l-2 border-l-red-500"
      )}
    >
      <Link
        href={`/consultas/${t.id}`}
        prefetch={false}
        draggable={false}
        className="block space-y-1.5 p-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate font-medium">{t.nombre}</p>
          <CanalBadge canal={t.canal} />
        </div>
        {(t.ficha_corta || t.propiedad) && (
          <p className="flex items-start gap-1 text-xs text-muted-foreground">
            {t.ficha_corta ? (
              <span className="line-clamp-2">{t.ficha_corta}</span>
            ) : (
              <>
                <Home className="mt-px size-3.5 shrink-0" />
                <span className="truncate">{t.propiedad!.titulo}</span>
              </>
            )}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1">
          {atencion && t.derivacion && (
            <Chip className="border-red-200 bg-red-50 text-red-700">
              <TriangleAlert className="size-3" /> {MOTIVOS_DERIVACION[t.derivacion.motivo]}
            </Chip>
          )}
          {t.quiere_visitar && !atencion && (
            <Chip className="border-blue-200 bg-blue-50 text-blue-700">
              <Eye className="size-3" /> Quiere visitar
            </Chip>
          )}
          {t.temperatura && <TemperaturaBadge temperatura={t.temperatura} />}
          {t.avance_pendiente && (
            <Chip className="border-amber-200 bg-amber-50 text-amber-800">
              <ClipboardList className="size-3" /> Esperando avance
            </Chip>
          )}
          {t.etapa === "recontacto" && t.recontacto_vence_at && (
            <Chip className="border-yellow-200 bg-yellow-50 text-yellow-800">
              <Timer className="size-3" />
              <span suppressHydrationWarning>{venceRecontacto(t.recontacto_vence_at)}</span>
            </Chip>
          )}
          {t.etapa === "perdida" && t.motivo_perdida && (
            <Chip className="border-rose-200 bg-rose-50 text-rose-700">
              {MOTIVO_PERDIDA_LABELS[t.motivo_perdida]}
            </Chip>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1">
            <User className="size-3.5 shrink-0" />
            <span className="truncate">{t.asignado ?? "Sin asignar"}</span>
          </span>
          <span className="shrink-0 tabular-nums" suppressHydrationWarning>
            {tiempoEnEtapa(t.etapa_desde)}
          </span>
        </div>
      </Link>

      {puedeMover && (
        <div
          className={cn(
            "flex gap-1 border-t px-2 py-1.5",
            // En escritorio se arrastra: el pie solo queda para las acciones del recontacto.
            t.etapa !== "dormida" && t.etapa !== "recontacto" && "md:hidden"
          )}
        >
          {t.etapa === "dormida" && <BotonesRecontacto t={t} onRecontactar={onRecontactar} />}
          {t.etapa === "recontacto" && (
            <Button type="button" size="sm" variant="outline" className="h-8 flex-1" onClick={onContesto}>
              <PhoneIncoming /> Contestó
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={cn(
              "h-8",
              t.etapa === "dormida" || t.etapa === "recontacto" ? "md:hidden" : "flex-1 md:hidden"
            )}
            onClick={onMoverA}
          >
            <MoveRight /> Mover a…
          </Button>
        </div>
      )}
    </li>
  );
}

/**
 * Recontactar una dormida por el medio en que llegó: WhatsApp abre el chat
 * del lead; la web, el mail y además WhatsApp si dejó teléfono. Abrir el
 * contacto también la pasa a Recontacto (empieza a correr el plazo). Sin
 * datos de contacto queda el botón de antes, que solo cambia la etapa.
 */
function BotonesRecontacto({ t, onRecontactar }: { t: TarjetaPipeline; onRecontactar: () => void }) {
  const wa = waLink(t.telefono, t.canal);
  const mail = t.canal !== "whatsapp" && t.email ? `mailto:${t.email}` : null;
  if (!wa && !mail) {
    return (
      <Button type="button" size="sm" variant="outline" className="h-8 flex-1" onClick={onRecontactar}>
        <PhoneCall /> Recontactar
      </Button>
    );
  }
  return (
    <>
      {mail && (
        <Button asChild size="sm" variant="outline" className="h-8 min-w-0 flex-1">
          <a href={mail} onClick={onRecontactar} title={`Escribir a ${t.email}`}>
            <Mail /> Mail
          </a>
        </Button>
      )}
      {wa && (
        <Button
          asChild
          size="sm"
          variant="outline"
          className="h-8 min-w-0 flex-1 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-700"
        >
          <a href={wa} target="_blank" rel="noopener noreferrer" onClick={onRecontactar}>
            <WhatsappIcon /> WhatsApp
          </a>
        </Button>
      )}
    </>
  );
}

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium", className)}>
      {children}
    </span>
  );
}
