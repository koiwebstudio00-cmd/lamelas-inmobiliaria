"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  VISTA_CONSULTAS_COOKIE,
  VISTA_COOKIE,
  esVistaConsultas,
  type VistaConsultas,
} from "@/lib/vista";

/**
 * Guarda la vista elegida. Es una cookie de preferencia, no de sesión: no
 * lleva nada sensible, así que va sin httpOnly y con un año de vida.
 */
export async function setVista(vista: VistaConsultas, path: string) {
  if (!esVistaConsultas(vista)) return;

  const cookieStore = await cookies();
  const opciones = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };
  if (vista === "pipeline") {
    // Solo Consultas tiene pipeline: la vista de las demás listas no cambia.
    cookieStore.set(VISTA_CONSULTAS_COOKIE, "pipeline", opciones);
  } else {
    cookieStore.set(VISTA_COOKIE, vista, opciones);
    cookieStore.delete(VISTA_CONSULTAS_COOKIE);
  }

  // La página es un Server Component: sin esto seguiría mostrando la vista
  // anterior hasta la próxima navegación.
  revalidatePath(path);
}
