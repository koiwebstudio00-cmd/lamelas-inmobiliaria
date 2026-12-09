"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Bot, ClipboardList, Pencil, Trash2, UserPen } from "lucide-react";
import { toast } from "sonner";
import { corregirFicha } from "@/actions/leads";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatDate, formatDateTime, formatPrice } from "@/lib/utils";
import {
  OPERACIONES_FICHA,
  RELACIONES_PROPIEDAD,
  TEMPERATURAS,
  type FichaContenido,
  type FichaLead,
  type RelacionPropiedad,
} from "@/lib/types";

const OPERACION = Object.fromEntries(OPERACIONES_FICHA.map((o) => [o.value, o.label]));
const RELACION = Object.fromEntries(RELACIONES_PROPIEDAD.map((r) => [r.value, r.label])) as Record<
  RelacionPropiedad,
  string
>;
const TEMPERATURA = Object.fromEntries(TEMPERATURAS.map((t) => [t.value, t.label]));

const VACIA: FichaContenido = {
  busca: {
    operacion: null,
    tipos: [],
    uso: null,
    ciudad: null,
    zonas: [],
    presupuesto: { min: null, max: null, moneda: null },
    dormitorios_min: null,
    requisitos: [],
  },
  situacion: { para_quien: null, urgencia: null, forma_de_pago: null, garantia: null, tiene_para_vender: null },
  propiedades: [],
  en_que_quedo: null,
  proximo_paso: null,
  falta_saber: [],
  temperatura: null,
  clasificacion: null,
};

function contenido(f: FichaLead | null): FichaContenido {
  if (!f) return structuredClone(VACIA);
  return structuredClone({
    busca: f.busca,
    situacion: f.situacion,
    propiedades: f.propiedades,
    en_que_quedo: f.en_que_quedo,
    proximo_paso: f.proximo_paso,
    falta_saber: f.falta_saber,
    temperatura: f.temperatura,
    clasificacion: f.clasificacion,
  });
}

function presupuesto(p: FichaContenido["busca"]["presupuesto"]): string | null {
  const m = p.moneda ?? "";
  const fmt = (n: number) => (m ? formatPrice(n, m) : n.toLocaleString("es-AR"));
  if (p.min != null && p.max != null) return `Entre ${fmt(p.min)} y ${fmt(p.max)}`;
  if (p.max != null) return `Hasta ${fmt(p.max)}`;
  if (p.min != null) return `Desde ${fmt(p.min)}`;
  return null;
}

/**
 * Ficha del lead (FICHA-LEAD-01): lo que busca, su situación, las propiedades
 * de la conversación y en qué quedó. La genera Martina durante la noche y la
 * puede corregir el responsable o un admin; lo corregido queda marcado y
 * Martina no lo vuelve a pisar.
 */
export function LeadFicha({
  leadId,
  ficha,
  puedeEditar,
  conConversacion,
}: {
  leadId: string;
  ficha: FichaLead | null;
  puedeEditar: boolean;
  /** Sin conversación (carga manual) Martina nunca la va a generar. */
  conConversacion: boolean;
}) {
  const [editando, setEditando] = useState(false);

  if (editando) {
    return <FichaEditor leadId={leadId} ficha={ficha} onListo={() => setEditando(false)} />;
  }

  if (!ficha) {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          {conConversacion
            ? "Todavía no hay ficha. Martina la genera durante la noche con lo que se habló en el chat."
            : "Esta consulta no tiene chat con Martina: la ficha la completa el equipo."}
        </p>
        {puedeEditar && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditando(true)}>
            <Pencil /> Completar a mano
          </Button>
        )}
      </div>
    );
  }

  const corregido = (ruta: string) => ficha.campos_humanos.some((c) => c === ruta || c.startsWith(`${ruta}.`));
  const b = ficha.busca;
  const s = ficha.situacion;
  const filasBusca: [string, string | null, string][] = [
    ["Quiere", b.operacion ? OPERACION[b.operacion] : null, "busca.operacion"],
    ["Tipo", b.tipos.length ? b.tipos.join(", ") : null, "busca.tipos"],
    ["Uso", b.uso === "comercial" ? "Comercial" : b.uso === "vivienda" ? "Vivienda" : null, "busca.uso"],
    ["Ciudad", b.ciudad, "busca.ciudad"],
    ["Zonas", b.zonas.length ? b.zonas.join(", ") : null, "busca.zonas"],
    ["Presupuesto", presupuesto(b.presupuesto), "busca.presupuesto"],
    [
      "Dormitorios",
      b.dormitorios_min == null ? null : b.dormitorios_min === 0 ? "Monoambiente" : `${b.dormitorios_min} o más`,
      "busca.dormitorios_min",
    ],
  ];
  const filasSituacion: [string, string | null, string][] = [
    ["Para quién", s.para_quien, "situacion.para_quien"],
    ["Urgencia", s.urgencia, "situacion.urgencia"],
    ["Forma de pago", s.forma_de_pago, "situacion.forma_de_pago"],
    ["Garantía", s.garantia, "situacion.garantia"],
    ["Tiene para vender", s.tiene_para_vender, "situacion.tiene_para_vender"],
  ];

  return (
    <div className="space-y-4 text-sm">
      <Bloque titulo="Busca" corregido={false}>
        <Filas filas={filasBusca} corregido={corregido} />
        {b.requisitos.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {b.requisitos.map((r) => (
              <span key={r} className="border bg-muted/50 px-1.5 py-0.5 text-xs">
                {r}
              </span>
            ))}
            {corregido("busca.requisitos") && <Marca />}
          </div>
        )}
      </Bloque>

      {filasSituacion.some(([, v]) => v) && (
        <Bloque titulo="Situación" corregido={false}>
          <Filas filas={filasSituacion} corregido={corregido} />
        </Bloque>
      )}

      {ficha.propiedades_resueltas.length > 0 && (
        <Bloque titulo="Propiedades" corregido={corregido("propiedades")}>
          <ul className="space-y-2">
            {ficha.propiedades_resueltas.map((p, i) => (
              <li key={`${p.slug ?? p.referencia ?? p.titulo}-${p.relacion}-${i}`} className="space-y-0.5">
                <div className="flex items-start justify-between gap-2">
                  {p.property ? (
                    <Link
                      href={`/propiedades/${p.property.id}`}
                      prefetch={false}
                      className="min-w-0 truncate font-medium underline-offset-2 hover:underline"
                    >
                      {p.property.titulo}
                    </Link>
                  ) : (
                    <span className="min-w-0 truncate font-medium">
                      {p.titulo ?? p.referencia ?? p.slug}
                    </span>
                  )}
                  <span
                    className={cn(
                      "shrink-0 border px-1.5 py-0.5 text-[11px] font-medium",
                      p.relacion === "descartada"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : p.relacion === "le_interesa" || p.relacion === "visito"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-zinc-200 bg-zinc-100 text-zinc-600"
                    )}
                  >
                    {RELACION[p.relacion]}
                  </span>
                </div>
                {(p.motivo || p.fecha) && (
                  <p className="text-xs text-muted-foreground">
                    {p.motivo}
                    {p.motivo && p.fecha ? " · " : ""}
                    {p.fecha ? formatDate(`${p.fecha}T12:00:00Z`) : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Bloque>
      )}

      {ficha.en_que_quedo && (
        <Bloque titulo="En qué quedó" corregido={corregido("en_que_quedo")}>
          <p className="whitespace-pre-wrap">{ficha.en_que_quedo}</p>
        </Bloque>
      )}
      {ficha.proximo_paso && (
        <Bloque titulo="Próximo paso" corregido={corregido("proximo_paso")}>
          <p className="whitespace-pre-wrap">{ficha.proximo_paso}</p>
        </Bloque>
      )}
      {ficha.falta_saber.length > 0 && (
        <Bloque titulo="Falta saber" corregido={corregido("falta_saber")}>
          <ul className="list-disc space-y-0.5 pl-4">
            {ficha.falta_saber.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </Bloque>
      )}
      {ficha.temperatura && (
        <p className="text-xs text-muted-foreground">
          Temperatura: <span className="font-medium text-foreground">{TEMPERATURA[ficha.temperatura]}</span>
          {corregido("temperatura") && <Marca />}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {ficha.origen === "agente" ? <Bot className="size-3.5" /> : <UserPen className="size-3.5" />}
          {ficha.origen === "agente"
            ? `Actualizada por Martina el ${formatDateTime(ficha.actualizada_at)}`
            : `Corregida por ${ficha.actualizada_por?.nombre ?? "el equipo"} el ${formatDateTime(ficha.actualizada_at)}`}
        </p>
        {puedeEditar && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditando(true)}>
            <Pencil /> Corregir
          </Button>
        )}
      </div>
    </div>
  );
}

function Bloque({
  titulo,
  corregido,
  children,
}: {
  titulo: string;
  corregido: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {titulo}
        {corregido && <Marca />}
      </h3>
      {children}
    </section>
  );
}

function Filas({
  filas,
  corregido,
}: {
  filas: [string, string | null, string][];
  corregido: (ruta: string) => boolean;
}) {
  const visibles = filas.filter(([, v]) => v);
  if (visibles.length === 0) return <p className="text-muted-foreground">Sin datos todavía.</p>;
  return (
    <dl className="space-y-1">
      {visibles.map(([label, valor, ruta]) => (
        <div key={ruta} className="flex justify-between gap-3">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="text-right font-medium">
            {valor}
            {corregido(ruta) && <Marca />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Lo corrigió una persona: Martina no lo vuelve a tocar. */
function Marca() {
  return (
    <span title="Corregido por el equipo" className="ml-1 inline-flex align-middle text-primary">
      <UserPen className="size-3" />
      <span className="sr-only">(corregido por el equipo)</span>
    </span>
  );
}

// ── Edición ──────────────────────────────────────────────────────────────────

const aLista = (texto: string, separador: RegExp) =>
  texto
    .split(separador)
    .map((t) => t.trim())
    .filter(Boolean);

const aNumero = (texto: string): number | null => {
  const limpio = texto.replace(/[^\d]/g, "");
  return limpio ? Number(limpio) : null;
};

function FichaEditor({
  leadId,
  ficha,
  onListo,
}: {
  leadId: string;
  ficha: FichaLead | null;
  onListo: () => void;
}) {
  const [f, setF] = useState<FichaContenido>(() => contenido(ficha));
  // Las listas se editan como texto y se convierten al guardar, así no se
  // pierde una coma a medio tipear.
  const [tipos, setTipos] = useState(f.busca.tipos.join(", "));
  const [zonas, setZonas] = useState(f.busca.zonas.join(", "));
  const [requisitos, setRequisitos] = useState(f.busca.requisitos.join("\n"));
  const [faltaSaber, setFaltaSaber] = useState(f.falta_saber.join("\n"));
  const [min, setMin] = useState(f.busca.presupuesto.min?.toString() ?? "");
  const [max, setMax] = useState(f.busca.presupuesto.max?.toString() ?? "");
  const [pending, startTransition] = useTransition();

  const busca = (cambio: Partial<FichaContenido["busca"]>) => setF((x) => ({ ...x, busca: { ...x.busca, ...cambio } }));
  const situacion = (cambio: Partial<FichaContenido["situacion"]>) =>
    setF((x) => ({ ...x, situacion: { ...x.situacion, ...cambio } }));
  const texto = (v: string) => (v.trim() ? v : null);

  function guardar() {
    const final: FichaContenido = {
      ...f,
      busca: {
        ...f.busca,
        tipos: aLista(tipos, /,/).map((t) => t.toLowerCase()),
        zonas: aLista(zonas, /,/),
        requisitos: aLista(requisitos, /\n/),
        presupuesto: { ...f.busca.presupuesto, min: aNumero(min), max: aNumero(max) },
      },
      falta_saber: aLista(faltaSaber, /\n/),
    };
    startTransition(async () => {
      const error = await corregirFicha(leadId, final);
      if (error) {
        toast.error(error);
        return;
      }
      toast.success("Ficha guardada. Martina no va a pisar lo que corregiste.");
      onListo();
    });
  }

  const campo = "h-10 text-sm";
  return (
    <form
      className="space-y-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Busca</legend>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="f-operacion">Quiere</Label>
            <Select
              id="f-operacion"
              className={campo}
              value={f.busca.operacion ?? ""}
              onChange={(e) => busca({ operacion: (e.target.value || null) as FichaContenido["busca"]["operacion"] })}
            >
              <option value="">Sin dato</option>
              {OPERACIONES_FICHA.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-uso">Uso</Label>
            <Select
              id="f-uso"
              className={campo}
              value={f.busca.uso ?? ""}
              onChange={(e) => busca({ uso: (e.target.value || null) as FichaContenido["busca"]["uso"] })}
            >
              <option value="">Sin dato</option>
              <option value="vivienda">Vivienda</option>
              <option value="comercial">Comercial</option>
            </Select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-tipos">Tipo (separados por coma)</Label>
          <Input id="f-tipos" className={campo} value={tipos} onChange={(e) => setTipos(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="f-ciudad">Ciudad</Label>
            <Input
              id="f-ciudad"
              className={campo}
              value={f.busca.ciudad ?? ""}
              onChange={(e) => busca({ ciudad: texto(e.target.value) })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-dorm">Dormitorios mín.</Label>
            <Input
              id="f-dorm"
              className={campo}
              inputMode="numeric"
              value={f.busca.dormitorios_min?.toString() ?? ""}
              onChange={(e) => {
                const n = aNumero(e.target.value);
                busca({ dormitorios_min: n === null ? null : Math.min(n, 20) });
              }}
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-zonas">Zonas (separadas por coma)</Label>
          <Input id="f-zonas" className={campo} value={zonas} onChange={(e) => setZonas(e.target.value)} />
        </div>
        <div className="grid grid-cols-[1fr_1fr_5.5rem] gap-2">
          <div className="space-y-1">
            <Label htmlFor="f-min">Desde</Label>
            <Input id="f-min" className={campo} inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-max">Hasta</Label>
            <Input id="f-max" className={campo} inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-moneda">Moneda</Label>
            <Select
              id="f-moneda"
              className={campo}
              value={f.busca.presupuesto.moneda ?? ""}
              onChange={(e) =>
                busca({
                  presupuesto: {
                    ...f.busca.presupuesto,
                    moneda: (e.target.value || null) as FichaContenido["busca"]["presupuesto"]["moneda"],
                  },
                })
              }
            >
              <option value="">—</option>
              <option value="ARS">$</option>
              <option value="USD">USD</option>
            </Select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="f-requisitos">Requisitos (uno por línea)</Label>
          <Textarea id="f-requisitos" rows={3} value={requisitos} onChange={(e) => setRequisitos(e.target.value)} />
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Situación</legend>
        {(
          [
            ["para_quien", "Para quién"],
            ["urgencia", "Urgencia"],
            ["forma_de_pago", "Forma de pago"],
            ["garantia", "Garantía"],
            ["tiene_para_vender", "Tiene para vender"],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className="space-y-1">
            <Label htmlFor={`f-${k}`}>{label}</Label>
            <Input
              id={`f-${k}`}
              className={campo}
              maxLength={300}
              value={f.situacion[k] ?? ""}
              onChange={(e) => situacion({ [k]: texto(e.target.value) })}
            />
          </div>
        ))}
      </fieldset>

      {f.propiedades.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Propiedades</legend>
          {f.propiedades.map((p, i) => (
            <div key={`${p.slug ?? p.referencia ?? p.titulo}-${i}`} className="space-y-1.5 border p-2">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate font-medium">{p.titulo ?? p.referencia ?? p.slug}</p>
                <button
                  type="button"
                  aria-label="Quitar de la ficha"
                  className="shrink-0 p-1 text-muted-foreground hover:text-destructive"
                  onClick={() => setF((x) => ({ ...x, propiedades: x.propiedades.filter((_, j) => j !== i) }))}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-[8rem_1fr] gap-2">
                <Select
                  aria-label="Relación"
                  className="h-9 text-sm"
                  value={p.relacion}
                  onChange={(e) =>
                    setF((x) => ({
                      ...x,
                      propiedades: x.propiedades.map((q, j) =>
                        j === i ? { ...q, relacion: e.target.value as RelacionPropiedad } : q
                      ),
                    }))
                  }
                >
                  {RELACIONES_PROPIEDAD.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </Select>
                <Input
                  aria-label="Motivo"
                  placeholder="Motivo (opcional)"
                  className="h-9 text-sm"
                  maxLength={300}
                  value={p.motivo ?? ""}
                  onChange={(e) =>
                    setF((x) => ({
                      ...x,
                      propiedades: x.propiedades.map((q, j) => (j === i ? { ...q, motivo: texto(e.target.value) } : q)),
                    }))
                  }
                />
              </div>
            </div>
          ))}
        </fieldset>
      )}

      <div className="space-y-1">
        <Label htmlFor="f-quedo">En qué quedó</Label>
        <Textarea
          id="f-quedo"
          rows={2}
          maxLength={1000}
          value={f.en_que_quedo ?? ""}
          onChange={(e) => setF((x) => ({ ...x, en_que_quedo: texto(e.target.value) }))}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="f-paso">Próximo paso</Label>
        <Textarea
          id="f-paso"
          rows={2}
          maxLength={500}
          value={f.proximo_paso ?? ""}
          onChange={(e) => setF((x) => ({ ...x, proximo_paso: texto(e.target.value) }))}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="f-falta">Falta saber (uno por línea)</Label>
        <Textarea id="f-falta" rows={3} value={faltaSaber} onChange={(e) => setFaltaSaber(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="f-temp">Temperatura</Label>
        <Select
          id="f-temp"
          className={campo}
          value={f.temperatura ?? ""}
          onChange={(e) => setF((x) => ({ ...x, temperatura: (e.target.value || null) as FichaContenido["temperatura"] }))}
        >
          <option value="">Sin dato</option>
          {TEMPERATURAS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </div>

      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <ClipboardList className="mt-px size-3.5 shrink-0" />
        Lo que cambies queda marcado y Martina no lo vuelve a modificar.
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onListo}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando..." : "Guardar ficha"}
        </Button>
      </div>
    </form>
  );
}
