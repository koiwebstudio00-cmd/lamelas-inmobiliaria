"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ApiError, apiFetch } from "@/lib/api";
import { getPipeline, getPropiedadesParaSelect } from "@/lib/queries";
import type { ColumnaPipeline } from "@/lib/types";

/**
 * Consultas (leads).
 *
 * Quién puede qué lo decide la API, no estas actions: un vendedor solo ve y
 * edita las consultas que tiene asignadas, y reasignar es exclusivo de un
 * admin. Acá solo traducimos el error al castellano de la pantalla.
 */

export type LeadFormState = { error?: string; success?: string };

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function revalidar(id?: string) {
  revalidatePath("/");
  revalidatePath("/consultas");
  if (id) revalidatePath(`/consultas/${id}`);
}

const leadSchema = z.object({
  nombre: z.string().trim().min(1, "Ingresá el nombre de quien consulta"),
  telefono: z.string().trim().max(50).optional(),
  email: z.union([z.string().trim().email("Email inválido"), z.literal("")]).optional(),
  mensaje: z.string().trim().min(1, "Escribí de qué se trata la consulta"),
  // El <select> manda "" cuando es "Ninguna en particular"; z.uuid() lo
  // rechaza, asi que normalizamos ese vacio a undefined antes de validar.
  property_id: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().uuid("Elegí una propiedad válida de la lista.").optional()
  ),
});

const cierreSchema = z.object({
  operacion: z.enum(["venta", "alquiler"], { message: "Indicá si fue una venta o un alquiler." }),
  // "" = se cerró sin una propiedad cargada en el sistema.
  propiedadId: z.union([z.string().uuid(), z.literal("")]),
  marcarPropiedad: z.boolean(),
});

export type CierreResult = {
  error?: string;
  /** false = el cierre se guardó pero no se pudo cambiar el estado de la propiedad. */
  propiedadMarcada?: boolean;
};

/**
 * Cierra la consulta como ganada indicando qué se concretó (venta o alquiler)
 * y con qué propiedad. También sirve para corregir el cierre de una que ya
 * estaba ganada.
 */
export async function closeLeadGanada(
  id: string,
  input: { operacion: string; propiedadId: string; marcarPropiedad: boolean }
): Promise<CierreResult> {
  const parsed = cierreSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { operacion, propiedadId, marcarPropiedad } = parsed.data;

  let propiedadMarcada: boolean | undefined;
  try {
    const res = await apiFetch<{ propiedad_marcada?: boolean }>(`/v1/leads/${id}`, {
      method: "PATCH",
      body: {
        estado: "ganada",
        operacion_cierre: operacion,
        propiedad_cierre_id: propiedadId || null,
        ...(marcarPropiedad && propiedadId ? { marcar_propiedad: true } : {}),
      },
    });
    propiedadMarcada = res.propiedad_marcada;
  } catch (error) {
    return { error: message(error, "No pudimos cerrar la consulta.") };
  }
  revalidar(id);
  // La propiedad pudo cambiar de estado: sus listados también.
  revalidatePath("/propiedades");
  revalidatePath("/mis-propiedades");
  return { propiedadMarcada };
}

/**
 * Opciones para elegir otra propiedad al cerrar. Se pide recién cuando el
 * usuario quiere cambiarla: traerlas en cada carga del detalle sería caro.
 */
export async function fetchPropiedadesParaCierre(): Promise<{ id: string; titulo: string }[]> {
  try {
    return await getPropiedadesParaSelect();
  } catch {
    return [];
  }
}

// Los avances y la clasificación ya no se cargan desde el panel
// (PIPELINE-KANBAN-01, D1): mover de etapa es el avance y el que no responde
// queda en Dormidas. La API los sigue aceptando por /v1.

/**
 * Reasigna la consulta a otro vendedor, o la deja sin asignar con "".
 * Solo un admin puede: si no, la API responde 403 y mostramos ese mensaje.
 */
export async function assignLead(id: string, userId: string): Promise<string | null> {
  const assigned = userId === "" ? null : userId;
  if (assigned !== null && !z.string().uuid().safeParse(assigned).success) {
    return "Ese vendedor no es válido.";
  }
  try {
    await apiFetch(`/v1/leads/${id}`, { method: "PATCH", body: { assigned_to: assigned } });
  } catch (error) {
    return message(error, "No pudimos reasignar la consulta.");
  }
  revalidar(id);
  return null;
}

/** Registra la primera atención del lead sin cambiar su etapa comercial. */
export async function takeLead(id: string): Promise<string | null> {
  if (!z.string().uuid().safeParse(id).success) return "La consulta no es válida.";
  try {
    await apiFetch(`/v1/leads/${id}/take`, { method: "POST" });
  } catch (error) {
    return message(error, "No pudimos tomar la consulta.");
  }
  revalidar(id);
  return null;
}

/** Nota interna: no la ve quien consultó, solo el equipo. */
export async function addLeadNote(
  leadId: string,
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const nota = String(formData.get("nota") ?? "").trim();
  if (!nota) return { error: "Escribí la nota antes de guardarla." };
  if (nota.length > 5000) return { error: "La nota es demasiado larga." };

  try {
    await apiFetch(`/v1/leads/${leadId}/notes`, { method: "POST", body: { nota } });
  } catch (error) {
    return { error: message(error, "No pudimos guardar la nota.") };
  }
  revalidar(leadId);
  return { success: "Nota guardada." };
}

/** Editar los datos básicos del lead (nombre y email). El teléfono no se edita acá. */
const datosSchema = z.object({
  nombre: z.string().trim().min(1, "Ingresá el nombre de quien consulta"),
  email: z.union([z.string().trim().email("Email inválido"), z.literal("")]).optional(),
});

export async function updateLeadDatos(
  id: string,
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const parsed = datosSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    // email "" borra el email en la API (lo normaliza a null).
    await apiFetch(`/v1/leads/${id}`, {
      method: "PATCH",
      body: { nombre: parsed.data.nombre, email: parsed.data.email ?? "" },
    });
  } catch (error) {
    return { error: message(error, "No pudimos guardar los cambios.") };
  }
  revalidar(id);
  return { success: "Datos actualizados." };
}

/** Elimina la consulta (solo admin; la API rechaza a un vendedor). Borra en cascada. */
export async function deleteLead(id: string): Promise<string | null> {
  try {
    await apiFetch(`/v1/leads/${id}`, { method: "DELETE" });
  } catch (error) {
    return message(error, "No pudimos eliminar la consulta.");
  }
  revalidatePath("/");
  revalidatePath("/consultas");
  redirect("/consultas");
}

/**
 * Alta manual: alguien llamó por teléfono o pasó por la oficina. La API la
 * asigna a quien la carga y la marca con canal "manual".
 */
export async function createLead(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const raw = Object.fromEntries(formData);
  const parsed = leadSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { email, telefono, ...resto } = parsed.data;
  if (!email && !telefono) {
    return { error: "Cargá al menos un teléfono o un email para poder responder." };
  }

  let id: string;
  try {
    const { lead } = await apiFetch<{ lead: { id: string } }>("/v1/leads", {
      method: "POST",
      body: { ...resto, ...(email ? { email } : {}), ...(telefono ? { telefono } : {}) },
    });
    id = lead.id;
  } catch (error) {
    return { error: message(error, "No pudimos guardar la consulta.") };
  }

  revalidar();
  redirect(`/consultas/${id}`);
}

// ── Pipeline y ficha (PIPELINE-KANBAN-01, FICHA-LEAD-01) ────────────────────

const ETAPAS = [
  "con_agente",
  "para_contactar",
  "en_seguimiento",
  "visita",
  "negociacion",
  "ganada",
  "dormida",
  "recontacto",
  "perdida",
] as const;

const moverSchema = z
  .object({
    etapa: z.enum(ETAPAS, { message: "Esa etapa no es válida." }),
    motivoPerdida: z
      .enum(["no_responde", "no_le_interesa", "no_califica", "fuera_de_alcance", "otro"])
      .optional(),
    comentario: z.string().trim().max(2000, "El comentario es demasiado largo.").optional(),
  })
  .refine((v) => v.etapa !== "perdida" || v.motivoPerdida, {
    message: "Elegí por qué se perdió.",
  });

/**
 * Mueve la consulta de etapa (kanban o selector del detalle). "Ganada" no pasa
 * por acá: usa `closeLeadGanada`, que pide la operación y la propiedad.
 * Devuelve el mensaje de error, o null si salió bien.
 */
export async function moverEtapa(
  id: string,
  input: { etapa: string; motivoPerdida?: string; comentario?: string }
): Promise<string | null> {
  if (!z.string().uuid().safeParse(id).success) return "La consulta no es válida.";
  const parsed = moverSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues[0].message;
  const { etapa, motivoPerdida, comentario } = parsed.data;
  try {
    await apiFetch(`/v1/leads/${id}/etapa`, {
      method: "PATCH",
      body: {
        etapa,
        ...(motivoPerdida ? { motivo_perdida: motivoPerdida } : {}),
        ...(comentario ? { comentario } : {}),
      },
    });
  } catch (error) {
    return message(error, "No pudimos mover la consulta.");
  }
  revalidatePath("/", "layout");
  revalidar(id);
  return null;
}

/** Más tarjetas de una columna del pipeline ("Ver más"). */
export async function cargarColumna(input: {
  etapa: string;
  pagina: number;
  q?: string;
  canal?: string;
  asignado?: string;
}): Promise<ColumnaPipeline | null> {
  const etapa = z.enum(ETAPAS).safeParse(input.etapa);
  const pagina = z.number().int().min(1).max(1000).safeParse(input.pagina);
  if (!etapa.success || !pagina.success) return null;
  try {
    const { columnas } = await getPipeline({
      etapa: etapa.data,
      pagina: pagina.data,
      q: input.q,
      canal: input.canal,
      asignado: input.asignado,
    });
    return columnas.find((c) => c.etapa === etapa.data) ?? null;
  } catch {
    return null;
  }
}

const textoFicha = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Uno de los textos es demasiado largo.")
    .nullable()
    .transform((v) => (v ? v : null));
const listaFicha = (maxItems: number, maxLen: number) =>
  z
    .array(z.string().trim().max(maxLen, "Uno de los textos es demasiado largo."))
    .transform((l) => l.filter(Boolean))
    .pipe(z.array(z.string()).max(maxItems, "La lista tiene demasiados elementos."));
const numeroFicha = z.number().nonnegative("Los montos no pueden ser negativos.").finite().nullable();

const fichaSchema = z.object({
  busca: z.object({
    operacion: z.enum(["comprar", "alquilar", "vender", "tasar", "consulta"]).nullable(),
    tipos: listaFicha(5, 80),
    uso: z.enum(["vivienda", "comercial"]).nullable(),
    ciudad: textoFicha(120),
    zonas: listaFicha(10, 120),
    presupuesto: z.object({
      min: numeroFicha,
      max: numeroFicha,
      moneda: z.enum(["ARS", "USD"]).nullable(),
    }),
    dormitorios_min: z.number().int().min(0).max(20).nullable(),
    requisitos: listaFicha(20, 300),
  }),
  situacion: z.object({
    para_quien: textoFicha(300),
    urgencia: textoFicha(300),
    forma_de_pago: textoFicha(300),
    garantia: textoFicha(300),
    tiene_para_vender: textoFicha(300),
  }),
  propiedades: z
    .array(
      z.object({
        slug: z.string().nullable(),
        referencia: z.string().nullable(),
        titulo: z.string().nullable(),
        relacion: z.enum(["enviada", "consultada", "le_interesa", "descartada", "visito"]),
        motivo: textoFicha(300),
        fecha: z.string().nullable(),
        property_id: z.string().nullable(),
      })
    )
    .max(30),
  en_que_quedo: textoFicha(1000),
  proximo_paso: textoFicha(500),
  falta_saber: listaFicha(10, 300),
  temperatura: z.enum(["fria", "tibia", "caliente"]).nullable(),
  clasificacion: z.enum(["potencial", "fantasma"]).nullable(),
});

/**
 * Corrección humana de la ficha: la API guarda una versión nueva y marca los
 * campos tocados para que Martina no los pise (D8).
 */
export async function corregirFicha(id: string, ficha: unknown): Promise<string | null> {
  if (!z.string().uuid().safeParse(id).success) return "La consulta no es válida.";
  const parsed = fichaSchema.safeParse(ficha);
  if (!parsed.success) return parsed.error.issues[0].message;
  try {
    await apiFetch(`/v1/leads/${id}/ficha`, { method: "PATCH", body: { ficha: parsed.data } });
  } catch (error) {
    return message(error, "No pudimos guardar la ficha.");
  }
  revalidar(id);
  return null;
}
